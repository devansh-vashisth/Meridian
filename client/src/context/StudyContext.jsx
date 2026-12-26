import {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react'
import { useAuth, LOCAL_STUDY_KEYS } from './AuthContext'
import api from '../utils/api'
import { playChime } from '../utils/audioChime'
import { formatDuration } from '../utils/studyStats'
import { formatSeconds } from '../hooks/useTimer'

const StudyContext = createContext(null)

export const DEFAULT_SUBJECTS = [
  { id: 'subj_math', clientSubjectId: 'subj_math', name: 'Mathematics', color: '#2563eb' },
  { id: 'subj_cs', clientSubjectId: 'subj_cs', name: 'Computer Science', color: '#0891b2' },
  { id: 'subj_physics', clientSubjectId: 'subj_physics', name: 'Physics', color: '#7c3aed' },
  { id: 'subj_general', clientSubjectId: 'subj_general', name: 'General', color: '#475569' },
]

export const DEFAULT_SETTINGS = {
  pomodoroMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakInterval: 4,
  dailyGoalHours: 4,
  autoStartBreaks: false,
  autoStartPomodoros: false,
  soundAlerts: true,
  soundChoice: 'bell',
  desktopNotify: false,
  use24Hour: false,
}

function generateClientId(prefix) {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`
}

function safeRead(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function safeWrite(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Ignore quota/private mode errors
  }
}

function normalizeSubject(s) {
  if (!s) return null
  const id = String(s._id || s.id || s.clientSubjectId || generateClientId('subj'))
  return {
    ...s,
    id,
    _id: s._id || undefined,
    clientSubjectId: s.clientSubjectId || id,
    name: s.name || 'Untitled',
    color: s.color || '#2563eb',
    isArchived: Boolean(s.isArchived),
  }
}

function normalizeSession(s) {
  if (!s) return null
  const id = String(s._id || s.id || s.clientSessionId || generateClientId('sess'))
  return {
    ...s,
    id,
    _id: s._id || undefined,
    clientSessionId: s.clientSessionId || id,
    subjectId: s.subjectId ? String(s.subjectId) : 'subj_general',
    subjectName: s.subjectName || 'General',
    subjectColor: s.subjectColor || '#475569',
    mode: s.mode || 'pomodoro',
    durationSeconds: Number(s.durationSeconds || 0),
    taskId: s.taskId ? String(s.taskId) : null,
    taskTitle: s.taskTitle || '',
    startedAt: s.startedAt || s.endedAt || new Date().toISOString(),
    endedAt: s.endedAt || s.startedAt || new Date().toISOString(),
    completed: s.completed !== false,
  }
}

function normalizeTask(t) {
  if (!t) return null
  const id = String(t._id || t.id || t.clientTaskId || generateClientId('task'))
  return {
    ...t,
    id,
    _id: t._id || undefined,
    clientTaskId: t.clientTaskId || id,
    title: t.title || 'Untitled Task',
    subjectId: t.subjectId ? String(t.subjectId) : 'subj_general',
    subjectName: t.subjectName || 'General',
    priority: t.priority || 'medium',
    pomodoros: Math.max(1, Number(t.pomodoros) || 2),
    completedPomodoros: Math.max(0, Number(t.completedPomodoros) || 0),
    dueDate: t.dueDate || '',
    done: Boolean(t.done),
  }
}

function getPhaseDurationSeconds(phase, settings) {
  if (phase === 'shortBreak') return Math.max(1, Number(settings.shortBreakMinutes) || 5) * 60
  if (phase === 'longBreak') return Math.max(1, Number(settings.longBreakMinutes) || 15) * 60
  return Math.max(1, Number(settings.pomodoroMinutes) || 25) * 60
}

function buildInitialTimer(settings, defaultSubjectId) {
  const initialTotal = getPhaseDurationSeconds('pomodoro', settings)
  return {
    kind: 'pomodoro',
    phase: 'pomodoro',
    running: false,
    remainingSeconds: initialTotal,
    elapsedSeconds: 0,
    totalSeconds: initialTotal,
    startedAt: null,
    sessionStartedAt: null,
    endAt: null,
    baseElapsedSeconds: 0,
    laps: [],
    subjectId: defaultSubjectId || 'subj_math',
    taskId: null,
    taskTitle: '',
    completedPomodorosInCycle: 0,
    finishedJustNow: false,
  }
}

function hydrateTimerFromStorage(settings, defaultSubjectId) {
  const saved = safeRead(LOCAL_STUDY_KEYS.activeTimer, null)
  if (!saved || typeof saved !== 'object') {
    return buildInitialTimer(settings, defaultSubjectId)
  }

  const base = {
    ...buildInitialTimer(settings, defaultSubjectId),
    ...saved,
    laps: Array.isArray(saved.laps) ? saved.laps : [],
  }

  if (base.running) {
    const now = Date.now()
    if (base.kind === 'stopwatch' && base.startedAt) {
      const elapsed = Math.max(
        0,
        (Number(base.baseElapsedSeconds) || 0) + Math.floor((now - base.startedAt) / 1000)
      )
      return { ...base, elapsedSeconds: elapsed, remainingSeconds: 0 }
    }
    if (base.endAt) {
      const remaining = Math.max(0, Math.ceil((base.endAt - now) / 1000))
      const elapsed = Math.max(0, (Number(base.totalSeconds) || 0) - remaining)
      return { ...base, remainingSeconds: remaining, elapsedSeconds: elapsed }
    }
  }

  return base
}

function sendDesktopNotification(title, body) {
  if (typeof window === 'undefined' || !('Notification' in window)) return
  if (Notification.permission === 'granted') {
    try {
      new Notification(title, { body })
    } catch {
      // Ignore notification errors in restricted contexts
    }
  }
}

export function StudyProvider({ children }) {
  const { user, isAuthenticated, updateProfile } = useAuth()

  const [subjects, setSubjects] = useState(() => {
    const saved = safeRead(LOCAL_STUDY_KEYS.subjects, null)
    if (Array.isArray(saved) && saved.length > 0) {
      return saved.map(normalizeSubject).filter(Boolean)
    }
    return DEFAULT_SUBJECTS
  })

  const [sessions, setSessions] = useState(() => {
    const saved = safeRead(LOCAL_STUDY_KEYS.sessions, [])
    return Array.isArray(saved) ? saved.map(normalizeSession).filter(Boolean) : []
  })

  const [tasks, setTasks] = useState(() => {
    const saved = safeRead(LOCAL_STUDY_KEYS.tasks, [])
    return Array.isArray(saved) ? saved.map(normalizeTask).filter(Boolean) : []
  })

  const [settings, setSettings] = useState(() => {
    const saved = safeRead(LOCAL_STUDY_KEYS.settings, null)
    return { ...DEFAULT_SETTINGS, ...(saved || {}) }
  })

  const [activeFocusTarget, setActiveFocusTargetState] = useState(null)
  const [syncing, setSyncing] = useState(false)
  const [toasts, setToasts] = useState([])

  const [timer, setTimer] = useState(() =>
    hydrateTimerFromStorage(
      { ...DEFAULT_SETTINGS, ...(safeRead(LOCAL_STUDY_KEYS.settings, null) || {}) },
      DEFAULT_SUBJECTS[0].id
    )
  )

  // Keep refs for interval callbacks without re-creating timers every tick
  const timerRef = useRef(timer)
  timerRef.current = timer
  const settingsRef = useRef(settings)
  settingsRef.current = settings
  const subjectsRef = useRef(subjects)
  subjectsRef.current = subjects
  const tasksRef = useRef(tasks)
  tasksRef.current = tasks
  const isAuthRef = useRef(isAuthenticated)
  isAuthRef.current = isAuthenticated
  const completingRef = useRef(false)
  const toastTimersRef = useRef(new Map())

  /* ─── Toast System ──────────────────────────────────────── */
  const dismissToast = useCallback((id) => {
    const handle = toastTimersRef.current.get(id)
    if (handle) {
      clearTimeout(handle)
      toastTimersRef.current.delete(id)
    }
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const addToast = useCallback(
    ({ title, description = '', variant = 'info', duration = 4500 }) => {
      const id = generateClientId('toast')
      setToasts((prev) => [...prev.slice(-4), { id, title, description, variant }])
      if (duration > 0) {
        const handle = setTimeout(() => {
          toastTimersRef.current.delete(id)
          setToasts((prev) => prev.filter((t) => t.id !== id))
        }, duration)
        toastTimersRef.current.set(id, handle)
      }
      return id
    },
    []
  )

  useEffect(() => {
    const timers = toastTimersRef.current
    const onExternalToast = (e) => {
      if (e?.detail?.title) addToast(e.detail)
    }
    window.addEventListener('focusclock:toast', onExternalToast)
    return () => {
      window.removeEventListener('focusclock:toast', onExternalToast)
      timers.forEach((h) => clearTimeout(h))
      timers.clear()
    }
  }, [addToast])

  /* ─── Persist Local Mode State ──────────────────────────── */
  useEffect(() => {
    if (!isAuthenticated) {
      safeWrite(LOCAL_STUDY_KEYS.subjects, subjects)
    }
  }, [subjects, isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) {
      safeWrite(LOCAL_STUDY_KEYS.sessions, sessions)
    }
  }, [sessions, isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) {
      safeWrite(LOCAL_STUDY_KEYS.tasks, tasks)
    }
  }, [tasks, isAuthenticated])

  useEffect(() => {
    if (!isAuthenticated) {
      safeWrite(LOCAL_STUDY_KEYS.settings, settings)
    }
  }, [settings, isAuthenticated])

  useEffect(() => {
    safeWrite(LOCAL_STUDY_KEYS.activeTimer, timer)
  }, [timer])

  /* ─── Resolve Subject Helper ────────────────────────────── */
  const findSubject = useCallback((subjectId, fallbackName) => {
    const list = subjectsRef.current
    if (subjectId) {
      const byId = list.find(
        (s) =>
          String(s.id) === String(subjectId) ||
          String(s._id) === String(subjectId) ||
          String(s.clientSubjectId) === String(subjectId)
      )
      if (byId) return byId
    }
    if (fallbackName) {
      const byName = list.find(
        (s) => s.name.toLowerCase() === String(fallbackName).trim().toLowerCase()
      )
      if (byName) return byName
    }
    return list[0] || DEFAULT_SUBJECTS[3]
  }, [])

  /* ─── Hydrate Cloud Data When Authenticated ─────────────── */
  const applyCloudSnapshot = useCallback((cloudSubjects, cloudSessions, cloudTasks, cloudUser) => {
    const normSubjects = Array.isArray(cloudSubjects)
      ? cloudSubjects.map(normalizeSubject).filter(Boolean)
      : []
    const normSessions = Array.isArray(cloudSessions)
      ? cloudSessions.map(normalizeSession).filter(Boolean)
      : []
    const normTasks = Array.isArray(cloudTasks)
      ? cloudTasks.map(normalizeTask).filter(Boolean)
      : []

    if (normSubjects.length > 0) {
      setSubjects(normSubjects)
      // Reconcile active timer's subjectId if it pointed to a guest ID
      setTimer((prev) => {
        const matched = normSubjects.find(
          (s) =>
            s.id === prev.subjectId ||
            s.clientSubjectId === prev.subjectId ||
            s._id === prev.subjectId
        )
        if (matched && matched.id !== prev.subjectId) {
          return { ...prev, subjectId: matched.id }
        }
        if (!matched) {
          return { ...prev, subjectId: normSubjects[0].id }
        }
        return prev
      })
    }
    setSessions(normSessions)
    setTasks(normTasks)

    if (cloudUser) {
      setSettings((prev) => ({
        ...prev,
        ...(cloudUser.timerSettings || {}),
        dailyGoalHours: cloudUser.dailyGoalHours ?? prev.dailyGoalHours,
      }))
    }
  }, [])

  const refreshStudyData = useCallback(async () => {
    if (!isAuthRef.current) return
    setSyncing(true)
    try {
      const [subjRes, sessRes, taskRes] = await Promise.all([
        api.get('/subjects'),
        api.get('/sessions'),
        api.get('/tasks'),
      ])
      const nextSubjects = Array.isArray(subjRes) ? subjRes : subjRes?.subjects || []
      const nextSessions = Array.isArray(sessRes) ? sessRes : sessRes?.sessions || []
      const nextTasks = Array.isArray(taskRes) ? taskRes : taskRes?.tasks || []
      applyCloudSnapshot(nextSubjects, nextSessions, nextTasks, user)
    } catch {
      // Silently preserve existing state if offline/server unreachable
    } finally {
      setSyncing(false)
    }
  }, [applyCloudSnapshot, user])

  useEffect(() => {
    if (isAuthenticated) {
      refreshStudyData()
    }
  }, [isAuthenticated, refreshStudyData])

  useEffect(() => {
    const onSynced = (e) => {
      const res = e?.detail?.syncResult
      if (res) {
        applyCloudSnapshot(res.subjects, res.sessions, res.tasks, res.user)
      }
    }
    const onLogout = () => {
      setSubjects(DEFAULT_SUBJECTS)
      setSessions([])
      setTasks([])
      setSettings(DEFAULT_SETTINGS)
      setActiveFocusTargetState(null)
      setTimer(buildInitialTimer(DEFAULT_SETTINGS, DEFAULT_SUBJECTS[0].id))
    }
    window.addEventListener('focusclock:synced', onSynced)
    window.addEventListener('focusclock:logout', onLogout)
    return () => {
      window.removeEventListener('focusclock:synced', onSynced)
      window.removeEventListener('focusclock:logout', onLogout)
    }
  }, [applyCloudSnapshot])

  /* ─── CRUD: Subjects ────────────────────────────────────── */
  const addSubject = useCallback(
    async ({ name, color = '#2563eb' }) => {
      const cleanName = String(name || '').trim()
      if (!cleanName) throw new Error('Subject name is required')

      const clientSubjectId = generateClientId('subj')
      const optimistic = normalizeSubject({
        id: clientSubjectId,
        clientSubjectId,
        name: cleanName,
        color,
      })

      setSubjects((prev) => [...prev, optimistic])

      if (isAuthRef.current) {
        try {
          const data = await api.post('/subjects', {
            name: cleanName,
            color,
            clientSubjectId,
          })
          const created = normalizeSubject(data?.subject || data)
          setSubjects((prev) =>
            prev.map((s) => (s.id === optimistic.id ? created : s))
          )
          return created
        } catch (err) {
          setSubjects((prev) => prev.filter((s) => s.id !== optimistic.id))
          addToast({
            title: 'Could not add subject',
            description: err?.message || 'Please try again.',
            variant: 'error',
          })
          throw err
        }
      }

      return optimistic
    },
    [addToast]
  )

  const updateSubject = useCallback(
    async (id, updates) => {
      const targetId = String(id)
      const prevList = subjectsRef.current
      setSubjects((prev) =>
        prev.map((s) => (s.id === targetId ? { ...s, ...updates } : s))
      )

      if (isAuthRef.current) {
        try {
          const data = await api.patch(`/subjects/${targetId}`, updates)
          const updated = normalizeSubject(data?.subject || data)
          setSubjects((prev) => prev.map((s) => (s.id === targetId ? updated : s)))
          return updated
        } catch (err) {
          setSubjects(prevList)
          addToast({
            title: 'Could not update subject',
            description: err?.message || 'Please try again.',
            variant: 'error',
          })
          throw err
        }
      }
      return subjectsRef.current.find((s) => s.id === targetId) || null
    },
    [addToast]
  )

  const deleteSubject = useCallback(
    async (id) => {
      const targetId = String(id)
      const prevList = subjectsRef.current
      if (prevList.length <= 1) {
        addToast({
          title: 'At least one subject required',
          description: 'Keep at least one subject to categorize sessions.',
          variant: 'warning',
        })
        return false
      }

      const remaining = prevList.filter((s) => s.id !== targetId)
      setSubjects(remaining)
      if (timerRef.current.subjectId === targetId && remaining[0]) {
        setTimer((prev) => ({ ...prev, subjectId: remaining[0].id }))
      }

      if (isAuthRef.current) {
        try {
          await api.delete(`/subjects/${targetId}`)
        } catch (err) {
          setSubjects(prevList)
          addToast({
            title: 'Could not delete subject',
            description: err?.message || 'Please try again.',
            variant: 'error',
          })
          throw err
        }
      }
      return true
    },
    [addToast]
  )

  /* ─── CRUD: Sessions ────────────────────────────────────── */
  const logSession = useCallback(
    async ({
      subjectId,
      subjectName,
      subjectColor,
      mode = 'pomodoro',
      durationSeconds,
      taskId = null,
      taskTitle = '',
      startedAt,
      endedAt,
      completed = true,
    }) => {
      const cleanDuration = Math.round(Number(durationSeconds) || 0)
      if (cleanDuration < 60) {
        return null
      }

      const resolvedSubject = findSubject(subjectId, subjectName)
      const endIso = endedAt ? new Date(endedAt).toISOString() : new Date().toISOString()
      const startIso = startedAt
        ? new Date(startedAt).toISOString()
        : new Date(new Date(endIso).getTime() - cleanDuration * 1000).toISOString()

      const clientSessionId = generateClientId('sess')
      const optimistic = normalizeSession({
        id: clientSessionId,
        clientSessionId,
        subjectId: resolvedSubject?.id || subjectId || 'subj_general',
        subjectName: subjectName || resolvedSubject?.name || 'General',
        subjectColor: subjectColor || resolvedSubject?.color || '#475569',
        mode,
        durationSeconds: cleanDuration,
        taskId: taskId || null,
        taskTitle: taskTitle || '',
        startedAt: startIso,
        endedAt: endIso,
        completed,
      })

      setSessions((prev) => [optimistic, ...prev])

      // Optimistically increment linked task completedPomodoros when applicable
      if (taskId) {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === String(taskId)
              ? { ...t, completedPomodoros: (Number(t.completedPomodoros) || 0) + 1 }
              : t
          )
        )
      }

      if (isAuthRef.current) {
        try {
          const data = await api.post('/sessions', {
            clientSessionId,
            subjectId: resolvedSubject?._id || undefined,
            subjectName: optimistic.subjectName,
            subjectColor: optimistic.subjectColor,
            mode: optimistic.mode,
            durationSeconds: optimistic.durationSeconds,
            taskId: taskId || undefined,
            taskTitle: optimistic.taskTitle,
            startedAt: optimistic.startedAt,
            endedAt: optimistic.endedAt,
            completed: optimistic.completed,
          })
          const created = normalizeSession(data?.session || data)
          setSessions((prev) =>
            prev.map((s) => (s.id === optimistic.id ? created : s))
          )
          if (data?.task) {
            const syncedTask = normalizeTask(data.task)
            setTasks((prev) =>
              prev.map((t) => (t.id === syncedTask.id ? syncedTask : t))
            )
          } else if (taskId && mode !== 'pomodoro') {
            const matchedTask = tasksRef.current.find((t) => t.id === String(taskId))
            if (matchedTask) {
              api
                .patch(`/tasks/${taskId}`, {
                  completedPomodoros: Number(matchedTask.completedPomodoros) || 1,
                })
                .catch(() => {})
            }
          }
          return created
        } catch (err) {
          addToast({
            title: 'Session saved locally, sync pending',
            description: err?.message || 'Could not reach server to save session.',
            variant: 'warning',
          })
          return optimistic
        }
      }

      return optimistic
    },
    [findSubject, addToast]
  )

  const deleteSession = useCallback(
    async (id) => {
      const targetId = String(id)
      const prevSessions = sessions
      setSessions((prev) => prev.filter((s) => s.id !== targetId))

      if (isAuthRef.current) {
        try {
          await api.delete(`/sessions/${targetId}`)
        } catch (err) {
          setSessions(prevSessions)
          addToast({
            title: 'Could not delete session',
            description: err?.message || 'Please try again.',
            variant: 'error',
          })
          throw err
        }
      }
      return true
    },
    [sessions, addToast]
  )

  /* ─── CRUD: Tasks ───────────────────────────────────────── */
  const addTask = useCallback(
    async ({
      title,
      subjectId,
      subjectName,
      priority = 'medium',
      pomodoros = 2,
      dueDate = '',
    }) => {
      const cleanTitle = String(title || '').trim()
      if (!cleanTitle) throw new Error('Task title is required')

      const resolvedSubject = findSubject(subjectId, subjectName)
      const clientTaskId = generateClientId('task')
      const optimistic = normalizeTask({
        id: clientTaskId,
        clientTaskId,
        title: cleanTitle,
        subjectId: resolvedSubject?.id || subjectId || 'subj_general',
        subjectName: subjectName || resolvedSubject?.name || 'General',
        priority,
        pomodoros: Math.max(1, Number(pomodoros) || 2),
        completedPomodoros: 0,
        dueDate: dueDate || '',
        done: false,
      })

      setTasks((prev) => [optimistic, ...prev])

      if (isAuthRef.current) {
        try {
          const data = await api.post('/tasks', {
            clientTaskId,
            title: optimistic.title,
            subjectId: resolvedSubject?._id || undefined,
            subjectName: optimistic.subjectName,
            priority: optimistic.priority,
            pomodoros: optimistic.pomodoros,
            dueDate: optimistic.dueDate || undefined,
          })
          const created = normalizeTask(data?.task || data)
          setTasks((prev) => prev.map((t) => (t.id === optimistic.id ? created : t)))
          return created
        } catch (err) {
          setTasks((prev) => prev.filter((t) => t.id !== optimistic.id))
          addToast({
            title: 'Could not create task',
            description: err?.message || 'Please try again.',
            variant: 'error',
          })
          throw err
        }
      }
      return optimistic
    },
    [findSubject, addToast]
  )

  const updateTask = useCallback(
    async (id, updates) => {
      const targetId = String(id)
      let prevSnapshot = null
      const resolvedUpdates = { ...updates }

      if (updates.subjectId && !updates.subjectName) {
        const subj = findSubject(updates.subjectId)
        if (subj) resolvedUpdates.subjectName = subj.name
      }

      setTasks((prev) => {
        prevSnapshot = prev
        return prev.map((t) => (t.id === targetId ? { ...t, ...resolvedUpdates } : t))
      })

      if (isAuthRef.current) {
        try {
          const data = await api.patch(`/tasks/${targetId}`, resolvedUpdates)
          const updated = normalizeTask(data?.task || data)
          setTasks((prev) => prev.map((t) => (t.id === targetId ? updated : t)))
          return updated
        } catch (err) {
          if (prevSnapshot) setTasks(prevSnapshot)
          addToast({
            title: 'Could not update task',
            description: err?.message || 'Please try again.',
            variant: 'error',
          })
          throw err
        }
      }
      return resolvedUpdates
    },
    [findSubject, addToast]
  )

  const toggleTask = useCallback(
    async (id) => {
      const targetId = String(id)
      const current = tasks.find((t) => t.id === targetId)
      if (!current) return null
      return updateTask(targetId, { done: !current.done })
    },
    [tasks, updateTask]
  )

  const deleteTask = useCallback(
    async (id) => {
      const targetId = String(id)
      const prevTasks = tasks
      setTasks((prev) => prev.filter((t) => t.id !== targetId))

      if (timerRef.current.taskId === targetId) {
        setTimer((prev) => ({ ...prev, taskId: null, taskTitle: '' }))
      }

      if (isAuthRef.current) {
        try {
          await api.delete(`/tasks/${targetId}`)
        } catch (err) {
          setTasks(prevTasks)
          addToast({
            title: 'Could not delete task',
            description: err?.message || 'Please try again.',
            variant: 'error',
          })
          throw err
        }
      }
      return true
    },
    [tasks, addToast]
  )

  /* ─── Settings ──────────────────────────────────────────── */
  const updateSettings = useCallback(
    async (updates) => {
      const next = { ...settingsRef.current, ...updates }
      setSettings(next)

      // If timer is idle at the start of a pomodoro phase, sync duration immediately
      setTimer((prev) => {
        if (
          !prev.running &&
          prev.kind === 'pomodoro' &&
          prev.elapsedSeconds === 0
        ) {
          const nextDur = getPhaseDurationSeconds(prev.phase, next)
          return { ...prev, totalSeconds: nextDur, remainingSeconds: nextDur }
        }
        return prev
      })

      if (isAuthRef.current) {
        try {
          const { dailyGoalHours, ...timerSettings } = next
          await updateProfile({
            dailyGoalHours,
            timerSettings,
          })
        } catch (err) {
          addToast({
            title: 'Settings saved locally',
            description: err?.message || 'Could not sync settings to cloud.',
            variant: 'warning',
          })
        }
      }

      return next
    },
    [updateProfile, addToast]
  )

  /* ─── Global Persistent Timer Engine ────────────────────── */
  const handleTimerZero = useCallback(async () => {
    if (completingRef.current) return
    completingRef.current = true

    try {
      const current = timerRef.current
      const cfg = settingsRef.current
      const subject = findSubject(current.subjectId)

      if (cfg.soundAlerts) {
        playChime(cfg.soundChoice || 'bell')
      }

      if (current.kind === 'pomodoro') {
        if (current.phase === 'pomodoro') {
          if (current.totalSeconds >= 60) {
            await logSession({
              subjectId: subject?.id || current.subjectId,
              subjectName: subject?.name || 'General',
              subjectColor: subject?.color || '#2563eb',
              mode: 'pomodoro',
              durationSeconds: current.totalSeconds,
              taskId: current.taskId,
              taskTitle: current.taskTitle,
              startedAt: current.sessionStartedAt || Date.now() - current.totalSeconds * 1000,
              endedAt: Date.now(),
              completed: true,
            })
            addToast({
              title: 'Focus session logged',
              description: `${formatDuration(current.totalSeconds)} of ${subject?.name || 'General'} recorded.`,
              variant: 'success',
            })
          }

          if (cfg.desktopNotify) {
            sendDesktopNotification(
              'Focus session complete',
              `${formatDuration(current.totalSeconds)} of ${subject?.name || 'General'} logged. Time for a break.`
            )
          }

          const nextCycle = (Number(current.completedPomodorosInCycle) || 0) + 1
          const interval = Math.max(1, Number(cfg.longBreakInterval) || 4)
          const nextPhase = nextCycle % interval === 0 ? 'longBreak' : 'shortBreak'
          const nextTotal = getPhaseDurationSeconds(nextPhase, cfg)
          const now = Date.now()
          const autoStart = Boolean(cfg.autoStartBreaks)

          setTimer((prev) => ({
            ...prev,
            phase: nextPhase,
            totalSeconds: nextTotal,
            remainingSeconds: nextTotal,
            elapsedSeconds: 0,
            running: autoStart,
            startedAt: autoStart ? now : null,
            sessionStartedAt: autoStart ? now : null,
            endAt: autoStart ? now + nextTotal * 1000 : null,
            completedPomodorosInCycle: nextCycle,
            finishedJustNow: !autoStart,
          }))
        } else {
          // Break completed
          addToast({
            title: 'Break complete',
            description: 'Ready to begin your next focus interval.',
            variant: 'info',
          })
          if (cfg.desktopNotify) {
            sendDesktopNotification('Break complete', 'Ready for your next focus session.')
          }

          const nextTotal = getPhaseDurationSeconds('pomodoro', cfg)
          const now = Date.now()
          const autoStart = Boolean(cfg.autoStartPomodoros)

          setTimer((prev) => ({
            ...prev,
            phase: 'pomodoro',
            totalSeconds: nextTotal,
            remainingSeconds: nextTotal,
            elapsedSeconds: 0,
            running: autoStart,
            startedAt: autoStart ? now : null,
            sessionStartedAt: autoStart ? now : null,
            endAt: autoStart ? now + nextTotal * 1000 : null,
            finishedJustNow: !autoStart,
          }))
        }
      } else if (current.kind === 'countdown') {
        if (current.totalSeconds >= 60) {
          await logSession({
            subjectId: subject?.id || current.subjectId,
            subjectName: subject?.name || 'General',
            subjectColor: subject?.color || '#2563eb',
            mode: 'timer',
            durationSeconds: current.totalSeconds,
            taskId: current.taskId,
            taskTitle: current.taskTitle,
            startedAt: current.sessionStartedAt || Date.now() - current.totalSeconds * 1000,
            endedAt: Date.now(),
            completed: true,
          })
          addToast({
            title: 'Timer session logged',
            description: `${formatDuration(current.totalSeconds)} of ${subject?.name || 'General'} recorded.`,
            variant: 'success',
          })
        }
        if (cfg.desktopNotify) {
          sendDesktopNotification(
            'Countdown complete',
            `${formatDuration(current.totalSeconds)} of ${subject?.name || 'General'} completed.`
          )
        }
        setTimer((prev) => ({
          ...prev,
          running: false,
          remainingSeconds: 0,
          elapsedSeconds: prev.totalSeconds,
          startedAt: null,
          sessionStartedAt: null,
          endAt: null,
          finishedJustNow: true,
        }))
      }
    } finally {
      completingRef.current = false
    }
  }, [findSubject, logSession, addToast])

  // Global ticking interval
  useEffect(() => {
    if (!timer.running) return undefined

    const tick = () => {
      const current = timerRef.current
      if (!current.running) return
      const now = Date.now()

      if (current.kind === 'stopwatch') {
        const elapsed =
          (Number(current.baseElapsedSeconds) || 0) +
          Math.floor((now - (current.startedAt || now)) / 1000)
        if (elapsed !== current.elapsedSeconds) {
          setTimer((prev) => ({ ...prev, elapsedSeconds: elapsed }))
        }
        return
      }

      if (current.endAt) {
        const left = Math.max(0, Math.ceil((current.endAt - now) / 1000))
        const elapsed = Math.max(0, (Number(current.totalSeconds) || 0) - left)
        if (left <= 0) {
          handleTimerZero()
        } else if (left !== current.remainingSeconds) {
          setTimer((prev) => ({
            ...prev,
            remainingSeconds: left,
            elapsedSeconds: elapsed,
          }))
        }
      }
    }

    tick()
    const id = setInterval(tick, 250)
    return () => clearInterval(id)
  }, [timer.running, handleTimerZero])

  // Keep document title reflecting active timer cleanly
  useEffect(() => {
    if (typeof document === 'undefined') return
    if (timer.running) {
      const displayTime =
        timer.kind === 'stopwatch'
          ? formatSeconds(timer.elapsedSeconds)
          : formatSeconds(timer.remainingSeconds)
      const subj = findSubject(timer.subjectId)
      const label =
        timer.kind === 'pomodoro' && timer.phase !== 'pomodoro'
          ? 'Break'
          : subj?.name || 'Focus'
      document.title = `${displayTime} · ${label} — FocusClock`
    } else {
      document.title = 'FocusClock — Precision Study Workspace'
    }
  }, [timer.running, timer.kind, timer.phase, timer.remainingSeconds, timer.elapsedSeconds, timer.subjectId, findSubject])

  const startTimer = useCallback(() => {
    setTimer((prev) => {
      if (prev.running) return prev
      const now = Date.now()
      if (prev.kind === 'stopwatch') {
        return {
          ...prev,
          running: true,
          startedAt: now,
          sessionStartedAt: prev.sessionStartedAt || now,
          baseElapsedSeconds: prev.elapsedSeconds || 0,
          finishedJustNow: false,
        }
      }

      const startFrom =
        prev.remainingSeconds > 0 ? prev.remainingSeconds : prev.totalSeconds
      return {
        ...prev,
        running: true,
        remainingSeconds: startFrom,
        startedAt: now,
        sessionStartedAt: prev.sessionStartedAt || now,
        endAt: now + startFrom * 1000,
        finishedJustNow: false,
      }
    })
  }, [])

  const pauseTimer = useCallback(() => {
    setTimer((prev) => {
      if (!prev.running) return prev
      const now = Date.now()
      if (prev.kind === 'stopwatch') {
        const elapsed =
          (Number(prev.baseElapsedSeconds) || 0) +
          Math.floor((now - (prev.startedAt || now)) / 1000)
        return {
          ...prev,
          running: false,
          elapsedSeconds: elapsed,
          baseElapsedSeconds: elapsed,
          startedAt: null,
        }
      }
      const left = prev.endAt
        ? Math.max(0, Math.ceil((prev.endAt - now) / 1000))
        : prev.remainingSeconds
      return {
        ...prev,
        running: false,
        remainingSeconds: left,
        elapsedSeconds: Math.max(0, prev.totalSeconds - left),
        startedAt: null,
        endAt: null,
      }
    })
  }, [])

  const resetTimer = useCallback((overrideSeconds) => {
    setTimer((prev) => {
      if (prev.kind === 'stopwatch') {
        return {
          ...prev,
          running: false,
          elapsedSeconds: 0,
          baseElapsedSeconds: 0,
          remainingSeconds: 0,
          startedAt: null,
          sessionStartedAt: null,
          endAt: null,
          laps: [],
          finishedJustNow: false,
        }
      }
      const nextTotal =
        overrideSeconds !== undefined
          ? Math.max(60, Math.round(Number(overrideSeconds)))
          : prev.kind === 'pomodoro'
            ? getPhaseDurationSeconds(prev.phase, settingsRef.current)
            : prev.totalSeconds
      return {
        ...prev,
        running: false,
        totalSeconds: nextTotal,
        remainingSeconds: nextTotal,
        elapsedSeconds: 0,
        startedAt: null,
        sessionStartedAt: null,
        endAt: null,
        finishedJustNow: false,
      }
    })
  }, [])

  const switchTimerKind = useCallback((kind) => {
    if (!['pomodoro', 'countdown', 'stopwatch'].includes(kind)) return
    setTimer((prev) => {
      if (kind === 'stopwatch') {
        return {
          ...prev,
          kind: 'stopwatch',
          running: false,
          remainingSeconds: 0,
          elapsedSeconds: 0,
          totalSeconds: 0,
          baseElapsedSeconds: 0,
          startedAt: null,
          sessionStartedAt: null,
          endAt: null,
          laps: [],
          finishedJustNow: false,
        }
      }
      if (kind === 'countdown') {
        const secs = prev.kind === 'countdown' && prev.totalSeconds >= 60 ? prev.totalSeconds : 30 * 60
        return {
          ...prev,
          kind: 'countdown',
          running: false,
          totalSeconds: secs,
          remainingSeconds: secs,
          elapsedSeconds: 0,
          startedAt: null,
          sessionStartedAt: null,
          endAt: null,
          finishedJustNow: false,
        }
      }
      const dur = getPhaseDurationSeconds('pomodoro', settingsRef.current)
      return {
        ...prev,
        kind: 'pomodoro',
        phase: 'pomodoro',
        running: false,
        totalSeconds: dur,
        remainingSeconds: dur,
        elapsedSeconds: 0,
        startedAt: null,
        sessionStartedAt: null,
        endAt: null,
        finishedJustNow: false,
      }
    })
  }, [])

  const switchPomodoroPhase = useCallback((phase) => {
    if (!['pomodoro', 'shortBreak', 'longBreak'].includes(phase)) return
    const dur = getPhaseDurationSeconds(phase, settingsRef.current)
    setTimer((prev) => ({
      ...prev,
      kind: 'pomodoro',
      phase,
      running: false,
      totalSeconds: dur,
      remainingSeconds: dur,
      elapsedSeconds: 0,
      startedAt: null,
      sessionStartedAt: null,
      endAt: null,
      finishedJustNow: false,
    }))
  }, [])

  const setCountdownMinutes = useCallback((mins) => {
    const clamped = Math.max(1, Math.min(480, Math.round(Number(mins) || 25)))
    const secs = clamped * 60
    setTimer((prev) => ({
      ...prev,
      kind: 'countdown',
      running: false,
      totalSeconds: secs,
      remainingSeconds: secs,
      elapsedSeconds: 0,
      startedAt: null,
      sessionStartedAt: null,
      endAt: null,
      finishedJustNow: false,
    }))
  }, [])

  const setTimerSubject = useCallback((subjectId) => {
    if (!subjectId) return
    setTimer((prev) => ({ ...prev, subjectId: String(subjectId) }))
  }, [])

  const setTimerTarget = useCallback(({ subjectId, taskId = null, taskTitle = '' }) => {
    setTimer((prev) => ({
      ...prev,
      subjectId: subjectId ? String(subjectId) : prev.subjectId,
      taskId: taskId ? String(taskId) : null,
      taskTitle: taskTitle || '',
    }))
  }, [])

  const setActiveFocusTarget = useCallback(
    (target) => {
      setActiveFocusTargetState(target)
      if (target) {
        setTimerTarget({
          subjectId: target.subjectId,
          taskId: target.taskId,
          taskTitle: target.taskTitle,
        })
      }
    },
    [setTimerTarget]
  )

  const lapStopwatch = useCallback(() => {
    setTimer((prev) => {
      if (prev.kind !== 'stopwatch') return prev
      const now = Date.now()
      const total = prev.running
        ? (Number(prev.baseElapsedSeconds) || 0) +
          Math.floor((now - (prev.startedAt || now)) / 1000)
        : prev.elapsedSeconds
      const prevTotal = prev.laps.length > 0 ? prev.laps[prev.laps.length - 1].totalSeconds : 0
      const splitSeconds = Math.max(0, total - prevTotal)
      return {
        ...prev,
        laps: [
          ...prev.laps,
          { lap: prev.laps.length + 1, splitSeconds, totalSeconds: total },
        ],
      }
    })
  }, [])

  const skipPhase = useCallback(() => {
    setTimer((prev) => {
      if (prev.kind !== 'pomodoro') return prev
      const cfg = settingsRef.current
      let nextPhase = 'pomodoro'
      if (prev.phase === 'pomodoro') {
        const interval = Math.max(1, Number(cfg.longBreakInterval) || 4)
        nextPhase =
          ((Number(prev.completedPomodorosInCycle) || 0) + 1) % interval === 0
            ? 'longBreak'
            : 'shortBreak'
      }
      const dur = getPhaseDurationSeconds(nextPhase, cfg)
      return {
        ...prev,
        phase: nextPhase,
        running: false,
        totalSeconds: dur,
        remainingSeconds: dur,
        elapsedSeconds: 0,
        startedAt: null,
        sessionStartedAt: null,
        endAt: null,
        finishedJustNow: false,
      }
    })
  }, [])

  const finishAndLogSession = useCallback(async () => {
    const current = timerRef.current
    const now = Date.now()

    if (current.kind === 'pomodoro' && current.phase !== 'pomodoro') {
      skipPhase()
      addToast({
        title: 'Break ended',
        description: 'Ready for your next focus session.',
        variant: 'info',
      })
      return { ok: true, skippedBreak: true }
    }

    let elapsed = 0
    if (current.kind === 'stopwatch') {
      elapsed = current.running
        ? (Number(current.baseElapsedSeconds) || 0) +
          Math.floor((now - (current.startedAt || now)) / 1000)
        : current.elapsedSeconds
    } else {
      const left =
        current.running && current.endAt
          ? Math.max(0, Math.ceil((current.endAt - now) / 1000))
          : current.remainingSeconds
      elapsed = Math.max(0, (Number(current.totalSeconds) || 0) - left)
    }

    if (elapsed < 60) {
      addToast({
        title: 'Session under 1 minute',
        description: 'Study for at least 60 seconds before logging a session.',
        variant: 'warning',
      })
      return { ok: false, reason: 'too_short' }
    }

    const subject = findSubject(current.subjectId)
    const mode =
      current.kind === 'stopwatch'
        ? 'stopwatch'
        : current.kind === 'countdown'
          ? 'timer'
          : 'pomodoro'

    const session = await logSession({
      subjectId: subject?.id || current.subjectId,
      subjectName: subject?.name || 'General',
      subjectColor: subject?.color || '#2563eb',
      mode,
      durationSeconds: elapsed,
      taskId: current.taskId,
      taskTitle: current.taskTitle,
      startedAt: current.sessionStartedAt || now - elapsed * 1000,
      endedAt: now,
      completed: true,
    })

    resetTimer()
    addToast({
      title: 'Session logged',
      description: `${formatDuration(elapsed)} of ${subject?.name || 'General'} saved.`,
      variant: 'success',
    })

    return { ok: true, session }
  }, [findSubject, logSession, resetTimer, skipPhase, addToast])

  const value = {
    // Mode & data
    mode: isAuthenticated ? 'group' : 'personal',
    syncing,
    subjects,
    sessions,
    tasks,
    settings,
    activeFocusTarget,

    // Global timer state & controls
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

    // CRUD
    addSubject,
    updateSubject,
    deleteSubject,
    logSession,
    deleteSession,
    addTask,
    updateTask,
    toggleTask,
    deleteTask,
    updateSettings,
    setActiveFocusTarget,
    refreshStudyData,

    // Toasts
    toasts,
    addToast,
    dismissToast,
  }

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>
}

export function useStudy() {
  const ctx = useContext(StudyContext)
  if (!ctx) {
    throw new Error('useStudy must be used within a StudyProvider')
  }
  return ctx
}

export default StudyContext
