import { useState, useEffect, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  Volume2,
  VolumeX,
  Bell,
  Plus,
  Flag,
  Check,
  CheckCircle2,
  X,
  Clock,
  Timer,
  Gauge,
  BookOpen,
  Link2,
  Unlink,
  ArrowRight,
  Save,
} from 'lucide-react'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import { useStudy } from '../context/StudyContext'
import { formatSeconds } from '../hooks/useTimer'
import { playChime } from '../utils/audioChime'
import {
  filterSessionsByRange,
  computeTotals,
  formatDuration,
} from '../utils/studyStats'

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

const CUSTOM_PRESETS = [5, 10, 15, 25, 30, 45, 60]

const KIND_TABS = [
  { id: 'pomodoro', label: 'Pomodoro', icon: Timer },
  { id: 'countdown', label: 'Custom Timer', icon: Clock },
  { id: 'stopwatch', label: 'Study Stopwatch', icon: Gauge },
]

// 60 subtle horological dial ticks around the SVG perimeter
const DIAL_TICKS = Array.from({ length: 60 }, (_, idx) => {
  const angle = (idx / 60) * 360
  const isMajor = idx % 5 === 0
  return { idx, angle, isMajor }
})

export default function Focus() {
  const {
    mode,
    subjects,
    sessions,
    tasks,
    settings,
    activeFocusTarget,
    timer,
    startTimer,
    pauseTimer,
    resetTimer,
    switchTimerKind,
    switchPomodoroPhase,
    setCountdownMinutes,
    setTimerSubject,
    setTimerTarget,
    lapStopwatch,
    finishAndLogSession,
    skipPhase,
    addSubject,
    updateSettings,
    setActiveFocusTarget,
    addToast,
  } = useStudy()

  const [customMinutesInput, setCustomMinutesInput] = useState(() =>
    String(Math.max(1, Math.round((timer.kind === 'countdown' ? timer.totalSeconds : 30 * 60) / 60)))
  )
  const [showNewSubjectForm, setShowNewSubjectForm] = useState(false)
  const [newSubjectName, setNewSubjectName] = useState('')
  const [newSubjectColor, setNewSubjectColor] = useState(SUBJECT_PALETTE[0].hex)
  const [creatingSubject, setCreatingSubject] = useState(false)
  const [loggingSession, setLoggingSession] = useState(false)

  const newSubjectInputRef = useRef(null)

  // Keep custom minutes field synced when switching presets or loading countdown
  useEffect(() => {
    if (timer.kind === 'countdown' && timer.totalSeconds >= 60) {
      setCustomMinutesInput(String(Math.round(timer.totalSeconds / 60)))
    }
  }, [timer.kind, timer.totalSeconds])

  // Focus inline subject input when opened
  useEffect(() => {
    if (showNewSubjectForm) {
      newSubjectInputRef.current?.focus()
    }
  }, [showNewSubjectForm])

  // Sync activeFocusTarget if present on mount
  useEffect(() => {
    if (activeFocusTarget && activeFocusTarget.taskId && timer.taskId !== activeFocusTarget.taskId) {
      setTimerTarget({
        subjectId: activeFocusTarget.subjectId,
        taskId: activeFocusTarget.taskId,
        taskTitle: activeFocusTarget.taskTitle,
      })
    }
  }, [activeFocusTarget, timer.taskId, setTimerTarget])

  // Keyboard shortcuts: Space (Start/Pause), R (Reset when idle/paused)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target
      const tag = target?.tagName?.toUpperCase()
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return
      }

      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault()
        if (timer.running) {
          pauseTimer()
        } else {
          startTimer()
        }
      } else if ((e.key === 'r' || e.key === 'R') && !timer.running) {
        if (timer.elapsedSeconds > 0 || timer.finishedJustNow) {
          e.preventDefault()
          resetTimer()
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [timer.running, timer.elapsedSeconds, timer.finishedJustNow, startTimer, pauseTimer, resetTimer])

  const activeSubject = useMemo(() => {
    return (
      subjects.find(
        (s) =>
          s.id === timer.subjectId ||
          s._id === timer.subjectId ||
          s.clientSubjectId === timer.subjectId
      ) || subjects[0]
    )
  }, [subjects, timer.subjectId])

  const linkedTask = useMemo(() => {
    if (!timer.taskId) return null
    return tasks.find((t) => t.id === String(timer.taskId)) || null
  }, [tasks, timer.taskId])

  // Active planner tasks for the selected subject (quick link suggestions)
  const subjectTasks = useMemo(() => {
    if (!activeSubject) return []
    return tasks
      .filter(
        (t) =>
          !t.done &&
          (t.subjectId === activeSubject.id ||
            t.subjectName?.toLowerCase() === activeSubject.name?.toLowerCase())
      )
      .slice(0, 3)
  }, [tasks, activeSubject])

  // Today's study stats overall and for the selected subject
  const todayStats = useMemo(() => {
    const todaySessions = filterSessionsByRange(sessions, 'today')
    const totals = computeTotals(sessions, 'today')
    const forSubject = todaySessions.filter((s) => {
      if (!activeSubject) return false
      return (
        String(s.subjectId) === String(activeSubject.id) ||
        (activeSubject._id && String(s.subjectId) === String(activeSubject._id)) ||
        (activeSubject.clientSubjectId &&
          String(s.subjectId) === String(activeSubject.clientSubjectId)) ||
        (s.subjectName &&
          s.subjectName.toLowerCase() === activeSubject.name.toLowerCase())
      )
    })
    const subjectSeconds = forSubject.reduce(
      (sum, s) => sum + Number(s.durationSeconds || 0),
      0
    )
    const goalSeconds = (Number(settings.dailyGoalHours) || 4) * 3600
    const goalPct = Math.min(100, Math.round((totals.todaySeconds / goalSeconds) * 100))

    return {
      todaySeconds: totals.todaySeconds,
      todayCount: totals.todaySessions,
      subjectSeconds,
      subjectCount: forSubject.length,
      goalPct,
      recentToday: todaySessions.slice(0, 4),
    }
  }, [sessions, activeSubject, settings.dailyGoalHours])

  const isBreakPhase = timer.kind === 'pomodoro' && timer.phase !== 'pomodoro'
  const isStopwatch = timer.kind === 'stopwatch'
  const canFinishAndLog =
    !isBreakPhase &&
    timer.elapsedSeconds >= 60 &&
    !(timer.kind === 'countdown' && timer.finishedJustNow)

  const handleApplyCustomMinutes = (e) => {
    e.preventDefault()
    const parsed = Math.max(1, Math.min(480, Math.round(Number(customMinutesInput) || 25)))
    setCustomMinutesInput(String(parsed))
    setCountdownMinutes(parsed)
  }

  const handleCreateSubject = async (e) => {
    e.preventDefault()
    const clean = newSubjectName.trim()
    if (!clean) return
    setCreatingSubject(true)
    try {
      const created = await addSubject({ name: clean, color: newSubjectColor })
      if (created?.id) {
        setTimerSubject(created.id)
      }
      setNewSubjectName('')
      setShowNewSubjectForm(false)
      addToast({
        title: 'Subject added',
        description: `${clean} is now selected for your focus session.`,
        variant: 'success',
        duration: 3000,
      })
    } catch {
      // Handled via StudyContext toast
    } finally {
      setCreatingSubject(false)
    }
  }

  const handleFinishAndLog = async () => {
    if (loggingSession || !canFinishAndLog) return
    setLoggingSession(true)
    try {
      await finishAndLogSession()
    } finally {
      setLoggingSession(false)
    }
  }

  const handleToggleSound = () => {
    updateSettings({ soundAlerts: !settings.soundAlerts })
  }

  const handleTestChime = () => {
    playChime(settings.soundChoice || 'bell')
  }

  const handleUnlinkTask = () => {
    setActiveFocusTarget(null)
    setTimerTarget({
      subjectId: timer.subjectId,
      taskId: null,
      taskTitle: '',
    })
  }

  const handleLinkTask = (task) => {
    setActiveFocusTarget({
      subjectId: task.subjectId,
      taskId: task.id,
      taskTitle: task.title,
    })
  }

  // Ring geometry for Pomodoro & Custom Timer
  const radius = 114
  const circumference = 2 * Math.PI * radius
  const progressRatio =
    !isStopwatch && timer.totalSeconds > 0
      ? Math.min(1, Math.max(0, (timer.totalSeconds - timer.remainingSeconds) / timer.totalSeconds))
      : 0
  const strokeDashoffset = circumference - progressRatio * circumference

  const ringStrokeColor = isBreakPhase
    ? timer.phase === 'longBreak'
      ? '#4f46e5'
      : '#059669'
    : activeSubject?.color || '#2563eb'

  const statusLabel = timer.running
    ? isBreakPhase
      ? timer.phase === 'longBreak'
        ? 'LONG BREAK ACTIVE'
        : 'SHORT BREAK ACTIVE'
      : 'SESSION ACTIVE'
    : timer.finishedJustNow
      ? 'INTERVAL COMPLETE'
      : timer.elapsedSeconds > 0
        ? 'PAUSED'
        : 'READY'

  const longBreakInterval = Math.max(1, Number(settings.longBreakInterval) || 4)
  const completedInCycle = Number(timer.completedPomodorosInCycle) || 0
  const currentCycleIndex = completedInCycle % longBreakInterval

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={mode === 'group' ? 'GROUP MODE · LIVE SYNC' : 'PERSONAL MODE · LOCAL'}
        title="Focus Hub"
        subtitle="Pomodoro intervals, custom countdowns, and a subject-wise study stopwatch."
      >
        <button
          type="button"
          onClick={handleToggleSound}
          aria-pressed={Boolean(settings.soundAlerts)}
          className="btn-secondary text-xs py-2 px-3"
        >
          {settings.soundAlerts ? (
            <Volume2 className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{settings.soundAlerts ? 'Chime On' : 'Chime Muted'}</span>
        </button>

        <button
          type="button"
          onClick={handleTestChime}
          className="btn-ghost text-xs py-2 px-3 border border-slate-200/80 bg-white"
        >
          <Bell className="w-3.5 h-3.5 text-slate-600" strokeWidth={1.75} aria-hidden="true" />
          <span>Test Chime</span>
        </button>
      </PageHeader>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ─── Left Column: Primary Horological Timer Instrument (8 cols) ─── */}
        <div className="lg:col-span-8 space-y-5">
          <section className="bg-white border border-slate-200/80 rounded-2xl shadow-card overflow-hidden">
            {/* Mode Tabs Header */}
            <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div
                role="tablist"
                aria-label="Timer mode"
                className="inline-flex p-1 bg-slate-100/90 border border-slate-200/70 rounded-xl w-full sm:w-auto"
              >
                {KIND_TABS.map((tab) => {
                  const active = timer.kind === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => switchTimerKind(tab.id)}
                      className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-white text-slate-900 shadow-hairline'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <tab.icon className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      <span className="truncate">{tab.label}</span>
                    </button>
                  )
                })}
              </div>

              {/* Active Subject Tag */}
              {activeSubject && (
                <div className="inline-flex items-center gap-2 self-start sm:self-auto px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200/70">
                  <span
                    className="w-2 h-2 rounded-full flex-shrink-0"
                    style={{ backgroundColor: activeSubject.color }}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium text-slate-700 truncate max-w-[160px]">
                    {activeSubject.name}
                  </span>
                </div>
              )}
            </div>

            {/* Instrument Body */}
            <div className="px-5 sm:px-8 py-7 sm:py-9 flex flex-col items-center text-center">
              {/* Sub-mode controls */}
              {timer.kind === 'pomodoro' && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 mb-7">
                  {[
                    { id: 'pomodoro', label: 'Focus', mins: settings.pomodoroMinutes },
                    { id: 'shortBreak', label: 'Short Break', mins: settings.shortBreakMinutes },
                    { id: 'longBreak', label: 'Long Break', mins: settings.longBreakMinutes },
                  ].map((phase) => {
                    const active = timer.phase === phase.id
                    return (
                      <button
                        key={phase.id}
                        type="button"
                        onClick={() => switchPomodoroPhase(phase.id)}
                        aria-pressed={active}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${
                          active
                            ? phase.id === 'shortBreak'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : phase.id === 'longBreak'
                                ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                                : 'bg-primary-50 text-primary-700 border-primary-200'
                            : 'bg-white text-slate-600 border-slate-200/80 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        {phase.label}{' '}
                        <span className="font-mono tabular-nums opacity-75">({phase.mins}m)</span>
                      </button>
                    )
                  })}
                </div>
              )}

              {timer.kind === 'countdown' && (
                <div className="w-full max-w-md mb-7 space-y-3">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {CUSTOM_PRESETS.map((mins) => {
                      const active = timer.totalSeconds === mins * 60
                      return (
                        <button
                          key={mins}
                          type="button"
                          disabled={timer.running}
                          onClick={() => setCountdownMinutes(mins)}
                          className={`px-2.5 py-1.5 rounded-lg font-mono text-xs font-semibold tabular-nums border transition-colors disabled:opacity-50 ${
                            active
                              ? 'bg-primary-600 text-white border-primary-600'
                              : 'bg-white text-slate-700 border-slate-200/80 hover:bg-slate-50 hover:border-slate-300'
                          }`}
                        >
                          {mins}m
                        </button>
                      )
                    })}
                  </div>

                  <form
                    onSubmit={handleApplyCustomMinutes}
                    className="flex items-center justify-center gap-2"
                  >
                    <label htmlFor="focus-custom-minutes" className="text-xs text-slate-500 font-medium">
                      Custom:
                    </label>
                    <input
                      id="focus-custom-minutes"
                      type="number"
                      min="1"
                      max="480"
                      disabled={timer.running}
                      value={customMinutesInput}
                      onChange={(e) => setCustomMinutesInput(e.target.value)}
                      className="w-20 px-2.5 py-1.5 bg-white border border-slate-200/90 rounded-lg font-mono text-xs font-semibold tabular-nums text-slate-900 text-center focus:outline-none focus:ring-2 focus:ring-primary-600/20 focus:border-primary-600 disabled:bg-slate-50 disabled:text-slate-400"
                    />
                    <span className="text-xs text-slate-500">min</span>
                    <button
                      type="submit"
                      disabled={timer.running}
                      className="btn-secondary py-1.5 px-3 text-xs rounded-lg"
                    >
                      Set
                    </button>
                  </form>
                </div>
              )}

              {/* Primary Dial / Monospace Readout */}
              {!isStopwatch ? (
                <div className="relative w-64 h-64 sm:w-72 sm:h-72 flex items-center justify-center">
                  <svg
                    className="w-full h-full"
                    viewBox="0 0 280 280"
                    role="img"
                    aria-label={`${formatSeconds(timer.remainingSeconds)} remaining`}
                  >
                    {/* Subtle 60-minute horological ticks */}
                    <g opacity="0.55">
                      {DIAL_TICKS.map((t) => (
                        <line
                          key={t.idx}
                          x1="140"
                          y1={t.isMajor ? '8' : '12'}
                          x2="140"
                          y2="17"
                          stroke={t.isMajor ? '#94a3b8' : '#cbd5e1'}
                          strokeWidth={t.isMajor ? '1.5' : '1'}
                          strokeLinecap="round"
                          transform={`rotate(${t.angle} 140 140)`}
                        />
                      ))}
                    </g>

                    {/* Track ring */}
                    <circle
                      cx="140"
                      cy="140"
                      r={radius}
                      stroke="#f1f5f9"
                      strokeWidth="8"
                      fill="transparent"
                    />

                    {/* Active progress arc */}
                    <circle
                      cx="140"
                      cy="140"
                      r={radius}
                      stroke={ringStrokeColor}
                      strokeWidth="8"
                      strokeDasharray={circumference}
                      strokeDashoffset={strokeDashoffset}
                      strokeLinecap="round"
                      fill="transparent"
                      className="ring-progress transition-[stroke-dashoffset] duration-300 ease-out"
                    />
                  </svg>

                  {/* Center readout */}
                  <div className="absolute inset-0 flex flex-col items-center justify-center px-6">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 mb-2">
                      {statusLabel}
                    </span>
                    <span
                      className="font-mono text-5xl sm:text-[56px] font-semibold tabular-nums tracking-tight text-slate-900 leading-none"
                      aria-live="off"
                    >
                      {formatSeconds(timer.remainingSeconds)}
                    </span>

                    {timer.kind === 'pomodoro' ? (
                      <div
                        className="flex items-center gap-1.5 mt-4"
                        aria-label={`Cycle progress: ${currentCycleIndex} of ${longBreakInterval} sessions before long break`}
                      >
                        {Array.from({ length: longBreakInterval }, (_, i) => (
                          <span
                            key={i}
                            className={`h-1.5 rounded-full transition-all ${
                              i < currentCycleIndex
                                ? 'w-4 bg-primary-600'
                                : i === currentCycleIndex && timer.phase === 'pomodoro' && timer.running
                                  ? 'w-4 bg-primary-300'
                                  : 'w-1.5 bg-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                    ) : (
                      <span className="font-mono text-xs tabular-nums text-slate-400 mt-3">
                        Target {Math.round(timer.totalSeconds / 60)}m
                      </span>
                    )}

                    {!timer.running && timer.elapsedSeconds > 0 && !timer.finishedJustNow && (
                      <span className="font-mono text-[11px] tabular-nums text-slate-500 mt-2">
                        Elapsed {formatSeconds(timer.elapsedSeconds)}
                      </span>
                    )}
                  </div>
                </div>
              ) : (
                /* Stopwatch Precision Readout */
                <div className="w-full max-w-md py-8 px-6 rounded-2xl bg-[#F8FAFC] border border-slate-200/80 mb-2">
                  <div className="flex items-center justify-center gap-2 mb-3">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        timer.running
                          ? 'bg-emerald-500 animate-pulse'
                          : timer.elapsedSeconds > 0
                            ? 'bg-amber-400'
                            : 'bg-slate-300'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-500">
                      {timer.running
                        ? 'TRACKING ELAPSED TIME'
                        : timer.elapsedSeconds > 0
                          ? 'STOPWATCH PAUSED'
                          : 'SUBJECT STOPWATCH'}
                    </span>
                  </div>

                  <p className="font-mono text-6xl sm:text-7xl font-semibold tabular-nums tracking-tight text-slate-900 leading-none my-2">
                    {formatSeconds(timer.elapsedSeconds)}
                  </p>

                  <p className="text-xs text-slate-500 mt-4">
                    {timer.elapsedSeconds >= 60
                      ? 'Ready to log to your selected subject when finished.'
                      : 'Sessions of 1 minute or longer can be saved to your study log.'}
                  </p>
                </div>
              )}

              {/* Active task objective banner inside instrument */}
              {timer.taskTitle && (
                <div className="mt-4 inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 text-xs text-slate-700 max-w-full">
                  <CheckCircle2
                    className="w-3.5 h-3.5 text-primary-600 flex-shrink-0"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate max-w-[260px] sm:max-w-sm font-medium">
                    {timer.taskTitle}
                  </span>
                </div>
              )}

              {/* Completion notice */}
              {timer.finishedJustNow && (
                <div
                  role="status"
                  className="mt-4 inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-xs font-semibold text-emerald-800"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                  <span>
                    {timer.kind === 'countdown'
                      ? 'Countdown complete and logged to your study history.'
                      : 'Interval complete. Start the next block when ready.'}
                  </span>
                </div>
              )}

              {/* Primary Control Bar */}
              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-7">
                <button
                  type="button"
                  onClick={timer.running ? pauseTimer : startTimer}
                  className={`inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl font-semibold text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                    timer.running
                      ? 'bg-slate-900 text-white hover:bg-slate-800 focus-visible:ring-slate-900'
                      : 'bg-primary-600 text-white hover:bg-primary-700 shadow-button focus-visible:ring-primary-600'
                  }`}
                >
                  {timer.running ? (
                    <>
                      <Pause className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                      <span>
                        {timer.elapsedSeconds > 0 && !timer.finishedJustNow
                          ? 'Resume'
                          : isBreakPhase
                            ? 'Start Break'
                            : 'Start Focus'}
                      </span>
                    </>
                  )}
                </button>

                {isStopwatch && (
                  <button
                    type="button"
                    onClick={lapStopwatch}
                    disabled={!timer.running}
                    className="btn-secondary px-4 py-3 text-sm"
                  >
                    <Flag className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Lap</span>
                  </button>
                )}

                {timer.kind === 'pomodoro' && (
                  <button
                    type="button"
                    onClick={skipPhase}
                    className="btn-secondary px-4 py-3 text-sm"
                    title="Skip to next phase"
                  >
                    <SkipForward className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>Skip</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => resetTimer()}
                  disabled={!timer.running && timer.elapsedSeconds === 0 && !timer.finishedJustNow}
                  className="btn-ghost px-3.5 py-3 text-sm border border-slate-200/80 bg-white hover:text-rose-600 hover:border-rose-200"
                  aria-label="Reset timer"
                  title="Reset timer"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span className="hidden sm:inline">Reset</span>
                </button>

                {/* Finish & Log Session Button */}
                {!isBreakPhase && (timer.elapsedSeconds > 0 || isStopwatch) && (
                  <button
                    type="button"
                    onClick={handleFinishAndLog}
                    disabled={!canFinishAndLog || loggingSession}
                    className={`inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl font-semibold text-sm border transition-colors ${
                      canFinishAndLog
                        ? 'bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700'
                        : 'bg-slate-50 text-slate-400 border-slate-200/80 cursor-not-allowed'
                    }`}
                    title={
                      canFinishAndLog
                        ? 'Stop timer and log elapsed study time'
                        : 'Study for at least 60 seconds to log this session'
                    }
                  >
                    <Save className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {loggingSession
                        ? 'Saving...'
                        : canFinishAndLog
                          ? `Finish & Log (${formatDuration(timer.elapsedSeconds)})`
                          : 'Finish & Log (1m min)'}
                    </span>
                  </button>
                )}
              </div>

              {/* Subtle Keyboard Shortcut Hints */}
              <div className="mt-6 pt-4 border-t border-slate-100 w-full flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/90 font-mono text-[10px] font-semibold text-slate-600">
                    Space
                  </kbd>
                  <span>Start / Pause</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200/90 font-mono text-[10px] font-semibold text-slate-600">
                    R
                  </kbd>
                  <span>Reset when paused</span>
                </span>
              </div>
            </div>
          </section>

          {/* Stopwatch Recorded Laps Card */}
          {isStopwatch && timer.laps.length > 0 && (
            <SectionCard
              title="Recorded Laps"
              subtitle={`${timer.laps.length} ${timer.laps.length === 1 ? 'interval' : 'intervals'} captured in this session`}
            >
              <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                {[...timer.laps].reverse().map((lap) => (
                  <div
                    key={lap.lap}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between text-xs"
                  >
                    <span className="font-mono font-semibold text-slate-600 tabular-nums">
                      Lap {String(lap.lap).padStart(2, '0')}
                    </span>
                    <span className="font-mono font-semibold text-primary-600 tabular-nums">
                      +{formatSeconds(lap.splitSeconds)}
                    </span>
                    <span className="font-mono text-slate-500 tabular-nums">
                      {formatSeconds(lap.totalSeconds)}
                    </span>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>

        {/* ─── Right Column: Subject, Task Objective & Today's Summary (4 cols) ─── */}
        <div className="lg:col-span-4 space-y-5">
          {/* Subject & Task Panel */}
          <SectionCard
            title="Subject & Objective"
            subtitle="Tag this session for subject-wise tracking"
            action={
              <button
                type="button"
                onClick={() => setShowNewSubjectForm((v) => !v)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"
              >
                {showNewSubjectForm ? (
                  <>
                    <X className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                    <span>Close</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                    <span>New Subject</span>
                  </>
                )}
              </button>
            }
          >
            <div className="space-y-4">
              {/* Inline New Subject Popover/Form */}
              {showNewSubjectForm && (
                <form
                  onSubmit={handleCreateSubject}
                  className="p-3.5 rounded-xl bg-[#F8FAFC] border border-primary-200/80 space-y-3"
                >
                  <div>
                    <label htmlFor="focus-new-subject-name" className="form-label">
                      Subject name
                    </label>
                    <input
                      ref={newSubjectInputRef}
                      id="focus-new-subject-name"
                      type="text"
                      required
                      maxLength={40}
                      placeholder="e.g. Organic Chemistry"
                      value={newSubjectName}
                      onChange={(e) => setNewSubjectName(e.target.value)}
                      className="form-input py-2 text-xs"
                    />
                  </div>

                  <div>
                    <span className="form-label">Accent color</span>
                    <div className="flex flex-wrap items-center gap-2" role="radiogroup" aria-label="Subject color">
                      {SUBJECT_PALETTE.map((swatch) => {
                        const selected = newSubjectColor === swatch.hex
                        return (
                          <button
                            key={swatch.hex}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            aria-label={swatch.name}
                            onClick={() => setNewSubjectColor(swatch.hex)}
                            className={`w-6 h-6 rounded-full flex items-center justify-center transition-transform ${
                              selected ? 'ring-2 ring-offset-2 ring-slate-900 scale-105' : 'hover:scale-105'
                            }`}
                            style={{ backgroundColor: swatch.hex }}
                          >
                            {selected && (
                              <Check className="w-3.5 h-3.5 text-white" strokeWidth={2.5} aria-hidden="true" />
                            )}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowNewSubjectForm(false)}
                      className="btn-ghost py-1.5 px-2.5 text-xs"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={creatingSubject || !newSubjectName.trim()}
                      className="btn-primary py-1.5 px-3 text-xs rounded-lg"
                    >
                      {creatingSubject ? 'Adding...' : 'Add Subject'}
                    </button>
                  </div>
                </form>
              )}

              {/* Subject Chips Selector */}
              <div>
                <label htmlFor="focus-subject-select" className="form-label">
                  Active Subject
                </label>
                <div className="flex flex-wrap gap-1.5 mb-2.5">
                  {subjects.map((subj) => {
                    const selected = activeSubject?.id === subj.id
                    return (
                      <button
                        key={subj.id}
                        type="button"
                        onClick={() => setTimerSubject(subj.id)}
                        aria-pressed={selected}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                          selected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200/90 hover:bg-slate-50 hover:border-slate-300'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: subj.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate max-w-[140px]">{subj.name}</span>
                      </button>
                    )
                  })}
                </div>
                <select
                  id="focus-subject-select"
                  value={activeSubject?.id || ''}
                  onChange={(e) => setTimerSubject(e.target.value)}
                  className="sr-only"
                >
                  {subjects.map((subj) => (
                    <option key={subj.id} value={subj.id}>
                      {subj.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Linked Planner Task OR Custom Task Objective */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="focus-task-objective" className="form-label mb-0">
                    {linkedTask ? 'Linked Planner Task' : 'Task Objective (optional)'}
                  </label>
                  {linkedTask && (
                    <button
                      type="button"
                      onClick={handleUnlinkTask}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-rose-600"
                    >
                      <Unlink className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      <span>Unlink</span>
                    </button>
                  )}
                </div>

                {linkedTask ? (
                  <div className="p-3 rounded-xl bg-primary-50/70 border border-primary-200/70 space-y-1.5">
                    <div className="flex items-start gap-2">
                      <Link2
                        className="w-3.5 h-3.5 text-primary-600 flex-shrink-0 mt-0.5"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <p className="text-xs font-semibold text-slate-900 leading-snug">
                        {linkedTask.title}
                      </p>
                    </div>
                    <p className="font-mono text-[11px] tabular-nums text-primary-700 pl-5">
                      {linkedTask.completedPomodoros} / {linkedTask.pomodoros} blocks completed
                    </p>
                  </div>
                ) : (
                  <>
                    <input
                      id="focus-task-objective"
                      type="text"
                      maxLength={120}
                      value={timer.taskTitle || ''}
                      onChange={(e) =>
                        setTimerTarget({
                          subjectId: timer.subjectId,
                          taskId: null,
                          taskTitle: e.target.value,
                        })
                      }
                      placeholder="What are you working on?"
                      className="form-input text-xs py-2"
                    />

                    {subjectTasks.length > 0 && (
                      <div className="mt-2.5 space-y-1">
                        <p className="text-[11px] font-medium text-slate-400">
                          Or link an active {activeSubject?.name} task:
                        </p>
                        {subjectTasks.map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => handleLinkTask(t)}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-primary-50/70 border border-slate-200/70 hover:border-primary-200 transition-colors flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate text-slate-700 font-medium">{t.title}</span>
                            <span className="font-mono text-[10px] tabular-nums text-slate-400 flex-shrink-0">
                              {t.completedPomodoros}/{t.pomodoros}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </SectionCard>

          {/* Today's Subject Summary Card */}
          <SectionCard
            title="Today's Focus Log"
            subtitle={
              activeSubject
                ? `Progress for ${activeSubject.name} & daily goal`
                : 'Real-time summary of today'
            }
            action={
              <Link
                to="/analytics"
                className="text-xs font-semibold text-primary-600 hover:text-primary-700 inline-flex items-center gap-1"
              >
                <span>Analytics</span>
                <ArrowRight className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
              </Link>
            }
          >
            <div className="space-y-4">
              {/* Selected Subject Today Metrics */}
              <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200/70">
                  <div className="flex items-center gap-1.5 mb-1">
                    {activeSubject && (
                      <span
                        className="w-2 h-2 rounded-full flex-shrink-0"
                        style={{ backgroundColor: activeSubject.color }}
                        aria-hidden="true"
                      />
                    )}
                    <span className="text-[11px] font-medium text-slate-500 truncate">
                      {activeSubject?.name || 'Subject'}
                    </span>
                  </div>
                  <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {formatDuration(todayStats.subjectSeconds)}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-slate-400 mt-0.5">
                    {todayStats.subjectCount}{' '}
                    {todayStats.subjectCount === 1 ? 'session' : 'sessions'} today
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200/70">
                  <span className="text-[11px] font-medium text-slate-500 block mb-1">
                    All Subjects Today
                  </span>
                  <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                    {formatDuration(todayStats.todaySeconds)}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-slate-400 mt-0.5">
                    {todayStats.todayCount}{' '}
                    {todayStats.todayCount === 1 ? 'session' : 'sessions'} logged
                  </p>
                </div>
              </div>

              {/* Daily Goal Progress Bar */}
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-slate-600 font-medium">Daily Goal</span>
                  <span className="font-mono font-semibold tabular-nums text-slate-900">
                    {todayStats.goalPct}% · {settings.dailyGoalHours}h target
                  </span>
                </div>
                <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-primary-600 rounded-full transition-all duration-500"
                    style={{ width: `${todayStats.goalPct}%` }}
                  />
                </div>
              </div>

              {/* Today's Recent Entries */}
              {todayStats.recentToday.length > 0 ? (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-slate-400">
                    Logged Today
                  </p>
                  {todayStats.recentToday.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full flex-shrink-0"
                          style={{ backgroundColor: s.subjectColor || '#475569' }}
                          aria-hidden="true"
                        />
                        <span className="text-slate-700 font-medium truncate">
                          {s.subjectName}
                        </span>
                      </div>
                      <span className="font-mono font-semibold tabular-nums text-slate-900 flex-shrink-0">
                        {formatDuration(s.durationSeconds)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="pt-3 border-t border-slate-100 flex items-center gap-2.5 text-xs text-slate-500">
                  <BookOpen className="w-4 h-4 text-slate-400 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>No sessions logged today yet. Start the dial to begin.</span>
                </div>
              )}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
