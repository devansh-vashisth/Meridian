import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { Link } from 'react-router-dom'
import {
  Users,
  UserPlus,
  Search,
  Copy,
  Check,
  Sparkles,
  Flame,
  Trophy,
  Lock,
  ExternalLink,
  X,
  UserCheck,
  UserMinus,
  Send,
  RefreshCw,
  Shield,
  BookOpen,
  Compass,
  Award,
  AlertCircle,
  Loader2,
} from 'lucide-react'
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

function getPresenceMeta(friend) {
  const allowed = Boolean(friend?.canViewDashboard && friend?.permissions?.showCurrentSubject)
  if (!allowed) {
    return {
      key: 'hidden',
      label: 'Activity hidden',
      dotClass: 'bg-slate-300',
      badgeClass: 'badge-slate',
      isStudying: false,
      detail: 'Activity hidden by privacy settings',
      timerText: null,
      roomId: null,
      roomName: null,
    }
  }

  const live = friend?.liveActivity
  if (!live) {
    return {
      key: 'offline',
      label: 'Offline',
      dotClass: 'bg-slate-300',
      badgeClass: 'badge-slate',
      isStudying: false,
      detail: 'Not currently active',
      timerText: null,
      roomId: null,
      roomName: null,
    }
  }

  const subjectText = live.subjectName ? live.subjectName : 'General Focus'
  const timerText =
    live.mode === 'stopwatch'
      ? live.elapsedSeconds > 0
        ? formatSeconds(live.elapsedSeconds)
        : null
      : live.remainingSeconds > 0
        ? formatSeconds(live.remainingSeconds)
        : live.elapsedSeconds > 0
          ? formatSeconds(live.elapsedSeconds)
          : null

  if (live.status === 'studying') {
    return {
      key: 'studying',
      label: 'Studying',
      dotClass: 'bg-emerald-500 ring-2 ring-emerald-100',
      badgeClass: 'badge-green',
      isStudying: true,
      detail: subjectText,
      timerText,
      roomId: live.roomId || null,
      roomName: live.roomName || null,
    }
  }

  if (live.status === 'break') {
    return {
      key: 'break',
      label: 'On Break',
      dotClass: 'bg-amber-400 ring-2 ring-amber-100',
      badgeClass: 'badge-amber',
      isStudying: false,
      detail: live.subjectName ? `Break · ${live.subjectName}` : 'Taking a study break',
      timerText,
      roomId: live.roomId || null,
      roomName: live.roomName || null,
    }
  }

  if (live.status === 'paused') {
    return {
      key: 'paused',
      label: 'Paused',
      dotClass: 'bg-amber-400',
      badgeClass: 'badge-amber',
      isStudying: false,
      detail: live.subjectName ? `Paused · ${live.subjectName}` : 'Timer paused',
      timerText,
      roomId: live.roomId || null,
      roomName: live.roomName || null,
    }
  }

  return {
    key: 'idle',
    label: 'Online',
    dotClass: 'bg-slate-400',
    badgeClass: 'badge-slate',
    isStudying: false,
    detail: 'Online · Idle',
    timerText: null,
    roomId: live.roomId || null,
    roomName: live.roomName || null,
  }
}

function FriendsSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-end justify-between pb-4 border-b border-slate-200/70">
        <div className="space-y-2">
          <div className="h-3 w-20 rounded shimmer" />
          <div className="h-7 w-52 rounded-lg shimmer" />
          <div className="h-4 w-72 rounded shimmer" />
        </div>
        <div className="h-10 w-32 rounded-xl shimmer" />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3">
            <div className="w-9 h-9 rounded-xl shimmer" />
            <div className="h-7 w-24 rounded shimmer" />
            <div className="h-3.5 w-32 rounded shimmer" />
          </div>
        ))}
      </div>
      <div className="space-y-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="bg-white border border-slate-200/80 rounded-2xl p-4 h-20 shimmer" />
        ))}
      </div>
    </div>
  )
}

export default function Friends() {
  const { user, isAuthenticated, loading: authLoading } = useAuth()
  const { addToast } = useStudy()
  const { connected, sendCheer, refreshFriendRequests } = useSocket()

  const [activeTab, setActiveTab] = useState('friends') // 'friends' | 'requests' | 'leaderboard'
  const [friends, setFriends] = useState([])
  const [incomingRequests, setIncomingRequests] = useState([])
  const [outgoingRequests, setOutgoingRequests] = useState([])
  const [leaderboard, setLeaderboard] = useState([])
  const [myRank, setMyRank] = useState(null)

  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')

  const [filterQuery, setFilterQuery] = useState('')
  const [copiedCode, setCopiedCode] = useState(false)
  const [cheeredMap, setCheeredMap] = useState({})
  const [confirmRemoveId, setConfirmRemoveId] = useState(null)
  const [busyActionId, setBusyActionId] = useState(null)

  // Add Friend Drawer/Modal state
  const [addOpen, setAddOpen] = useState(false)
  const [inviteIdentifier, setInviteIdentifier] = useState('')
  const [inviteLoading, setInviteLoading] = useState(false)
  const [inviteFeedback, setInviteFeedback] = useState(null) // { type: 'success'|'error', text }

  // Public Discovery search state
  const [discoverQuery, setDiscoverQuery] = useState('')
  const [discoverResults, setDiscoverResults] = useState([])
  const [discoverLoading, setDiscoverLoading] = useState(false)
  const [discoverSearched, setDiscoverSearched] = useState(false)
  const [discoverBusyId, setDiscoverBusyId] = useState(null)
  const discoverTimerRef = useRef(null)

  const loadData = useCallback(
    async ({ silent = false } = {}) => {
      if (!isAuthenticated) return
      if (silent) setRefreshing(true)
      else setLoading(true)
      setLoadError('')

      try {
        const [friendsData, lbData] = await Promise.all([
          api.get('/friends'),
          api.get('/friends/leaderboard'),
        ])

        setFriends(Array.isArray(friendsData?.friends) ? friendsData.friends : [])
        setIncomingRequests(
          Array.isArray(friendsData?.incomingRequests) ? friendsData.incomingRequests : []
        )
        setOutgoingRequests(
          Array.isArray(friendsData?.outgoingRequests) ? friendsData.outgoingRequests : []
        )
        setLeaderboard(Array.isArray(lbData?.leaderboard) ? lbData.leaderboard : [])
        setMyRank(lbData?.myRank ?? null)
      } catch (err) {
        setLoadError(err?.message || 'Unable to load your friends and rankings.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [isAuthenticated]
  )

  useEffect(() => {
    if (isAuthenticated) {
      loadData()
    }
  }, [isAuthenticated, loadData])

  // Periodic gentle refresh for live presence while on the page
  useEffect(() => {
    if (!isAuthenticated) return undefined
    const interval = setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadData({ silent: true })
      }
    }, 30000)
    return () => clearInterval(interval)
  }, [isAuthenticated, loadData])

  // Close Add Friend modal on Escape
  useEffect(() => {
    if (!addOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setAddOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [addOpen])

  // Debounced public profile discovery search
  useEffect(() => {
    if (!addOpen || !isAuthenticated) return undefined
    if (discoverTimerRef.current) clearTimeout(discoverTimerRef.current)

    const trimmed = discoverQuery.trim()
    if (!trimmed) {
      setDiscoverResults([])
      setDiscoverSearched(false)
      setDiscoverLoading(false)
      return undefined
    }

    setDiscoverLoading(true)
    discoverTimerRef.current = setTimeout(async () => {
      try {
        const data = await api.get(`/friends/search?q=${encodeURIComponent(trimmed)}`)
        setDiscoverResults(Array.isArray(data?.users) ? data.users : [])
        setDiscoverSearched(true)
      } catch (err) {
        addToast({
          title: 'Search unavailable',
          description: err?.message || 'Could not search public profiles.',
          variant: 'error',
        })
      } finally {
        setDiscoverLoading(false)
      }
    }, 280)

    return () => {
      if (discoverTimerRef.current) clearTimeout(discoverTimerRef.current)
    }
  }, [discoverQuery, addOpen, isAuthenticated, addToast])

  const handleCopyFriendCode = async () => {
    if (!user?.friendCode) return
    try {
      await navigator.clipboard.writeText(user.friendCode)
      setCopiedCode(true)
      addToast({
        title: 'Friend code copied',
        description: `${user.friendCode} is ready to share.`,
        variant: 'success',
        duration: 2500,
      })
      setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      addToast({
        title: 'Friend code',
        description: `Share code: ${user.friendCode}`,
        variant: 'info',
      })
    }
  }

  const handleDirectInvite = async (e) => {
    e.preventDefault()
    const clean = inviteIdentifier.trim()
    if (!clean) return
    setInviteLoading(true)
    setInviteFeedback(null)

    try {
      const res = await api.post('/friends/request', { identifier: clean })
      const targetName = res?.friendship?.user?.name || clean
      const autoAccepted = Boolean(res?.autoAccepted)
      setInviteFeedback({
        type: 'success',
        text: autoAccepted
          ? `${targetName} had already requested you — you are now friends.`
          : `Friend request sent to ${targetName}.`,
      })
      setInviteIdentifier('')
      addToast({
        title: autoAccepted ? 'Friend added' : 'Request sent',
        description: autoAccepted
          ? `You and ${targetName} are now study friends.`
          : `Waiting for ${targetName} to accept your request.`,
        variant: 'success',
      })
      await loadData({ silent: true })
      refreshFriendRequests()
    } catch (err) {
      setInviteFeedback({
        type: 'error',
        text: err?.message || 'Could not send friend request.',
      })
    } finally {
      setInviteLoading(false)
    }
  }

  const handleDiscoverAdd = async (profile) => {
    setDiscoverBusyId(profile.id)
    try {
      const res = await api.post('/friends/request', { identifier: profile.username })
      const autoAccepted = Boolean(res?.autoAccepted)
      setDiscoverResults((prev) =>
        prev.map((item) =>
          item.id === profile.id
            ? {
                ...item,
                relationship: autoAccepted ? 'friend' : 'pending_outgoing',
                friendshipId: res?.friendship?.friendshipId || item.friendshipId,
              }
            : item
        )
      )
      addToast({
        title: autoAccepted ? 'Friend added' : 'Friend request sent',
        description: autoAccepted
          ? `You are now friends with ${profile.name}.`
          : `Sent a request to @${profile.username}.`,
        variant: 'success',
      })
      await loadData({ silent: true })
      refreshFriendRequests()
    } catch (err) {
      addToast({
        title: 'Could not send request',
        description: err?.message || 'Please try again.',
        variant: 'error',
      })
    } finally {
      setDiscoverBusyId(null)
    }
  }

  const handleRespondRequest = async (friendshipId, action, fromName) => {
    setBusyActionId(friendshipId)
    try {
      await api.patch(`/friends/${friendshipId}`, { action })
      addToast({
        title: action === 'accept' ? 'Friend request accepted' : 'Request declined',
        description:
          action === 'accept'
            ? `${fromName} has been added to your friends list.`
            : `Declined friend request from ${fromName}.`,
        variant: action === 'accept' ? 'success' : 'info',
      })
      await loadData({ silent: true })
      refreshFriendRequests()
      if (discoverResults.length > 0) {
        setDiscoverResults((prev) =>
          prev.map((item) =>
            item.friendshipId === friendshipId
              ? { ...item, relationship: action === 'accept' ? 'friend' : 'none' }
              : item
          )
        )
      }
    } catch (err) {
      addToast({
        title: 'Action failed',
        description: err?.message || 'Please try again.',
        variant: 'error',
      })
    } finally {
      setBusyActionId(null)
    }
  }

  const handleRemoveOrCancel = async (friendshipId, label, isCancel = false) => {
    setBusyActionId(friendshipId)
    try {
      await api.delete(`/friends/${friendshipId}`)
      setConfirmRemoveId(null)
      addToast({
        title: isCancel ? 'Request cancelled' : 'Friend removed',
        description: isCancel
          ? `Cancelled pending request to ${label}.`
          : `Removed ${label} from your friends list.`,
        variant: 'info',
      })
      await loadData({ silent: true })
      refreshFriendRequests()
    } catch (err) {
      addToast({
        title: 'Could not complete action',
        description: err?.message || 'Please try again.',
        variant: 'error',
      })
    } finally {
      setBusyActionId(null)
    }
  }

  const handleCheer = (friend) => {
    const friendId = friend.user.id
    const friendName = friend.user.name
    const sent = sendCheer(friendId, 'Keep going — great focus!', (ack) => {
      if (ack?.ok) {
        setCheeredMap((prev) => ({ ...prev, [friendId]: true }))
        addToast({
          title: 'Study cheer sent',
          description: `Sent live encouragement to ${friendName}.`,
          variant: 'success',
          duration: 3000,
        })
        setTimeout(() => {
          setCheeredMap((prev) => {
            const next = { ...prev }
            delete next[friendId]
            return next
          })
        }, 2500)
      } else {
        addToast({
          title: 'Could not send cheer',
          description: ack?.error || 'Live cheer could not be delivered.',
          variant: 'error',
        })
      }
    })

    if (!sent) {
      addToast({
        title: 'Live sync connecting',
        description: 'Wait a moment for the live connection to establish, then try again.',
        variant: 'warning',
      })
    }
  }

  const studyingNowCount = useMemo(
    () =>
      friends.filter(
        (f) =>
          f.canViewDashboard &&
          f.permissions?.showCurrentSubject &&
          f.liveActivity?.status === 'studying'
      ).length,
    [friends]
  )

  const selfExcludedByPrivacy =
    user?.privacy?.visibility === 'private' || user?.privacy?.showTotalTime === false

  const myLeaderboardEntry = useMemo(
    () => leaderboard.find((entry) => entry.isSelf) || null,
    [leaderboard]
  )

  const filteredFriends = useMemo(() => {
    const q = filterQuery.trim().toLowerCase()
    const list = !q
      ? friends
      : friends.filter((f) => {
          const name = (f.user?.name || '').toLowerCase()
          const uname = (f.user?.username || '').toLowerCase()
          const subj =
            f.canViewDashboard && f.permissions?.showCurrentSubject
              ? (f.liveActivity?.subjectName || '').toLowerCase()
              : ''
          return name.includes(q) || uname.includes(q) || subj.includes(q)
        })

    // Sort active studying friends to the top
    const order = { studying: 0, break: 1, paused: 2, idle: 3, offline: 4, hidden: 5 }
    return [...list].sort((a, b) => {
      const pa = getPresenceMeta(a)
      const pb = getPresenceMeta(b)
      if (order[pa.key] !== order[pb.key]) return order[pa.key] - order[pb.key]
      return (a.user?.name || '').localeCompare(b.user?.name || '')
    })
  }, [friends, filterQuery])

  if (authLoading) {
    return <FriendsSkeleton />
  }

  if (!isAuthenticated) {
    return (
      <GroupModeGate
        feature="Group Mode · Friends"
        title="Sign in to connect with study friends"
        description="Add friends via Friend Code or username, view privacy-controlled study dashboards, join private rooms, and send real-time study cheers."
        icon={Users}
      />
    )
  }

  if (loading) {
    return <FriendsSkeleton />
  }

  const totalPendingRequests = incomingRequests.length + outgoingRequests.length

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Group Mode"
        title="Study Friends"
        subtitle="Stay accountable with privacy-first study dashboards, live presence, and weekly rankings."
      >
        <button
          type="button"
          onClick={() => loadData({ silent: true })}
          disabled={refreshing}
          className="btn-secondary text-xs py-2 px-3"
          aria-label="Refresh friends activity"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-primary-600' : 'text-slate-500'}`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          Refresh
        </button>
        <button
          type="button"
          onClick={() => {
            setInviteFeedback(null)
            setAddOpen(true)
          }}
          className="btn-primary text-xs py-2 px-3.5"
        >
          <UserPlus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          Add Friend
        </button>
      </PageHeader>

      {/* Shareable identity bar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-primary-600 text-white font-display font-bold text-sm flex items-center justify-center flex-shrink-0">
            {getInitials(user?.name, user?.username)}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <p className="text-sm font-semibold text-slate-900 truncate">{user?.name}</p>
              <span className="font-mono text-xs text-slate-500">@{user?.username}</span>
              <span className="badge-slate text-[11px] capitalize">
                {(user?.privacy?.visibility || 'friends_only').replace('_', ' ')}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Share your Friend Code so classmates can invite you directly.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {user?.friendCode && (
            <button
              type="button"
              onClick={handleCopyFriendCode}
              className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/90 transition-colors"
              title="Copy your friend code"
            >
              <span className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                Friend Code
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums tracking-wider text-slate-900">
                {user.friendCode}
              </span>
              {copiedCode ? (
                <Check className="w-4 h-4 text-emerald-600" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          )}
          <Link to="/settings" className="btn-ghost text-xs py-2 px-3">
            <Shield className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            Privacy
          </Link>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="bg-rose-50 border border-rose-200/80 rounded-2xl p-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 text-sm text-rose-800">
            <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{loadError}</span>
          </div>
          <button type="button" onClick={() => loadData()} className="btn-secondary text-xs py-1.5 px-3">
            Retry
          </button>
        </div>
      )}

      {/* Top 3 Real StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          icon={BookOpen}
          label="Friends Studying Now"
          value={String(studyingNowCount)}
          sub={connected ? 'Live presence active' : 'Connecting live sync'}
          color="green"
        />
        <StatCard
          icon={Trophy}
          label="Your Weekly Rank"
          value={
            selfExcludedByPrivacy
              ? 'Hidden'
              : myRank
                ? `#${myRank}`
                : '—'
          }
          sub={
            selfExcludedByPrivacy
              ? 'Excluded by your privacy settings'
              : myLeaderboardEntry
                ? `${formatDuration(myLeaderboardEntry.weekSeconds)} logged this week`
                : 'Log sessions to place'
          }
          color={selfExcludedByPrivacy ? 'slate' : 'blue'}
        />
        <StatCard
          icon={Users}
          label="Total Friends"
          value={String(friends.length)}
          sub={
            incomingRequests.length > 0
              ? `${incomingRequests.length} incoming ${incomingRequests.length === 1 ? 'request' : 'requests'}`
              : 'Accepted study partners'
          }
          color="slate"
        />
      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-slate-200/80 flex items-center gap-1 sm:gap-6 overflow-x-auto" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'friends'}
          onClick={() => setActiveTab('friends')}
          className={`inline-flex items-center gap-2 pb-3 px-2 sm:px-0.5 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'friends'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Users className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Friends</span>
          <span className="font-mono text-xs tabular-nums px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600">
            {friends.length}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'requests'}
          onClick={() => setActiveTab('requests')}
          className={`inline-flex items-center gap-2 pb-3 px-2 sm:px-0.5 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'requests'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <UserCheck className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Requests</span>
          <span
            className={`font-mono text-xs tabular-nums px-1.5 py-0.5 rounded-md ${
              incomingRequests.length > 0
                ? 'bg-primary-600 text-white'
                : 'bg-slate-100 text-slate-600'
            }`}
          >
            {totalPendingRequests}
          </span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'leaderboard'}
          onClick={() => setActiveTab('leaderboard')}
          className={`inline-flex items-center gap-2 pb-3 px-2 sm:px-0.5 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'leaderboard'
              ? 'border-primary-600 text-primary-600'
              : 'border-transparent text-slate-500 hover:text-slate-900'
          }`}
        >
          <Trophy className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          <span>Weekly Leaderboard</span>
        </button>
      </div>

      {/* TAB 1: FRIENDS DIRECTORY */}
      {activeTab === 'friends' && (
        <div className="space-y-4">
          {friends.length > 0 && (
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                type="text"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                placeholder="Filter friends by name, @username, or active subject..."
                aria-label="Filter friends"
                className="form-input pl-10"
              />
            </div>
          )}

          {friends.length === 0 ? (
            <SectionCard>
              <div className="py-10 text-center max-w-md mx-auto">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200/80 flex items-center justify-center mx-auto mb-3.5">
                  <Users className="w-5 h-5 text-slate-500" strokeWidth={1.75} aria-hidden="true" />
                </div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  No study friends yet
                </h2>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Invite classmates by exact username or Friend Code, or search public student profiles.
                </p>
                <div className="flex items-center justify-center gap-2.5 mt-5">
                  <button
                    type="button"
                    onClick={() => {
                      setInviteFeedback(null)
                      setAddOpen(true)
                    }}
                    className="btn-primary text-xs py-2.5 px-4"
                  >
                    <UserPlus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    Add Your First Friend
                  </button>
                </div>
              </div>
            </SectionCard>
          ) : filteredFriends.length === 0 ? (
            <SectionCard>
              <div className="py-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No friends match &ldquo;{filterQuery}&rdquo;
                </p>
                <button
                  type="button"
                  onClick={() => setFilterQuery('')}
                  className="btn-ghost text-xs mt-2"
                >
                  Clear filter
                </button>
              </div>
            </SectionCard>
          ) : (
            <div className="space-y-3">
              {filteredFriends.map((friend) => {
                const presence = getPresenceMeta(friend)
                const isCheered = Boolean(cheeredMap[friend.user.id])
                const isConfirmingRemove = confirmRemoveId === friend.friendshipId
                const isBusy = busyActionId === friend.friendshipId

                return (
                  <article
                    key={friend.friendshipId}
                    className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-card hover:border-slate-300/90 transition-colors"
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      {/* Identity & live presence */}
                      <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                        <div className="relative flex-shrink-0">
                          <div className="w-11 h-11 rounded-xl bg-slate-900 text-white font-display font-semibold text-sm flex items-center justify-center">
                            {getInitials(friend.user.name, friend.user.username)}
                          </div>
                          <span
                            className={`absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full border-2 border-white ${presence.dotClass}`}
                            title={presence.label}
                          />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <Link
                              to={`/friends/${friend.user.id}`}
                              className="font-display text-sm font-semibold text-slate-900 hover:text-primary-600 transition-colors truncate"
                            >
                              {friend.user.name}
                            </Link>
                            <span className="font-mono text-xs text-slate-500 truncate">
                              @{friend.user.username}
                            </span>
                            <span className={`${presence.badgeClass} text-[11px]`}>
                              {presence.key === 'hidden' && (
                                <Lock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                              )}
                              {presence.label}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap mt-1 text-xs text-slate-600">
                            <span className="truncate">{presence.detail}</span>
                            {presence.timerText && (
                              <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded">
                                {presence.timerText}
                              </span>
                            )}
                            {presence.roomId && presence.roomName && (
                              <Link
                                to={`/rooms/${presence.roomId}`}
                                className="text-primary-600 hover:text-primary-700 font-medium inline-flex items-center gap-1"
                              >
                                In {presence.roomName}
                              </Link>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Permitted stats + actions */}
                      <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                        {/* Privacy-filtered metrics */}
                        <div className="flex items-center gap-4 text-xs">
                          <div className="text-left lg:text-right">
                            <p className="text-[11px] text-slate-400 font-medium">This Week</p>
                            {friend.canViewDashboard &&
                            friend.permissions?.showTotalTime &&
                            friend.weekSeconds !== null ? (
                              <p className="font-mono font-semibold tabular-nums text-slate-900">
                                {formatDuration(friend.weekSeconds)}
                              </p>
                            ) : (
                              <p className="text-slate-400 inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                                Hidden
                              </p>
                            )}
                          </div>

                          <div className="w-px h-7 bg-slate-100" aria-hidden="true" />

                          <div className="text-left lg:text-right">
                            <p className="text-[11px] text-slate-400 font-medium">Streak</p>
                            {friend.canViewDashboard &&
                            friend.permissions?.showStreak &&
                            friend.streak !== null ? (
                              <p className="font-mono font-semibold tabular-nums text-slate-900 inline-flex items-center gap-1">
                                <Flame
                                  className="w-3.5 h-3.5 text-amber-500"
                                  strokeWidth={1.75}
                                  aria-hidden="true"
                                />
                                {friend.streak}d
                              </p>
                            ) : (
                              <p className="text-slate-400 inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                                Hidden
                              </p>
                            )}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/friends/${friend.user.id}`}
                            className="btn-secondary text-xs py-1.5 px-3"
                          >
                            Dashboard
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                          </Link>

                          <button
                            type="button"
                            onClick={() => handleCheer(friend)}
                            className={`btn-secondary text-xs py-1.5 px-3 ${
                              isCheered ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : ''
                            }`}
                          >
                            {isCheered ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                                Cheered
                              </>
                            ) : (
                              <>
                                <Sparkles className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                                Cheer
                              </>
                            )}
                          </button>

                          {isConfirmingRemove ? (
                            <div className="inline-flex items-center gap-1 bg-rose-50 border border-rose-200 rounded-xl px-2 py-1">
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() =>
                                  handleRemoveOrCancel(friend.friendshipId, friend.user.name, false)
                                }
                                className="text-xs font-semibold text-rose-700 hover:text-rose-800 px-1.5 py-0.5"
                              >
                                {isBusy ? 'Removing...' : 'Confirm'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmRemoveId(null)}
                                className="text-xs text-slate-500 hover:text-slate-800 px-1 py-0.5"
                                aria-label="Cancel removal"
                              >
                                <X className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveId(friend.friendshipId)}
                              className="p-2 rounded-xl text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                              title={`Remove ${friend.user.name}`}
                              aria-label={`Remove ${friend.user.name} from friends`}
                            >
                              <UserMinus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REQUESTS */}
      {activeTab === 'requests' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Incoming */}
          <SectionCard
            title={`Incoming Requests (${incomingRequests.length})`}
            subtitle="Accept to share privacy-controlled study dashboards and study rooms."
          >
            {incomingRequests.length === 0 ? (
              <div className="py-8 text-center">
                <UserCheck className="w-6 h-6 text-slate-300 mx-auto mb-2" strokeWidth={1.5} aria-hidden="true" />
                <p className="text-sm font-medium text-slate-600">No incoming requests</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Share your Friend Code ({user?.friendCode}) to receive invites.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {incomingRequests.map((req) => {
                  const busy = busyActionId === req.friendshipId
                  return (
                    <div
                      key={req.friendshipId}
                      className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-primary-50 border border-primary-100 text-primary-700 font-display font-semibold text-xs flex items-center justify-center flex-shrink-0">
                          {getInitials(req.user?.name, req.user?.username)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {req.user?.name}
                          </p>
                          <p className="text-xs font-mono text-slate-500 truncate">
                            @{req.user?.username}
                            {req.user?.fieldOfStudy ? ` · ${req.user.fieldOfStudy}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleRespondRequest(req.friendshipId, 'accept', req.user?.name || 'student')
                          }
                          className="btn-primary text-xs py-1.5 px-3"
                        >
                          Accept
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            handleRespondRequest(req.friendshipId, 'decline', req.user?.name || 'student')
                          }
                          className="btn-secondary text-xs py-1.5 px-3"
                        >
                          Decline
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>

          {/* Outgoing */}
          <SectionCard
            title={`Outgoing Pending (${outgoingRequests.length})`}
            subtitle="Friend invitations awaiting a response."
          >
            {outgoingRequests.length === 0 ? (
              <div className="py-8 text-center">
                <Send className="w-6 h-6 text-slate-300 mx-auto mb-2" strokeWidth={1.5} aria-hidden="true" />
                <p className="text-sm font-medium text-slate-600">No outgoing requests</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Use Add Friend to invite classmates by username or Friend Code.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {outgoingRequests.map((req) => {
                  const busy = busyActionId === req.friendshipId
                  return (
                    <div
                      key={req.friendshipId}
                      className="py-3.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-slate-100 border border-slate-200/80 text-slate-700 font-display font-semibold text-xs flex items-center justify-center flex-shrink-0">
                          {getInitials(req.user?.name, req.user?.username)}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">
                            {req.user?.name}
                          </p>
                          <p className="text-xs font-mono text-slate-500 truncate">
                            @{req.user?.username}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          handleRemoveOrCancel(req.friendshipId, req.user?.name || 'student', true)
                        }
                        className="btn-ghost text-xs py-1.5 px-3 text-slate-600 hover:text-rose-600 hover:bg-rose-50"
                      >
                        Cancel
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </SectionCard>
        </div>
      )}

      {/* TAB 3: WEEKLY LEADERBOARD */}
      {activeTab === 'leaderboard' && (
        <SectionCard
          title="Weekly Study Leaderboard"
          subtitle="Rolling 7-day focus time across you and accepted study friends."
          action={
            <Link to="/settings" className="btn-ghost text-xs py-1.5 px-2.5">
              <Shield className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              Privacy Controls
            </Link>
          }
        >
          {/* Explicit subtle privacy notice */}
          <div className="mb-5 p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-slate-500 flex-shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
            <p className="text-xs text-slate-600 leading-relaxed">
              Privacy-filtered rankings: friends who turn off <strong className="font-semibold text-slate-800">Total Study Time</strong> or set their profile to <strong className="font-semibold text-slate-800">Private</strong> are automatically excluded.
              {selfExcludedByPrivacy && (
                <span className="text-amber-700 font-medium">
                  {' '}Your own profile currently hides study time from others&apos; leaderboards.
                </span>
              )}
            </p>
          </div>

          {leaderboard.length === 0 ? (
            <div className="py-10 text-center">
              <Trophy className="w-6 h-6 text-slate-300 mx-auto mb-2" strokeWidth={1.5} aria-hidden="true" />
              <p className="text-sm font-medium text-slate-700">No leaderboard entries yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Complete a study session or add friends to start comparing weekly focus hours.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {leaderboard.map((entry) => {
                const isTop3 = entry.rank <= 3
                const rankBadgeStyle =
                  entry.rank === 1
                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                    : entry.rank === 2
                      ? 'bg-slate-100 text-slate-700 border-slate-300'
                      : entry.rank === 3
                        ? 'bg-orange-50 text-orange-800 border-orange-200'
                        : 'bg-white text-slate-500 border-slate-200/80'

                return (
                  <div
                    key={entry.user.id}
                    className={`py-3.5 px-3 -mx-3 rounded-xl flex items-center justify-between gap-4 transition-colors ${
                      entry.isSelf ? 'bg-primary-50/50' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-lg border font-mono text-xs font-semibold tabular-nums flex items-center justify-center flex-shrink-0 ${rankBadgeStyle}`}
                        aria-label={`Rank ${entry.rank}`}
                      >
                        {isTop3 ? (
                          <Award className="w-3.5 h-3.5 mr-0.5" strokeWidth={1.75} aria-hidden="true" />
                        ) : null}
                        {entry.rank}
                      </div>

                      <div
                        className={`w-9 h-9 rounded-xl font-display font-semibold text-xs flex items-center justify-center flex-shrink-0 ${
                          entry.isSelf
                            ? 'bg-primary-600 text-white'
                            : 'bg-slate-100 text-slate-700 border border-slate-200/80'
                        }`}
                      >
                        {getInitials(entry.user.name, entry.user.username)}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Link
                            to={`/friends/${entry.user.id}`}
                            className="text-sm font-semibold text-slate-900 hover:text-primary-600 truncate transition-colors"
                          >
                            {entry.user.name}
                          </Link>
                          {entry.isSelf && (
                            <span className="badge-blue text-[10px] py-0 px-1.5">You</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 text-xs text-slate-500 mt-0.5">
                          <span className="font-mono">@{entry.user.username}</span>
                          {entry.streak !== null ? (
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-600">
                              <Flame className="w-3 h-3 text-amber-500" strokeWidth={1.75} aria-hidden="true" />
                              {entry.streak}d
                            </span>
                          ) : (
                            <span className="text-slate-400">Streak hidden</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right flex-shrink-0">
                      <p className="font-mono text-sm font-semibold tabular-nums text-slate-900">
                        {formatDuration(entry.weekSeconds)}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums text-slate-500">
                        Today: {formatDuration(entry.todaySeconds)}
                      </p>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </SectionCard>
      )}

      {/* ADD FRIEND & PUBLIC DISCOVERY MODAL */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAddOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-friend-title"
            className="w-full max-w-xl bg-white border border-slate-200/90 rounded-2xl shadow-popover overflow-hidden max-h-[88vh] flex flex-col animate-slide-up"
          >
            {/* Modal header */}
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
              <div>
                <h2 id="add-friend-title" className="font-display text-base font-semibold text-slate-900">
                  Add Study Friend
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Send a direct request by username or Friend Code, or discover public profiles.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                aria-label="Close add friend dialog"
              >
                <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6">
              {/* Direct invite section */}
              <div>
                <form onSubmit={handleDirectInvite} className="space-y-3">
                  <label htmlFor="direct-invite-input" className="form-label">
                    Direct Invite (Username or Friend Code)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      id="direct-invite-input"
                      type="text"
                      value={inviteIdentifier}
                      onChange={(e) => setInviteIdentifier(e.target.value)}
                      placeholder="e.g. alex_chen or FC-9K4M2P"
                      className="form-input font-mono text-sm flex-1"
                      autoFocus
                    />
                    <button
                      type="submit"
                      disabled={inviteLoading || !inviteIdentifier.trim()}
                      className="btn-primary text-xs px-4 py-2.5 flex-shrink-0"
                    >
                      {inviteLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      Send Request
                    </button>
                  </div>
                </form>

                {inviteFeedback && (
                  <p
                    role="status"
                    className={`mt-2.5 text-xs font-medium px-3 py-2 rounded-xl border ${
                      inviteFeedback.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200/70'
                        : 'bg-rose-50 text-rose-700 border-rose-200/70'
                    }`}
                  >
                    {inviteFeedback.text}
                  </p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-5 space-y-3">
                <div className="flex items-center justify-between">
                  <label htmlFor="discover-public-input" className="form-label mb-0 inline-flex items-center gap-1.5">
                    <Compass className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                    Discover Public Profiles
                  </label>
                  <span className="text-[11px] text-slate-400">Public visibility only</span>
                </div>

                <div className="relative">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    id="discover-public-input"
                    type="text"
                    value={discoverQuery}
                    onChange={(e) => setDiscoverQuery(e.target.value)}
                    placeholder="Search students by name, @username, or code..."
                    className="form-input pl-10"
                  />
                </div>

                <div className="min-h-[120px]">
                  {discoverLoading ? (
                    <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin text-primary-600" aria-hidden="true" />
                      Searching public profiles...
                    </div>
                  ) : !discoverQuery.trim() ? (
                    <div className="py-6 text-center rounded-xl bg-slate-50 border border-dashed border-slate-200">
                      <p className="text-xs text-slate-500">
                        Start typing to find students who have opted into Public profile discovery.
                      </p>
                    </div>
                  ) : discoverSearched && discoverResults.length === 0 ? (
                    <div className="py-6 text-center rounded-xl bg-slate-50 border border-slate-200/70">
                      <p className="text-xs font-medium text-slate-600">
                        No public profiles matched &ldquo;{discoverQuery.trim()}&rdquo;
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1">
                        Friends-only and private profiles can still be added via Direct Invite above.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden">
                      {discoverResults.map((profile) => {
                        const busy = discoverBusyId === profile.id
                        return (
                          <div
                            key={profile.id}
                            className="p-3 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-9 h-9 rounded-xl bg-slate-900 text-white font-display font-semibold text-xs flex items-center justify-center flex-shrink-0">
                                {getInitials(profile.name, profile.username)}
                              </div>
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900 truncate">
                                  {profile.name}
                                </p>
                                <p className="text-xs text-slate-500 truncate">
                                  <span className="font-mono">@{profile.username}</span>
                                  {profile.fieldOfStudy ? ` · ${profile.fieldOfStudy}` : ''}
                                  {profile.institution ? ` · ${profile.institution}` : ''}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 flex-shrink-0">
                              <Link
                                to={`/friends/${profile.id}`}
                                onClick={() => setAddOpen(false)}
                                className="btn-ghost text-xs py-1.5 px-2.5"
                              >
                                Public Dashboard
                              </Link>

                              {profile.relationship === 'friend' ? (
                                <span className="badge-green text-xs py-1 px-2.5">Friends</span>
                              ) : profile.relationship === 'pending_outgoing' ? (
                                <span className="badge-slate text-xs py-1 px-2.5">Requested</span>
                              ) : profile.relationship === 'pending_incoming' ? (
                                <button
                                  type="button"
                                  disabled={busyActionId === profile.friendshipId}
                                  onClick={() =>
                                    handleRespondRequest(profile.friendshipId, 'accept', profile.name)
                                  }
                                  className="btn-primary text-xs py-1.5 px-3"
                                >
                                  Accept
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => handleDiscoverAdd(profile)}
                                  className="btn-primary text-xs py-1.5 px-3"
                                >
                                  {busy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <UserPlus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                                  )}
                                  Add Friend
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
