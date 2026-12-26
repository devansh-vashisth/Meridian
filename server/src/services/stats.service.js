const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_MS = 24 * 60 * 60 * 1000;

export const toUtcDayKey = (input) => {
  const date = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(date.getTime())) return null;
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const dayKeyToUtcMs = (key) => {
  const [y, m, d] = key.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
};

const shiftDayKey = (key, deltaDays) => {
  const ms = dayKeyToUtcMs(key) + deltaDays * DAY_MS;
  return toUtcDayKey(new Date(ms));
};

const getSessionDate = (session) =>
  new Date(session.startedAt || session.endedAt || session.createdAt || Date.now());

export const filterValidSessions = (sessions = []) =>
  sessions.filter((s) => Number(s?.durationSeconds) >= 60);

/**
 * Computes study streak metrics.
 * Rule: any session >= 60s counts; any calendar day (UTC) with >= 1 logged session extends streak.
 */
export const computeStreak = (sessions = [], now = new Date()) => {
  const valid = filterValidSessions(sessions);
  const daySet = new Set();

  for (const session of valid) {
    const key = toUtcDayKey(getSessionDate(session));
    if (key) daySet.add(key);
  }

  if (daySet.size === 0) {
    return { currentStreak: 0, bestStreak: 0, studiedToday: false };
  }

  const sortedDays = Array.from(daySet).sort();

  let bestStreak = 1;
  let run = 1;
  for (let i = 1; i < sortedDays.length; i += 1) {
    const diffDays = Math.round(
      (dayKeyToUtcMs(sortedDays[i]) - dayKeyToUtcMs(sortedDays[i - 1])) / DAY_MS
    );
    if (diffDays === 1) {
      run += 1;
      if (run > bestStreak) bestStreak = run;
    } else if (diffDays > 1) {
      run = 1;
    }
  }

  const todayKey = toUtcDayKey(now);
  const yesterdayKey = shiftDayKey(todayKey, -1);
  const studiedToday = daySet.has(todayKey);

  let currentStreak = 0;
  let cursor = studiedToday ? todayKey : daySet.has(yesterdayKey) ? yesterdayKey : null;
  while (cursor && daySet.has(cursor)) {
    currentStreak += 1;
    cursor = shiftDayKey(cursor, -1);
  }

  return { currentStreak, bestStreak, studiedToday };
};

/**
 * Computes full aggregated study stats from sessions.
 */
export const computeStudyStats = (
  sessions = [],
  { subjects = [], dailyGoalHours = 4, now = new Date() } = {}
) => {
  const valid = filterValidSessions(sessions);
  const streak = computeStreak(valid, now);

  const todayKey = toUtcDayKey(now);
  const weekDayKeys = [];
  for (let i = 6; i >= 0; i -= 1) {
    weekDayKeys.push(shiftDayKey(todayKey, -i));
  }
  const weekSet = new Set(weekDayKeys);

  const monthSet = new Set();
  for (let i = 29; i >= 0; i -= 1) {
    monthSet.add(shiftDayKey(todayKey, -i));
  }

  // Build subject color/id lookup
  const subjectById = new Map();
  const subjectByName = new Map();
  for (const sub of subjects) {
    const id = sub._id ? sub._id.toString() : sub.id;
    if (id) subjectById.set(id, sub);
    if (sub.name) subjectByName.set(sub.name.trim().toLowerCase(), sub);
  }

  let todaySeconds = 0;
  let weekSeconds = 0;
  let monthSeconds = 0;
  let allTimeSeconds = 0;

  const dailyBuckets = new Map();
  for (const key of weekDayKeys) {
    dailyBuckets.set(key, { seconds: 0, sessions: 0 });
  }

  const subjectTotals = new Map();

  const todBuckets = {
    morning: { period: 'morning', label: 'Morning', seconds: 0 },
    afternoon: { period: 'afternoon', label: 'Afternoon', seconds: 0 },
    evening: { period: 'evening', label: 'Evening', seconds: 0 },
    night: { period: 'night', label: 'Late Night', seconds: 0 },
  };

  for (const session of valid) {
    const secs = Math.round(Number(session.durationSeconds) || 0);
    const date = getSessionDate(session);
    const dayKey = toUtcDayKey(date);

    allTimeSeconds += secs;
    if (dayKey === todayKey) todaySeconds += secs;
    if (weekSet.has(dayKey)) {
      weekSeconds += secs;
      const bucket = dailyBuckets.get(dayKey);
      if (bucket) {
        bucket.seconds += secs;
        bucket.sessions += 1;
      }
    }
    if (monthSet.has(dayKey)) monthSeconds += secs;

    // Time of day
    const hour = date.getUTCHours();
    if (hour >= 5 && hour < 12) todBuckets.morning.seconds += secs;
    else if (hour >= 12 && hour < 18) todBuckets.afternoon.seconds += secs;
    else if (hour >= 18 && hour < 24) todBuckets.evening.seconds += secs;
    else todBuckets.night.seconds += secs;

    // Subject aggregation
    const rawSubId = session.subjectId ? session.subjectId.toString() : null;
    const matchedSub =
      (rawSubId && subjectById.get(rawSubId)) ||
      (session.subjectName && subjectByName.get(session.subjectName.trim().toLowerCase())) ||
      null;

    const name = session.subjectName || matchedSub?.name || 'General';
    const color = session.subjectColor || matchedSub?.color || '#475569';
    const subjectId = matchedSub?._id?.toString() || matchedSub?.id || rawSubId || null;
    const key = name.trim().toLowerCase();

    const existing = subjectTotals.get(key);
    if (existing) {
      existing.seconds += secs;
      existing.count += 1;
      if (!existing.subjectId && subjectId) existing.subjectId = subjectId;
    } else {
      subjectTotals.set(key, {
        subjectId,
        name,
        color,
        seconds: secs,
        count: 1,
      });
    }
  }

  const completedSessions = valid.length;
  const averageSessionSeconds =
    completedSessions > 0 ? Math.round(allTimeSeconds / completedSessions) : 0;

  const subjectBreakdown = Array.from(subjectTotals.values())
    .sort((a, b) => b.seconds - a.seconds)
    .map((item) => ({
      subjectId: item.subjectId,
      name: item.name,
      color: item.color,
      seconds: item.seconds,
      hours: Number((item.seconds / 3600).toFixed(2)),
      percentage: allTimeSeconds > 0 ? Math.round((item.seconds / allTimeSeconds) * 100) : 0,
      count: item.count,
    }));

  const weeklySeries = weekDayKeys.map((dateKey) => {
    const dt = new Date(dayKeyToUtcMs(dateKey));
    const dayName = DAY_NAMES[dt.getUTCDay()];
    const bucket = dailyBuckets.get(dateKey) || { seconds: 0, sessions: 0 };
    return {
      day: dayName,
      label: dayName,
      date: dateKey,
      seconds: bucket.seconds,
      hours: Number((bucket.seconds / 3600).toFixed(2)),
      sessions: bucket.sessions,
      target: Number(dailyGoalHours) || 4,
    };
  });

  const timeOfDay = Object.values(todBuckets).map((b) => ({
    period: b.period,
    label: b.label,
    seconds: b.seconds,
    hours: Number((b.seconds / 3600).toFixed(2)),
    percent: allTimeSeconds > 0 ? Math.round((b.seconds / allTimeSeconds) * 100) : 0,
  }));

  return {
    currentStreak: streak.currentStreak,
    bestStreak: streak.bestStreak,
    studiedToday: streak.studiedToday,
    todaySeconds,
    weekSeconds,
    monthSeconds,
    allTimeSeconds,
    completedSessions,
    averageSessionSeconds,
    subjectBreakdown,
    weeklySeries,
    timeOfDay,
  };
};
