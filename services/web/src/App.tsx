import { useEffect, useState } from 'react'
import {
  FluentProvider, webLightTheme, Button, Text, Card, Checkbox, Dialog, DialogSurface,
  DialogTitle, DialogBody, DialogActions, DialogContent, Dropdown, Option, Input,
  Textarea, Field, Toolbar, ToolbarButton, Badge, Persona,
} from '@fluentui/react-components'
import { Add24Regular, CheckmarkCircle24Regular, Delete24Regular, Edit24Regular,
  ArrowClockwise24Regular, Calendar24Regular, SignOut24Regular } from '@fluentui/react-icons'
import { liveClient } from './api/client'
import type { Task, TaskDraft, Priority, Recurrence } from './types'
import './App.css'

const emptyDraft: TaskDraft = {
  title: '', notes: '', dueAt: '', priority: 'medium', recurrence: 'none',
  reminderEnabled: false, reminderLeadMinutes: 30, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
}

function toLocalDateTimeValue(date: Date): string {
  const localDate = new Date(date.getTime() - date.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 16)
}

function App() {
  const [signedIn, setSignedIn] = useState(false)
  const [password, setPassword] = useState('')
  const [tasks, setTasks] = useState<Task[]>([])
  const [error, setError] = useState('')
  const [view, setView] = useState<'active' | 'completed'>('active')
  const [editorOpen, setEditorOpen] = useState(false)
  const [draft, setDraft] = useState<TaskDraft>(emptyDraft)
  const [editingId, setEditingId] = useState<string>()

  useEffect(() => {
    void liveClient.session()
      .then(setSignedIn)
      .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to check sign-in status'))
  }, [])

  useEffect(() => {
    if (signedIn) {
      void liveClient.list()
        .then((items) => {
          setTasks(items)
          setError('')
        })
        .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Unable to load tasks'))
    }
  }, [signedIn])

  async function saveTask() {
    if (!draft.title.trim()) return
    try {
      if (editingId) {
        const updated = await liveClient.update(editingId, draft)
        setTasks((items) => items.map((item) => item.id === editingId ? updated : item))
      }
      else {
        const created = await liveClient.create(draft)
        setTasks((items) => [...items, created])
      }
      setError('')
      setEditorOpen(false)
      setDraft(emptyDraft)
      setEditingId(undefined)
    }
    catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save task')
    }
  }

  function openEditor(task?: Task) {
    setEditingId(task?.id)
    setDraft(task ? { title: task.title, notes: task.notes, dueAt: task.dueAt, priority: task.priority, recurrence: task.recurrence,
      reminderEnabled: Boolean(task.reminderAt), reminderLeadMinutes: task.reminderLeadMinutes,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    } : emptyDraft)
    if (task) {
      const dueDate = task.dueAt ? new Date(task.dueAt) : null
      setDraft((current) => ({ ...current, dueAt: dueDate ? toLocalDateTimeValue(dueDate) : '' }))
    }
    setEditorOpen(true)
  }

  async function toggleComplete(task: Task) {
    try {
      await liveClient.complete(task.id, !task.completed)
      setTasks(await liveClient.list())
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to update task')
    }
  }

  async function removeTask(id: string) {
    try {
      await liveClient.remove(id)
      setTasks((items) => items.filter((item) => item.id !== id))
      setError('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to delete task')
    }
  }

  async function signIn() {
    try {
      await liveClient.login(password)
      setPassword('')
      setError('')
      setSignedIn(true)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign in')
    }
  }

  async function signOut() {
    try {
      await liveClient.logout()
      setTasks([])
      setError('')
      setSignedIn(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to sign out')
    }
  }

  if (!signedIn) {
    return <FluentProvider theme={webLightTheme}>
      <main className="sign-in">
        <Card className="sign-in-card">
          <div className="brand-mark">T</div>
          <Text as="h1" size={600} weight="semibold">Personal Todo</Text>
          <Text as="p" block>One calm place for the things that matter.</Text>
          <form onSubmit={(event) => { event.preventDefault(); void signIn() }}>
            <Field label="Password" required>
              <Input type="password" autoComplete="current-password" value={password}
                onChange={(_, data) => setPassword(data.value)} />
            </Field>
            <Button appearance="primary" size="large" type="submit" disabled={!password}>Sign in</Button>
          </form>
          {error && <Text role="alert" block>{error}</Text>}
          <Text size={200} as="p" block>Private single-account sign-in</Text>
        </Card>
      </main>
    </FluentProvider>
  }

  const visibleTasks = tasks.filter((task) => view === 'active' ? !task.completed : task.completed)

  return <FluentProvider theme={webLightTheme}>
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark">T</div><Text weight="semibold">Todo</Text></div>
        <Toolbar vertical aria-label="Task views">
          <ToolbarButton aria-label="Active tasks" appearance={view === 'active' ? 'subtle' : 'transparent'} onClick={() => setView('active')}>
            <CheckmarkCircle24Regular /> Active <Badge appearance="filled">{tasks.filter((t) => !t.completed).length}</Badge>
          </ToolbarButton>
          <ToolbarButton aria-label="Completed tasks" appearance={view === 'completed' ? 'subtle' : 'transparent'} onClick={() => setView('completed')}>
            <ArrowClockwise24Regular /> Completed
          </ToolbarButton>
        </Toolbar>
        <div className="account"><Persona name="Personal account" secondaryText="Signed in" />
          <Button appearance="subtle" icon={<SignOut24Regular />} aria-label="Sign out" onClick={() => void signOut()} />
        </div>
      </aside>
      <main className="content">
        <header className="content-header"><div><Text size={600} weight="semibold">{view === 'active' ? 'My tasks' : 'Completed'}</Text><Text block size={200}>Personal workspace</Text></div>
          <Button appearance="primary" icon={<Add24Regular />} onClick={() => openEditor()}>New task</Button>
        </header>
        {error && <Text role="alert" block>{error}</Text>}
        <section className="task-list" aria-live="polite">
          {visibleTasks.length === 0 && <Card className="empty-state"><Text weight="semibold">Nothing here</Text><Text block>{view === 'active' ? 'Create a task to get started.' : 'Completed tasks will appear here.'}</Text></Card>}
          {visibleTasks.map((task) => <Card className="task-card" key={task.id}>
            <Checkbox aria-label={`Complete ${task.title}`} checked={task.completed} onChange={() => toggleComplete(task)} />
            <div className="task-main">
              <Text weight="semibold" className={task.completed ? 'completed-title' : ''}>{task.title}</Text>
              {task.notes && <Text block size={200}>{task.notes}</Text>}
              <div className="task-meta">
                {task.dueAt && <span><Calendar24Regular /> {new Date(task.dueAt).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</span>}
                <Badge color={task.priority === 'high' ? 'danger' : task.priority === 'medium' ? 'warning' : 'informative'}>{task.priority}</Badge>
                {task.recurrence !== 'none' && <Badge appearance="tint">{task.recurrence}</Badge>}
                {task.reminderAt && <Badge appearance="outline">{task.reminderLeadMinutes === 0 ? 'At due time' : `${task.reminderLeadMinutes}m reminder`}</Badge>}
              </div>
            </div>
            <div className="task-actions">
              {!task.completed && <Button appearance="subtle" icon={<Edit24Regular />} aria-label={`Edit ${task.title}`} onClick={() => openEditor(task)} />}
              <Button appearance="subtle" icon={<Delete24Regular />} aria-label={`Delete ${task.title}`} onClick={() => removeTask(task.id)} />
            </div>
          </Card>)}
        </section>
      </main>
    </div>
    <Dialog open={editorOpen} onOpenChange={(_, data) => setEditorOpen(data.open)}>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>{editingId ? 'Edit task' : 'New task'}</DialogTitle>
          <DialogContent className="task-form">
            <Field label="Title" required><Input value={draft.title} onChange={(_, data) => setDraft({ ...draft, title: data.value })} /></Field>
            <Field label="Notes"><Textarea value={draft.notes} onChange={(_, data) => setDraft({ ...draft, notes: data.value })} /></Field>
            <div className="form-grid">
              <Field label="Due date"><Input type="datetime-local" value={draft.dueAt} onChange={(_, data) => setDraft({ ...draft, dueAt: data.value })} /></Field>
              <Field label="Priority"><Dropdown value={draft.priority} onOptionSelect={(_, data) => setDraft({ ...draft, priority: data.optionValue as Priority })}>
                <Option value="low">Low</Option><Option value="medium">Medium</Option><Option value="high">High</Option>
              </Dropdown></Field>
              <Field label="Recurrence"><Dropdown value={draft.recurrence} onOptionSelect={(_, data) => setDraft({ ...draft, recurrence: data.optionValue as Recurrence })}>
                <Option value="none">None</Option><Option value="daily">Daily</Option><Option value="weekly">Weekly</Option><Option value="monthly">Monthly</Option>
              </Dropdown></Field>
              <Field label="Reminder"><Dropdown value={!draft.reminderEnabled ? 'No reminder' : draft.reminderLeadMinutes === 0 ? 'At due time' : `${draft.reminderLeadMinutes} minutes before`} onOptionSelect={(_, data) => setDraft({ ...draft, reminderEnabled: data.optionValue !== 'none', reminderLeadMinutes: data.optionValue === 'at_due' ? 0 : Number(data.optionValue) })}>
                <Option value="none">No reminder</Option><Option value="at_due">At due time</Option><Option value="15">15 minutes before</Option><Option value="30">30 minutes before</Option><Option value="60">1 hour before</Option><Option value="1440">1 day before</Option>
              </Dropdown></Field>
            </div>
          </DialogContent>
          <DialogActions><Button appearance="secondary" onClick={() => setEditorOpen(false)}>Cancel</Button><Button appearance="primary" disabled={!draft.title.trim()} onClick={saveTask}>Save task</Button></DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  </FluentProvider>
}

export default App
