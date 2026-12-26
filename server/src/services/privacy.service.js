/**
 * Server-side privacy enforcement service.
 * Strips disallowed metrics BEFORE any JSON leaves the server.
 */

const ALL_FALSE_PERMISSIONS = {
  showStreak: false,
  showTotalTime: false,
  showSubjectBreakdown: false,
  showCurrentSubject: false,
  showPlannerSummary: false,
};

const ALL_TRUE_PERMISSIONS = {
  showStreak: true,
  showTotalTime: true,
  showSubjectBreakdown: true,
  showCurrentSubject: true,
  showPlannerSummary: true,
};

/**
 * Evaluates whether a viewer with `relationship` ('self' | 'friend' | 'none')
 * can inspect `targetUser`'s dashboard and which individual metric groups are allowed.
 */
export const evaluatePermissions = (targetUser, relationship = 'none') => {
  if (relationship === 'self') {
    return {
      canView: true,
      permissions: { ...ALL_TRUE_PERMISSIONS },
    };
  }

  const privacy = targetUser?.privacy || {};
  const visibility = privacy.visibility || 'friends_only';

  let canView = false;
  if (visibility === 'public') {
    canView = true;
  } else if (visibility === 'friends_only') {
    canView = relationship === 'friend';
  } else {
    // 'private'
    canView = false;
  }

  if (!canView) {
    return {
      canView: false,
      permissions: { ...ALL_FALSE_PERMISSIONS },
    };
  }

  return {
    canView: true,
    permissions: {
      showStreak: Boolean(privacy.showStreak ?? true),
      showTotalTime: Boolean(privacy.showTotalTime ?? true),
      showSubjectBreakdown: Boolean(privacy.showSubjectBreakdown ?? true),
      showCurrentSubject: Boolean(privacy.showCurrentSubject ?? true),
      showPlannerSummary: Boolean(privacy.showPlannerSummary ?? false),
    },
  };
};

/**
 * Builds the sanitized dashboard payload for GET /api/v1/users/:id/dashboard.
 * Restricted metrics are strictly omitted from `stats`.
 */
export const buildFilteredDashboard = ({
  targetUser,
  relationship = 'none',
  fullStats = {},
  liveActivity = null,
  plannerTasks = [],
}) => {
  const { canView, permissions } = evaluatePermissions(targetUser, relationship);
  const userProfile =
    typeof targetUser.toPublicProfile === 'function'
      ? targetUser.toPublicProfile()
      : targetUser;

  if (!canView) {
    return {
      user: userProfile,
      relationship,
      canView: false,
      permissions,
      stats: {},
    };
  }

  const stats = {};

  if (permissions.showStreak) {
    stats.currentStreak = fullStats.currentStreak ?? 0;
    stats.bestStreak = fullStats.bestStreak ?? 0;
    stats.studiedToday = Boolean(fullStats.studiedToday);
  }

  if (permissions.showTotalTime) {
    stats.todaySeconds = fullStats.todaySeconds ?? 0;
    stats.weekSeconds = fullStats.weekSeconds ?? 0;
    stats.allTimeSeconds = fullStats.allTimeSeconds ?? 0;
    stats.completedSessions = fullStats.completedSessions ?? 0;
    stats.weeklySeries = fullStats.weeklySeries ?? [];
  }

  if (permissions.showSubjectBreakdown) {
    stats.subjectBreakdown = fullStats.subjectBreakdown ?? [];
  }

  if (permissions.showCurrentSubject) {
    stats.liveActivity = liveActivity
      ? {
          status: liveActivity.status || 'idle',
          mode: liveActivity.mode || null,
          subjectName: liveActivity.subjectName || null,
          roomId: liveActivity.roomId || null,
          roomName: liveActivity.roomName || null,
          elapsedSeconds: liveActivity.elapsedSeconds ?? 0,
          remainingSeconds: liveActivity.remainingSeconds ?? 0,
          updatedAt: liveActivity.updatedAt || null,
        }
      : null;
  }

  if (permissions.showPlannerSummary) {
    const totalTasks = plannerTasks.length;
    const completedTasks = plannerTasks.filter((t) => t.done).length;
    const pendingList = plannerTasks.filter((t) => !t.done);
    stats.plannerSummary = {
      totalTasks,
      completedTasks,
      pendingTasks: pendingList.length,
      upcomingTasks: pendingList.slice(0, 5).map((t) => ({
        id: t._id ? t._id.toString() : t.id,
        title: t.title,
        subjectName: t.subjectName || 'General',
        priority: t.priority || 'medium',
        dueDate: t.dueDate || '',
        pomodoros: t.pomodoros ?? 2,
        completedPomodoros: t.completedPomodoros ?? 0,
      })),
    };
  }

  return {
    user: userProfile,
    relationship,
    canView: true,
    permissions,
    stats,
  };
};

/**
 * Builds the privacy-filtered summary for each accepted friend on GET /api/v1/friends.
 */
export const filterFriendSummary = ({ targetUser, fullStats = {}, liveActivity = null }) => {
  const { canView, permissions } = evaluatePermissions(targetUser, 'friend');

  if (!canView) {
    return {
      canViewDashboard: false,
      permissions,
      streak: null,
      weekSeconds: null,
      todaySeconds: null,
      liveActivity: null,
    };
  }

  return {
    canViewDashboard: true,
    permissions,
    streak: permissions.showStreak ? (fullStats.currentStreak ?? 0) : null,
    weekSeconds: permissions.showTotalTime ? (fullStats.weekSeconds ?? 0) : null,
    todaySeconds: permissions.showTotalTime ? (fullStats.todaySeconds ?? 0) : null,
    liveActivity: permissions.showCurrentSubject
      ? liveActivity
        ? {
            status: liveActivity.status || 'idle',
            mode: liveActivity.mode || null,
            subjectName: liveActivity.subjectName || null,
            roomId: liveActivity.roomId || null,
            roomName: liveActivity.roomName || null,
            elapsedSeconds: liveActivity.elapsedSeconds ?? 0,
            remainingSeconds: liveActivity.remainingSeconds ?? 0,
            updatedAt: liveActivity.updatedAt || null,
          }
        : null
      : null,
  };
};

/**
 * Determines whether a friend is eligible to appear on the Weekly Leaderboard.
 */
export const canAppearOnLeaderboard = (user) => {
  const privacy = user?.privacy || {};
  const visibility = privacy.visibility || 'friends_only';
  return visibility !== 'private' && Boolean(privacy.showTotalTime ?? true);
};
