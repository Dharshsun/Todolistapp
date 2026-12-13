export type Priority = 'low' | 'medium' | 'high'
export type Recurrence = 'none' | 'daily' | 'weekly' | 'monthly'

export interface Env {
  DB: D1Database
  ASSETS: Fetcher
  APP_PASSWORD?: string
  SESSION_SECRET?: string
  RESEND_API_KEY?: string
  REMINDER_FROM?: string
  REMINDER_RECIPIENT?: string
}

export interface TaskRow {
  id: string
  account_subject: string
  title: string
  notes: string
  due_at: string | null
  priority: Priority
  recurrence: Recurrence
  reminder_enabled: number | boolean
  reminder_lead_minutes: number
  timezone: string
  completed: number | boolean
  completed_at: string | null
  created_at: string
  updated_at: string
}
