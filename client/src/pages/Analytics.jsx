import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Clock,
  TrendingUp,
  CheckCircle2,
  Flame,
  BarChart2,
  PieChart as PieIcon,
  Sun,
  Sunset,
  Moon,
  Sparkles,
  Trash2,
  Play,
  Filter,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceLine,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import PageHeader from '../components/PageHeader'
import StatCard from '../components/StatCard'
import SectionCard from '../components/SectionCard'
import { useStudy } from '../context/StudyContext'
import {
  filterSessionsByRange,
  computeTotals,
  computeStreak,
  computeDailySeries,
  computeSubjectBreakdown,
  computeTimeOfDay,
  formatDuration,
  formatHours,
} from '../utils/studyStats'

const RANGES = [
  { id: 'week', label: 'This Week (7d)', shortLabel: 'Last 7 days', days: 7 },
  { id: 'month', label: 'This Month (30d)', shortLabel: 'Last 30 days', days: 30 },
  { id: 'all', label: 'All Time', shortLabel: 'All recorded', days: 30 },
]

const MODE_LABELS = {
  pomodoro: 'Pomodoro',
  timer: 'Timer',
  stopwatch: 'Stopwatch',
}

const PERIOD_ICONS = {
  morning: Sun,
  afternoon: Sun,
  evening: Sunset,
  late_night: Moon,
}

function DailyBarTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const item = payload[0]?.payload
  if (!item) return null
  return (
    <div className="bg-white border border-slate-200/90 rounded-xl px-3 py-2 shadow-popover text-xs">
      <p className="font-semibold text-slate-900 mb-0.5">
        {item.label} <span className="font-mono text-slate-400 font-normal">({item.date})</span>
      </p>
      <p className="font-mono font-semibold tabular-nums text-primary-600">
        {formatDuration(item.seconds)} ({item.hours}h)
      </p>
      <p className="font-mono text-[11px] tabular-nums text-slate-500 mt-0.5">
        {item.sessions} {item.sessions === 1 ? 'session' : 'sessions'} · Target {item.target}h
      </p>
    </div>
  )
}

function SubjectPieTooltip({ active, payload }) {
  if (!active || !payload || !payload.length) return null
  const item = payload[0]?.payload
  if (!item) return null
  return (
    <div className="bg-white border border-slate-200/90 rounded-xl px-3 py-2 shadow-popover text-xs">
      <div className="flex items-center gap-1.5 mb-0.5">
        <span
          className="w-2 h-2 rounded-full"
          style={{ backgroundColor: item.color }}
          aria-hidden="true"
        />
        <p className="font-semibold text-slate-900">{item.name}</p>
      </div>
      <p className="font-mono font-semibold tabular-nums text-slate-800">
        {formatDuration(item.seconds)} ({item.percentage}%)
      </p>
      <p className="font-mono text-[11px] tabular-nums text-slate-500">
        {item.count} {item.count === 1 ? 'session' : 'sessions'}
      </p>
    </div>
  )
}

export default function Analytics() {
  const { sessions, subjects, settings, deleteSession, addToast } = useStudy()

  const [range, setRange] = useState('week')
  const [subjectFilter, setSubjectFilter] = useState('all')
  const [visibleHistoryCount, setVisibleHistoryCount] = useState(20)
  const [deletingId, setDeletingId] = useState(null)

  const activeRangeMeta = RANGES.find((r) => r.id === range) || RANGES[0]
  const dailyGoalHours = Number(settings.dailyGoalHours) || 4

  const rangeSessions = useMemo(
    () => filterSessionsByRange(sessions, range),
    [sessions, range]
  )
  const totals = useMemo(() => computeTotals(sessions, range), [sessions, range])
  const streak = useMemo(() => computeStreak(sessions), [sessions])

  const dailySeries = useMemo(
    () => computeDailySeries(sessions, activeRangeMeta.days, dailyGoalHours),
    [sessions, activeRangeMeta.days, dailyGoalHours]
  )

  const subjectBreakdown = useMemo(
    () => computeSubjectBreakdown(rangeSessions, subjects),
    [rangeSessions, subjects]
  )

  const timeOfDay = useMemo(() => computeTimeOfDay(rangeSessions), [rangeSessions])

  // Honestly computed data-driven observations (only shown when >= 2 sessions exist)
  const observations = useMemo(() => {
    if (rangeSessions.length < 2) return []
    const items = []

    const bestDay = dailySeries.reduce(
      (best, cur) => (cur.seconds > best.seconds ? cur : best),
      { seconds: 0 }
    )
    if (bestDay.seconds > 0) {
      items.push({
        id: 'strongest-day',
        label: 'Strongest Day',
        text: `${bestDay.label} (${bestDay.date}) led this window with ${formatDuration(bestDay.seconds)} across ${bestDay.sessions} ${bestDay.sessions === 1 ? 'session' : 'sessions'}.`,
      })
    }

    const topSubject = subjectBreakdown[0]
    if (topSubject) {
      items.push({
        id: 'top-subject',
        label: 'Primary Subject',
        text: `${topSubject.name} accounts for ${topSubject.percentage}% of your focus time (${formatDuration(topSubject.seconds)} over ${topSubject.count} ${topSubject.count === 1 ? 'session' : 'sessions'}).`,
      })
    }

    const peakPeriod = timeOfDay.reduce(
      (best, cur) => (cur.seconds > best.seconds ? cur : best),
      { seconds: 0 }
    )
    if (peakPeriod.seconds > 0) {
      items.push({
        id: 'peak-window',
        label: 'Peak Study Window',
        text: `${peakPeriod.label} holds ${peakPeriod.percent}% of your logged time (${formatDuration(peakPeriod.seconds)}).`,
      })
    }

    const goalHitDays = dailySeries.filter((d) => d.hours >= dailyGoalHours).length
    if (goalHitDays > 0) {
      items.push({
        id: 'goal-days',
        label: 'Goal Attainment',
        text: `You met or exceeded your ${dailyGoalHours}h daily target on ${goalHitDays} of the last ${dailySeries.length} days.`,
      })
    }

    return items.slice(0, 3)
  }, [rangeSessions.length, dailySeries, subjectBreakdown, timeOfDay, dailyGoalHours])

  // Build subject filter options combining configured subjects + any historical names
  const filterSubjectOptions = useMemo(() => {
    const map = new Map()
    for (const s of subjects) {
      map.set(s.name.toLowerCase(), { key: s.name.toLowerCase(), label: s.name, color: s.color })
    }
    for (const sess of sessions) {
      const name = (sess.subjectName || 'General').trim()
      const key = name.toLowerCase()
      if (!map.has(key)) {
        map.set(key, { key, label: name, color: sess.subjectColor || '#475569' })
      }
    }
    return Array.from(map.values())
  }, [subjects, sessions])

  const filteredHistory = useMemo(() => {
    const sorted = [...rangeSessions].sort(
      (a, b) =>
        new Date(b.endedAt || b.startedAt).getTime() -
        new Date(a.endedAt || a.startedAt).getTime()
    )
    if (subjectFilter === 'all') return sorted
    return sorted.filter(
      (s) => (s.subjectName || 'General').trim().toLowerCase() === subjectFilter
    )
  }, [rangeSessions, subjectFilter])

  const dailyAvgPct = Math.min(
    100,
    Math.round((totals.dailyAverageSeconds / (dailyGoalHours * 3600)) * 100)
  )

  const handleDeleteSession = async (id) => {
    if (deletingId) return
    setDeletingId(id)
    try {
      await deleteSession(id)
      addToast({
        title: 'Session deleted',
        description: 'Analytics and history have been recalculated.',
        variant: 'info',
        duration: 2800,
      })
    } finally {
      setDeletingId(null)
    }
  }

  const formatHistoryDate = (iso) => {
    if (!iso) return ''
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const datePart = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
    })
    const timePart = d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: !settings.use24Hour,
    })
    return `${datePart} · ${timePart}`
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="INSIGHTS & HISTORY"
        title="Study Analytics"
        subtitle="Real study metrics calculated strictly from your logged sessions."
      >
        <div
          role="tablist"
          aria-label="Analytics time range"
          className="inline-flex items-center gap-1 bg-white border border-slate-200/90 rounded-xl p-1 shadow-hairline"
        >
          {RANGES.map((r) => {
            const active = range === r.id
            return (
              <button
                key={r.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setRange(r.id)
                  setVisibleHistoryCount(20)
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-primary-600 text-white shadow-hairline'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                {r.label}
              </button>
            )
          })}
        </div>
      </PageHeader>

      {/* Top 4 StatCards for Active Range */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={Clock}
          label="Total Study Time"
          value={formatDuration(totals.rangeSeconds)}
          sub={activeRangeMeta.shortLabel}
          color="blue"
        />
        <StatCard
          icon={TrendingUp}
          label="Daily Average"
          value={formatDuration(totals.dailyAverageSeconds)}
          sub={`Goal: ${dailyGoalHours}h/day`}
          color="green"
          progress={dailyAvgPct}
          progressLabel={`${dailyAvgPct}% of daily target`}
        />
        <StatCard
          icon={CheckCircle2}
          label="Completed Sessions"
          value={`${totals.completedSessions} ${totals.completedSessions === 1 ? 'Session' : 'Sessions'}`}
          sub={
            totals.completedSessions > 0
              ? `Avg. ${formatDuration(totals.averageSessionSeconds)}/session`
              : 'No sessions yet'
          }
          color="purple"
        />
        <StatCard
          icon={Flame}
          label="Study Streak"
          value={`${streak.currentStreak} ${streak.currentStreak === 1 ? 'Day' : 'Days'}`}
          sub={`Best: ${streak.bestStreak}d`}
          color="amber"
        />
      </div>

      {/* Main Analytics Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (8 cols): Focus Hours BarChart + Time of Day */}
        <div className="lg:col-span-8 space-y-6">
          <SectionCard
            title="Focus Hours by Day"
            subtitle={
              range === 'all'
                ? `Daily logged hours across the past 30 days vs your ${dailyGoalHours}h goal`
                : `Daily logged hours across ${activeRangeMeta.shortLabel.toLowerCase()} vs your ${dailyGoalHours}h goal`
            }
          >
            {dailySeries.every((d) => d.seconds === 0) ? (
              <div className="h-64 rounded-xl bg-[#F8FAFC] border border-dashed border-slate-200 flex flex-col items-center justify-center text-center px-6">
                <BarChart2 className="w-7 h-7 text-slate-300 mb-2.5" strokeWidth={1.5} aria-hidden="true" />
                <p className="text-sm font-semibold text-slate-700">No study activity in this period</p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Start a Pomodoro, custom countdown, or stopwatch session to track daily focus
                  hours.
                </p>
                <Link to="/focus" className="btn-secondary text-xs py-1.5 px-3 mt-4">
                  <Play className="w-3.5 h-3.5 text-primary-600" strokeWidth={2} aria-hidden="true" />
                  <span>Go to Focus Hub</span>
                </Link>
              </div>
            ) : (
              <div className="h-72 w-full pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={dailySeries}
                    margin={{ top: 12, right: 12, left: -18, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                    <XAxis
                      dataKey="day"
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      interval={activeRangeMeta.days > 14 ? 4 : 0}
                    />
                    <YAxis
                      stroke="#94a3b8"
                      fontSize={11}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={(v) => `${v}h`}
                    />
                    <Tooltip content={<DailyBarTooltip />} cursor={{ fill: 'rgba(241,245,249,0.8)' }} />
                    <ReferenceLine
                      y={dailyGoalHours}
                      stroke="#059669"
                      strokeDasharray="4 4"
                      strokeWidth={1.5}
                    />
                    <Bar
                      dataKey="hours"
                      name="Study Hours"
                      fill="#2563eb"
                      radius={[5, 5, 0, 0]}
                      maxBarSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>

          {/* Time of Day Distribution */}
          <SectionCard
            title="Time of Day Distribution"
            subtitle="When your logged focus sessions start across the 24-hour clock"
          >
            {rangeSessions.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">
                No sessions in this range to break down by time of day.
              </p>
            ) : (
              <div className="space-y-4">
                {timeOfDay.map((bucket) => {
                  const Icon = PERIOD_ICONS[bucket.period] || Clock
                  return (
                    <div key={bucket.period} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="inline-flex items-center gap-2 font-medium text-slate-700">
                          <Icon
                            className="w-3.5 h-3.5 text-slate-400 flex-shrink-0"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span>{bucket.label}</span>
                        </span>
                        <span className="font-mono font-semibold tabular-nums text-slate-900">
                          {formatDuration(bucket.seconds)}{' '}
                          <span className="text-slate-400 font-normal">({bucket.percent}%)</span>
                        </span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary-600 rounded-full transition-all duration-500"
                          style={{ width: `${bucket.percent}%` }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>
        </div>

        {/* Right Column (4 cols): Subject Distribution + Honest Insights */}
        <div className="lg:col-span-4 space-y-6">
          <SectionCard
            title="Subject Distribution"
            subtitle="Time share and session count by subject"
          >
            {subjectBreakdown.length === 0 ? (
              <div className="py-10 text-center">
                <PieIcon
                  className="w-7 h-7 text-slate-300 mx-auto mb-2"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-slate-700">No subject data yet</p>
                <p className="text-[11px] text-slate-400 mt-1">
                  Logged sessions will appear here grouped by subject.
                </p>
              </div>
            ) : (
              <>
                <div className="relative h-52 w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={subjectBreakdown}
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={80}
                        paddingAngle={subjectBreakdown.length > 1 ? 3 : 0}
                        dataKey="seconds"
                        nameKey="name"
                        stroke="none"
                      >
                        {subjectBreakdown.map((entry) => (
                          <Cell key={entry.subjectId} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<SubjectPieTooltip />} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                    <span className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                      {formatHours(totals.rangeSeconds)}
                    </span>
                    <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                      Total
                    </span>
                  </div>
                </div>

                {/* Tabular Breakdown List */}
                <div className="mt-3 pt-3 border-t border-slate-100 divide-y divide-slate-100">
                  {subjectBreakdown.map((item) => (
                    <div
                      key={item.subjectId}
                      className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: item.color }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <p className="font-medium text-slate-800 truncate">{item.name}</p>
                          <p className="font-mono text-[10px] tabular-nums text-slate-400">
                            {item.count} {item.count === 1 ? 'session' : 'sessions'}
                          </p>
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums flex-shrink-0">
                        <p className="font-semibold text-slate-900">{formatDuration(item.seconds)}</p>
                        <p className="text-[10px] text-slate-400">{item.percentage}%</p>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </SectionCard>

          {/* Data-Driven Study Insights */}
          <SectionCard
            title="Study Observations"
            subtitle="Computed directly from your recorded sessions"
          >
            {observations.length === 0 ? (
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200/80 text-center">
                <Sparkles
                  className="w-5 h-5 text-slate-400 mx-auto mb-2"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <p className="text-xs font-semibold text-slate-700">Not enough data yet</p>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  Log at least 2 sessions in this period to surface strongest-day, top-subject, and
                  peak-hour patterns.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {observations.map((obs) => (
                  <div
                    key={obs.id}
                    className="p-3.5 rounded-xl bg-[#F8FAFC] border border-slate-200/80"
                  >
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-primary-600 mb-1">
                      {obs.label}
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed">{obs.text}</p>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>
      </div>

      {/* Full Session History Log */}
      <SectionCard
        title="Session History Log"
        subtitle={`${filteredHistory.length} ${filteredHistory.length === 1 ? 'session' : 'sessions'} in ${activeRangeMeta.shortLabel.toLowerCase()}`}
        action={
          <div className="flex items-center gap-2">
            <Filter className="w-3.5 h-3.5 text-slate-400 hidden sm:block" strokeWidth={1.75} aria-hidden="true" />
            <label htmlFor="analytics-subject-filter" className="sr-only">
              Filter session history by subject
            </label>
            <select
              id="analytics-subject-filter"
              value={subjectFilter}
              onChange={(e) => {
                setSubjectFilter(e.target.value)
                setVisibleHistoryCount(20)
              }}
              className="px-3 py-1.5 bg-white border border-slate-200/90 rounded-lg text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-primary-600/20 focus:border-primary-600"
            >
              <option value="all">All Subjects</option>
              {filterSubjectOptions.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        }
      >
        {filteredHistory.length === 0 ? (
          <div className="py-10 text-center">
            <Clock className="w-7 h-7 text-slate-300 mx-auto mb-2" strokeWidth={1.5} aria-hidden="true" />
            <p className="text-sm font-semibold text-slate-700">No sessions match this filter</p>
            <p className="text-xs text-slate-500 mt-1">
              Switch time ranges, clear the subject filter, or complete a focus session.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 sm:-mx-6 px-5 sm:px-6">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[11px] font-mono uppercase tracking-wider text-slate-400">
                  <th className="pb-2.5 pr-4 font-semibold">Subject</th>
                  <th className="pb-2.5 pr-4 font-semibold hidden md:table-cell">Objective / Note</th>
                  <th className="pb-2.5 pr-4 font-semibold">Mode</th>
                  <th className="pb-2.5 pr-4 font-semibold">Completed</th>
                  <th className="pb-2.5 pr-4 font-semibold text-right">Duration</th>
                  <th className="pb-2.5 font-semibold text-right w-10">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredHistory.slice(0, visibleHistoryCount).map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                          style={{ backgroundColor: s.subjectColor || '#475569' }}
                          aria-hidden="true"
                        />
                        <span className="font-semibold text-slate-900 whitespace-nowrap">
                          {s.subjectName}
                        </span>
                      </div>
                      {s.taskTitle && (
                        <p className="text-[11px] text-slate-500 mt-0.5 md:hidden truncate max-w-[180px]">
                          {s.taskTitle}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-slate-600 hidden md:table-cell max-w-[260px] truncate">
                      {s.taskTitle || <span className="text-slate-300">—</span>}
                    </td>
                    <td className="py-3 pr-4">
                      <span className="badge-slate text-[10px] font-mono uppercase py-0.5">
                        {MODE_LABELS[s.mode] || s.mode}
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-mono text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
                      {formatHistoryDate(s.endedAt || s.startedAt)}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                      {formatDuration(s.durationSeconds)}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleDeleteSession(s.id)}
                        disabled={deletingId === s.id}
                        aria-label={`Delete ${s.subjectName} session`}
                        title="Delete session"
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {filteredHistory.length > visibleHistoryCount && (
              <div className="pt-4 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleHistoryCount((c) => c + 20)}
                  className="btn-secondary text-xs py-1.5 px-4"
                >
                  Show more ({filteredHistory.length - visibleHistoryCount} remaining)
                </button>
              </div>
            )}
          </div>
        )}
      </SectionCard>
    </div>
  )
}
