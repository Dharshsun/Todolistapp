export type Priority = 'low' | 'medium' | 'high'
export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly'

export interface Task {
  id: string
  title: string
  notes: string
  dueAt: string
  priority: Priority
  recurrence: Recurrence
  reminderAt: string
  reminderLeadMinutes: number
  completed: boolean
  completedAt?: string
}

export interface TaskDraft {
  title: string
  notes: string
  dueAt: string
  priority: Priority
  recurrence: Recurrence
  reminderEnabled: boolean
  reminderLeadMinutes: number
  timezone: string
}
