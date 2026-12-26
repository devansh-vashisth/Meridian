import { useState, useEffect, useCallback } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  ArrowLeft,
  Users,
  Lock,
  EyeOff,
  Flame,
  Clock,
  Calendar,
  CheckCircle2,
  BookOpen,
  Sparkles,
  Check,
  UserPlus,
  Shield,
  GraduationCap,
  Building2,
  ListChecks,
  RefreshCw,
  AlertCircle,
  Loader2,
  Radio,
  ArrowUpRight,
} from 'lucide-react'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import { useAuth } from '../context/AuthContext'
import { useStudy } from '../context/StudyContext'
import { useSocket } from '../hooks/useSocket'
import api from '../utils/api'
import { formatDuration } from '../utils/studyStats'
import { formatSeconds } from '../hooks/useTimer'
import GroupModeGate from '../components/GroupModeGate'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import StatCard from '../components/StatCard'

function getInitials(name, username) {
  const source = (name || username || 'FC').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

function HiddenMetricCard({ title, message }) {
  return (
    <section className="bg-slate-50/80 border border-dashed border-slate-200/90 rounded-2xl p-5 sm:p-6 flex items-start gap-3.5">
      <div className="w-9 h-9 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center flex-shrink-0">
        <EyeOff className="w-4 h-4 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
      </div>
      <div>
        <h2 className="font-display text-sm font-semibold text-slate-700">{title}</h2>
        <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
          {message || 'Hidden by user privacy settings.'}
        </p>
      </div>
    </section>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-end justify-between pb-4 border-b border-slate-200/70">
        <div className="space-y-2">
          <div className="h-3 w-24 rounded shimmer" />
          <div className="h-7 w-56 rounded-lg shimmer" />
        </div>
        <div className="h-9 w-32 rounded-xl shimmer" />
      </div>
      <div className="bg-white border border-slate-200/80 rounded-2xl p-6 h-28 shimmer" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-slate-200/80 rounded-2xl p-5 h-28 shimmer" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200/80 rounded-2xl h-72 shimmer" />
        <div className="lg:col-span-4 bg-white border border-slate-200/80 rounded-2xl h-72 shimmer" />
      </div>
    </div>
  )
}

function getVisibilityBadge(visibility) {
  if (visibility === 'public') return { label: 'Public Profile', cls: 'badge-green' }
  if (visibility === 'private') return { label: 'Private Profile', cls: 'badge-slate' }
  return { label: 'Friends Only', cls: 'badge-blue' }
}

export default function FriendDashboard() {
  const { id } = useParams()
  const { isAuthenticated, loading: authLoading } = useAuth()
  const { addToast } = useStudy()
  const { sendCheer, refreshFriendRequests } = useSocket()

  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState(null)

  const [cheered, setCheered] = useState(false)
  const [requestSending, setRequestSending] = useState(false)
  const [requestSent, setRequestSent] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const loadDashboard = useCallback(
    async ({ silent = false } = {}) => {
      if (!isAuthenticated || !id) return
      if (silent) setRefreshing(true)
      else setLoading(true)
      setError(null)

      try {
        const res = await api.get(`/users/${id}/dashboard`)
        setData(res)
      } catch (err) {
        setError({
          status: err?.status || 500,
          message: err?.message || 'Unable to load this study dashboard.',
        })
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [id, isAuthenticated]
  )

  useEffect(() => {
    if (isAuthenticated) {
      setRequestSent(false)
      loadDashboard()
    }
  }, [isAuthenticated, loadDashboard])

  // Local 1-second tick to smoothly interpolate live activity timer if studying
  const liveStatus = data?.stats?.liveActivity?.status
  useEffect(() => {
    if (liveStatus !== 'studying' && liveStatus !== 'break') return undefined
    const timer = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [liveStatus])

  const handleCheer = () => {
    if (!data?.user?.id) return
    const ok = sendCheer(data.user.id, 'Keep up the great focus!', (ack) => {
      if (ack?.ok) {
        setCheered(true)
        addToast({
          title: 'Cheer sent',
          description: `Sent live encouragement to ${data.user.name}.`,
          variant: 'success',
          duration: 3000,
        })
        setTimeout(() => setCheered(false), 2500)
      } else {
        addToast({
          title: 'Could not send cheer',
          description: ack?.error || 'Live cheer could not be delivered.',
          variant: 'error',
        })
      }
    })
    if (!ok) {
      addToast({
        title: 'Connecting to live server',
        description: 'Live connection is still initializing. Try again shortly.',
        variant: 'warning',
      })
    }
  }

  const handleSendFriendRequest = async () => {
    if (!data?.user?.username) return
    setRequestSending(true)
    try {
      const res = await api.post('/friends/request', { identifier: data.user.username })
      if (res?.autoAccepted) {
        addToast({
          title: 'Friend added',
          description: `You and ${data.user.name} are now friends.`,
          variant: 'success',
        })
        await loadDashboard({ silent: true })
      } else {
        setRequestSent(true)
        addToast({
          title: 'Friend request sent',
          description: `Sent a request to @${data.user.username}.`,
          variant: 'success',
        })
      }
      refreshFriendRequests()
    } catch (err) {
      if (err?.status === 409) {
        setRequestSent(true)
      }
      addToast({
        title: err?.status === 409 ? 'Already pending' : 'Request failed',
        description: err?.message || 'Could not send friend request.',
        variant: err?.status === 409 ? 'info' : 'error',
      })
    } finally {
      setRequestSending(false)
    }
  }

  if (authLoading) {
    return <DashboardSkeleton />
  }

  if (!isAuthenticated) {
    return (
      <GroupModeGate
        feature="Friend Dashboard"
        title="Sign in to view shared study dashboards"
        description="Friend study dashboards respect every student's visibility and metric toggles and require an authenticated Group Mode account."
        icon={Users}
      />
    )
  }

  if (loading) {
    return <DashboardSkeleton />
  }

  if (error || !data) {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Friends" title="Shared Study Dashboard">
          <Link to="/friends" className="btn-secondary text-xs py-2 px-3.5">
            <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
            Back to Friends
          </Link>
        </PageHeader>
        <SectionCard>
          <div className="py-10 text-center max-w-md mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-100 flex items-center justify-center mx-auto mb-3.5">
              <AlertCircle className="w-5 h-5 text-rose-600" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h2 className="font-display text-base font-semibold text-slate-900">
              {error?.status === 404 ? 'Student profile not found' : 'Could not load dashboard'}
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              {error?.message || 'Please check the link and try again.'}
            </p>
            <div className="flex items-center justify-center gap-2.5 mt-5">
              <button type="button" onClick={() => loadDashboard()} className="btn-secondary text-xs">
                Retry
              </button>
              <Link to="/friends" className="btn-primary text-xs">
                Back to Friends
              </Link>
            </div>
          </div>
        </SectionCard>
      </div>
    )
  }

  const { user: targetUser, relationship, canView, permissions, stats = {} } = data
  const visBadge = getVisibilityBadge(targetUser?.visibility)

  // Compute interpolated live timer if studying/on break
  const live = stats.liveActivity || null
  let liveTimerDisplay = null
  let liveTimerCaption = ''
  if (live && (live.status === 'studying' || live.status === 'break')) {
    const deltaSec = live.updatedAt
      ? Math.max(0, Math.floor((nowMs - new Date(live.updatedAt).getTime()) / 1000))
      : 0
    if (live.mode === 'stopwatch') {
      liveTimerDisplay = formatSeconds((Number(live.elapsedSeconds) || 0) + deltaSec)
      liveTimerCaption = 'elapsed'
    } else if (Number(live.remainingSeconds) > 0) {
      liveTimerDisplay = formatSeconds(Math.max(0, Number(live.remainingSeconds) - deltaSec))
      liveTimerCaption = 'remaining'
    } else if (Number(live.elapsedSeconds) > 0) {
      liveTimerDisplay = formatSeconds(Number(live.elapsedSeconds) + deltaSec)
      liveTimerCaption = 'elapsed'
    }
  } else if (live && live.status === 'paused') {
    if (live.mode === 'stopwatch' && Number(live.elapsedSeconds) > 0) {
      liveTimerDisplay = formatSeconds(live.elapsedSeconds)
      liveTimerCaption = 'paused'
    } else if (Number(live.remainingSeconds) > 0) {
      liveTimerDisplay = formatSeconds(live.remainingSeconds)
      liveTimerCaption = 'paused'
    }
  }

  const weeklySeries = Array.isArray(stats.weeklySeries) ? stats.weeklySeries : []
  const subjectBreakdown = Array.isArray(stats.subjectBreakdown) ? stats.subjectBreakdown : []
  const plannerSummary = stats.plannerSummary || null
  const plannerCompletionPct =
    plannerSummary && plannerSummary.totalTasks > 0
      ? Math.round((plannerSummary.completedTasks / plannerSummary.totalTasks) * 100)
      : 0

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Shared Study Dashboard"
        title={targetUser?.name || 'Study Profile'}
        subtitle={
          relationship === 'self'
            ? 'Previewing your shared dashboard view as visible to you.'
            : `Privacy-filtered study progress for @${targetUser?.username}.`
        }
        badge={<span className={`${visBadge.cls} text-[11px]`}>{visBadge.label}</span>}
      >
        <Link to="/friends" className="btn-secondary text-xs py-2 px-3">
          <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          Back to Friends
        </Link>
        {canView && (
          <button
            type="button"
            onClick={() => loadDashboard({ silent: true })}
            disabled={refreshing}
            className="btn-secondary text-xs py-2 px-3"
            aria-label="Refresh dashboard"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-primary-600' : 'text-slate-500'}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            Refresh
          </button>
        )}
      </PageHeader>

      {/* Profile Header Card */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4 min-w-0">
          <div className="w-14 h-14 rounded-2xl bg-slate-900 text-white font-display font-bold text-lg flex items-center justify-center flex-shrink-0">
            {getInitials(targetUser?.name, targetUser?.username)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-lg font-bold text-slate-900 truncate">
                {targetUser?.name}
              </h2>
              <span className="font-mono text-xs text-slate-500">@{targetUser?.username}</span>
              {relationship === 'friend' && <span className="badge-green text-[11px]">Friend</span>}
              {relationship === 'self' && <span className="badge-blue text-[11px]">You</span>}
            </div>
            <div className="flex items-center gap-3 flex-wrap mt-1.5 text-xs text-slate-600">
              {targetUser?.fieldOfStudy && (
                <span className="inline-flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                  {targetUser.fieldOfStudy}
                </span>
              )}
              {targetUser?.institution && (
                <span className="inline-flex items-center gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                  {targetUser.institution}
                </span>
              )}
              {!targetUser?.fieldOfStudy && !targetUser?.institution && (
                <span className="text-slate-400">FocusClock Group Member</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {relationship === 'friend' && (
            <button
              type="button"
              onClick={handleCheer}
              className={`btn-primary text-xs py-2 px-4 ${
                cheered ? 'bg-emerald-600 hover:bg-emerald-700' : ''
              }`}
            >
              {cheered ? (
                <>
                  <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                  Cheered
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  Send Cheer
                </>
              )}
            </button>
          )}
          {relationship === 'none' && targetUser?.visibility !== 'private' && (
            <button
              type="button"
              disabled={requestSending || requestSent}
              onClick={handleSendFriendRequest}
              className="btn-primary text-xs py-2 px-4"
            >
              {requestSending ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : requestSent ? (
                <Check className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              ) : (
                <UserPlus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              )}
              {requestSent ? 'Request Sent' : 'Send Friend Request'}
            </button>
          )}
          {relationship === 'self' && (
            <Link to="/settings" className="btn-secondary text-xs py-2 px-3.5">
              <Shield className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              Edit Privacy Settings
            </Link>
          )}
        </div>
      </div>

      {/* LOCKED VIEW WHEN !canView */}
      {!canView ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl p-8 sm:p-12 shadow-card text-center max-w-2xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200/80 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5 text-slate-600" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2 className="font-display text-xl font-bold text-slate-900">
            {targetUser?.visibility === 'private'
              ? 'This dashboard is private'
              : 'Friends-only study dashboard'}
          </h2>
          <p className="text-sm text-slate-600 mt-2 leading-relaxed max-w-md mx-auto">
            {targetUser?.visibility === 'private'
              ? `@${targetUser?.username} has set their profile to Private. Study metrics, streaks, and live activity are hidden from other members.`
              : `Send a friend request to @${targetUser?.username} to view their shared study stats once they accept.`}
          </p>

          <div className="flex items-center justify-center gap-3 mt-6 flex-wrap">
            {targetUser?.visibility !== 'private' && relationship === 'none' && (
              <button
                type="button"
                disabled={requestSending || requestSent}
                onClick={handleSendFriendRequest}
                className="btn-primary text-sm px-5 py-2.5"
              >
                {requestSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : requestSent ? (
                  <Check className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                ) : (
                  <UserPlus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                )}
                {requestSent ? 'Friend Request Pending' : 'Send Friend Request'}
              </button>
            )}
            <Link to="/friends" className="btn-secondary text-sm px-5 py-2.5">
              Return to Friends
            </Link>
          </div>
        </div>
      ) : (
        /* PERMITTED DASHBOARD SECTIONS */
        <div className="space-y-6">
          {/* Row 1: Current Activity + Study Streak */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Current Activity (7 cols) */}
            <div className="lg:col-span-7">
              {permissions?.showCurrentSubject ? (
                <SectionCard
                  title="Current Activity"
                  subtitle="Real-time focus status and active subject"
                  className="h-full"
                >
                  {!live ? (
                    <div className="flex items-center gap-3.5 py-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-100 border border-slate-200/80 flex items-center justify-center flex-shrink-0">
                        <Radio className="w-4 h-4 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <div>
                        <span className="badge-slate text-xs">Offline</span>
                        <p className="text-xs text-slate-500 mt-1">
                          Not currently connected to a live FocusClock session.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 py-1">
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={
                              live.status === 'studying'
                                ? 'badge-green'
                                : live.status === 'break' || live.status === 'paused'
                                  ? 'badge-amber'
                                  : 'badge-slate'
                            }
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                live.status === 'studying'
                                  ? 'bg-emerald-500 animate-pulse'
                                  : live.status === 'break' || live.status === 'paused'
                                    ? 'bg-amber-500'
                                    : 'bg-slate-400'
                              }`}
                            />
                            {live.status === 'studying'
                              ? 'Studying Now'
                              : live.status === 'break'
                                ? 'On Break'
                                : live.status === 'paused'
                                  ? 'Paused'
                                  : 'Online · Idle'}
                          </span>
                          {live.mode && (
                            <span className="badge-slate capitalize text-[11px]">{live.mode}</span>
                          )}
                        </div>

                        <p className="font-display text-lg font-semibold text-slate-900 truncate">
                          {live.subjectName || 'No active subject selected'}
                        </p>

                        {live.roomId && live.roomName && (
                          <Link
                            to={`/rooms/${live.roomId}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
                          >
                            Studying in {live.roomName}
                            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                          </Link>
                        )}
                      </div>

                      {liveTimerDisplay && (
                        <div className="px-4 py-3 rounded-xl bg-slate-50 border border-slate-200/80 text-left sm:text-right flex-shrink-0">
                          <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 leading-none">
                            {liveTimerDisplay}
                          </p>
                          <p className="text-[11px] font-mono uppercase tracking-wider text-slate-500 mt-1">
                            {liveTimerCaption}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </SectionCard>
              ) : (
                <HiddenMetricCard
                  title="Current Activity"
                  message="Current subject and live status are hidden by this student."
                />
              )}
            </div>

            {/* Study Streak (5 cols) */}
            <div className="lg:col-span-5">
              {permissions?.showStreak ? (
                <div className="grid grid-cols-2 gap-4 h-full">
                  <StatCard
                    icon={Flame}
                    label="Current Streak"
                    value={`${stats.currentStreak ?? 0}d`}
                    sub={stats.studiedToday ? 'Studied today' : 'Pending today'}
                    color="amber"
                  />
                  <StatCard
                    icon={CheckCircle2}
                    label="Best Streak"
                    value={`${stats.bestStreak ?? 0}d`}
                    sub="Personal record"
                    color="green"
                  />
                </div>
              ) : (
                <HiddenMetricCard
                  title="Study Streak"
                  message="Streak history is hidden by this student."
                />
              )}
            </div>
          </div>

          {/* Row 2: Total & Weekly Time + 7-Day AreaChart */}
          {permissions?.showTotalTime ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard
                  icon={Clock}
                  label="Today's Focus"
                  value={formatDuration(stats.todaySeconds ?? 0)}
                  sub={`Goal: ${targetUser?.dailyGoalHours ?? 4}h/day`}
                  color="blue"
                />
                <StatCard
                  icon={Calendar}
                  label="This Week (7d)"
                  value={formatDuration(stats.weekSeconds ?? 0)}
                  sub="Rolling 7 days"
                  color="green"
                />
                <StatCard
                  icon={BookOpen}
                  label="All-Time Focus"
                  value={formatDuration(stats.allTimeSeconds ?? 0)}
                  sub="Total logged"
                  color="purple"
                />
                <StatCard
                  icon={CheckCircle2}
                  label="Completed Sessions"
                  value={String(stats.completedSessions ?? 0)}
                  sub="Sessions >= 1 min"
                  color="slate"
                />
              </div>

              <SectionCard
                title="7-Day Study Activity"
                subtitle="Daily logged focus hours over the past 7 days"
              >
                {weeklySeries.length === 0 ? (
                  <p className="text-sm text-slate-500 py-8 text-center">
                    No focus hours logged in the last 7 days.
                  </p>
                ) : (
                  <div className="h-64 w-full pt-2">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={weeklySeries}
                        margin={{ top: 8, right: 12, left: -18, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient id="friendWeeklyFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563EB" stopOpacity={0.18} />
                            <stop offset="95%" stopColor="#2563EB" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                        <XAxis
                          dataKey="day"
                          stroke="#94a3b8"
                          fontSize={12}
                          tickLine={false}
                          axisLine={false}
                        />
                        <YAxis
                          stroke="#94a3b8"
                          fontSize={12}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v) => `${v}h`}
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#ffffff',
                            borderRadius: '0.75rem',
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 4px 14px rgba(15, 23, 42, 0.08)',
                            fontSize: '12px',
                          }}
                          formatter={(val, _name, item) => [
                            `${formatDuration(item?.payload?.seconds || Math.round(val * 3600))} (${val}h)`,
                            'Focus Time',
                          ]}
                        />
                        <Area
                          type="monotone"
                          dataKey="hours"
                          stroke="#2563EB"
                          strokeWidth={2}
                          fill="url(#friendWeeklyFill)"
                          activeDot={{ r: 5, fill: '#2563EB', stroke: '#ffffff', strokeWidth: 2 }}
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </SectionCard>
            </div>
          ) : (
            <HiddenMetricCard
              title="Total & Weekly Study Time"
              message="Today, weekly, all-time totals and the 7-day trend chart are hidden by this student."
            />
          )}

          {/* Row 3: Subject Breakdown + Planner Summary */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Subject Breakdown (7 cols) */}
            <div className="lg:col-span-7">
              {permissions?.showSubjectBreakdown ? (
                <SectionCard
                  title="Subject Breakdown"
                  subtitle="Distribution of logged study time by subject"
                  className="h-full"
                >
                  {subjectBreakdown.length === 0 ? (
                    <div className="py-10 text-center">
                      <BookOpen className="w-6 h-6 text-slate-300 mx-auto mb-2" strokeWidth={1.5} aria-hidden="true" />
                      <p className="text-sm font-medium text-slate-600">No subjects logged yet</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Subject breakdown appears once study sessions are recorded.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
                      <div className="sm:col-span-5 h-52">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={subjectBreakdown}
                              cx="50%"
                              cy="50%"
                              innerRadius={52}
                              outerRadius={76}
                              paddingAngle={3}
                              dataKey="seconds"
                              nameKey="name"
                            >
                              {subjectBreakdown.map((item, idx) => (
                                <Cell key={item.subjectId || item.name || idx} fill={item.color || '#2563EB'} />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{
                                backgroundColor: '#ffffff',
                                borderRadius: '0.75rem',
                                border: '1px solid #e2e8f0',
                                fontSize: '12px',
                              }}
                              formatter={(val) => [formatDuration(val), 'Study Time']}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="sm:col-span-7 space-y-3.5">
                        {subjectBreakdown.map((subj) => (
                          <div key={subj.subjectId || subj.name} className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2 text-xs">
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                  style={{ backgroundColor: subj.color || '#2563EB' }}
                                />
                                <span className="font-medium text-slate-800 truncate">
                                  {subj.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-2 font-mono tabular-nums flex-shrink-0">
                                <span className="font-semibold text-slate-900">
                                  {formatDuration(subj.seconds)}
                                </span>
                                <span className="text-slate-400 w-9 text-right">
                                  {subj.percentage}%
                                </span>
                              </div>
                            </div>
                            <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{
                                  width: `${Math.max(2, subj.percentage)}%`,
                                  backgroundColor: subj.color || '#2563EB',
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </SectionCard>
              ) : (
                <HiddenMetricCard
                  title="Subject Breakdown"
                  message="Subject-wise distribution is hidden by this student."
                />
              )}
            </div>

            {/* Planner Summary (5 cols) */}
            <div className="lg:col-span-5">
              {permissions?.showPlannerSummary ? (
                <SectionCard
                  title="Planner Summary"
                  subtitle="Active and completed study tasks"
                  className="h-full"
                >
                  {!plannerSummary || plannerSummary.totalTasks === 0 ? (
                    <div className="py-10 text-center">
                      <ListChecks className="w-6 h-6 text-slate-300 mx-auto mb-2" strokeWidth={1.5} aria-hidden="true" />
                      <p className="text-sm font-medium text-slate-600">No study tasks yet</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        Tasks added to their planner will summarize here.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div className="grid grid-cols-3 gap-2.5">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-center">
                          <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                            {plannerSummary.pendingTasks}
                          </p>
                          <p className="text-[11px] text-slate-500">Active</p>
                        </div>
                        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-center">
                          <p className="font-mono text-lg font-semibold tabular-nums text-emerald-700">
                            {plannerSummary.completedTasks}
                          </p>
                          <p className="text-[11px] text-emerald-700">Done</p>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70 text-center">
                          <p className="font-mono text-lg font-semibold tabular-nums text-slate-900">
                            {plannerCompletionPct}%
                          </p>
                          <p className="text-[11px] text-slate-500">Complete</p>
                        </div>
                      </div>

                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-primary-600 rounded-full transition-all duration-500"
                          style={{ width: `${plannerCompletionPct}%` }}
                        />
                      </div>

                      {Array.isArray(plannerSummary.upcomingTasks) &&
                        plannerSummary.upcomingTasks.length > 0 && (
                          <div className="space-y-2 pt-1">
                            <p className="text-[11px] font-mono uppercase tracking-wider text-slate-400 font-semibold">
                              Upcoming Tasks
                            </p>
                            <ul className="space-y-2">
                              {plannerSummary.upcomingTasks.map((t) => (
                                <li
                                  key={t.id}
                                  className="p-2.5 rounded-xl bg-slate-50/80 border border-slate-200/70 flex items-center justify-between gap-2"
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-semibold text-slate-800 truncate">
                                      {t.title}
                                    </p>
                                    <p className="text-[11px] text-slate-500 truncate">
                                      {t.subjectName}
                                      {t.dueDate ? ` · Due ${t.dueDate}` : ''}
                                    </p>
                                  </div>
                                  <span className="font-mono text-[11px] tabular-nums text-slate-600 bg-white border border-slate-200/80 px-2 py-0.5 rounded-md flex-shrink-0">
                                    {t.completedPomodoros}/{t.pomodoros}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                    </div>
                  )}
                </SectionCard>
              ) : (
                <HiddenMetricCard
                  title="Planner Summary"
                  message="Task progress and upcoming items are hidden by this student."
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
