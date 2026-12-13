import type { Task, TaskDraft } from '../types'

const env = (import.meta as ImportMeta & { env: Record<string, string | undefined> }).env
const baseUrl = env.VITE_API_BASE_URL ?? '/api'

function headers(): Record<string, string> {
  return { 'Content-Type': 'application/json' }
}

function mapTask(row: Record<string, unknown>): Task {
  const dueAt = row.due_at ? new Date(String(row.due_at)).toISOString() : ''
  const reminderLeadMinutes = Number(row.reminder_lead_minutes ?? 0)
  const reminderAt = row.reminder_enabled && dueAt
    ? new Date(new Date(dueAt).getTime() - reminderLeadMinutes * 60_000).toISOString()
    : ''
  return {
    id: String(row.id),
    title: String(row.title),
    notes: String(row.notes ?? ''),
    dueAt,
    priority: row.priority as Task['priority'],
    recurrence: row.recurrence as Task['recurrence'],
    reminderAt,
    reminderLeadMinutes,
    completed: Boolean(row.completed),
    completedAt: row.completed_at ? String(row.completed_at) : undefined,
  }
}

function taskPayload(draft: TaskDraft) {
  return {
    title: draft.title,
    notes: draft.notes,
    dueAt: draft.dueAt ? new Date(draft.dueAt).toISOString() : null,
    priority: draft.priority,
    recurrence: draft.recurrence,
    reminderEnabled: draft.reminderEnabled,
    reminderLeadMinutes: draft.reminderEnabled ? draft.reminderLeadMinutes : 0,
    timezone: draft.timezone,
  }
}

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    credentials: 'include',
    headers: { ...headers(), ...(init.headers as Record<string, string> ?? {}) },
  })
  if (!response.ok) {
    let message = 'API request failed'
    try {
      const body = await response.json() as { error?: string }
      if (body.error) message = body.error
    } catch { /* use generic error */ }
    throw new Error(message)
  }
  return response
}

export const liveClient = {
  async session(): Promise<boolean> {
    const response = await request('/auth/me')
    return (await response.json() as { authenticated: boolean }).authenticated
  },
  async login(password: string): Promise<void> {
    await request('/auth/login', { method: 'POST', body: JSON.stringify({ password }) })
  },
  async logout(): Promise<void> {
    await request('/auth/logout', { method: 'POST', body: '{}' })
  },
  async list(): Promise<Task[]> {
    const response = await request('/tasks')
    return (await response.json() as Record<string, unknown>[]).map(mapTask)
  },
  async create(draft: TaskDraft): Promise<Task> {
    const response = await request('/tasks', { method: 'POST', body: JSON.stringify(taskPayload(draft)) })
    return mapTask(await response.json() as Record<string, unknown>)
  },
  async update(id: string, draft: TaskDraft): Promise<Task> {
    const response = await request(`/tasks/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(taskPayload(draft)) })
    return mapTask(await response.json() as Record<string, unknown>)
  },
  async complete(id: string, completed = true): Promise<Task> {
    const response = await request(`/tasks/${encodeURIComponent(id)}/complete`, {
      method: 'POST', body: JSON.stringify({ completed }),
    })
    return mapTask(await response.json() as Record<string, unknown>)
  },
  async remove(id: string): Promise<void> {
    await request(`/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
}
