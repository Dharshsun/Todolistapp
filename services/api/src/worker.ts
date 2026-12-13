import { createSessionToken, sessionCookie, sessionTokenFromRequest, verifySessionToken } from './auth.js'
import { nextOccurrence } from './recurrence.js'
import { processDueReminders } from './reminder.js'
import { reminderSyncStatement } from './reminders.js'
import { validateTask } from './validation.js'
import type { Env, TaskRow } from './types.js'

const legacyAccountSubject = 'personal'

function json(body: unknown, status = 200, headers: HeadersInit = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  })
}

function allowedOrigin(request: Request): boolean {
  const origin = request.headers.get('Origin')
  return origin === null || origin === new URL(request.url).origin
}

async function authenticatedSubject(request: Request, env: Env): Promise<string | null> {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) return null
  const token = sessionTokenFromRequest(request)
  return token ? verifySessionToken(token, env.SESSION_SECRET) : null
}

async function initializeBrowserSession(request: Request, env: Env): Promise<Response> {
  if (!allowedOrigin(request)) return json({ error: 'Origin not allowed' }, 403)
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    return json({ error: 'Browser sessions are not configured. Set a random SESSION_SECRET of at least 32 characters.' }, 503)
  }

  const token = sessionTokenFromRequest(request)
  let subject = token ? await verifySessionToken(token, env.SESSION_SECRET) : null
  if (!subject) {
    const browserId = request.headers.get('X-Browser-Id') ?? ''
    subject = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(browserId)
      ? browserId
      : crypto.randomUUID()
    await env.DB.batch([
      env.DB.prepare(
        `insert into app_state(key,value) values('legacy_owner',?1)
         on conflict(key) do nothing`,
      ).bind(subject),
      env.DB.prepare(
        `update tasks set account_subject=?1
         where account_subject=?2
           and exists (select 1 from app_state where key='legacy_owner' and value=?1)`,
      ).bind(subject, legacyAccountSubject),
      env.DB.prepare(
        `update task_reminders set account_subject=?1
         where account_subject=?2
           and exists (select 1 from app_state where key='legacy_owner' and value=?1)`,
      ).bind(subject, legacyAccountSubject),
    ])
  }

  const refreshedToken = await createSessionToken(env.SESSION_SECRET, subject)
  return json({ authenticated: true }, 200, { 'Set-Cookie': sessionCookie(refreshedToken) })
}

function isReminderTask(task: TaskRow) {
  return {
    id: task.id,
    due_at: task.due_at,
    reminder_enabled: task.reminder_enabled,
    reminder_lead_minutes: task.reminder_lead_minutes,
    completed: task.completed,
  }
}

function insertTaskStatement(env: Env, id: string, subject: string, task: ReturnType<typeof validateTask>) {
  return env.DB.prepare(
    `insert into tasks
       (id,account_subject,title,notes,due_at,priority,recurrence,reminder_enabled,
        reminder_lead_minutes,timezone)
     values(?1,?2,?3,?4,?5,?6,?7,?8,?9,?10)`,
  ).bind(
    id,
    subject,
    task.title,
    task.notes,
    task.dueAt,
    task.priority,
    task.recurrence,
    Number(task.reminderEnabled),
    task.reminderLeadMinutes,
    task.timezone,
  )
}

async function getTask(env: Env, id: string, subject: string): Promise<TaskRow | null> {
  return env.DB.prepare(
    'select * from tasks where id=?1 and account_subject=?2',
  ).bind(id, subject).first<TaskRow>()
}

async function createTask(request: Request, env: Env, subject: string): Promise<Response> {
  let task: ReturnType<typeof validateTask>
  try {
    task = validateTask(await request.json() as Record<string, unknown>)
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Invalid task data' }, 400)
  }

  const id = crypto.randomUUID()
  const row: TaskRow = {
    id,
    account_subject: subject,
    title: task.title,
    notes: task.notes,
    due_at: task.dueAt,
    priority: task.priority,
    recurrence: task.recurrence,
    reminder_enabled: Number(task.reminderEnabled),
    reminder_lead_minutes: task.reminderLeadMinutes,
    timezone: task.timezone,
    completed: 0,
    completed_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  await env.DB.batch([
    insertTaskStatement(env, id, subject, task),
    reminderSyncStatement(env.DB, subject, isReminderTask(row)),
  ])
  const created = await getTask(env, id, subject)
  if (!created) throw new Error('Task insert completed without a readable task row')
  return json(created, 201)
}

async function updateTask(request: Request, env: Env, id: string, subject: string): Promise<Response> {
  const existing = await getTask(env, id, subject)
  if (!existing) return json({ error: 'Task not found' }, 404)

  let task: ReturnType<typeof validateTask>
  try {
    task = validateTask(await request.json() as Record<string, unknown>)
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : 'Invalid task data' }, 400)
  }

  const row: TaskRow = {
    ...existing,
    title: task.title,
    notes: task.notes,
    due_at: task.dueAt,
    priority: task.priority,
    recurrence: task.recurrence,
    reminder_enabled: Number(task.reminderEnabled),
    reminder_lead_minutes: task.reminderLeadMinutes,
    timezone: task.timezone,
  }
  const results = await env.DB.batch([
    env.DB.prepare(
      `update tasks set title=?1,notes=?2,due_at=?3,priority=?4,recurrence=?5,
       reminder_enabled=?6,reminder_lead_minutes=?7,timezone=?8,
       updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
       where id=?9 and account_subject=?10`,
    ).bind(
      task.title,
      task.notes,
      task.dueAt,
      task.priority,
      task.recurrence,
      Number(task.reminderEnabled),
      task.reminderLeadMinutes,
      task.timezone,
      id,
      subject,
    ),
    reminderSyncStatement(env.DB, subject, isReminderTask(row)),
  ])
  if (!results[0].meta.changes) return json({ error: 'Task not found' }, 404)

  const updated = await getTask(env, id, subject)
  if (!updated) throw new Error('Updated task row could not be read')
  return json(updated)
}

async function deleteTask(env: Env, id: string, subject: string): Promise<Response> {
  const existing = await getTask(env, id, subject)
  if (!existing) return json({ error: 'Task not found' }, 404)

  const results = await env.DB.batch([
    env.DB.prepare('delete from task_reminders where task_id=?1 and account_subject=?2')
      .bind(id, subject),
    env.DB.prepare('delete from tasks where id=?1 and account_subject=?2')
      .bind(id, subject),
  ])
  if (!results[1].meta.changes) return json({ error: 'Task not found' }, 404)
  return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}

async function completeTask(request: Request, env: Env, id: string, subject: string): Promise<Response> {
  let body: { completed?: unknown }
  try {
    body = await request.json() as { completed?: unknown }
  } catch {
    return json({ error: 'Invalid request body' }, 400)
  }
  if (body.completed !== undefined && typeof body.completed !== 'boolean') {
    return json({ error: 'Invalid completion value' }, 400)
  }

  const current = await getTask(env, id, subject)
  if (!current) return json({ error: 'Task not found' }, 404)
  const completed = body.completed !== false
  const updated: TaskRow = {
    ...current,
    completed: Number(completed),
    completed_at: completed ? new Date().toISOString() : null,
  }
  const statements = [
    env.DB.prepare(
      `update tasks set completed=?1,completed_at=?2,
       updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
       where id=?3 and account_subject=?4`,
    ).bind(Number(completed), updated.completed_at, id, subject),
    reminderSyncStatement(env.DB, subject, isReminderTask(updated)),
  ]

  let nextId: string | null = null
  if (completed && !current.completed && current.recurrence !== 'none' && current.due_at) {
    const nextDueAt = nextOccurrence(new Date(current.due_at), current.recurrence)
    if (nextDueAt) {
      nextId = crypto.randomUUID()
      const nextTask: ReturnType<typeof validateTask> = {
        title: current.title,
        notes: current.notes,
        dueAt: nextDueAt.toISOString(),
        priority: current.priority,
        recurrence: current.recurrence,
        reminderEnabled: Boolean(current.reminder_enabled),
        reminderLeadMinutes: current.reminder_lead_minutes,
        timezone: current.timezone,
      }
      const nextRow: TaskRow = {
        ...current,
        id: nextId,
        due_at: nextTask.dueAt,
        reminder_enabled: Number(nextTask.reminderEnabled),
        completed: 0,
        completed_at: null,
      }
      statements.push(
        insertTaskStatement(env, nextId, subject, nextTask),
        reminderSyncStatement(env.DB, subject, isReminderTask(nextRow)),
      )
    }
  }

  const results = await env.DB.batch(statements)
  if (!results[0].meta.changes) return json({ error: 'Task not found' }, 404)
  const saved = await getTask(env, id, subject)
  if (!saved) throw new Error('Updated task row could not be read')
  return json(saved)
}

async function routeApi(request: Request, env: Env): Promise<Response> {
  const { pathname } = new URL(request.url)
  const parts = pathname.split('/').filter(Boolean)

  if (pathname === '/api/health' && request.method === 'GET') return json({ status: 'ok' })
  if (pathname === '/api/auth/me' && request.method === 'GET') {
    return initializeBrowserSession(request, env)
  }

  if (parts[0] !== 'api' || parts[1] !== 'tasks') return json({ error: 'Not found' }, 404)
  const subject = await authenticatedSubject(request, env)
  if (!subject) return json({ error: 'Browser session expired. Reload the app to create a new session.' }, 401)
  if (!allowedOrigin(request)) return json({ error: 'Origin not allowed' }, 403)

  if (parts.length === 2 && request.method === 'GET') {
    const result = await env.DB.prepare(
      `select * from tasks where account_subject=?1
       order by completed asc,case when due_at is null then 1 else 0 end asc,
                due_at asc,created_at desc`,
    ).bind(subject).all<TaskRow>()
    return json(result.results)
  }
  if (parts.length === 2 && request.method === 'POST') return createTask(request, env, subject)

  let id: string
  try {
    id = decodeURIComponent(parts[2] ?? '')
  } catch {
    return json({ error: 'Invalid task id' }, 400)
  }
  if (!id) return json({ error: 'Not found' }, 404)

  if (parts.length === 4 && parts[3] === 'complete'
      && (request.method === 'POST' || request.method === 'PATCH')) {
    return completeTask(request, env, id, subject)
  }
  if (parts.length === 3 && request.method === 'PATCH') return updateTask(request, env, id, subject)
  if (parts.length === 3 && request.method === 'DELETE') return deleteTask(env, id, subject)
  return json({ error: 'Method not allowed' }, 405)
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)
    if (url.pathname.startsWith('/api/')) {
      try {
        return await routeApi(request, env)
      } catch (error) {
        console.error('API request failed', error)
        return json({ error: 'The request could not be completed' }, 500)
      }
    }
    return env.ASSETS.fetch(request)
  },

  scheduled(_controller: ScheduledController, env: Env, context: ExecutionContext): void {
    context.waitUntil(processDueReminders(env))
  },
}
