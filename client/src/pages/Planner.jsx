import { useState, useMemo, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  CheckCircle2,
  Circle,
  Plus,
  Trash2,
  Clock,
  Play,
  Calendar,
  X,
  Check,
  Filter,
  ListChecks,
} from 'lucide-react'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import { useStudy } from '../context/StudyContext'
import { getLocalDateKey } from '../utils/studyStats'

const SUBJECT_PALETTE = [
  { name: 'Cobalt', hex: '#2563eb' },
  { name: 'Cyan', hex: '#0891b2' },
  { name: 'Violet', hex: '#7c3aed' },
  { name: 'Emerald', hex: '#059669' },
  { name: 'Amber', hex: '#d97706' },
  { name: 'Rose', hex: '#e11d48' },
  { name: 'Indigo', hex: '#4f46e5' },
  { name: 'Slate', hex: '#475569' },
]

function formatDueBadge(dueDate, done) {
  if (!dueDate) return null
  const todayKey = getLocalDateKey(new Date())
  const tomorrow = new Date()
  tomorrow.setDate(tomorrow.getDate() + 1)
  const tomorrowKey = getLocalDateKey(tomorrow)

  // ISO YYYY-MM-DD date string
  if (/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) {
    if (dueDate === todayKey) {
      return { label: 'Due Today', tone: done ? 'slate' : 'blue' }
    }
    if (dueDate === tomorrowKey) {
      return { label: 'Tomorrow', tone: 'slate' }
    }
    const [y, m, d] = dueDate.split('-').map(Number)
    const parsed = new Date(y, m - 1, d)
    const formatted = parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    if (!done && dueDate < todayKey) {
      return { label: `Overdue · ${formatted}`, tone: 'rose' }
    }
    return { label: formatted, tone: 'slate' }
  }

  return { label: dueDate, tone: 'slate' }
}

function getDateInputValue(offsetDays = 0) {
  const d = new Date()
  d.setDate(d.getDate() + offsetDays)
  return getLocalDateKey(d) || ''
}

export default function Planner() {
  const navigate = useNavigate()
  const {
    tasks,
    subjects,
    settings,
    addTask,
    toggleTask,
    deleteTask,
    addSubject,
    setActiveFocusTarget,
    setTimerTarget,
    addToast,
  } = useStudy()

  const [statusFilter, setStatusFilter] = useState('all') // 'all' | 'active' | 'done'
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [showAddForm, setShowAddForm] = useState(false)

  // Add Task form state
  const [title, setTitle] = useState('')
  const [subjectId, setSubjectId] = useState(() => subjects[0]?.id || 'subj_general')
  const [priority, setPriority] = useState('medium')
  const [pomodoros, setPomodoros] = useState(2)
  const [dueDate, setDueDate] = useState('')
  const [submitting, setSubmitting] = useState(false)

  // Quick inline new subject state
  const [showInlineSubject, setShowInlineSubject] = useState(false)
  const [newSubjName, setNewSubjName] = useState('')
  const [newSubjColor, setNewSubjColor] = useState(SUBJECT_PALETTE[0].hex)
  const [creatingSubj, setCreatingSubj] = useState(false)

  // Keep selected subjectId valid
  useEffect(() => {
    if (subjects.length > 0 && !subjects.some((s) => s.id === subjectId)) {
      setSubjectId(subjects[0].id)
    }
  }, [subjects, subjectId])

  const resolveSubject = useCallback(
    (id, fallbackName) => {
      return (
        subjects.find(
          (s) =>
            s.id === id ||
            s._id === id ||
            s.clientSubjectId === id ||
            (fallbackName && s.name.toLowerCase() === fallbackName.toLowerCase())
        ) || null
      )
    },
    [subjects]
  )

  const completedCount = useMemo(() => tasks.filter((t) => t.done).length, [tasks])
  const activeCount = tasks.length - completedCount
  const completionPct =
    tasks.length > 0 ? Math.round((completedCount / tasks.length) * 100) : 0

  const blockStats = useMemo(() => {
    let planned = 0
    let done = 0
    for (const t of tasks) {
      planned += Math.max(1, Number(t.pomodoros) || 1)
      done += Math.max(0, Number(t.completedPomodoros) || 0)
    }
    return { planned, done }
  }, [tasks])

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (statusFilter === 'active' && t.done) return false
      if (statusFilter === 'done' && !t.done) return false
      if (subjectFilter !== 'all') {
        const matched = resolveSubject(t.subjectId, t.subjectName)
        const taskSubjKey = matched ? matched.id : t.subjectId
        if (String(taskSubjKey) !== String(subjectFilter)) return false
      }
      return true
    })
  }, [tasks, statusFilter, subjectFilter, resolveSubject])

  const handleAddSubjectInline = async (e) => {
    e.preventDefault()
    const clean = newSubjName.trim()
    if (!clean) return
    setCreatingSubj(true)
    try {
      const created = await addSubject({ name: clean, color: newSubjColor })
      if (created?.id) {
        setSubjectId(created.id)
      }
      setNewSubjName('')
      setShowInlineSubject(false)
      addToast({
        title: 'Subject created',
        description: `${clean} added to your subjects.`,
        variant: 'success',
        duration: 2800,
      })
    } catch {
      // Error toast handled in StudyContext
    } finally {
      setCreatingSubj(false)
    }
  }

  const handleCreateTask = async (e) => {
    e.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle || submitting) return
    setSubmitting(true)
    try {
      const subj = resolveSubject(subjectId) || subjects[0]
      await addTask({
        title: cleanTitle,
        subjectId: subj?.id || subjectId,
        subjectName: subj?.name || 'General',
        priority,
        pomodoros: Math.max(1, Math.min(20, Math.round(Number(pomodoros) || 2))),
        dueDate: dueDate.trim(),
      })
      setTitle('')
      setPriority('medium')
      setPomodoros(2)
      setDueDate('')
      setShowAddForm(false)
      addToast({
        title: 'Task added',
        description: `"${cleanTitle}" added to your planner.`,
        variant: 'success',
        duration: 2800,
      })
    } catch {
      // Handled by StudyContext
    } finally {
      setSubmitting(false)
    }
  }

  const handleLaunchFocus = (task) => {
    const target = {
      subjectId: task.subjectId,
      taskId: task.id,
      taskTitle: task.title,
    }
    setActiveFocusTarget(target)
    setTimerTarget(target)
    navigate('/focus')
  }

  const handleDeleteTask = async (task) => {
    try {
      await deleteTask(task.id)
      addToast({
        title: 'Task deleted',
        description: `"${task.title}" was removed.`,
        variant: 'info',
        duration: 2500,
      })
    } catch {
      // Handled by StudyContext
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="COURSEWORK & SCHEDULE"
        title="Study Planner"
        subtitle="Organize tasks by subject, estimate focus blocks, and launch directly into the timer."
      >
        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="btn-primary text-xs py-2 px-3.5"
          aria-expanded={showAddForm}
        >
          {showAddForm ? (
            <>
              <X className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Add Task</span>
            </>
          )}
        </button>
      </PageHeader>

      {/* Progress Overview Bar */}
      <section className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-card">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-primary-50 border border-primary-100 flex items-center justify-center flex-shrink-0">
              <ListChecks className="w-4 h-4 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">Planner Completion</p>
              <p className="text-xs text-slate-500">
                {tasks.length === 0
                  ? 'Add your first study task to track completion progress'
                  : `${completedCount} of ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'} done`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 font-mono text-xs tabular-nums">
            <div className="text-left sm:text-right">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Focus Blocks</p>
              <p className="font-semibold text-slate-900">
                {blockStats.done} / {blockStats.planned}
              </p>
            </div>
            <div className="w-px h-7 bg-slate-200/80" aria-hidden="true" />
            <div className="text-left sm:text-right">
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Progress</p>
              <p className="font-semibold text-primary-600">{completionPct}%</p>
            </div>
          </div>
        </div>

        <div
          className="h-2 bg-slate-100 rounded-full overflow-hidden"
          role="progressbar"
          aria-valuenow={completionPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Planner task completion"
        >
          <div
            className="h-full bg-primary-600 rounded-full transition-all duration-500"
            style={{ width: `${completionPct}%` }}
          />
        </div>
      </section>

      {/* Add Task Collapsible Form */}
      {showAddForm && (
        <SectionCard
          title="New Study Task"
          subtitle="Link a task to one of your subjects and launch it directly into Focus Hub"
          className="border-primary-200"
        >
          <form onSubmit={handleCreateTask} className="space-y-4">
            <div>
              <label htmlFor="planner-task-title" className="form-label">
                Task title
              </label>
              <input
                id="planner-task-title"
                type="text"
                required
                maxLength={140}
                autoFocus
                placeholder="e.g. Complete Linear Algebra problem set 4"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="form-input"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              {/* Subject Select + Inline New Subject */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="planner-task-subject" className="form-label mb-0">
                    Subject
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowInlineSubject((v) => !v)}
                    className="text-[11px] font-semibold text-primary-600 hover:text-primary-700"
                  >
                    {showInlineSubject ? 'Cancel' : '+ New'}
                  </button>
                </div>
                <select
                  id="planner-task-subject"
                  value={subjectId}
                  onChange={(e) => setSubjectId(e.target.value)}
                  className="form-input text-xs py-2.5"
                >
                  {subjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Priority */}
              <div>
                <label htmlFor="planner-task-priority" className="form-label">
                  Priority
                </label>
                <select
                  id="planner-task-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                  className="form-input text-xs py-2.5"
                >
                  <option value="high">High Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="low">Low Priority</option>
                </select>
              </div>

              {/* Estimated Pomodoros */}
              <div>
                <label htmlFor="planner-task-pomodoros" className="form-label">
                  Est. Blocks ({settings.pomodoroMinutes}m ea.)
                </label>
                <input
                  id="planner-task-pomodoros"
                  type="number"
                  min="1"
                  max="20"
                  value={pomodoros}
                  onChange={(e) => setPomodoros(e.target.value)}
                  className="form-input text-xs py-2.5 font-mono tabular-nums"
                />
              </div>

              {/* Due Date */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="planner-task-due" className="form-label mb-0">
                    Due Date <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <div className="flex items-center gap-1.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setDueDate(getDateInputValue(0))}
                      className="text-primary-600 hover:underline font-medium"
                    >
                      Today
                    </button>
                    <span className="text-slate-300">·</span>
                    <button
                      type="button"
                      onClick={() => setDueDate(getDateInputValue(1))}
                      className="text-primary-600 hover:underline font-medium"
                    >
                      Tomorrow
                    </button>
                  </div>
                </div>
                <input
                  id="planner-task-due"
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="form-input text-xs py-2 font-mono tabular-nums"
                />
              </div>
            </div>

            {/* Inline Quick Add Subject */}
            {showInlineSubject && (
              <div className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/90 space-y-3">
                <p className="text-xs font-semibold text-slate-800">Create new subject</p>
                <div className="flex flex-col sm:flex-row gap-3 sm:items-center">
                  <label htmlFor="planner-new-subject-input" className="sr-only">
                    New subject name
                  </label>
                  <input
                    id="planner-new-subject-input"
                    type="text"
                    maxLength={40}
                    placeholder="Subject name (e.g. Biology)"
                    value={newSubjName}
                    onChange={(e) => setNewSubjName(e.target.value)}
                    className="form-input py-2 text-xs flex-1"
                  />
                  <div className="flex items-center gap-1.5">
                    {SUBJECT_PALETTE.map((swatch) => {
                      const active = newSubjColor === swatch.hex
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => setNewSubjColor(swatch.hex)}
                          aria-label={swatch.name}
                          aria-pressed={active}
                          className={`w-6 h-6 rounded-full flex items-center justify-center ${
                            active ? 'ring-2 ring-offset-2 ring-slate-900' : ''
                          }`}
                          style={{ backgroundColor: swatch.hex }}
                        >
                          {active && (
                            <Check className="w-3 h-3 text-white" strokeWidth={2.5} aria-hidden="true" />
                          )}
                        </button>
                      )
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={handleAddSubjectInline}
                    disabled={creatingSubj || !newSubjName.trim()}
                    className="btn-secondary py-2 px-3 text-xs whitespace-nowrap"
                  >
                    {creatingSubj ? 'Adding...' : 'Add Subject'}
                  </button>
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                className="btn-ghost text-xs py-2 px-3"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !title.trim()}
                className="btn-primary text-xs py-2 px-4"
              >
                {submitting ? 'Saving...' : 'Save Task'}
              </button>
            </div>
          </form>
        </SectionCard>
      )}

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Task status filter"
          className="inline-flex items-center gap-1 bg-white border border-slate-200/90 rounded-xl p-1 shadow-hairline self-start"
        >
          {[
            { id: 'all', label: `All (${tasks.length})` },
            { id: 'active', label: `Active (${activeCount})` },
            { id: 'done', label: `Done (${completedCount})` },
          ].map((tab) => {
            const active = statusFilter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-primary-600 text-white shadow-hairline'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
          <label htmlFor="planner-subject-filter" className="sr-only">
            Filter tasks by subject
          </label>
          <select
            id="planner-subject-filter"
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-2 bg-white border border-slate-200/90 rounded-xl text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-600/20 focus:border-primary-600"
          >
            <option value="all">All Subjects</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Task List */}
      <div className="space-y-3">
        {filteredTasks.length === 0 ? (
          <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center shadow-card">
            <Calendar
              className="w-8 h-8 text-slate-300 mx-auto mb-2.5"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <p className="font-display text-base font-semibold text-slate-800">
              {tasks.length === 0 ? 'Your study planner is clear' : 'No tasks match this filter'}
            </p>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {tasks.length === 0
                ? 'Add assignments, readings, or problem sets and launch them straight into your Focus timer.'
                : 'Switch status tabs or clear the subject filter to see your other tasks.'}
            </p>
            {tasks.length === 0 ? (
              <button
                type="button"
                onClick={() => setShowAddForm(true)}
                className="btn-primary text-xs py-2 px-4 mt-4"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Add Your First Task</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all')
                  setSubjectFilter('all')
                }}
                className="btn-secondary text-xs py-2 px-4 mt-4"
              >
                Reset Filters
              </button>
            )}
          </div>
        ) : (
          filteredTasks.map((task) => {
            const subj = resolveSubject(task.subjectId, task.subjectName)
            const due = formatDueBadge(task.dueDate, task.done)
            const priorityClass =
              task.priority === 'high'
                ? 'badge-rose'
                : task.priority === 'medium'
                  ? 'badge-amber'
                  : 'badge-slate'

            return (
              <article
                key={task.id}
                className={`bg-white border rounded-2xl p-4 shadow-card transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                  task.done
                    ? 'border-slate-200/70 bg-slate-50/60'
                    : 'border-slate-200/80 hover:border-slate-300/90'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    aria-label={
                      task.done
                        ? `Mark "${task.title}" as active`
                        : `Mark "${task.title}" as done`
                    }
                    aria-pressed={task.done}
                    className="mt-0.5 flex-shrink-0 text-slate-400 hover:text-primary-600 transition-colors"
                  >
                    {task.done ? (
                      <CheckCircle2
                        className="w-5 h-5 text-emerald-600"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    ) : (
                      <Circle className="w-5 h-5 text-slate-300" strokeWidth={2} aria-hidden="true" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm font-semibold leading-snug break-words ${
                        task.done ? 'line-through text-slate-400' : 'text-slate-900'
                      }`}
                    >
                      {task.title}
                    </p>

                    <div className="flex flex-wrap items-center gap-2 mt-2">
                      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200/80 text-[11px] font-medium text-slate-700">
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: subj?.color || '#475569' }}
                          aria-hidden="true"
                        />
                        <span>{subj?.name || task.subjectName}</span>
                      </span>

                      <span className={`${priorityClass} text-[10px] font-mono uppercase py-0.5`}>
                        {task.priority}
                      </span>

                      {due && (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-mono tabular-nums px-2 py-0.5 rounded-md border ${
                            due.tone === 'rose'
                              ? 'bg-rose-50 text-rose-700 border-rose-200/70'
                              : due.tone === 'blue'
                                ? 'bg-primary-50 text-primary-700 border-primary-200/70'
                                : 'bg-slate-50 text-slate-500 border-slate-200/70'
                          }`}
                        >
                          <Calendar className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                          <span>{due.label}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right side: Pomodoro progress + Focus CTA + Delete */}
                <div className="flex items-center justify-between sm:justify-end gap-3 pt-3 sm:pt-0 border-t sm:border-t-0 border-slate-100 flex-shrink-0">
                  <div className="inline-flex items-center gap-1.5 text-xs font-mono tabular-nums text-slate-600 bg-slate-50 border border-slate-200/70 px-2.5 py-1 rounded-lg">
                    <Clock className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {task.completedPomodoros}/{task.pomodoros}
                    </span>
                  </div>

                  {!task.done && (
                    <button
                      type="button"
                      onClick={() => handleLaunchFocus(task)}
                      className="btn-secondary text-xs py-1.5 px-3 rounded-lg"
                    >
                      <Play className="w-3.5 h-3.5 text-primary-600" strokeWidth={2} aria-hidden="true" />
                      <span>Focus</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task)}
                    aria-label={`Delete task "${task.title}"`}
                    title="Delete task"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </article>
            )
          })
        )}
      </div>
    </div>
  )
}
