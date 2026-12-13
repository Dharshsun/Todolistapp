import type { Priority, Recurrence } from './types.js'
export function validateTask(input: Record<string, unknown>) {
  if (typeof input.title !== 'string' || !input.title.trim()) throw new Error('Title is required')
  if (input.title.length > 200) throw new Error('Title is too long')
  if (typeof input.notes !== 'string' && input.notes != null) throw new Error('Invalid notes')
  if (typeof input.notes === 'string' && input.notes.length > 5000) throw new Error('Notes are too long')
  const priority = input.priority ?? 'medium'
  const recurrence = input.recurrence ?? 'none'
  if (!['low','medium','high'].includes(String(priority))) throw new Error('Invalid priority')
  if (!['none','daily','weekly','monthly'].includes(String(recurrence))) throw new Error('Invalid recurrence')
  const lead = Number(input.reminderLeadMinutes ?? 0)
  if (!Number.isInteger(lead) || lead < 0 || lead > 43200) throw new Error('Invalid reminder lead time')
  const dueAt = typeof input.dueAt === 'string' && input.dueAt ? input.dueAt : null
  if (dueAt && Number.isNaN(Date.parse(dueAt))) throw new Error('Invalid due date')
  const reminderEnabled = input.reminderEnabled === true
  if (input.reminderEnabled !== undefined && typeof input.reminderEnabled !== 'boolean') throw new Error('Invalid reminder setting')
  if (reminderEnabled && !dueAt) throw new Error('A due date is required for reminders')
  return { title: input.title.trim(), notes: typeof input.notes === 'string' ? input.notes : '',
    dueAt, reminderEnabled,
    priority: priority as Priority, recurrence: recurrence as Recurrence, reminderLeadMinutes: lead,
    timezone: typeof input.timezone === 'string' ? input.timezone : 'UTC' }
}
