export interface ReminderTask {
  id: string
  due_at: string | null
  reminder_enabled: boolean | number
  reminder_lead_minutes: number
  completed: boolean | number
}

export function reminderSyncStatement(
  db: D1Database,
  subject: string,
  task: ReminderTask,
): D1PreparedStatement {
  if (!task.due_at || !task.reminder_enabled || task.completed) {
    return db.prepare(
      `delete from task_reminders
       where task_id=?1 and account_subject=?2 and delivery_status='pending'`,
    ).bind(task.id, subject)
  }

  const notifyAt = new Date(Date.parse(task.due_at) - task.reminder_lead_minutes * 60_000).toISOString()
  return db.prepare(
    `insert into task_reminders(task_id,account_subject,notify_at)
     values(?1,?2,?3)
     on conflict(task_id) do update
     set notify_at=excluded.notify_at,delivery_status='pending',attempt_count=0,
         last_attempt=null,sent_at=null,last_error=null
     where task_reminders.delivery_status <> 'sending'
       and (task_reminders.notify_at <> excluded.notify_at
            or task_reminders.delivery_status='failed')`,
  ).bind(task.id, subject, notifyAt)
}
