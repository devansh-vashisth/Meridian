import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  Users,
  Lock,
  Globe,
  Copy,
  Check,
  Volume2,
  VolumeX,
  Play,
  Pause,
  RotateCcw,
  SkipForward,
  CheckCircle2,
  Send,
  MessageSquare,
  ExternalLink,
  Trash2,
  LogOut,
  KeyRound,
  Flame,
  Coffee,
  Sparkles,
  Timer,
  Radio,
  Shield,
  Crown,
  BookOpen,
  AlertCircle,
  Loader2,
  SlidersHorizontal,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useStudy } from '../context/StudyContext'
import { useSocket } from '../hooks/useSocket'
import api from '../utils/api'
import { computeTotals, formatDuration } from '../utils/studyStats'
import { ambientAudio, playChime } from '../utils/audioChime'
import { formatSeconds } from '../hooks/useTimer'
import GroupModeGate from '../components/GroupModeGate'
import SectionCard from '../components/SectionCard'

const AMBIENT_PRESETS = [
  { key: 'off', label: 'Off' },
  { key: 'rain', label: 'Rain' },
  { key: 'brown', label: 'Brown Noise' },
  { key: 'drone', label: 'Soft Drone' },
]

const SYNCED_PHASES = [
  { key: 'pomodoro', label: 'Focus', minutes: 25, seconds: 25 * 60 },
  { key: 'shortBreak', label: 'Short Break', minutes: 5, seconds: 5 * 60 },
  { key: 'longBreak', label: 'Long Break', minutes: 15, seconds: 15 * 60 },
]

const COUNTDOWN_PRESETS = [15, 25, 45, 60]

const QUICK_REACTIONS = [
  { id: 'locked_in', label: 'Locked in', text: 'Locked in for deep focus', icon: Flame },
  { id: 'keep_going', label: 'Keep going', text: 'Sent a study cheer to the room', icon: Sparkles },
  { id: 'break', label: 'Break time', text: 'Taking a quick stretch break', icon: Coffee },
  { id: 'goal_done', label: 'Goal done', text: 'Finished a study milestone', icon: CheckCircle2 },
]

function getInitials(name, username) {
  const source = (name || username || 'FC').trim()
  const parts = source.split(/\s+/).filter(Boolean)
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
  }
  return source.slice(0, 2).toUpperCase()
}

function formatMessageTime(iso) {
  if (!iso) return ''
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

function computeSyncedRemaining(syncedState, nowMs) {
  if (!syncedState) return 1500
  const duration = Number(syncedState.durationSeconds) || 1500
  const base =
    syncedState.pausedRemainingSeconds !== undefined && syncedState.pausedRemainingSeconds !== null
      ? Number(syncedState.pausedRemainingSeconds)
      : duration

  if (!syncedState.running || !syncedState.startedAt) {
    return Math.max(0, Math.round(base))
  }

  const startedMs = new Date(syncedState.startedAt).getTime()
  if (Number.isNaN(startedMs)) return Math.max(0, Math.round(base))
  const elapsed = Math.max(0, Math.floor((nowMs - startedMs) / 1000))
  return Math.max(0, Math.round(base - elapsed))
}

function RoomSkeleton() {
  return (
    <div className="space-y-6 animate-fade-in">
      <div className="h-16 bg-white border border-slate-200/80 rounded-2xl shimmer" />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <div className="h-64 bg-white border border-slate-200/80 rounded-2xl shimmer" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-36 bg-white border border-slate-200/80 rounded-2xl shimmer" />
            ))}
          </div>
        </div>
        <div className="lg:col-span-4 h-[520px] bg-white border border-slate-200/80 rounded-2xl shimmer" />
      </div>
    </div>
  )
}

export default function RoomDetail() {
  const { id } = useParams()
  const navigate = useNavigate()

  const { user, isAuthenticated, loading: authLoading } = useAuth()
  const {
    subjects,
    sessions,
    settings,
    timer,
    startTimer,
    pauseTimer,
    resetTimer,
    switchTimerKind,
    switchPomodoroPhase,
    setCountdownMinutes,
    setTimerSubject,
    finishAndLogSession,
    skipPhase,
    logSession,
    addToast,
  } = useStudy()
  const { socket, connected } = useSocket()

  // Room state
  const [room, setRoom] = useState(null)
  const [participants, setParticipants] = useState([])
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(true)
  const [accessDenied, setAccessDenied] = useState(false)
  const [loadError, setLoadError] = useState(null)

  // Inline invite code unlock (when 403)
  const [unlockCode, setUnlockCode] = useState('')
  const [unlocking, setUnlocking] = useState(false)
  const [unlockError, setUnlockError] = useState('')

  // Header controls
  const [copiedCode, setCopiedCode] = useState(false)
  const [audioMenuOpen, setAudioMenuOpen] = useState(false)
  const [audioPreset, setAudioPreset] = useState('off')
  const [audioVolume, setAudioVolume] = useState(0.35)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [leavingOrDeleting, setLeavingOrDeleting] = useState(false)
  const audioMenuRef = useRef(null)

  // Countdown custom minutes input
  const [customMinsInput, setCustomMinsInput] = useState('30')

  // Synced Pomodoro logging state
  const [syncedLogSubjectId, setSyncedLogSubjectId] = useState(() => timer.subjectId || subjects[0]?.id || '')
  const [loggingSynced, setLoggingSynced] = useState(false)
  const [lastLoggedCycleKey, setLastLoggedCycleKey] = useState(null)
  const syncedZeroChimedKeyRef = useRef(null)

  // Quiet chat state
  const [chatInput, setChatInput] = useState('')
  const [sendingChat, setSendingChat] = useState(false)
  const feedEndRef = useRef(null)

  // Single 1s ticker for synced timer + interpolated participant desk clocks
  const [nowMs, setNowMs] = useState(() => Date.now())

  useEffect(() => {
    const interval = setInterval(() => setNowMs(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  // Keep syncedLogSubjectId synced with subjects
  useEffect(() => {
    if (!syncedLogSubjectId && subjects.length > 0) {
      setSyncedLogSubjectId(timer.subjectId || subjects[0].id)
    }
  }, [syncedLogSubjectId, subjects, timer.subjectId])

  // Stop ambient audio cleanly on unmount
  useEffect(() => {
    return () => {
      ambientAudio.stop()
    }
  }, [])

  // Close ambient audio popover on outside click / Escape
  useEffect(() => {
    if (!audioMenuOpen) return undefined
    const onOutside = (e) => {
      if (audioMenuRef.current && !audioMenuRef.current.contains(e.target)) {
        setAudioMenuOpen(false)
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setAudioMenuOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onOutside)
      document.removeEventListener('keydown', onKey)
    }
  }, [audioMenuOpen])

  // Compute today's total study seconds for activity payload
  const todayTotalSeconds = useMemo(
    () => computeTotals(sessions, 'today').todaySeconds,
    [sessions]
  )

  const activeSubject = useMemo(
    () =>
      subjects.find(
        (s) =>
          s.id === timer.subjectId ||
          s._id === timer.subjectId ||
          s.clientSubjectId === timer.subjectId
      ) || subjects[0],
    [subjects, timer.subjectId]
  )

  const syncedLogSubject = useMemo(
    () =>
      subjects.find(
        (s) =>
          s.id === syncedLogSubjectId ||
          s._id === syncedLogSubjectId ||
          s.clientSubjectId === syncedLogSubjectId
      ) || activeSubject,
    [subjects, syncedLogSubjectId, activeSubject]
  )

  // Build current live activity payload for Socket.IO timer:progress / room:join
  const buildActivityPayload = useCallback(() => {
    const isSynced = room?.timerMode === 'synced_pomodoro'
    const syncedState = room?.syncedTimerState

    // If room is in synced Pomodoro and personal timer is idle, report synced study state
    if (isSynced && !timer.running && syncedState?.running) {
      const rem = computeSyncedRemaining(syncedState, Date.now())
      const dur = Number(syncedState.durationSeconds) || 1500
      return {
        roomId: id,
        status: syncedState.phase === 'pomodoro' ? 'studying' : 'break',
        mode: 'pomodoro',
        subjectName: syncedLogSubject?.name || activeSubject?.name || 'General',
        elapsedSeconds: Math.max(0, dur - rem),
        remainingSeconds: rem,
        todayTotalSeconds,
      }
    }

    const status = timer.running
      ? timer.kind === 'pomodoro' && timer.phase !== 'pomodoro'
        ? 'break'
        : 'studying'
      : timer.elapsedSeconds > 0
        ? 'paused'
        : 'idle'

    return {
      roomId: id,
      status,
      mode: timer.kind === 'countdown' ? 'timer' : timer.kind,
      subjectName: activeSubject?.name || 'General',
      elapsedSeconds: timer.elapsedSeconds,
      remainingSeconds: timer.remainingSeconds,
      todayTotalSeconds,
    }
  }, [room?.timerMode, room?.syncedTimerState, timer, activeSubject, syncedLogSubject, todayTotalSeconds, id])

  const activityRef = useRef(buildActivityPayload)
  activityRef.current = buildActivityPayload

  // Load room via REST
  const loadRoom = useCallback(async () => {
    if (!isAuthenticated || !id) return
    setLoading(true)
    setAccessDenied(false)
    setLoadError(null)

    try {
      const data = await api.get(`/rooms/${id}`)
      setRoom(data?.room || null)
      setParticipants(Array.isArray(data?.participants) ? data.participants : [])
      setMessages(Array.isArray(data?.messages) ? data.messages : [])
    } catch (err) {
      if (err?.status === 403) {
        setAccessDenied(true)
      } else {
        setLoadError({
          status: err?.status || 500,
          message: err?.message || 'Unable to load this study room.',
        })
      }
    } finally {
      setLoading(false)
    }
  }, [id, isAuthenticated])

  useEffect(() => {
    if (isAuthenticated) {
      loadRoom()
    }
  }, [isAuthenticated, loadRoom])

  // Socket.IO room join, listeners, and leave cleanup
  const roomLoadedId = room?.id
  useEffect(() => {
    if (!socket || !connected || !roomLoadedId || String(roomLoadedId) !== String(id)) {
      return undefined
    }

    const onRoomState = (payload) => {
      if (String(payload?.roomId) !== String(id)) return
      if (payload.room) {
        setRoom((prev) =>
          prev
            ? {
                ...prev,
                timerMode: payload.room.timerMode ?? prev.timerMode,
                syncedTimerState: payload.room.syncedTimerState ?? prev.syncedTimerState,
              }
            : prev
        )
      }
      if (Array.isArray(payload.participants)) {
        setParticipants(payload.participants)
      }
      if (Array.isArray(payload.messages)) {
        setMessages(payload.messages)
      }
    }

    const onRoomPresence = (payload) => {
      if (String(payload?.roomId) !== String(id)) return
      if (Array.isArray(payload.participants)) {
        setParticipants(payload.participants)
      }
    }

    const onTimerSynced = (payload) => {
      if (String(payload?.roomId) !== String(id)) return
      setRoom((prev) =>
        prev
          ? {
              ...prev,
              timerMode: payload.timerMode ?? prev.timerMode,
              syncedTimerState: payload.syncedTimerState ?? prev.syncedTimerState,
            }
          : prev
      )
    }

    const onChatMessage = (msg) => {
      if (!msg || String(msg.roomId) !== String(id)) return
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev
        return [...prev.slice(-49), msg]
      })
    }

    const onRoomError = (payload) => {
      if (payload?.roomId && String(payload.roomId) !== String(id)) return
      addToast({
        title: 'Room notice',
        description: payload?.message || 'An error occurred in this study room.',
        variant: 'error',
      })
    }

    socket.on('room:state', onRoomState)
    socket.on('room:presence', onRoomPresence)
    socket.on('room:timer:synced', onTimerSynced)
    socket.on('room:chat:message', onChatMessage)
    socket.on('room:error', onRoomError)

    socket.emit('room:join', {
      roomId: id,
      activity: activityRef.current(),
    })

    return () => {
      socket.off('room:state', onRoomState)
      socket.off('room:presence', onRoomPresence)
      socket.off('room:timer:synced', onTimerSynced)
      socket.off('room:chat:message', onChatMessage)
      socket.off('room:error', onRoomError)
      if (socket.connected) {
        socket.emit('room:leave', { roomId: id })
      }
    }
  }, [socket, connected, roomLoadedId, id, addToast])

  // Emit timer:progress on state transitions (running, kind, phase, subject, synced state)
  useEffect(() => {
    if (!socket || !connected || !roomLoadedId) return
    socket.emit('timer:progress', activityRef.current())
  }, [
    socket,
    connected,
    roomLoadedId,
    timer.running,
    timer.kind,
    timer.phase,
    timer.subjectId,
    room?.timerMode,
    room?.syncedTimerState?.running,
    room?.syncedTimerState?.phase,
    syncedLogSubjectId,
  ])

  // Emit timer:progress every 5 seconds while running so remote desks stay tightly synced
  const isActivelyRunning = Boolean(timer.running || room?.syncedTimerState?.running)
  useEffect(() => {
    if (!socket || !connected || !roomLoadedId || !isActivelyRunning) return undefined
    const heartbeat = setInterval(() => {
      if (socket.connected) {
        socket.emit('timer:progress', activityRef.current())
      }
    }, 5000)
    return () => clearInterval(heartbeat)
  }, [socket, connected, roomLoadedId, isActivelyRunning])

  // Auto-scroll Quiet Study Feed on new messages
  useEffect(() => {
    feedEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [messages.length])

  // Synced Pomodoro calculations + chime at zero
  const syncedState = room?.syncedTimerState || {
    phase: 'pomodoro',
    durationSeconds: 1500,
    running: false,
    startedAt: null,
    pausedRemainingSeconds: 1500,
  }
  const syncedRemaining = computeSyncedRemaining(syncedState, nowMs)
  const syncedDuration = Math.max(60, Number(syncedState.durationSeconds) || 1500)
  const syncedElapsed = Math.max(0, syncedDuration - syncedRemaining)
  const syncedProgressPct = Math.min(100, Math.round((syncedElapsed / syncedDuration) * 100))
  const syncedCycleKey = `${syncedState.phase}_${syncedState.durationSeconds}_${syncedState.startedAt || 'idle'}`

  useEffect(() => {
    if (
      room?.timerMode === 'synced_pomodoro' &&
      syncedState.running &&
      syncedRemaining === 0 &&
      syncedZeroChimedKeyRef.current !== syncedCycleKey
    ) {
      syncedZeroChimedKeyRef.current = syncedCycleKey
      if (settings.soundAlerts) {
        playChime(settings.soundChoice || 'bell')
      }
      addToast({
        title:
          syncedState.phase === 'pomodoro'
            ? 'Synced focus cycle complete'
            : 'Synced break complete',
        description:
          syncedState.phase === 'pomodoro'
            ? 'Click "Log Completed Cycle" to record this session to your subject.'
            : 'Ready for the next study interval.',
        variant: 'success',
      })
    }
  }, [
    room?.timerMode,
    syncedState.running,
    syncedState.phase,
    syncedRemaining,
    syncedCycleKey,
    settings.soundAlerts,
    settings.soundChoice,
    addToast,
  ])

  // Ambient Audio handlers
  const handleSelectAmbient = (presetKey) => {
    setAudioPreset(presetKey)
    if (presetKey === 'off') {
      ambientAudio.stop()
    } else {
      const ok = ambientAudio.start(presetKey, audioVolume)
      if (!ok) {
        addToast({
          title: 'Audio unavailable',
          description: 'Web Audio API could not initialize in this browser context.',
          variant: 'warning',
        })
      }
    }
  }

  const handleVolumeChange = (nextVal) => {
    const vol = Math.max(0, Math.min(1, Number(nextVal) || 0))
    setAudioVolume(vol)
    if (audioPreset !== 'off') {
      ambientAudio.setVolume(vol)
    }
  }

  const handleCopyInvite = async () => {
    if (!room?.inviteCode) return
    try {
      await navigator.clipboard.writeText(room.inviteCode)
      setCopiedCode(true)
      addToast({
        title: 'Invite code copied',
        description: `${room.inviteCode} copied to clipboard.`,
        variant: 'success',
        duration: 2500,
      })
      setTimeout(() => setCopiedCode(false), 2000)
    } catch {
      addToast({
        title: 'Room invite code',
        description: room.inviteCode,
        variant: 'info',
      })
    }
  }

  const handleUnlockPrivateRoom = async (e) => {
    e.preventDefault()
    const clean = unlockCode.trim().toUpperCase()
    if (!clean) return
    setUnlocking(true)
    setUnlockError('')

    try {
      const res = await api.post('/rooms/join', { inviteCode: clean })
      const joined = res?.room
      if (!joined?.id) throw new Error('Unable to unlock room.')
      addToast({
        title: 'Access granted',
        description: `Joined "${joined.name}".`,
        variant: 'success',
      })
      setUnlockCode('')
      if (String(joined.id) === String(id)) {
        await loadRoom()
      } else {
        navigate(`/rooms/${joined.id}`)
      }
    } catch (err) {
      setUnlockError(err?.message || 'Invalid invite code.')
    } finally {
      setUnlocking(false)
    }
  }

  // Host timer mode switch & synced Pomodoro controls
  const emitHostTimerSync = async (payload) => {
    if (socket && connected) {
      socket.emit('room:timer:sync', { roomId: id, ...payload }, (ack) => {
        if (ack && !ack.ok) {
          addToast({
            title: 'Sync update failed',
            description: ack.error || 'Only the host can modify synced timer controls.',
            variant: 'error',
          })
        }
      })
    } else if (payload.timerMode) {
      try {
        const res = await api.patch(`/rooms/${id}`, { timerMode: payload.timerMode })
        if (res?.room) setRoom((prev) => ({ ...prev, ...res.room }))
      } catch (err) {
        addToast({
          title: 'Could not update timer mode',
          description: err?.message || 'Please check your connection.',
          variant: 'error',
        })
      }
    }
  }

  const handleSwitchRoomTimerMode = (nextMode) => {
    if (!room?.isHost || room.timerMode === nextMode) return
    emitHostTimerSync({ timerMode: nextMode })
  }

  const handleSyncedToggleRun = () => {
    if (!room?.isHost) return
    if (syncedState.running) {
      emitHostTimerSync({
        action: 'pause',
        timerMode: 'synced_pomodoro',
      })
    } else {
      emitHostTimerSync({
        action: 'start',
        timerMode: 'synced_pomodoro',
        pausedRemainingSeconds: syncedRemaining > 0 ? syncedRemaining : syncedDuration,
      })
    }
  }

  const handleSyncedReset = () => {
    if (!room?.isHost) return
    emitHostTimerSync({
      action: 'reset',
      phase: syncedState.phase,
      durationSeconds: syncedDuration,
      timerMode: 'synced_pomodoro',
    })
  }

  const handleSyncedPhaseSelect = (phaseObj) => {
    if (!room?.isHost) return
    emitHostTimerSync({
      action: 'reset',
      phase: phaseObj.key,
      durationSeconds: phaseObj.seconds,
      timerMode: 'synced_pomodoro',
    })
  }

  const handleLogSyncedCycle = async () => {
    if (syncedState.phase !== 'pomodoro') return
    if (syncedElapsed < 60) {
      addToast({
        title: 'Under 1 minute elapsed',
        description: 'Focus for at least 60 seconds in the synced cycle before logging.',
        variant: 'warning',
      })
      return
    }
    if (lastLoggedCycleKey === syncedCycleKey) {
      addToast({
        title: 'Cycle already logged',
        description: 'This synced cycle has already been added to your study log.',
        variant: 'info',
      })
      return
    }

    setLoggingSynced(true)
    try {
      await logSession({
        subjectId: syncedLogSubject?.id,
        subjectName: syncedLogSubject?.name || 'General',
        subjectColor: syncedLogSubject?.color || '#2563eb',
        mode: 'pomodoro',
        durationSeconds: syncedElapsed,
        startedAt: syncedState.startedAt || new Date(Date.now() - syncedElapsed * 1000).toISOString(),
        endedAt: new Date().toISOString(),
        completed: true,
      })
      setLastLoggedCycleKey(syncedCycleKey)
      addToast({
        title: 'Synced session logged',
        description: `${formatDuration(syncedElapsed)} logged to ${syncedLogSubject?.name || 'General'}.`,
        variant: 'success',
      })
    } finally {
      setLoggingSynced(false)
    }
  }

  const handleLeaveRoom = async () => {
    setLeavingOrDeleting(true)
    try {
      if (socket && connected) {
        socket.emit('room:leave', { roomId: id })
      }
      if (room?.isPrivate && !room?.isHost) {
        await api.post(`/rooms/${id}/leave`)
        addToast({
          title: 'Left private room',
          description: `You have left "${room.name}".`,
          variant: 'info',
        })
      }
      ambientAudio.stop()
      navigate('/rooms')
    } catch (err) {
      addToast({
        title: 'Could not leave room',
        description: err?.message || 'Please try again.',
        variant: 'error',
      })
    } finally {
      setLeavingOrDeleting(false)
    }
  }

  const handleDeleteRoom = async () => {
    setLeavingOrDeleting(true)
    try {
      if (socket && connected) {
        socket.emit('room:leave', { roomId: id })
      }
      await api.delete(`/rooms/${id}`)
      ambientAudio.stop()
      addToast({
        title: 'Study room deleted',
        description: `"${room?.name}" has been permanently removed.`,
        variant: 'info',
      })
      navigate('/rooms')
    } catch (err) {
      addToast({
        title: 'Could not delete room',
        description: err?.message || 'Please try again.',
        variant: 'error',
      })
    } finally {
      setLeavingOrDeleting(false)
    }
  }

  // Quiet Feed chat & reactions
  const handleSendChat = (e) => {
    e.preventDefault()
    const clean = chatInput.trim()
    if (!clean || !socket || !connected) return
    setSendingChat(true)
    socket.emit('room:chat', { roomId: id, text: clean }, (ack) => {
      setSendingChat(false)
      if (ack?.ok) {
        setChatInput('')
      } else {
        addToast({
          title: 'Message not sent',
          description: ack?.error || 'Check your connection and try again.',
          variant: 'error',
        })
      }
    })
  }

  const handleSendReaction = (reaction) => {
    if (!socket || !connected) {
      addToast({
        title: 'Not connected',
        description: 'Reconnecting to live study room...',
        variant: 'warning',
      })
      return
    }
    socket.emit('room:reaction', {
      roomId: id,
      label: reaction.label,
      text: reaction.text,
    })
  }

  // Sort active study desks: self first, then studying -> break -> paused -> idle
  const sortedParticipants = useMemo(() => {
    const statusWeight = { studying: 0, break: 1, paused: 2, idle: 3 }
    return [...participants].sort((a, b) => {
      const aSelf = String(a.userId) === String(user?.id)
      const bSelf = String(b.userId) === String(user?.id)
      if (aSelf && !bSelf) return -1
      if (!aSelf && bSelf) return 1
      const wa = statusWeight[a.status] ?? 4
      const wb = statusWeight[b.status] ?? 4
      if (wa !== wb) return wa - wb
      return (a.name || '').localeCompare(b.name || '')
    })
  }, [participants, user?.id])

  if (authLoading) {
    return <RoomSkeleton />
  }

  if (!isAuthenticated) {
    return (
      <GroupModeGate
        feature="Group Mode · Live Study Room"
        title="Sign in to enter this Study Room"
        description="Real-time study desks, synchronized timers, and quiet room chat require an authenticated Group Mode account."
        icon={Users}
      />
    )
  }

  if (loading) {
    return <RoomSkeleton />
  }

  // 403 Private Room Gate with inline Invite Code form
  if (accessDenied) {
    return (
      <div className="max-w-xl mx-auto py-8 space-y-4">
        <Link to="/rooms" className="btn-ghost text-xs px-2">
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          Back to Study Rooms
        </Link>

        <div className="bg-white border border-slate-200/80 rounded-2xl p-7 sm:p-9 shadow-card text-center">
          <div className="w-12 h-12 rounded-2xl bg-primary-50 border border-primary-100 flex items-center justify-center mx-auto mb-4">
            <Lock className="w-5 h-5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-bold text-slate-900">
            Private Study Room
          </h1>
          <p className="text-sm text-slate-600 mt-1.5 leading-relaxed max-w-md mx-auto">
            This room is invite-only. Enter its 8-character invite code below to join the member list and enter immediately.
          </p>

          <form onSubmit={handleUnlockPrivateRoom} className="mt-6 space-y-3 max-w-sm mx-auto">
            <label htmlFor="unlock-room-code" className="sr-only">
              Room Invite Code
            </label>
            <div className="flex gap-2">
              <input
                id="unlock-room-code"
                type="text"
                value={unlockCode}
                onChange={(e) => {
                  setUnlockCode(e.target.value.toUpperCase())
                  if (unlockError) setUnlockError('')
                }}
                placeholder="ENTER CODE"
                maxLength={16}
                className="form-input font-mono uppercase tracking-[0.2em] text-center"
                autoFocus
              />
              <button
                type="submit"
                disabled={unlocking || !unlockCode.trim()}
                className="btn-primary text-xs px-4 whitespace-nowrap"
              >
                {unlocking ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <>
                    <KeyRound className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    Unlock
                  </>
                )}
              </button>
            </div>
            {unlockError && (
              <p role="alert" className="text-xs font-medium text-rose-700 bg-rose-50 border border-rose-200/70 rounded-xl px-3 py-2">
                {unlockError}
              </p>
            )}
          </form>
        </div>
      </div>
    )
  }

  if (loadError || !room) {
    return (
      <div className="max-w-xl mx-auto py-8 space-y-4">
        <Link to="/rooms" className="btn-ghost text-xs px-2">
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          Back to Study Rooms
        </Link>
        <SectionCard>
          <div className="py-8 text-center">
            <AlertCircle className="w-6 h-6 text-rose-500 mx-auto mb-2.5" strokeWidth={1.75} aria-hidden="true" />
            <h1 className="font-display text-base font-semibold text-slate-900">
              {loadError?.status === 404 ? 'Study room not found' : 'Could not open study room'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {loadError?.message || 'This room may have been deleted or the link is invalid.'}
            </p>
            <div className="flex items-center justify-center gap-2 mt-5">
              <button type="button" onClick={loadRoom} className="btn-secondary text-xs">
                Retry
              </button>
              <Link to="/rooms" className="btn-primary text-xs">
                Browse Rooms
              </Link>
            </div>
          </div>
        </SectionCard>
      </div>
    )
  }

  const isSyncedMode = room.timerMode === 'synced_pomodoro'
  const personalDisplayTime =
    timer.kind === 'stopwatch'
      ? formatSeconds(timer.elapsedSeconds)
      : formatSeconds(timer.remainingSeconds)
  const personalProgressPct =
    timer.kind === 'stopwatch'
      ? 100
      : timer.totalSeconds > 0
        ? Math.min(100, Math.round((timer.elapsedSeconds / timer.totalSeconds) * 100))
        : 0
  const canFinishAndLog =
    !(timer.kind === 'pomodoro' && timer.phase !== 'pomodoro') && timer.elapsedSeconds >= 60

  const currentAudioLabel =
    AMBIENT_PRESETS.find((p) => p.key === audioPreset)?.label || 'Off'

  return (
    <div className="space-y-6">
      {/* Room Header Bar */}
      <header className="bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 shadow-card flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex items-start gap-3 min-w-0">
          <Link
            to="/rooms"
            className="p-2 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors flex-shrink-0 mt-0.5"
            title="Return to Study Rooms lobby"
            aria-label="Return to Study Rooms lobby"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-lg sm:text-xl font-bold text-slate-900 tracking-tight truncate">
                {room.name}
              </h1>

              <span className={room.isPrivate ? 'badge-slate text-[11px]' : 'badge-green text-[11px]'}>
                {room.isPrivate ? (
                  <Lock className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Globe className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                )}
                {room.isPrivate ? 'Private' : 'Public'}
              </span>

              {room.isHost && (
                <span className="badge-blue text-[11px]">
                  <Crown className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                  Host
                </span>
              )}

              <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md border ${
                  connected
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200/70'
                    : 'bg-amber-50 text-amber-800 border-amber-200/80'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    connected ? 'bg-emerald-500 animate-pulse' : 'bg-amber-500'
                  }`}
                />
                {connected ? 'Live' : 'Reconnecting'}
              </span>
            </div>

            <div className="flex items-center gap-3 flex-wrap mt-1 text-xs text-slate-500">
              <span className="font-mono tabular-nums inline-flex items-center gap-1.5 text-slate-700 font-medium">
                <Users className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
                {participants.length} / {room.maxParticipants} in room
              </span>
              {room.description && (
                <span className="truncate max-w-md hidden sm:inline">· {room.description}</span>
              )}
            </div>
          </div>
        </div>

        {/* Right header actions: Invite Code, Ambient Audio, Leave / Delete */}
        <div className="flex items-center gap-2 flex-wrap">
          {room.isPrivate && room.inviteCode && (
            <button
              type="button"
              onClick={handleCopyInvite}
              className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/90 transition-colors"
              title="Copy room invite code"
            >
              <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500">
                Invite
              </span>
              <span className="font-mono text-xs font-semibold tabular-nums tracking-wider text-slate-900">
                {room.inviteCode}
              </span>
              {copiedCode ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>
          )}

          {/* Ambient Audio Popover */}
          <div className="relative" ref={audioMenuRef}>
            <button
              type="button"
              onClick={() => setAudioMenuOpen((o) => !o)}
              aria-expanded={audioMenuOpen}
              aria-haspopup="dialog"
              className={`btn-secondary text-xs py-2 px-3 ${
                audioPreset !== 'off' ? 'border-primary-200 bg-primary-50/70 text-primary-700' : ''
              }`}
            >
              {audioPreset !== 'off' ? (
                <Volume2 className="w-4 h-4 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <VolumeX className="w-4 h-4 text-slate-400" strokeWidth={1.75} aria-hidden="true" />
              )}
              <span>Ambient: {currentAudioLabel}</span>
            </button>

            {audioMenuOpen && (
              <div
                role="dialog"
                aria-label="Ambient soundscape controls"
                className="absolute right-0 mt-2 w-72 bg-white border border-slate-200/90 rounded-2xl shadow-popover p-4 z-40 space-y-4 animate-fade-in"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-xs font-semibold text-slate-900 inline-flex items-center gap-1.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                    Ambient Soundscape
                  </span>
                  <span className="font-mono text-[11px] tabular-nums text-slate-500">
                    {audioPreset === 'off' ? 'Muted' : `${Math.round(audioVolume * 100)}%`}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  {AMBIENT_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => handleSelectAmbient(preset.key)}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${
                        audioPreset === preset.key
                          ? 'bg-primary-600 text-white border-primary-600'
                          : 'bg-white text-slate-700 border-slate-200/90 hover:bg-slate-50'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <label htmlFor="ambient-volume-slider" className="font-medium">
                      Volume
                    </label>
                    <span className="font-mono tabular-nums">{Math.round(audioVolume * 100)}%</span>
                  </div>
                  <input
                    id="ambient-volume-slider"
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={audioVolume}
                    onChange={(e) => handleVolumeChange(e.target.value)}
                    className="w-full accent-primary-600 cursor-pointer"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Delete Room (Host only, non-system) */}
          {room.isHost && !room.isSystemSeed && (
            confirmDelete ? (
              <div className="inline-flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-xl px-2.5 py-1.5">
                <span className="text-xs font-medium text-rose-800">Delete room?</span>
                <button
                  type="button"
                  disabled={leavingOrDeleting}
                  onClick={handleDeleteRoom}
                  className="text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 px-2.5 py-1 rounded-lg"
                >
                  {leavingOrDeleting ? 'Deleting...' : 'Confirm'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="text-xs text-slate-600 hover:text-slate-900 px-1.5 py-1"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="btn-ghost text-xs py-2 px-3 text-rose-600 hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                Delete
              </button>
            )
          )}

          {/* Leave Room */}
          <button
            type="button"
            disabled={leavingOrDeleting}
            onClick={handleLeaveRoom}
            className="btn-secondary text-xs py-2 px-3 text-slate-700 hover:text-rose-600 hover:border-rose-200"
          >
            <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
            {room.isPrivate && !room.isHost ? 'Leave Room' : 'Exit Room'}
          </button>
        </div>
      </header>

      {/* Main 12-Column Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN (8 cols): Timer Panel + Active Study Desks */}
        <div className="lg:col-span-8 space-y-6">
          {/* Host Timer Mode Switcher Banner */}
          {room.isHost && (
            <div className="bg-white border border-slate-200/80 rounded-2xl px-4 py-3 shadow-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-700">
                <Shield className="w-4 h-4 text-primary-600 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-semibold text-slate-900">Host Timer Mode:</span>
                <span className="text-slate-500 hidden sm:inline">
                  Choose individual subject timers or a shared synced cycle.
                </span>
              </div>
              <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => handleSwitchRoomTimerMode('individual')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    !isSyncedMode
                      ? 'bg-white text-slate-900 shadow-hairline'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Individual Timers
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchRoomTimerMode('synced_pomodoro')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    isSyncedMode
                      ? 'bg-white text-primary-600 shadow-hairline'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Host Synced Pomodoro
                </button>
              </div>
            </div>
          )}

          {/* MODE B: HOST SYNCED POMODORO BANNER */}
          {isSyncedMode && (
            <section className="bg-slate-900 text-white border border-slate-800 rounded-2xl p-6 shadow-card space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-primary-600/20 border border-primary-400/30 text-primary-200 font-mono text-[11px] uppercase tracking-wider font-semibold">
                    <Radio className="w-3 h-3" strokeWidth={2} aria-hidden="true" />
                    Host Synced Pomodoro
                  </span>
                  <span className="text-xs text-slate-300 font-medium capitalize">
                    {syncedState.phase === 'pomodoro'
                      ? 'Focus Cycle'
                      : syncedState.phase === 'shortBreak'
                        ? 'Short Break'
                        : 'Long Break'}
                  </span>
                </div>

                {room.isHost && (
                  <div className="inline-flex items-center gap-1 bg-slate-800/90 p-1 rounded-xl border border-slate-700/80">
                    {SYNCED_PHASES.map((ph) => (
                      <button
                        key={ph.key}
                        type="button"
                        onClick={() => handleSyncedPhaseSelect(ph)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                          syncedState.phase === ph.key
                            ? 'bg-primary-600 text-white'
                            : 'text-slate-300 hover:text-white'
                        }`}
                      >
                        {ph.label} ({ph.minutes}m)
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Big synced countdown */}
              <div className="text-center py-2">
                <p className="font-mono text-5xl sm:text-6xl font-semibold tabular-nums tracking-tight text-white">
                  {formatSeconds(syncedRemaining)}
                </p>
                <div className="max-w-md mx-auto mt-4 h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      syncedState.phase === 'pomodoro' ? 'bg-primary-500' : 'bg-emerald-400'
                    }`}
                    style={{ width: `${syncedProgressPct}%` }}
                  />
                </div>
                <p className="text-xs text-slate-400 mt-2.5">
                  {syncedState.running
                    ? 'Synchronized live across all participants in this room.'
                    : room.isHost
                      ? 'Paused. Start the cycle to begin everyone together.'
                      : 'Waiting for the room host to start or resume the cycle.'}
                </p>
              </div>

              {/* Host controls + Member Cycle Logging */}
              <div className="pt-4 border-t border-slate-800 flex flex-col md:flex-row md:items-center justify-between gap-4">
                {room.isHost ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSyncedToggleRun}
                      className="btn-primary text-xs py-2.5 px-5"
                    >
                      {syncedState.running ? (
                        <>
                          <Pause className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                          Pause Room
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                          Start Room
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleSyncedReset}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                      Reset
                    </button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">
                    Controlled by room host
                  </span>
                )}

                {/* Log completed cycle to personal subject */}
                <div className="flex items-center gap-2 flex-wrap">
                  <label htmlFor="synced-log-subject" className="sr-only">
                    Subject for synced session logging
                  </label>
                  <select
                    id="synced-log-subject"
                    value={syncedLogSubjectId}
                    onChange={(e) => setSyncedLogSubjectId(e.target.value)}
                    className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-slate-100 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500"
                  >
                    {subjects.map((subj) => (
                      <option key={subj.id} value={subj.id}>
                        {subj.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={
                      loggingSynced ||
                      syncedState.phase !== 'pomodoro' ||
                      syncedElapsed < 60 ||
                      lastLoggedCycleKey === syncedCycleKey
                    }
                    onClick={handleLogSyncedCycle}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-semibold transition-colors"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                    {lastLoggedCycleKey === syncedCycleKey
                      ? 'Cycle Logged'
                      : `Log Cycle (${formatDuration(syncedElapsed)})`}
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* MODE A: INDIVIDUAL LIVE TIMER (Default — embedded global StudyContext timer) */}
          {!isSyncedMode && (
            <SectionCard
              title="Your Live Study Timer"
              subtitle="Synced with your global FocusClock timer and broadcast live to your desk."
              action={
                <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-slate-200/70">
                  {[
                    { key: 'pomodoro', label: 'Pomodoro' },
                    { key: 'countdown', label: 'Countdown' },
                    { key: 'stopwatch', label: 'Stopwatch' },
                  ].map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => switchTimerKind(tab.key)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                        timer.kind === tab.key
                          ? 'bg-white text-primary-600 shadow-hairline'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              }
            >
              <div className="space-y-5">
                {/* Sub-controls: Phase (Pomodoro) or Presets (Countdown) + Subject picker */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  {/* Subject selector */}
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: activeSubject?.color || '#2563EB' }}
                      aria-hidden="true"
                    />
                    <label htmlFor="room-timer-subject" className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                      Subject
                    </label>
                    <select
                      id="room-timer-subject"
                      value={timer.subjectId || activeSubject?.id || ''}
                      onChange={(e) => setTimerSubject(e.target.value)}
                      className="form-input py-1.5 text-xs max-w-[220px]"
                    >
                      {subjects.map((subj) => (
                        <option key={subj.id} value={subj.id}>
                          {subj.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Kind-specific quick controls */}
                  {timer.kind === 'pomodoro' && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {[
                        { key: 'pomodoro', label: `Focus ${settings.pomodoroMinutes}m` },
                        { key: 'shortBreak', label: `Short ${settings.shortBreakMinutes}m` },
                        { key: 'longBreak', label: `Long ${settings.longBreakMinutes}m` },
                      ].map((ph) => (
                        <button
                          key={ph.key}
                          type="button"
                          onClick={() => switchPomodoroPhase(ph.key)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                            timer.phase === ph.key
                              ? 'bg-primary-50 text-primary-700 border-primary-200'
                              : 'bg-white text-slate-600 border-slate-200/80 hover:bg-slate-50'
                          }`}
                        >
                          {ph.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {timer.kind === 'countdown' && !timer.running && (
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {COUNTDOWN_PRESETS.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => {
                            setCustomMinsInput(String(m))
                            setCountdownMinutes(m)
                          }}
                          className={`px-2.5 py-1 rounded-lg font-mono text-xs font-medium border transition-colors ${
                            timer.totalSeconds === m * 60
                              ? 'bg-primary-50 text-primary-700 border-primary-200'
                              : 'bg-white text-slate-600 border-slate-200/80 hover:bg-slate-50'
                          }`}
                        >
                          {m}m
                        </button>
                      ))}
                      <div className="inline-flex items-center gap-1">
                        <input
                          type="number"
                          min={1}
                          max={480}
                          value={customMinsInput}
                          onChange={(e) => setCustomMinsInput(e.target.value)}
                          onBlur={() => {
                            const n = Number(customMinsInput)
                            if (n >= 1 && n <= 480) setCountdownMinutes(n)
                          }}
                          aria-label="Custom countdown minutes"
                          className="w-14 px-2 py-1 rounded-lg border border-slate-200/90 font-mono text-xs tabular-nums text-center"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const n = Number(customMinsInput)
                            if (n >= 1 && n <= 480) setCountdownMinutes(n)
                          }}
                          className="btn-ghost text-xs py-1 px-2"
                        >
                          Set
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Horological Readout & Progress */}
                <div className="py-5 px-4 rounded-2xl bg-slate-50/80 border border-slate-200/70 text-center">
                  <div className="inline-flex items-center gap-2 mb-2">
                    <span
                      className={
                        timer.running
                          ? timer.kind === 'pomodoro' && timer.phase !== 'pomodoro'
                            ? 'badge-amber'
                            : 'badge-green'
                          : timer.elapsedSeconds > 0
                            ? 'badge-amber'
                            : 'badge-slate'
                      }
                    >
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${
                          timer.running
                            ? timer.kind === 'pomodoro' && timer.phase !== 'pomodoro'
                              ? 'bg-amber-500 animate-pulse'
                              : 'bg-emerald-500 animate-pulse'
                            : 'bg-slate-400'
                        }`}
                      />
                      {timer.running
                        ? timer.kind === 'pomodoro' && timer.phase !== 'pomodoro'
                          ? 'On Break'
                          : `Studying · ${activeSubject?.name || 'General'}`
                        : timer.elapsedSeconds > 0
                          ? 'Paused'
                          : 'Ready to Focus'}
                    </span>
                  </div>

                  <p className="font-mono text-5xl sm:text-6xl font-semibold tabular-nums tracking-tight text-slate-900">
                    {personalDisplayTime}
                  </p>

                  {timer.kind !== 'stopwatch' && (
                    <div className="max-w-sm mx-auto mt-4 h-1.5 bg-slate-200/80 rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          timer.kind === 'pomodoro' && timer.phase !== 'pomodoro'
                            ? 'bg-amber-500'
                            : 'bg-primary-600'
                        }`}
                        style={{ width: `${personalProgressPct}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* Action buttons */}
                <div className="flex items-center justify-center gap-2.5 flex-wrap">
                  <button
                    type="button"
                    onClick={timer.running ? pauseTimer : startTimer}
                    className={`btn-primary px-6 py-2.5 text-sm ${
                      timer.running ? 'bg-amber-500 hover:bg-amber-600 active:bg-amber-700' : ''
                    }`}
                  >
                    {timer.running ? (
                      <>
                        <Pause className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                        Pause
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                        {timer.elapsedSeconds > 0 ? 'Resume' : 'Start Focus'}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={!canFinishAndLog}
                    onClick={finishAndLogSession}
                    className="btn-secondary px-4 py-2.5 text-xs"
                    title={
                      canFinishAndLog
                        ? 'Save elapsed focus time to your personal stats'
                        : 'Study for at least 1 minute to log'
                    }
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" strokeWidth={1.75} aria-hidden="true" />
                    Finish &amp; Log
                    {canFinishAndLog && (
                      <span className="font-mono tabular-nums text-slate-500">
                        ({formatDuration(timer.elapsedSeconds)})
                      </span>
                    )}
                  </button>

                  {timer.kind === 'pomodoro' && (
                    <button
                      type="button"
                      onClick={skipPhase}
                      className="btn-ghost px-3 py-2.5 text-xs"
                      title="Skip to next phase"
                    >
                      <SkipForward className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                      Skip
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => resetTimer()}
                    className="btn-ghost px-3 py-2.5 text-xs text-slate-500 hover:text-rose-600"
                    title="Reset timer"
                    aria-label="Reset timer"
                  >
                    <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </SectionCard>
          )}

          {/* ACTIVE STUDY DESKS GRID */}
          <section className="space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-slate-900">
                  Active Study Desks
                </h2>
                <span className="font-mono text-xs tabular-nums px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                  {sortedParticipants.length}
                </span>
              </div>
              <span className="text-xs text-slate-500">
                Real-time presence · Quiet desks
              </span>
            </div>

            {sortedParticipants.length === 0 ? (
              <SectionCard>
                <div className="py-8 text-center">
                  <Timer className="w-6 h-6 text-slate-300 mx-auto mb-2" strokeWidth={1.5} aria-hidden="true" />
                  <p className="text-sm font-medium text-slate-600">Joining your study desk...</p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Participants appear here in real time as they enter the room.
                  </p>
                </div>
              </SectionCard>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {sortedParticipants.map((p) => {
                  const isSelf = String(p.userId) === String(user?.id)
                  const pStatus = p.status || 'idle'

                  // Interpolate ticking timer locally from participant.updatedAt
                  let deskTimer = 'Ready'
                  let deskTimerSub = ''
                  if (isSelf && !isSyncedMode) {
                    if (timer.running || timer.elapsedSeconds > 0) {
                      deskTimer = personalDisplayTime
                      deskTimerSub = timer.kind === 'stopwatch' ? 'elapsed' : 'left'
                    }
                  } else if (pStatus === 'studying' || pStatus === 'break') {
                    const delta = p.updatedAt
                      ? Math.max(0, Math.floor((nowMs - new Date(p.updatedAt).getTime()) / 1000))
                      : 0
                    if (p.mode === 'stopwatch') {
                      deskTimer = formatSeconds((Number(p.elapsedSeconds) || 0) + delta)
                      deskTimerSub = 'elapsed'
                    } else if (Number(p.remainingSeconds) > 0) {
                      deskTimer = formatSeconds(Math.max(0, Number(p.remainingSeconds) - delta))
                      deskTimerSub = 'left'
                    } else {
                      deskTimer = formatSeconds((Number(p.elapsedSeconds) || 0) + delta)
                      deskTimerSub = 'elapsed'
                    }
                  } else if (pStatus === 'paused') {
                    if (p.mode === 'stopwatch' && Number(p.elapsedSeconds) > 0) {
                      deskTimer = formatSeconds(p.elapsedSeconds)
                      deskTimerSub = 'paused'
                    } else if (Number(p.remainingSeconds) > 0) {
                      deskTimer = formatSeconds(p.remainingSeconds)
                      deskTimerSub = 'paused'
                    }
                  }

                  const statusPill =
                    pStatus === 'studying'
                      ? { label: 'Studying', cls: 'badge-green', dot: 'bg-emerald-500 animate-pulse' }
                      : pStatus === 'break'
                        ? { label: 'On Break', cls: 'badge-amber', dot: 'bg-amber-500' }
                        : pStatus === 'paused'
                          ? { label: 'Paused', cls: 'badge-slate', dot: 'bg-amber-400' }
                          : { label: 'Idle', cls: 'badge-slate', dot: 'bg-slate-400' }

                  return (
                    <article
                      key={p.userId}
                      className={`bg-white rounded-2xl p-4 border shadow-card flex flex-col justify-between gap-3.5 transition-colors ${
                        isSelf
                          ? 'border-primary-300 ring-1 ring-primary-100'
                          : 'border-slate-200/80 hover:border-slate-300/90'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={`w-9 h-9 rounded-xl font-display font-semibold text-xs flex items-center justify-center flex-shrink-0 ${
                              isSelf ? 'bg-primary-600 text-white' : 'bg-slate-900 text-white'
                            }`}
                          >
                            {getInitials(p.name, p.username)}
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {p.name}
                              {isSelf && (
                                <span className="text-primary-600 font-medium ml-1">(You)</span>
                              )}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500 truncate">
                              @{p.username}
                            </p>
                          </div>
                        </div>

                        <span className={`${statusPill.cls} text-[10px] py-0.5 px-2 flex-shrink-0`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${statusPill.dot}`} />
                          {statusPill.label}
                        </span>
                      </div>

                      {/* Subject & ticking timer */}
                      <div className="p-3 rounded-xl bg-slate-50/90 border border-slate-100 space-y-2">
                        <div className="flex items-center gap-1.5 text-xs text-slate-700 min-w-0">
                          <BookOpen className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span className="font-medium truncate">
                            {p.subjectName || 'General Focus'}
                          </span>
                        </div>
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-mono text-lg font-semibold tabular-nums text-slate-900 leading-none">
                            {deskTimer}
                          </span>
                          {deskTimerSub && (
                            <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                              {deskTimerSub}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Footer: today's total + dashboard link */}
                      <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-slate-100">
                        <span className="font-mono tabular-nums text-slate-500">
                          Today: <strong className="font-semibold text-slate-700">{formatDuration(isSelf ? todayTotalSeconds : p.todayTotalSeconds)}</strong>
                        </span>
                        <Link
                          to={`/friends/${p.userId}`}
                          className="inline-flex items-center gap-1 font-medium text-primary-600 hover:text-primary-700 transition-colors"
                        >
                          View Dashboard
                          <ExternalLink className="w-3 h-3" strokeWidth={1.75} aria-hidden="true" />
                        </Link>
                      </div>
                    </article>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        {/* RIGHT COLUMN (4 cols): Quiet Study Feed */}
        <aside className="lg:col-span-4">
          <div className="bg-white border border-slate-200/80 rounded-2xl shadow-card flex flex-col h-[560px] lg:sticky lg:top-4 overflow-hidden">
            {/* Feed header */}
            <div className="px-4 py-3.5 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="font-display text-sm font-semibold text-slate-900">
                  Quiet Study Feed
                </h2>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-slate-400">
                Last 50 · Ephemeral
              </span>
            </div>

            {/* Messages list */}
            <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-2.5">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-4">
                  <MessageSquare className="w-6 h-6 text-slate-300 mb-2" strokeWidth={1.5} aria-hidden="true" />
                  <p className="text-xs font-medium text-slate-600">Quiet room feed</p>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                    Share your focus goal for this session or send a quick encouragement chip below.
                  </p>
                </div>
              ) : (
                messages.map((msg) => {
                  const isMine = String(msg.userId) === String(user?.id)
                  if (msg.type === 'reaction') {
                    return (
                      <div
                        key={msg.id}
                        className="px-3 py-2 rounded-xl bg-primary-50/60 border border-primary-100 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <Sparkles
                            className="w-3.5 h-3.5 text-primary-600 flex-shrink-0"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <p className="text-slate-700 truncate">
                            <span className="font-semibold text-slate-900">{msg.name}</span>{' '}
                            <span>{msg.text}</span>
                            {msg.emoji ? <span className="ml-1">{msg.emoji}</span> : null}
                          </p>
                        </div>
                        <span className="font-mono text-[10px] tabular-nums text-slate-400 flex-shrink-0">
                          {formatMessageTime(msg.createdAt)}
                        </span>
                      </div>
                    )
                  }

                  return (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-xl border text-xs ${
                        isMine
                          ? 'bg-primary-50/40 border-primary-100/90'
                          : 'bg-slate-50/80 border-slate-200/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-semibold text-slate-900 truncate">
                          {msg.name}
                          {isMine && (
                            <span className="font-normal text-primary-600 ml-1">(You)</span>
                          )}
                        </span>
                        <span className="font-mono text-[10px] tabular-nums text-slate-400 flex-shrink-0">
                          {formatMessageTime(msg.createdAt)}
                        </span>
                      </div>
                      <p className="text-slate-700 leading-relaxed break-words">{msg.text}</p>
                    </div>
                  )
                })
              )}
              <div ref={feedEndRef} />
            </div>

            {/* Quick Reaction Chips (crisp Lucide icon + label) */}
            <div className="px-3 py-2.5 border-t border-slate-100 bg-slate-50/60 flex items-center gap-1.5 flex-wrap flex-shrink-0">
              {QUICK_REACTIONS.map((reaction) => {
                const Icon = reaction.icon
                return (
                  <button
                    key={reaction.id}
                    type="button"
                    disabled={!connected}
                    onClick={() => handleSendReaction(reaction)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200/90 hover:border-primary-300 hover:text-primary-700 text-[11px] font-medium text-slate-600 transition-colors disabled:opacity-50"
                  >
                    <Icon className="w-3 h-3 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                    {reaction.label}
                  </button>
                )
              })}
            </div>

            {/* Message Input */}
            <form
              onSubmit={handleSendChat}
              className="p-3 border-t border-slate-100 bg-white flex items-center gap-2 flex-shrink-0"
            >
              <label htmlFor="room-chat-input" className="sr-only">
                Send a message to the quiet study feed
              </label>
              <input
                id="room-chat-input"
                type="text"
                maxLength={500}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={!connected}
                placeholder={connected ? 'Share your focus goal...' : 'Connecting to room...'}
                className="form-input text-xs py-2 flex-1"
              />
              <button
                type="submit"
                disabled={!connected || sendingChat || !chatInput.trim()}
                className="btn-primary text-xs py-2 px-3 flex-shrink-0"
                aria-label="Send message"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </form>
          </div>
        </aside>
      </div>
    </div>
  )
}
