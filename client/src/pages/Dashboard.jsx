import { useState, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Timer,
  Flame,
  Award,
  TrendingUp,
  Play,
  CheckCircle2,
  Circle,
  ArrowRight,
  BookOpen,
  Users,
  Video,
  Plus,
  Calendar,
  Clock,
  Gauge,
  Trash2,
  Zap,
  Cloud,
  BarChart2,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
} from 'recharts'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import SectionCard from '../components/SectionCard'
import LiveClock from '../components/LiveClock'
import { useAuth } from '../context/AuthContext'
import { useStudy } from '../context/StudyContext'
import {
  computeStreak,
  computeTotals,
  computeDailySeries,
  computeSubjectBreakdown,
  filterSessionsByRange,
  formatDuration,
  getLocalDateKey,
} from '../utils/studyStats'

const MODE_LABELS = {
  pomodoro: 'Pomodoro',
  timer: 'Timer',
  stopwatch: 'Stopwatch',
}

function formatSessionTimestamp(iso, use24Hour) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const todayKey = getLocalDateKey(new Date())
  const yesterday = new Date()
  yesterday.setDate(yesterday.getDate() - 1)
  const yesterdayKey = getLocalDateKey(yesterday)
  const sessionKey = getLocalDateKey(d)

  const timeStr = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: !use24Hour,
  })

  if (sessionKey === todayKey) return `Today · ${timeStr}`
  if (sessionKey === yesterdayKey) return `Yesterday · ${timeStr}`
  const dateStr = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  return `${dateStr} · ${timeStr}`
}

function WeeklyTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null
  const entry = payload[0]?.payload
  if (!entry) return null
  return (
    <div className="bg-white border border-slate-200/90 rounded-xl px-3 py-2 shadow-popover text-xs">
      <p className="font-semibold text-slate-900 mb-0.5">{label}</p>
      <p className="font-mono font-semibold tabular-nums text-primary-600">
        {formatDuration(entry.seconds)} ({entry.hours}h)
      </p>
      <p className="font-mono text-[11px] tabular-nums text-slate-500 mt-0.5">
        {entry.sessions} {entry.sessions === 1 ? 'session' : 'sessions'}
      </p>
    </div>
  )
}

export default function Dashboard() {
  const navigate = useNavigate()
  const { user, isAuthenticated } = useAuth()
  const {
    subjects,
    sessions,
    tasks,
    settings,
    toggleTask,
    deleteSession,
    setActiveFocusTarget,
    setTimerSubject,
    setTimerTarget,
    switchTimerKind,
    switchPomodoroPhase,
    setCountdownMinutes,
    addToast,
  } = useStudy()

  const [subjectWindow, setSubjectWindow] = useState('all') // 'week' | 'all'
  const [deletingSessionId, setDeletingSessionId] = useState(null)

  const totals = useMemo(() => computeTotals(sessions, 'week'), [sessions])
  const streak = useMemo(() => computeStreak(sessions), [sessions])
  const weeklySeries = useMemo(
    () => computeDailySeries(sessions, 7, settings.dailyGoalHours),
    [sessions, settings.dailyGoalHours]
  )

  const subjectBreakdown = useMemo(() => {
    const scoped =
      subjectWindow === 'week' ? filterSessionsByRange(sessions, 'week') : sessions
    return computeSubjectBreakdown(scoped, subjects)
  }, [sessions, subjects, subjectWindow])

  const recentSessions = useMemo(() => {
    return [...sessions]
      .sort(
        (a, b) =>
          new Date(b.endedAt || b.startedAt).getTime() -
          new Date(a.endedAt || a.startedAt).getTime()
      )
      .slice(0, 6)
  }, [sessions])

  const priorityTasks = useMemo(() => {
    const active = tasks.filter((t) => !t.done)
    const done = tasks.filter((t) => t.done)
    return [...active, ...done].slice(0, 5)
  }, [tasks])

  const goalSeconds = (Number(settings.dailyGoalHours) || 4) * 3600
  const goalPct = Math.min(100, Math.round((totals.todaySeconds / goalSeconds) * 100))
  const completedTasksCount = tasks.filter((t) => t.done).length
  const firstName = user?.name ? user.name.trim().split(/\s+/)[0] : ''

  const greetingTitle =
    isAuthenticated && firstName
      ? `Welcome back, ${firstName}`
      : 'Personal Study Workspace'

  const greetingSubtitle =
    totals.todaySeconds > 0
      ? `${formatDuration(totals.todaySeconds)} logged today — ${goalPct}% of your ${settings.dailyGoalHours}h daily goal.`
      : `Daily target: ${settings.dailyGoalHours}h. Launch a focus session to start tracking today's study time.`

  const handleLaunchPomodoro = () => {
    switchTimerKind('pomodoro')
    switchPomodoroPhase('pomodoro')
    navigate('/focus')
  }

  const handleLaunchDeepWork = () => {
    setCountdownMinutes(50)
    navigate('/focus')
  }

  const handleLaunchStopwatch = () => {
    switchTimerKind('stopwatch')
    navigate('/focus')
  }

  const handleFocusSubject = (subjectId) => {
    setTimerSubject(subjectId)
    navigate('/focus')
  }

  const handleFocusTask = (task) => {
    setActiveFocusTarget({
      subjectId: task.subjectId,
      taskId: task.id,
      taskTitle: task.title,
    })
    setTimerTarget({
      subjectId: task.subjectId,
      taskId: task.id,
      taskTitle: task.title,
    })
    navigate('/focus')
  }

  const handleDeleteSession = async (sessionId) => {
    if (deletingSessionId) return
    setDeletingSessionId(sessionId)
    try {
      await deleteSession(sessionId)
      addToast({
        title: 'Session removed',
        description: 'Your study totals and analytics have been updated.',
        variant: 'info',
        duration: 2800,
      })
    } finally {
      setDeletingSessionId(null)
    }
  }

  const getSubjectColor = (subjectId, fallbackName) => {
    const matched =
      subjects.find(
        (s) =>
          s.id === subjectId ||
          s._id === subjectId ||
          s.clientSubjectId === subjectId ||
          (fallbackName && s.name.toLowerCase() === fallbackName.toLowerCase())
      ) || null
    return matched?.color || '#475569'
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        eyebrow={isAuthenticated ? 'GROUP WORKSPACE' : 'PERSONAL WORKSPACE'}
        title={greetingTitle}
        subtitle={greetingSubtitle}
      >
        <Link to="/planner" className="btn-secondary text-xs py-2 px-3">
          <Calendar className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Planner</span>
        </Link>
        <Link to="/focus" className="btn-primary text-xs py-2 px-3.5">
          <Play className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
          <span>Start Focus</span>
        </Link>
      </PageHeader>

      {/* Top 4 Live KPI StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Timer}
          label="Today's Focus Time"
          value={formatDuration(totals.todaySeconds)}
          sub={`Goal: ${settings.dailyGoalHours}h`}
          color="blue"
          progress={goalPct}
          progressLabel={`${goalPct}% of ${settings.dailyGoalHours}h daily goal`}
        />
        <StatCard
          icon={Flame}
          label="Study Streak"
          value={`${streak.currentStreak} ${streak.currentStreak === 1 ? 'Day' : 'Days'}`}
          sub={`Best: ${streak.bestStreak}d`}
          color="amber"
        />
        <StatCard
          icon={Award}
          label="Total Study Time"
          value={formatDuration(totals.allTimeSeconds)}
          sub={`${totals.allTimeCompletedSessions} ${totals.allTimeCompletedSessions === 1 ? 'session' : 'sessions'} logged`}
          color="purple"
        />
        <StatCard
          icon={TrendingUp}
          label="Daily Average (7d)"
          value={formatDuration(totals.dailyAverageSeconds)}
          sub={`This week: ${formatDuration(totals.weekSeconds)}`}
          color="green"
        />
      </div>

      {/* Main Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* ─── Left Column (8 cols) ─── */}
        <div className="lg:col-span-8 space-y-6">
          {/* Weekly Study Activity Chart */}
          <SectionCard
            title="Weekly Study Activity"
            subtitle="Logged focus hours over the past 7 days against your daily goal"
            action={
              <Link
                to="/analytics"
                className="text-xs font-semibold text-primary-600 hover:text-primary-700 inline-flex items-center gap-1"
              >
                <span>Analytics</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              </Link>
            }
          >
            {totals.weekSeconds === 0 ? (
              <div className="h-56 rounded-xl bg-[#F8FAFC] border border-dashed border-slate-200 flex flex-col items-center justify-center text-center px-6">
                <BarChart2 className="w-7 h-7 text-slate-300 mb-2.5" strokeWidth={1.5} aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-700">
                  No focus hours logged this week yet
                </p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Complete a session of at least 1 minute in Focus Hub or Clock to populate your
                  7-day trend.
                </p>
                <Link to="/focus" className="btn-secondary text-xs py-1.5 px-3 mt-4">
                  <Play className="w-3.5 h-3.5 text-primary-600" strokeWidth={2} aria-hidden="true" />
                  <span>Start first session</span>
                </Link>
              </div>
            ) : (
              <div className="h-64 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={weeklySeries}
                    margin={{ top: 10, right: 12, left: -18, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="fcWeeklyGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="day"
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${v}h`}
                    />
                    <Tooltip content={<WeeklyTooltip />} />
                    <ReferenceLine
                      y={Number(settings.dailyGoalHours) || 4}
                      stroke="#cbd5e1"
                      strokeDasharray="4 4"
                    />
                    <Area
                      type="monotone"
                      dataKey="hours"
                      stroke="#2563eb"
                      strokeWidth={2}
                      fillOpacity={1}
                      fill="url(#fcWeeklyGradient)"
                      activeDot={{ r: 4, fill: '#2563eb', stroke: '#ffffff', strokeWidth: 2 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>

          {/* Subject-Wise Time Studied */}
          <SectionCard
            title="Subject-Wise Time Studied"
            subtitle="Click any subject to open Focus Hub pre-selected for it"
            action={
              <div
                className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/70"
                role="group"
                aria-label="Subject breakdown range"
              >
                <button
                  type="button"
                  onClick={() => setSubjectWindow('week')}
                  aria-pressed={subjectWindow === 'week'}
                  className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold transition-colors ${
                    subjectWindow === 'week'
                      ? 'bg-white text-slate-900 shadow-hairline'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  7D
                </button>
                <button
                  type="button"
                  onClick={() => setSubjectWindow('all')}
                  aria-pressed={subjectWindow === 'all'}
                  className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold transition-colors ${
                    subjectWindow === 'all'
                      ? 'bg-white text-slate-900 shadow-hairline'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  ALL
                </button>
              </div>
            }
          >
            {subjectBreakdown.length === 0 ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-500">
                  No subject sessions recorded yet. Pick a subject below to launch Focus Hub:
                </p>
                <div className="flex flex-wrap gap-2">
                  {subjects.map((subj) => (
                    <button
                      key={subj.id}
                      type="button"
                      onClick={() => handleFocusSubject(subj.id)}
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F8FAFC] hover:bg-primary-50/70 border border-slate-200/80 hover:border-primary-200 text-xs font-medium text-slate-700 hover:text-primary-700 transition-colors"
                    >
                      <span
                        className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                        style={{ backgroundColor: subj.color }}
                        aria-hidden="true"
                      />
                      <span>{subj.name}</span>
                      <Play className="w-3 h-3 opacity-60" strokeWidth={2} aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {subjectBreakdown.map((item) => (
                  <button
                    key={item.subjectId}
                    type="button"
                    onClick={() => handleFocusSubject(item.subjectId)}
                    className="w-full text-left group p-2.5 -mx-2.5 rounded-xl hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-3 text-xs mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-slate-800 group-hover:text-primary-600 truncate transition-colors">
                          {item.name}
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums hidden sm:inline">
                          ({item.count} {item.count === 1 ? 'session' : 'sessions'})
                        </span>
                      </div>

                      <div className="flex items-center gap-2.5 flex-shrink-0 font-mono tabular-nums">
                        <span className="font-semibold text-slate-900">
                          {formatDuration(item.seconds)}
                        </span>
                        <span className="text-slate-400 w-9 text-right">{item.percentage}%</span>
                      </div>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${Math.max(2, item.percentage)}%`,
                          backgroundColor: item.color,
                        }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </SectionCard>

          {/* Quick Focus Launchers */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <button
              type="button"
              onClick={handleLaunchPomodoro}
              className="text-left bg-white border border-slate-200/80 rounded-2xl p-5 shadow-card hover:border-primary-300 hover:shadow-card-hover transition-all group flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="badge-blue font-mono text-[11px]">POMODORO</span>
                <Play
                  className="w-4 h-4 text-primary-600 group-hover:translate-x-0.5 transition-transform"
                  strokeWidth={2}
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="font-mono text-xl font-semibold tabular-nums text-slate-900">
                  {settings.pomodoroMinutes}m
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Standard Pomodoro cycle</p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleLaunchDeepWork}
              className="text-left bg-white border border-slate-200/80 rounded-2xl p-5 shadow-card hover:border-indigo-300 hover:shadow-card-hover transition-all group flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="badge-purple font-mono text-[11px]">DEEP WORK</span>
                <Zap
                  className="w-4 h-4 text-indigo-600 group-hover:translate-x-0.5 transition-transform"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="font-mono text-xl font-semibold tabular-nums text-slate-900">50m</p>
                <p className="text-xs text-slate-500 mt-0.5">Extended custom countdown</p>
              </div>
            </button>

            <button
              type="button"
              onClick={handleLaunchStopwatch}
              className="text-left bg-white border border-slate-200/80 rounded-2xl p-5 shadow-card hover:border-emerald-300 hover:shadow-card-hover transition-all group flex flex-col justify-between"
            >
              <div className="flex items-center justify-between mb-3">
                <span className="badge-green font-mono text-[11px]">STOPWATCH</span>
                <Gauge
                  className="w-4 h-4 text-emerald-600 group-hover:translate-x-0.5 transition-transform"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="font-mono text-xl font-semibold tabular-nums text-slate-900">
                  Open
                </p>
                <p className="text-xs text-slate-500 mt-0.5">Subject-wise stopwatch</p>
              </div>
            </button>
          </div>

          {/* Recent Study Sessions */}
          <SectionCard
            title="Recent Sessions"
            subtitle={
              recentSessions.length > 0
                ? 'Latest logged study intervals'
                : 'Completed sessions of 1 minute or longer appear here'
            }
            action={
              <Link
                to="/analytics"
                className="text-xs font-semibold text-primary-600 hover:text-primary-700 inline-flex items-center gap-1"
              >
                <span>All History</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              </Link>
            }
          >
            {recentSessions.length === 0 ? (
              <div className="py-8 text-center">
                <BookOpen
                  className="w-7 h-7 text-slate-300 mx-auto mb-2"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <p className="text-sm font-semibold text-slate-700">No sessions recorded yet</p>
                <p className="text-xs text-slate-500 mt-1">
                  Start a Pomodoro, custom timer, or stopwatch to record your first study block.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {recentSessions.map((session) => {
                  const color =
                    session.subjectColor || getSubjectColor(session.subjectId, session.subjectName)
                  return (
                    <div
                      key={session.id}
                      className="py-3 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: color }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {session.subjectName}
                            </p>
                            <span className="badge-slate text-[10px] py-0 px-1.5 font-mono uppercase">
                              {MODE_LABELS[session.mode] || session.mode}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {formatSessionTimestamp(
                              session.endedAt || session.startedAt,
                              settings.use24Hour
                            )}
                            {session.taskTitle ? ` · ${session.taskTitle}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 flex-shrink-0">
                        <span className="font-mono text-xs font-semibold tabular-nums text-slate-900 bg-slate-100 border border-slate-200/70 px-2.5 py-1 rounded-lg">
                          {formatDuration(session.durationSeconds)}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteSession(session.id)}
                          disabled={deletingSessionId === session.id}
                          aria-label={`Delete ${session.subjectName} session`}
                          title="Delete session"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>
        </div>

        {/* ─── Right Column (4 cols) ─── */}
        <div className="lg:col-span-4 space-y-6">
          {/* Compact Live Clock Card */}
          <section className="bg-white border border-slate-200/80 rounded-2xl shadow-card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                Local Time
              </span>
              <Link
                to="/clock"
                className="text-xs font-medium text-slate-500 hover:text-primary-600 inline-flex items-center gap-1 transition-colors"
              >
                <span>Full Screen</span>
                <Clock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
            <div className="py-6 px-4 bg-[#F8FAFC]/60">
              <LiveClock use24Hour={Boolean(settings.use24Hour)} size="md" showDate showSeconds />
            </div>
            <div className="p-4 border-t border-slate-100">
              <Link to="/focus" className="btn-primary w-full text-xs py-2.5">
                <Play className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Open Focus Hub</span>
              </Link>
            </div>
          </section>

          {/* Today's Priorities (Real Tasks) */}
          <SectionCard
            title="Today's Priorities"
            subtitle={
              tasks.length > 0
                ? `${completedTasksCount} of ${tasks.length} completed`
                : 'Schedule coursework in Planner'
            }
            action={
              <Link
                to="/planner"
                className="text-xs font-semibold text-primary-600 hover:text-primary-700 inline-flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                <span>Manage</span>
              </Link>
            }
          >
            {priorityTasks.length === 0 ? (
              <div className="py-6 text-center">
                <p className="text-xs font-medium text-slate-600">No tasks added yet</p>
                <p className="text-[11px] text-slate-400 mt-1 mb-3">
                  Break down your study goals into Pomodoro blocks.
                </p>
                <Link to="/planner" className="btn-secondary text-xs py-1.5 px-3">
                  <Plus className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  <span>Add First Task</span>
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {priorityTasks.map((task) => {
                  const subjColor = getSubjectColor(task.subjectId, task.subjectName)
                  return (
                    <div
                      key={task.id}
                      className={`flex items-start justify-between gap-2.5 p-2.5 rounded-xl border transition-colors ${
                        task.done
                          ? 'bg-slate-50/80 border-slate-200/70'
                          : 'bg-white border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => toggleTask(task.id)}
                          aria-label={
                            task.done
                              ? `Mark "${task.title}" incomplete`
                              : `Mark "${task.title}" complete`
                          }
                          aria-pressed={task.done}
                          className="mt-0.5 flex-shrink-0 text-slate-400 hover:text-primary-600 transition-colors"
                        >
                          {task.done ? (
                            <CheckCircle2
                              className="w-4 h-4 text-emerald-600"
                              strokeWidth={2}
                              aria-hidden="true"
                            />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-300" strokeWidth={2} aria-hidden="true" />
                          )}
                        </button>
                        <div className="min-w-0 flex-1">
                          <p
                            className={`text-xs font-medium leading-snug break-words ${
                              task.done ? 'line-through text-slate-400' : 'text-slate-900'
                            }`}
                          >
                            {task.title}
                          </p>
                          <div className="flex items-center gap-2 mt-1 flex-wrap">
                            <span className="inline-flex items-center gap-1 text-[10px] text-slate-500 font-medium">
                              <span
                                className="w-1.5 h-1.5 rounded-full"
                                style={{ backgroundColor: subjColor }}
                                aria-hidden="true"
                              />
                              <span>{task.subjectName}</span>
                            </span>
                            <span className="font-mono text-[10px] tabular-nums text-slate-400">
                              {task.completedPomodoros}/{task.pomodoros}
                            </span>
                          </div>
                        </div>
                      </div>

                      {!task.done && (
                        <button
                          type="button"
                          onClick={() => handleFocusTask(task)}
                          aria-label={`Focus on ${task.title}`}
                          className="flex-shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-primary-600 bg-primary-50/80 hover:bg-primary-100/80 border border-primary-100 transition-colors"
                        >
                          <Play className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                          <span>Focus</span>
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>

          {/* Group Mode Card */}
          <SectionCard
            title={isAuthenticated ? 'Group Study' : 'Unlock Group Mode'}
            subtitle={
              isAuthenticated
                ? 'Private rooms & privacy-controlled accountability'
                : 'Optional cloud sync & live study rooms'
            }
          >
            {!isAuthenticated ? (
              <div className="space-y-3.5">
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-primary-50 border border-primary-100 flex items-center justify-center flex-shrink-0">
                    <Cloud className="w-4 h-4 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    You are studying in local Personal Mode. Sign in anytime to sync your history,
                    join private invite-only Study Rooms, and share filtered progress with friends.
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Link to="/login" className="btn-primary text-xs py-2 px-3">
                    Sign In
                  </Link>
                  <Link to="/register" className="btn-secondary text-xs py-2 px-3">
                    Create Account
                  </Link>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-[#F8FAFC] border border-slate-200/70 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 truncate">
                      @{user?.username}
                    </p>
                    <p className="text-[11px] text-slate-500">Cloud sync active</p>
                  </div>
                  {user?.friendCode && (
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-700 bg-white border border-slate-200/80 px-2 py-1 rounded-md flex-shrink-0">
                      {user.friendCode}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Link to="/rooms" className="btn-secondary text-xs py-2 px-3">
                    <Video className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                    <span>Rooms</span>
                  </Link>
                  <Link to="/friends" className="btn-secondary text-xs py-2 px-3">
                    <Users className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                    <span>Friends</span>
                  </Link>
                </div>
              </div>
            )}
          </SectionCard>
        </div>
      </div>
    </div>
  )
}
