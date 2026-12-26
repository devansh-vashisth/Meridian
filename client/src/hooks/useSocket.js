import {
  createContext,
  createElement,
  useContext,
  useEffect,
  useState,
  useCallback,
  useRef,
} from 'react'
import { io } from 'socket.io-client'
import { useAuth } from '../context/AuthContext'
import { useStudy } from '../context/StudyContext'
import { computeTotals } from '../utils/studyStats'
import api from '../utils/api'

export const SocketContext = createContext(null)

export function SocketProvider({ children }) {
  const { token, isAuthenticated } = useAuth()
  const { timer, subjects, sessions, addToast } = useStudy()

  const [socket, setSocket] = useState(null)
  const [connected, setConnected] = useState(false)
  const [notifications, setNotifications] = useState([])
  const [pendingFriendRequests, setPendingFriendRequests] = useState([])

  const socketRef = useRef(null)

  const addNotification = useCallback((notif) => {
    setNotifications((prev) => [
      {
        id: notif.id || `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        type: notif.type || 'info',
        title: notif.title || 'Notification',
        message: notif.message || '',
        fromUserId: notif.fromUserId || null,
        fromName: notif.fromName || '',
        fromUsername: notif.fromUsername || '',
        read: false,
        createdAt: notif.createdAt || new Date().toISOString(),
      },
      ...prev.slice(0, 29),
    ])
  }, [])

  const markAllRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }, [])

  const markRead = useCallback((id) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    )
  }, [])

  const clearNotifications = useCallback(() => {
    setNotifications([])
  }, [])

  const refreshFriendRequests = useCallback(async () => {
    if (!isAuthenticated) {
      setPendingFriendRequests([])
      return
    }
    try {
      const data = await api.get('/friends')
      const incoming = Array.isArray(data?.incomingRequests)
        ? data.incomingRequests
        : []
      setPendingFriendRequests(incoming)
    } catch {
      // Non-fatal if friends route isn't active or offline
    }
  }, [isAuthenticated])

  // Manage single shared Socket.IO connection
  useEffect(() => {
    if (!isAuthenticated || !token) {
      if (socketRef.current) {
        socketRef.current.disconnect()
        socketRef.current = null
      }
      setSocket(null)
      setConnected(false)
      setNotifications([])
      setPendingFriendRequests([])
      return undefined
    }

    const instance = io('/', {
      path: '/socket.io',
      auth: { token },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1500,
    })

    socketRef.current = instance
    setSocket(instance)

    const onConnect = () => {
      setConnected(true)
      refreshFriendRequests()
    }

    const onDisconnect = () => {
      setConnected(false)
    }

    const onFriendCheered = (payload) => {
      const fromUser = payload?.fromUser || {}
      const sender =
        fromUser.name ||
        payload?.fromName ||
        fromUser.username ||
        payload?.fromUsername ||
        'A friend'
      const msg = payload?.message || 'Sent you a study cheer!'
      addToast({
        title: `${sender} cheered you on`,
        description: msg,
        variant: 'success',
      })
      addNotification({
        id: payload?.id,
        type: 'cheer',
        title: `${sender} cheered you on`,
        message: msg,
        fromUserId: fromUser.id || payload?.fromUserId || null,
        fromName: sender,
        fromUsername: fromUser.username || payload?.fromUsername || '',
        createdAt: payload?.createdAt || new Date().toISOString(),
      })
    }

    instance.on('connect', onConnect)
    instance.on('disconnect', onDisconnect)
    instance.on('friend:cheered', onFriendCheered)

    return () => {
      instance.off('connect', onConnect)
      instance.off('disconnect', onDisconnect)
      instance.off('friend:cheered', onFriendCheered)
      instance.disconnect()
      if (socketRef.current === instance) {
        socketRef.current = null
      }
      setSocket(null)
      setConnected(false)
    }
  }, [isAuthenticated, token, addToast, addNotification, refreshFriendRequests])

  const isTimerUntouched = timer.elapsedSeconds === 0
  const { todaySeconds } = computeTotals(sessions, 'today')
  const timerProgressRef = useRef({
    elapsedSeconds: timer.elapsedSeconds,
    remainingSeconds: timer.remainingSeconds,
  })
  timerProgressRef.current = {
    elapsedSeconds: timer.elapsedSeconds,
    remainingSeconds: timer.remainingSeconds,
  }

  // Broadcast presence:update only on meaningful state transitions (not every 1s tick)
  useEffect(() => {
    const s = socketRef.current
    if (!s || !connected) return

    const activeSubject =
      subjects.find(
        (sub) =>
          sub.id === timer.subjectId ||
          sub._id === timer.subjectId ||
          sub.clientSubjectId === timer.subjectId
      ) || subjects[0]

    const status = timer.running
      ? timer.kind === 'pomodoro' && timer.phase !== 'pomodoro'
        ? 'break'
        : 'studying'
      : !isTimerUntouched
        ? 'paused'
        : 'idle'

    const { elapsedSeconds, remainingSeconds } = timerProgressRef.current

    s.emit('presence:update', {
      status,
      mode: timer.kind === 'countdown' ? 'timer' : timer.kind,
      phase: timer.phase,
      subjectId: activeSubject?.id || timer.subjectId || null,
      subjectName: activeSubject?.name || 'General',
      subjectColor: activeSubject?.color || '#2563eb',
      elapsedSeconds,
      remainingSeconds,
      todayTotalSeconds: todaySeconds,
    })
  }, [
    connected,
    timer.running,
    timer.kind,
    timer.phase,
    timer.subjectId,
    isTimerUntouched,
    subjects,
    todaySeconds,
  ])

  const sendCheer = useCallback((toUserId, message = 'Keep going!', ack) => {
    if (!socketRef.current || !socketRef.current.connected) return false
    if (typeof ack === 'function') {
      socketRef.current.emit('friend:cheer', { toUserId, message }, ack)
    } else {
      socketRef.current.emit('friend:cheer', { toUserId, message })
    }
    return true
  }, [])

  const unreadCount =
    notifications.filter((n) => !n.read).length + pendingFriendRequests.length

  const value = {
    socket,
    connected,
    notifications,
    pendingFriendRequests,
    unreadCount,
    addNotification,
    markAllRead,
    markRead,
    clearNotifications,
    refreshFriendRequests,
    sendCheer,
  }

  return createElement(SocketContext.Provider, { value }, children)
}

export function useSocket() {
  const ctx = useContext(SocketContext)
  if (!ctx) {
    return {
      socket: null,
      connected: false,
      notifications: [],
      pendingFriendRequests: [],
      unreadCount: 0,
      addNotification: () => {},
      markAllRead: () => {},
      markRead: () => {},
      clearNotifications: () => {},
      refreshFriendRequests: () => {},
      sendCheer: () => false,
    }
  }
  return ctx
}

export default useSocket
