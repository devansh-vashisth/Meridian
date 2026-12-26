/**
 * Pure study analytics helpers with backend parity.
 * All date bucketing uses the user's local calendar day.
 */

const MIN_SESSION_SECONDS = 60
const MS_PER_DAY = 86_400_000

export function getLocalDateKey(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input)
  if (Number.isNaN(d.getTime())) return null
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function dateKeyToDayNumber(dateKey) {
  const [y, m, d] = dateKey.split('-').map(Number)
  return Math.floor(Date.UTC(y, m - 1, d) / MS_PER_DAY)
}

function getSessionTimestamp(session) {
  return session?.endedAt || session?.startedAt || session?.createdAt || null
}

function getValidSessions(sessions) {
  if (!Array.isArray(sessions)) return []
  return sessions.filter((s) => {
    if (!s || s.completed === false) return false
    const dur = Number(s.durationSeconds || 0)
    return dur >= MIN_SESSION_SECONDS && Boolean(getSessionTimestamp(s))
  })
}

export function filterSessionsByRange(sessions, range = 'all') {
  const valid = getValidSessions(sessions)
  if (range === 'all') return valid

  const now = new Date()
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()

  let cutoff = todayStart
  if (range === 'week') {
    cutoff = todayStart - 6 * MS_PER_DAY
  } else if (range === 'month') {
    cutoff = todayStart - 29 * MS_PER_DAY
  } else if (range === 'today') {
    cutoff = todayStart
  }

  return valid.filter((s) => {
    const ts = new Date(getSessionTimestamp(s)).getTime()
    return !Number.isNaN(ts) && ts >= cutoff
  })
}

/**
 * Computes current streak, best streak, and whether user studied today.
 * Any calendar day with >= 1 valid session (>= 60s) extends the streak.
 */
export function computeStreak(sessions) {
  const valid = getValidSessions(sessions)
  if (valid.length === 0) {
    return { currentStreak: 0, bestStreak: 0, studiedToday: false }
  }

  const dayNumbersSet = new Set()
  for (const s of valid) {
    const key = getLocalDateKey(getSessionTimestamp(s))
    if (key) dayNumbersSet.add(dateKeyToDayNumber(key))
  }

  if (dayNumbersSet.size === 0) {
    return { currentStreak: 0, bestStreak: 0, studiedToday: false }
  }

  const todayKey = getLocalDateKey(new Date())
  const todayNum = dateKeyToDayNumber(todayKey)
  const studiedToday = dayNumbersSet.has(todayNum)

  // Current streak: start at today if studied today, else yesterday (grace window)
  let currentStreak = 0
  let cursor = studiedToday ? todayNum : todayNum - 1
  while (dayNumbersSet.has(cursor)) {
    currentStreak += 1
    cursor -= 1
  }

  // Best streak across all recorded history
  const sortedDays = Array.from(dayNumbersSet).sort((a, b) => a - b)
  let bestStreak = 0
  let run = 0
  for (let i = 0; i < sortedDays.length; i += 1) {
    if (i === 0 || sortedDays[i] === sortedDays[i - 1] + 1) {
      run += 1
    } else {
      run = 1
    }
    if (run > bestStreak) bestStreak = run
  }

  return { currentStreak, bestStreak, studiedToday }
}

/**
 * Computes aggregate totals across today, week, month, all-time, and selected range.
 */
export function computeTotals(sessions, range = 'week') {
  const valid = getValidSessions(sessions)
  const now = new Date()
  const todayKey = getLocalDateKey(now)
  const todayNum = dateKeyToDayNumber(todayKey)

  let todaySeconds = 0
  let weekSeconds = 0
  let monthSeconds = 0
  let allTimeSeconds = 0
  let todaySessions = 0
  let earliestDayNum = todayNum

  for (const s of valid) {
    const dur = Number(s.durationSeconds || 0)
    const key = getLocalDateKey(getSessionTimestamp(s))
    if (!key) continue
    const dayNum = dateKeyToDayNumber(key)
    const diff = todayNum - dayNum

    allTimeSeconds += dur
    if (dayNum < earliestDayNum) earliestDayNum = dayNum
    if (diff === 0) {
      todaySeconds += dur
      todaySessions += 1
    }
    if (diff >= 0 && diff < 7) weekSeconds += dur
    if (diff >= 0 && diff < 30) monthSeconds += dur
  }

  const rangeList = filterSessionsByRange(valid, range)
  const rangeSeconds = rangeList.reduce((sum, s) => sum + Number(s.durationSeconds || 0), 0)
  const completedSessions = rangeList.length
  const averageSessionSeconds =
    completedSessions > 0 ? Math.round(rangeSeconds / completedSessions) : 0

  let divisorDays = 7
  if (range === 'today') divisorDays = 1
  else if (range === 'month') divisorDays = 30
  else if (range === 'all') {
    divisorDays = valid.length > 0 ? Math.max(1, todayNum - earliestDayNum + 1) : 1
  }

  const dailyAverageSeconds = Math.round(rangeSeconds / divisorDays)

  return {
    todaySeconds,
    weekSeconds,
    monthSeconds,
    allTimeSeconds,
    rangeSeconds,
    completedSessions,
    allTimeCompletedSessions: valid.length,
    todaySessions,
    averageSessionSeconds,
    dailyAverageSeconds,
  }
}

/**
 * Computes subject-wise time breakdown sorted descending by total seconds.
 */
export function computeSubjectBreakdown(sessions, subjects = []) {
  const valid = getValidSessions(sessions)
  if (valid.length === 0) return []

  const subjectById = new Map()
  const subjectByName = new Map()

  for (const subj of Array.isArray(subjects) ? subjects : []) {
    if (!subj) continue
    const id = subj._id || subj.id
    if (id) subjectById.set(String(id), subj)
    if (subj.clientSubjectId) subjectById.set(String(subj.clientSubjectId), subj)
    if (subj.name) subjectByName.set(subj.name.trim().toLowerCase(), subj)
  }

  const buckets = new Map()
  let totalSeconds = 0

  for (const s of valid) {
    const dur = Number(s.durationSeconds || 0)
    totalSeconds += dur

    const matched =
      (s.subjectId && subjectById.get(String(s.subjectId))) ||
      (s.subjectName && subjectByName.get(s.subjectName.trim().toLowerCase())) ||
      null

    const subjectId = matched
      ? String(matched._id || matched.id)
      : s.subjectId
        ? String(s.subjectId)
        : (s.subjectName || 'general').trim().toLowerCase()

    const name = matched?.name || s.subjectName || 'General'
    const color = matched?.color || s.subjectColor || '#475569'

    const existing = buckets.get(subjectId)
    if (existing) {
      existing.seconds += dur
      existing.count += 1
    } else {
      buckets.set(subjectId, {
        subjectId,
        name,
        color,
        seconds: dur,
        count: 1,
      })
    }
  }

  return Array.from(buckets.values())
    .sort((a, b) => b.seconds - a.seconds)
    .map((item) => ({
      ...item,
      hours: Number((item.seconds / 3600).toFixed(2)),
      percentage: totalSeconds > 0 ? Math.round((item.seconds / totalSeconds) * 100) : 0,
    }))
}

/**
 * Builds an ordered daily series of length `days` ending today.
 */
export function computeDailySeries(sessions, days = 7, dailyGoalHours = 4) {
  const valid = getValidSessions(sessions)
  const count = Math.max(1, Number(days) || 7)
  const goal = Number(dailyGoalHours) || 4

  const byDate = new Map()
  for (const s of valid) {
    const key = getLocalDateKey(getSessionTimestamp(s))
    if (!key) continue
    const prev = byDate.get(key) || { seconds: 0, sessions: 0 }
    prev.seconds += Number(s.durationSeconds || 0)
    prev.sessions += 1
    byDate.set(key, prev)
  }

  const today = new Date()
  const series = []

  for (let offset = count - 1; offset >= 0; offset -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset)
    const dateKey = getLocalDateKey(d)
    const weekday = d.toLocaleDateString('en-US', { weekday: 'short' })
    const shortDate = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    const entry = byDate.get(dateKey) || { seconds: 0, sessions: 0 }

    series.push({
      day: count <= 7 ? weekday : shortDate,
      date: dateKey,
      label: count <= 7 ? weekday : shortDate,
      hours: Number((entry.seconds / 3600).toFixed(2)),
      seconds: entry.seconds,
      sessions: entry.sessions,
      target: goal,
    })
  }

  return series
}

export function computeWeeklySeries(sessions, dailyGoalHours = 4) {
  return computeDailySeries(sessions, 7, dailyGoalHours)
}

/**
 * Buckets study seconds into 4 time-of-day windows based on local start hour.
 * Morning (5-12), Afternoon (12-18), Evening (18-24), Late Night (0-5).
 */
export function computeTimeOfDay(sessions) {
  const valid = getValidSessions(sessions)
  const buckets = [
    { period: 'morning', label: 'Morning (5 AM – 12 PM)', seconds: 0 },
    { period: 'afternoon', label: 'Afternoon (12 PM – 6 PM)', seconds: 0 },
    { period: 'evening', label: 'Evening (6 PM – 12 AM)', seconds: 0 },
    { period: 'late_night', label: 'Late Night (12 AM – 5 AM)', seconds: 0 },
  ]

  let totalSeconds = 0
  for (const s of valid) {
    const startDate = new Date(s.startedAt || getSessionTimestamp(s))
    if (Number.isNaN(startDate.getTime())) continue
    const hour = startDate.getHours()
    const dur = Number(s.durationSeconds || 0)
    totalSeconds += dur

    if (hour >= 5 && hour < 12) buckets[0].seconds += dur
    else if (hour >= 12 && hour < 18) buckets[1].seconds += dur
    else if (hour >= 18 && hour < 24) buckets[2].seconds += dur
    else buckets[3].seconds += dur
  }

  return buckets.map((b) => ({
    period: b.period,
    label: b.label,
    seconds: b.seconds,
    hours: Number((b.seconds / 3600).toFixed(2)),
    percent: totalSeconds > 0 ? Math.round((b.seconds / totalSeconds) * 100) : 0,
  }))
}

/**
 * Formats seconds as "3h 45m", "42m", "< 1m", or "0m".
 */
export function formatDuration(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0))
  if (total === 0) return '0m'
  if (total < 60) return '< 1m'

  const hrs = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)

  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`
  if (hrs > 0) return `${hrs}h`
  return `${mins}m`
}

/**
 * Formats seconds as concise hours e.g. "3.5h" or "0.0h".
 */
export function formatHours(seconds) {
  const hrs = Math.max(0, Number(seconds) || 0) / 3600
  return `${hrs.toFixed(1)}h`
}
