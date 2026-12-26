import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import api, {
  getAuthToken,
  setAuthToken,
  clearAuthToken,
  registerUnauthorizedHandler,
} from '../utils/api'

const AuthContext = createContext(null)

export const LOCAL_STUDY_KEYS = {
  subjects: 'focusclock_v1_subjects',
  sessions: 'focusclock_v1_sessions',
  tasks: 'focusclock_v1_tasks',
  settings: 'focusclock_v1_settings',
  activeTimer: 'focusclock_v1_active_timer',
}

const DEFAULT_LOCAL_SUBJECT_IDS = new Set([
  'subj_math',
  'subj_cs',
  'subj_physics',
  'subj_general',
])

function safeParseStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw)
  } catch {
    return fallback
  }
}

function readUnsyncedGuestPayload() {
  const subjects = safeParseStorage(LOCAL_STUDY_KEYS.subjects, [])
  const sessions = safeParseStorage(LOCAL_STUDY_KEYS.sessions, [])
  const tasks = safeParseStorage(LOCAL_STUDY_KEYS.tasks, [])
  const settings = safeParseStorage(LOCAL_STUDY_KEYS.settings, null)

  const hasSessions = Array.isArray(sessions) && sessions.length > 0
  const hasTasks = Array.isArray(tasks) && tasks.length > 0
  const hasCustomSubjects =
    Array.isArray(subjects) &&
    subjects.some((s) => s && !DEFAULT_LOCAL_SUBJECT_IDS.has(s.id || s.clientSubjectId))

  if (!hasSessions && !hasTasks && !hasCustomSubjects) {
    return null
  }

  return {
    subjects: Array.isArray(subjects)
      ? subjects.map((s) => ({
          clientSubjectId: s.clientSubjectId || s.id,
          name: s.name,
          color: s.color,
        }))
      : [],
    sessions: Array.isArray(sessions)
      ? sessions
          .filter((s) => Number(s?.durationSeconds || 0) >= 60)
          .map((s) => ({
            clientSessionId: s.clientSessionId || s.id,
            subjectId: s.subjectId,
            subjectName: s.subjectName || 'General',
            subjectColor: s.subjectColor || '#475569',
            mode: s.mode || 'pomodoro',
            durationSeconds: Math.round(Number(s.durationSeconds)),
            taskId: s.taskId || null,
            taskTitle: s.taskTitle || '',
            startedAt: s.startedAt,
            endedAt: s.endedAt,
            completed: s.completed !== false,
          }))
      : [],
    tasks: Array.isArray(tasks)
      ? tasks.map((t) => ({
          clientTaskId: t.clientTaskId || t.id,
          title: t.title,
          subjectId: t.subjectId,
          subjectName: t.subjectName || 'General',
          priority: t.priority || 'medium',
          pomodoros: Number(t.pomodoros) || 2,
          completedPomodoros: Number(t.completedPomodoros) || 0,
          dueDate: t.dueDate || null,
          done: Boolean(t.done),
        }))
      : [],
    settings: settings || undefined,
  }
}

function clearLocalStudyCache(includeActiveTimer = true) {
  try {
    window.localStorage.removeItem(LOCAL_STUDY_KEYS.subjects)
    window.localStorage.removeItem(LOCAL_STUDY_KEYS.sessions)
    window.localStorage.removeItem(LOCAL_STUDY_KEYS.tasks)
    window.localStorage.removeItem(LOCAL_STUDY_KEYS.settings)
    if (includeActiveTimer) {
      window.localStorage.removeItem(LOCAL_STUDY_KEYS.activeTimer)
    }
  } catch {
    // Ignore storage failures
  }
}

function emitWindowEvent(name, detail) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(name, { detail }))
}

function formatSyncSummary(imported) {
  if (!imported) return 'Your Personal Mode study data is now synced to your cloud account.'
  const parts = []
  if (imported.sessions > 0) {
    parts.push(`${imported.sessions} ${imported.sessions === 1 ? 'session' : 'sessions'}`)
  }
  if (imported.tasks > 0) {
    parts.push(`${imported.tasks} ${imported.tasks === 1 ? 'task' : 'tasks'}`)
  }
  if (imported.subjects > 0) {
    parts.push(`${imported.subjects} ${imported.subjects === 1 ? 'subject' : 'subjects'}`)
  }
  if (parts.length === 0) {
    return 'Your local study history was already up to date with your cloud account.'
  }
  return `Imported ${parts.join(', ')} from Personal Mode.`
}

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => getAuthToken())
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(getAuthToken()))
  const [authError, setAuthError] = useState(null)

  const clearError = useCallback(() => setAuthError(null), [])

  const handleForcedLogout = useCallback(() => {
    clearAuthToken()
    setToken(null)
    setUser(null)
    emitWindowEvent('focusclock:toast', {
      title: 'Session expired',
      description: 'Please sign in again to continue in Group Mode.',
      variant: 'warning',
    })
  }, [])

  useEffect(() => {
    return registerUnauthorizedHandler(handleForcedLogout)
  }, [handleForcedLogout])

  const refreshUser = useCallback(async () => {
    const activeToken = getAuthToken()
    if (!activeToken) {
      setUser(null)
      setToken(null)
      setLoading(false)
      return null
    }
    try {
      const data = await api.get('/auth/me', { token: activeToken })
      const resolvedUser = data?.user || data
      setUser(resolvedUser)
      setToken(activeToken)
      return resolvedUser
    } catch (err) {
      if (err?.status === 401) {
        clearAuthToken()
        setToken(null)
        setUser(null)
      }
      return null
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (getAuthToken()) {
      refreshUser()
    } else {
      setLoading(false)
    }
  }, [refreshUser])

  const syncGuestDataIfPresent = useCallback(async (activeToken) => {
    const payload = readUnsyncedGuestPayload()
    if (!payload) return null

    try {
      const syncResult = await api.post('/sync', payload, { token: activeToken })
      clearLocalStudyCache(false)
      const summary = formatSyncSummary(syncResult?.imported)
      emitWindowEvent('focusclock:synced', { syncResult, summary })
      emitWindowEvent('focusclock:toast', {
        title: 'Personal data synced',
        description: summary,
        variant: 'success',
      })
      return syncResult
    } catch (err) {
      emitWindowEvent('focusclock:toast', {
        title: 'Cloud sync partially deferred',
        description: err?.message || 'Signed in, but local guest items could not sync yet.',
        variant: 'warning',
      })
      return null
    }
  }, [])

  const login = useCallback(
    async ({ email, identifier, password }) => {
      setAuthError(null)
      const loginId = (identifier || email || '').trim()
      try {
        const data = await api.post('/auth/login', {
          email: loginId,
          identifier: loginId,
          password,
        })
        const nextToken = data?.token
        let nextUser = data?.user

        if (!nextToken || !nextUser) {
          throw new Error('Unexpected authentication response from server.')
        }

        setAuthToken(nextToken)
        const syncResult = await syncGuestDataIfPresent(nextToken)
        if (syncResult?.user) {
          nextUser = syncResult.user
        }

        setToken(nextToken)
        setUser(nextUser)
        return { user: nextUser, token: nextToken, synced: Boolean(syncResult) }
      } catch (err) {
        const msg = err?.message || 'Invalid credentials. Please check your details and try again.'
        setAuthError(msg)
        throw err
      }
    },
    [syncGuestDataIfPresent]
  )

  const register = useCallback(
    async ({ name, username, email, password, fieldOfStudy, institution }) => {
      setAuthError(null)
      try {
        const data = await api.post('/auth/register', {
          name: name?.trim(),
          username: username?.trim().toLowerCase(),
          email: email?.trim().toLowerCase(),
          password,
          fieldOfStudy: fieldOfStudy || 'General',
          institution: institution?.trim() || '',
        })
        const nextToken = data?.token
        let nextUser = data?.user

        if (!nextToken || !nextUser) {
          throw new Error('Unexpected registration response from server.')
        }

        setAuthToken(nextToken)
        const syncResult = await syncGuestDataIfPresent(nextToken)
        if (syncResult?.user) {
          nextUser = syncResult.user
        }

        setToken(nextToken)
        setUser(nextUser)
        return { user: nextUser, token: nextToken, synced: Boolean(syncResult) }
      } catch (err) {
        const msg = err?.message || 'Unable to create account right now.'
        setAuthError(msg)
        throw err
      }
    },
    [syncGuestDataIfPresent]
  )

  const logout = useCallback(() => {
    clearAuthToken()
    clearLocalStudyCache(true)
    setToken(null)
    setUser(null)
    setAuthError(null)
    emitWindowEvent('focusclock:logout', {})
    emitWindowEvent('focusclock:toast', {
      title: 'Signed out',
      description: 'Local cache cleared. You are now in Personal Mode.',
      variant: 'info',
    })
  }, [])

  const updateProfile = useCallback(async (updates) => {
    setAuthError(null)
    const data = await api.patch('/auth/me', updates)
    const updatedUser = data?.user || data
    setUser(updatedUser)
    return updatedUser
  }, [])

  const updatePrivacy = useCallback(
    async (privacyUpdates) => {
      const mergedPrivacy = {
        ...(user?.privacy || {}),
        ...privacyUpdates,
      }
      return updateProfile({ privacy: mergedPrivacy })
    },
    [user, updateProfile]
  )

  const value = {
    user,
    token,
    isAuthenticated: Boolean(token && user),
    loading,
    authError,
    login,
    register,
    logout,
    updateProfile,
    updatePrivacy,
    refreshUser,
    clearError,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider')
  }
  return ctx
}

export default AuthContext
