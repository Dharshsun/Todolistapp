import test from 'node:test'
import assert from 'node:assert/strict'
import { validateTask } from './validation.js'
import { nextOccurrence } from './recurrence.js'

test('validates a task and rejects invalid priority', () => {
  const value = validateTask({ title: ' Test ', notes: '', priority: 'high', recurrence: 'daily', reminderLeadMinutes: 30 })
  assert.equal(value.title, 'Test')
  assert.throws(() => validateTask({ title: 'x', priority: 'urgent' }))
})

test('calculates daily recurrence', () => {
  const next = nextOccurrence(new Date('2026-11-24T10:00:00Z'), 'daily')
  assert.equal(next?.toISOString(), '2026-11-25T10:00:00.000Z')
})

test('handles month-end recurrence', () => {
  const next = nextOccurrence(new Date('2026-01-31T10:00:00Z'), 'monthly')
  assert.equal(next?.toISOString(), '2026-02-28T10:00:00.000Z')
})

test('allows an at-due reminder and requires a due date when reminders are enabled', () => {
  const task = validateTask({
    title: 'Call home',
    dueAt: '2026-11-25T10:00:00.000Z',
    reminderEnabled: true,
    reminderLeadMinutes: 0,
  })
  assert.equal(task.reminderEnabled, true)
  assert.equal(task.reminderLeadMinutes, 0)
  assert.throws(() => validateTask({ title: 'Call home', reminderEnabled: true }))
})
