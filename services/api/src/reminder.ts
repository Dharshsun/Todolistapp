export interface ReminderEnvironment {
  DB: D1Database
  RESEND_API_KEY?: string
  REMINDER_FROM?: string
  REMINDER_RECIPIENT?: string
}

interface DueReminder {
  id: string
  notify_at: string
  title: string
  notes: string
  attempt_count: number
  last_attempt: string | null
}

const retryDelayMilliseconds = 10 * 60_000
const maximumAttempts = 5

async function sendEmail(
  reminder: DueReminder,
  environment: ReminderEnvironment,
): Promise<void> {
  if (!environment.RESEND_API_KEY || !environment.REMINDER_FROM || !environment.REMINDER_RECIPIENT) {
    throw new Error('Reminder email is not configured. Set RESEND_API_KEY, REMINDER_FROM, and REMINDER_RECIPIENT.')
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${environment.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `todo-reminder-${reminder.id}`,
    },
    body: JSON.stringify({
      from: environment.REMINDER_FROM,
      to: [environment.REMINDER_RECIPIENT],
      subject: `Todo reminder: ${reminder.title}`,
      text: `${reminder.title}\n\n${reminder.notes}`,
    }),
  })

  if (!response.ok) {
    throw new Error(`Email provider returned HTTP ${response.status}`)
  }
}

export async function processDueReminders(environment: ReminderEnvironment, now = new Date()): Promise<void> {
  const currentTime = now.toISOString()
  const staleSendingBefore = new Date(now.getTime() - retryDelayMilliseconds).toISOString()
  const due = await environment.DB.prepare(
    `select r.id,r.notify_at,r.attempt_count,r.last_attempt,t.title,t.notes
     from task_reminders r
     join tasks t on t.id=r.task_id
     where r.notify_at <= ?1 and r.attempt_count < ?2
       and t.completed=0 and t.reminder_enabled=1
       and (r.delivery_status='pending'
            or (r.delivery_status='sending' and r.last_attempt <= ?3))
     order by r.notify_at asc
     limit 50`,
  ).bind(currentTime, maximumAttempts, staleSendingBefore).all<DueReminder>()

  for (const reminder of due.results) {
    const claimed = await environment.DB.prepare(
      `update task_reminders
       set delivery_status='sending',attempt_count=attempt_count+1,last_attempt=?1
       where id=?2 and attempt_count < ?3
         and (delivery_status='pending'
              or (delivery_status='sending' and last_attempt <= ?4))
         and exists (
           select 1 from tasks
           where tasks.id=task_reminders.task_id
             and tasks.completed=0 and tasks.reminder_enabled=1
         )`,
    ).bind(currentTime, reminder.id, maximumAttempts, staleSendingBefore).run()
    if (!claimed.meta.changes) continue

    try {
      await sendEmail(reminder, environment)
      await environment.DB.prepare(
        `update task_reminders
         set delivery_status='sent',sent_at=?1,last_error=null
         where id=?2 and delivery_status='sending'`,
      ).bind(currentTime, reminder.id).run()
      console.info('Reminder delivered', { reminderId: reminder.id })
    } catch (error) {
      const lastError = error instanceof Error ? error.message : 'Unknown email delivery error'
      await environment.DB.prepare(
        `update task_reminders
         set delivery_status=case when attempt_count >= ?1 then 'failed' else 'pending' end,
             last_error=?2
         where id=?3 and delivery_status='sending'`,
      ).bind(maximumAttempts, lastError.slice(0, 500), reminder.id).run()
      console.error('Reminder delivery failed', { reminderId: reminder.id, error: lastError })
    }
  }
}
