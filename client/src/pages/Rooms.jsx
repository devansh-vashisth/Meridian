import { useState, useEffect, useCallback, useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Video,
  Users,
  Plus,
  Lock,
  Globe,
  KeyRound,
  Copy,
  Check,
  ArrowRight,
  Timer,
  RefreshCw,
  X,
  Shield,
  Sparkles,
  AlertCircle,
  Loader2,
  Clock,
  Crown,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useStudy } from '../context/StudyContext'
import api from '../utils/api'
import GroupModeGate from '../components/GroupModeGate'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'

const CATEGORIES = ['Silent', 'Lofi', 'STEM', 'Exam', 'Custom']
const FILTER_CATEGORIES = ['All', ...CATEGORIES]

function getCategoryBadge(category) {
  switch (category) {
    case 'Silent':
      return 'badge-blue'
    case 'Lofi':
      return 'badge-purple'
    case 'STEM':
      return 'badge-green'
    case 'Exam':
      return 'badge-amber'
    default:
      return 'badge-slate'
  }
}

function RoomsSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex items-end justify-between pb-4 border-b border-slate-200/70">
        <div className="space-y-2">
          <div className="h-3 w-20 rounded shimmer" />
          <div className="h-7 w-48 rounded-lg shimmer" />
          <div className="h-4 w-72 rounded shimmer" />
        </div>
        <div className="h-10 w-32 rounded-xl shimmer" />
      </div>
      <div className="h-20 bg-white border border-slate-200/80 rounded-2xl shimmer" />
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="bg-white border border-slate-200/80 rounded-2xl h-48 shimmer" />
        ))}
      </div>
    </div>
  )
}

export default function Rooms() {
  const navigate = useNavigate()
  const { isAuthenticated, loading: authLoading } = useAuth()
  const { addToast } = useStudy()

  const [privateRooms, setPrivateRooms] = useState([])
  const [publicRooms, setPublicRooms] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [loadError, setLoadError] = useState('')

  // Category filter for public rooms
  const [categoryFilter, setCategoryFilter] = useState('All')

  // Join by Invite Code inline form
  const [inviteCode, setInviteCode] = useState('')
  const [joiningCode, setJoiningCode] = useState(false)
  const [joinError, setJoinError] = useState('')

  // Copied invite code feedback per roomId
  const [copiedId, setCopiedId] = useState(null)

  // Create Room modal
  const [createOpen, setCreateOpen] = useState(false)
  const [creating, setCreating] = useState(false)
  const [createError, setCreateError] = useState('')
  const [createdRoom, setCreatedRoom] = useState(null)

  const [formName, setFormName] = useState('')
  const [formDescription, setFormDescription] = useState('')
  const [formCategory, setFormCategory] = useState('Silent')
  const [formIsPrivate, setFormIsPrivate] = useState(true) // Default Private!
  const [formTimerMode, setFormTimerMode] = useState('individual') // Default Individual!
  const [formMaxParticipants, setFormMaxParticipants] = useState(25)

  const loadRooms = useCallback(
    async ({ silent = false } = {}) => {
      if (!isAuthenticated) return
      if (silent) setRefreshing(true)
      else setLoading(true)
      setLoadError('')

      try {
        const data = await api.get('/rooms')
        setPrivateRooms(Array.isArray(data?.privateRooms) ? data.privateRooms : [])
        setPublicRooms(Array.isArray(data?.publicRooms) ? data.publicRooms : [])
      } catch (err) {
        setLoadError(err?.message || 'Unable to load study rooms right now.')
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [isAuthenticated]
  )

  useEffect(() => {
    if (isAuthenticated) {
      loadRooms()
    }
  }, [isAuthenticated, loadRooms])

  useEffect(() => {
    if (!createOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') setCreateOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [createOpen])

  const openCreateModal = () => {
    setFormName('')
    setFormDescription('')
    setFormCategory('Silent')
    setFormIsPrivate(true)
    setFormTimerMode('individual')
    setFormMaxParticipants(25)
    setCreateError('')
    setCreatedRoom(null)
    setCreateOpen(true)
  }

  const handleCopyCode = async (code, idKey) => {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setCopiedId(idKey)
      addToast({
        title: 'Invite code copied',
        description: `Code ${code} copied to clipboard.`,
        variant: 'success',
        duration: 2500,
      })
      setTimeout(() => setCopiedId((prev) => (prev === idKey ? null : prev)), 2000)
    } catch {
      addToast({
        title: 'Invite code',
        description: `Share invite code: ${code}`,
        variant: 'info',
      })
    }
  }

  const handleJoinByCode = async (e) => {
    e.preventDefault()
    const clean = inviteCode.trim().toUpperCase()
    if (!clean) return
    setJoiningCode(true)
    setJoinError('')

    try {
      const res = await api.post('/rooms/join', { inviteCode: clean })
      const room = res?.room
      if (!room?.id) {
        throw new Error('Unexpected response while joining room.')
      }
      addToast({
        title: 'Joined study room',
        description: `Entering ${room.name}.`,
        variant: 'success',
      })
      setInviteCode('')
      navigate(`/rooms/${room.id}`)
    } catch (err) {
      setJoinError(err?.message || 'Invalid invite code. Check the code and try again.')
    } finally {
      setJoiningCode(false)
    }
  }

  const handleCreateRoom = async (e) => {
    e.preventDefault()
    const cleanName = formName.trim()
    if (cleanName.length < 2) {
      setCreateError('Room name must be at least 2 characters.')
      return
    }

    setCreating(true)
    setCreateError('')

    try {
      const res = await api.post('/rooms', {
        name: cleanName,
        description: formDescription.trim(),
        category: formCategory,
        isPrivate: formIsPrivate,
        timerMode: formTimerMode,
        maxParticipants: Math.max(2, Math.min(100, Number(formMaxParticipants) || 25)),
      })

      const room = res?.room
      if (!room) throw new Error('Room was created but could not be loaded.')

      setCreatedRoom(room)
      if (room.isPrivate) {
        setPrivateRooms((prev) => [room, ...prev.filter((r) => r.id !== room.id)])
      } else {
        setPublicRooms((prev) => [...prev.filter((r) => r.id !== room.id), room])
      }
      addToast({
        title: 'Study room created',
        description: room.isPrivate
          ? `Private room "${room.name}" ready with code ${room.inviteCode}.`
          : `Public room "${room.name}" is now live.`,
        variant: 'success',
      })
    } catch (err) {
      setCreateError(err?.message || 'Could not create study room.')
    } finally {
      setCreating(false)
    }
  }

  const filteredPublicRooms = useMemo(() => {
    if (categoryFilter === 'All') return publicRooms
    return publicRooms.filter((r) => r.category === categoryFilter)
  }, [publicRooms, categoryFilter])

  if (authLoading) {
    return <RoomsSkeleton />
  }

  if (!isAuthenticated) {
    return (
      <GroupModeGate
        feature="Group Mode · Study Rooms"
        title="Sign in to join real-time Study Rooms"
        description="Create private invite-code study rooms with friends or join quiet community focus halls with live subject timers and synthesized ambient soundscapes."
        icon={Video}
      />
    )
  }

  if (loading) {
    return <RoomsSkeleton />
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Group Mode"
        title="Study Rooms"
        subtitle="Real-time focus spaces with individual subject timers, optional host-synced Pomodoro, and ambient soundscapes."
      >
        <button
          type="button"
          onClick={() => loadRooms({ silent: true })}
          disabled={refreshing}
          className="btn-secondary text-xs py-2 px-3"
          aria-label="Refresh study rooms"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-primary-600' : 'text-slate-500'}`}
            strokeWidth={1.75}
            aria-hidden="true"
          />
          Refresh
        </button>
        <button type="button" onClick={openCreateModal} className="btn-primary text-xs py-2 px-3.5">
          <Plus className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          Create Room
        </button>
      </PageHeader>

      {/* Join by Invite Code Inline Bar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-card">
        <form
          onSubmit={handleJoinByCode}
          className="flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-primary-50 border border-primary-100 flex items-center justify-center flex-shrink-0">
              <KeyRound className="w-4 h-4 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <label htmlFor="room-invite-code" className="font-display text-sm font-semibold text-slate-900 block">
                Join a Private Room by Invite Code
              </label>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter an 8-character room code from a friend to unlock access and enter immediately.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-shrink-0 w-full md:w-auto">
            <input
              id="room-invite-code"
              type="text"
              value={inviteCode}
              onChange={(e) => {
                setInviteCode(e.target.value.toUpperCase())
                if (joinError) setJoinError('')
              }}
              placeholder="e.g. K7M4P9QX"
              maxLength={16}
              className="form-input font-mono uppercase tracking-widest text-sm w-full md:w-48"
            />
            <button
              type="submit"
              disabled={joiningCode || !inviteCode.trim()}
              className="btn-primary text-xs py-2.5 px-4 whitespace-nowrap flex-shrink-0"
            >
              {joiningCode ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <>
                  Join Room
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </>
              )}
            </button>
          </div>
        </form>

        {joinError && (
          <p role="alert" className="mt-3 text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200/70 rounded-xl px-3 py-2">
            {joinError}
          </p>
        )}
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
          <button type="button" onClick={() => loadRooms()} className="btn-secondary text-xs py-1.5 px-3">
            Retry
          </button>
        </div>
      )}

      {/* SECTION 1: MY PRIVATE ROOMS */}
      <section className="space-y-3.5">
        <div className="flex items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-slate-700" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">My Private Rooms</h2>
              <span className="font-mono text-xs tabular-nums px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                {privateRooms.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Invite-only rooms you host or joined with an invite code.
            </p>
          </div>
        </div>

        {privateRooms.length === 0 ? (
          <div className="bg-white border border-dashed border-slate-300/90 rounded-2xl p-8 text-center">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 border border-slate-200/80 flex items-center justify-center mx-auto mb-3">
              <Lock className="w-4 h-4 text-slate-500" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              No private rooms yet
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto leading-relaxed">
              Create a private study room to get a shareable invite code for your study group, or join one above.
            </p>
            <button type="button" onClick={openCreateModal} className="btn-secondary text-xs mt-4 py-2 px-4">
              <Plus className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              Create Private Room
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {privateRooms.map((room) => (
              <article
                key={room.id}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-card hover:border-slate-300/90 transition-colors flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="badge-slate text-[11px]">
                        <Lock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                        Private
                      </span>
                      <span className={`${getCategoryBadge(room.category)} text-[11px]`}>
                        {room.category}
                      </span>
                      {room.isHost && (
                        <span className="badge-blue text-[11px]">
                          <Crown className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                          Host
                        </span>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums px-2.5 py-0.5 rounded-full border ${
                        room.activeCount > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                          : 'bg-slate-50 text-slate-600 border-slate-200/80'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          room.activeCount > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                        }`}
                      />
                      {room.activeCount} / {room.maxParticipants} live
                    </span>
                  </div>

                  <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                    {room.name}
                  </h3>
                  {room.description && (
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed line-clamp-2">
                      {room.description}
                    </p>
                  )}

                  <div className="flex items-center gap-3 flex-wrap mt-3.5 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Timer className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                      {room.timerMode === 'synced_pomodoro'
                        ? 'Host Synced Pomodoro'
                        : 'Individual Live Timers'}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                      <Users className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                      {room.memberCount} {room.memberCount === 1 ? 'member' : 'members'}
                    </span>
                  </div>
                </div>

                <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                  {room.inviteCode ? (
                    <button
                      type="button"
                      onClick={() => handleCopyCode(room.inviteCode, room.id)}
                      className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200/80 transition-colors"
                      title="Copy invite code"
                    >
                      <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                        Code
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums tracking-wider text-slate-800">
                        {room.inviteCode}
                      </span>
                      {copiedId === room.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <Copy className="w-3 h-3 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </button>
                  ) : (
                    <span />
                  )}

                  <Link to={`/rooms/${room.id}`} className="btn-primary text-xs py-2 px-3.5">
                    Enter Room
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* SECTION 2: PUBLIC COMMUNITY ROOMS */}
      <section className="space-y-4 pt-2">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900">
                Public Community Rooms
              </h2>
              <span className="font-mono text-xs tabular-nums px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                {publicRooms.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Open quiet accountability halls anyone in Group Mode can join.
            </p>
          </div>

          {/* Category filter chips */}
          <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter public rooms by category">
            {FILTER_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  categoryFilter === cat
                    ? 'bg-primary-600 text-white shadow-button'
                    : 'bg-white border border-slate-200/90 text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {filteredPublicRooms.length === 0 ? (
          <SectionCard>
            <div className="py-8 text-center">
              <p className="text-sm font-medium text-slate-700">
                No public rooms in the &ldquo;{categoryFilter}&rdquo; category yet.
              </p>
              <button
                type="button"
                onClick={() => setCategoryFilter('All')}
                className="btn-ghost text-xs mt-2"
              >
                Show all public rooms
              </button>
            </div>
          </SectionCard>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredPublicRooms.map((room) => (
              <article
                key={room.id}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-card hover:border-slate-300/90 transition-colors flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className={`${getCategoryBadge(room.category)} text-[11px]`}>
                        {room.category}
                      </span>
                      {room.isSystemSeed ? (
                        <span className="badge-slate text-[11px]">
                          <Sparkles className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                          Community
                        </span>
                      ) : (
                        <span className="badge-slate text-[11px]">
                          <Globe className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                          Public
                        </span>
                      )}
                      {room.isHost && (
                        <span className="badge-blue text-[11px]">Host</span>
                      )}
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 font-mono text-[11px] font-semibold tabular-nums px-2.5 py-0.5 rounded-full border ${
                        room.activeCount > 0
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                          : 'bg-slate-50 text-slate-600 border-slate-200/80'
                      }`}
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          room.activeCount > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                        }`}
                      />
                      {room.activeCount} / {room.maxParticipants} studying
                    </span>
                  </div>

                  <h3 className="font-display text-base font-bold text-slate-900 leading-snug">
                    {room.name}
                  </h3>
                  <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                    {room.description || 'Open focus hall for quiet accountability.'}
                  </p>
                </div>

                <div className="pt-3.5 border-t border-slate-100 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Clock className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {room.timerMode === 'synced_pomodoro'
                        ? 'Synced Pomodoro'
                        : 'Individual Timers'}
                    </span>
                    {room.host?.username && (
                      <span className="font-mono text-[11px] text-slate-400">
                        · @{room.host.username}
                      </span>
                    )}
                  </div>

                  <Link to={`/rooms/${room.id}`} className="btn-secondary text-xs py-2 px-3.5">
                    Enter Room
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* CREATE ROOM MODAL */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setCreateOpen(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-room-title"
            className="w-full max-w-lg bg-white border border-slate-200/90 rounded-2xl shadow-popover overflow-hidden max-h-[90vh] flex flex-col animate-slide-up"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
              <div>
                <h2 id="create-room-title" className="font-display text-base font-semibold text-slate-900">
                  {createdRoom ? 'Study Room Ready' : 'Create Study Room'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {createdRoom
                    ? 'Share the invite code with your study partners or enter now.'
                    : 'Private by default with a unique invite code and live timers.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>

            {createdRoom ? (
              <div className="p-6 space-y-5">
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200/80 text-center space-y-3">
                  <div className="inline-flex items-center gap-1.5">
                    <span className={createdRoom.isPrivate ? 'badge-slate' : 'badge-green'}>
                      {createdRoom.isPrivate ? (
                        <Lock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Globe className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                      )}
                      {createdRoom.isPrivate ? 'Private Room' : 'Public Room'}
                    </span>
                    <span className={getCategoryBadge(createdRoom.category)}>
                      {createdRoom.category}
                    </span>
                  </div>

                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {createdRoom.name}
                  </h3>

                  {createdRoom.inviteCode && (
                    <div className="pt-2">
                      <p className="text-[11px] font-mono uppercase tracking-widest text-slate-500 mb-1.5">
                        Room Invite Code
                      </p>
                      <div className="inline-flex items-center gap-3 px-4 py-2.5 rounded-xl bg-white border border-slate-200/90 shadow-hairline">
                        <span className="font-mono text-xl font-bold tabular-nums tracking-[0.2em] text-slate-900">
                          {createdRoom.inviteCode}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(createdRoom.inviteCode, 'created_modal')}
                          className="btn-secondary text-xs py-1.5 px-2.5"
                        >
                          {copiedId === 'created_modal' ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="btn-secondary text-xs py-2.5 px-4"
                  >
                    Back to Lobby
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate(`/rooms/${createdRoom.id}`)}
                    className="btn-primary text-xs py-2.5 px-5"
                  >
                    Enter Study Room
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleCreateRoom} className="p-6 overflow-y-auto space-y-5">
                {createError && (
                  <div
                    role="alert"
                    className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200/70 rounded-xl px-3.5 py-2.5"
                  >
                    {createError}
                  </div>
                )}

                <div>
                  <label htmlFor="create-room-name" className="form-label">
                    Room Name
                  </label>
                  <input
                    id="create-room-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Finals Week — Calculus & Linear Algebra"
                    className="form-input"
                    autoFocus
                  />
                </div>

                <div>
                  <label htmlFor="create-room-desc" className="form-label">
                    Description <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <textarea
                    id="create-room-desc"
                    rows={2}
                    maxLength={300}
                    value={formDescription}
                    onChange={(e) => setFormDescription(e.target.value)}
                    placeholder="Share room focus norms or study topic..."
                    className="form-input resize-none"
                  />
                </div>

                {/* Category chips */}
                <div>
                  <span className="form-label">Category</span>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setFormCategory(cat)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                          formCategory === cat
                            ? 'bg-primary-50 text-primary-700 border-primary-300'
                            : 'bg-white text-slate-600 border-slate-200/90 hover:bg-slate-50'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Visibility Toggle (Default Private) */}
                <div>
                  <span className="form-label">Room Access</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setFormIsPrivate(true)}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        formIsPrivate
                          ? 'bg-primary-50/70 border-primary-300 ring-1 ring-primary-200'
                          : 'bg-white border-slate-200/90 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <Lock className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                        Private (Invite Code)
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Only members with your code can join.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormIsPrivate(false)}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        !formIsPrivate
                          ? 'bg-primary-50/70 border-primary-300 ring-1 ring-primary-200'
                          : 'bg-white border-slate-200/90 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <Globe className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                        Public Lobby
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Visible to all Group Mode students.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Timer Mode Toggle (Default Individual) */}
                <div>
                  <span className="form-label">Timer Mode</span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setFormTimerMode('individual')}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        formTimerMode === 'individual'
                          ? 'bg-primary-50/70 border-primary-300 ring-1 ring-primary-200'
                          : 'bg-white border-slate-200/90 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <Timer className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                        Individual Live Timers
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Everyone runs their own subject timer.
                      </p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setFormTimerMode('synced_pomodoro')}
                      className={`p-3 rounded-xl border text-left transition-colors ${
                        formTimerMode === 'synced_pomodoro'
                          ? 'bg-primary-50/70 border-primary-300 ring-1 ring-primary-200'
                          : 'bg-white border-slate-200/90 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                        <Shield className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                        Host Synced Pomodoro
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1">
                        Shared countdown controlled by host.
                      </p>
                    </button>
                  </div>
                </div>

                {/* Max Participants */}
                <div>
                  <label htmlFor="create-room-max" className="form-label">
                    Max Participants
                  </label>
                  <input
                    id="create-room-max"
                    type="number"
                    min={2}
                    max={100}
                    value={formMaxParticipants}
                    onChange={(e) => setFormMaxParticipants(e.target.value)}
                    className="form-input font-mono tabular-nums w-32"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="btn-ghost text-xs"
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={creating} className="btn-primary text-xs px-5">
                    {creating ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        Creating...
                      </>
                    ) : (
                      'Create Study Room'
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
