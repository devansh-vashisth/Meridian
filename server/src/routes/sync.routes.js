import { Router } from 'express';
import Subject from '../models/Subject.js';
import StudySession from '../models/StudySession.js';
import Task from '../models/Task.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const ALLOWED_MODES = ['pomodoro', 'timer', 'stopwatch'];
const ALLOWED_PRIORITIES = ['low', 'medium', 'high'];
const ALLOWED_SOUNDS = ['bell', 'digital', 'bell2'];

const normalizeMode = (raw) => {
  if (!raw) return 'pomodoro';
  const lowered = String(raw).trim().toLowerCase();
  if (lowered === 'countdown') return 'timer';
  return ALLOWED_MODES.includes(lowered) ? lowered : 'pomodoro';
};

/**
 * POST /api/v1/sync
 * Idempotent bulk import of guest Personal Mode data:
 * { subjects, sessions, tasks, settings }
 */
router.post('/', async (req, res, next) => {
  try {
    const userId = req.user._id;
    const guestSubjects = Array.isArray(req.body.subjects) ? req.body.subjects : [];
    const guestSessions = Array.isArray(req.body.sessions) ? req.body.sessions : [];
    const guestTasks = Array.isArray(req.body.tasks) ? req.body.tasks : [];
    const guestSettings =
      req.body.settings && typeof req.body.settings === 'object' ? req.body.settings : null;

    const imported = { subjects: 0, sessions: 0, tasks: 0 };

    // ── 1. Sync Subjects (deduplicate by clientSubjectId or lowercase name) ─
    const existingSubjects = await Subject.find({ userId });
    const subjectByClientId = new Map();
    const subjectByName = new Map();
    const guestSubMap = new Map(); // guest id / clientSubjectId -> server Subject

    for (const sub of existingSubjects) {
      if (sub.clientSubjectId) subjectByClientId.set(sub.clientSubjectId, sub);
      subjectByName.set(sub.name.trim().toLowerCase(), sub);
      guestSubMap.set(sub._id.toString(), sub);
    }

    for (const raw of guestSubjects) {
      const name = String(raw?.name || '').trim();
      if (!name) continue;
      const clientId = String(raw.clientSubjectId || raw.id || '').trim() || undefined;
      const nameKey = name.toLowerCase();

      let matched =
        (clientId && subjectByClientId.get(clientId)) || subjectByName.get(nameKey) || null;

      if (!matched) {
        try {
          const doc = {
            userId,
            name: name.slice(0, 60),
            color: String(raw.color || '#2563eb').trim().slice(0, 30),
          };
          if (clientId) doc.clientSubjectId = clientId;
          matched = await Subject.create(doc);
          imported.subjects += 1;
        } catch (err) {
          if (err.code === 11000 && clientId) {
            matched = await Subject.findOne({ userId, clientSubjectId: clientId });
          } else {
            throw err;
          }
        }
        if (matched) {
          if (matched.clientSubjectId) subjectByClientId.set(matched.clientSubjectId, matched);
          subjectByName.set(matched.name.trim().toLowerCase(), matched);
        }
      }

      if (matched) {
        if (clientId) guestSubMap.set(clientId, matched);
        if (raw.id) guestSubMap.set(String(raw.id), matched);
      }
    }

    // ── 2. Sync Tasks (deduplicate by clientTaskId) ─────────────────────────
    const existingTasks = await Task.find({ userId });
    const taskByClientId = new Map();
    const guestTaskMap = new Map();

    for (const t of existingTasks) {
      if (t.clientTaskId) taskByClientId.set(t.clientTaskId, t);
      guestTaskMap.set(t._id.toString(), t);
    }

    for (const raw of guestTasks) {
      const title = String(raw?.title || '').trim();
      if (!title) continue;
      const clientTaskId = String(raw.clientTaskId || raw.id || '').trim() || undefined;

      if (clientTaskId && taskByClientId.has(clientTaskId)) {
        guestTaskMap.set(clientTaskId, taskByClientId.get(clientTaskId));
        continue;
      }

      const matchedSubject =
        (raw.subjectId && guestSubMap.get(String(raw.subjectId))) ||
        (raw.subjectName && subjectByName.get(String(raw.subjectName).trim().toLowerCase())) ||
        null;

      const doc = {
        userId,
        title: title.slice(0, 200),
        subjectId: matchedSubject ? matchedSubject._id : null,
        subjectName: matchedSubject
          ? matchedSubject.name
          : String(raw.subjectName || 'General').trim().slice(0, 60),
        priority: ALLOWED_PRIORITIES.includes(raw.priority) ? raw.priority : 'medium',
        pomodoros: Math.max(1, Math.min(50, Math.round(Number(raw.pomodoros) || 2))),
        completedPomodoros: Math.max(0, Math.round(Number(raw.completedPomodoros) || 0)),
        dueDate: raw.dueDate ? String(raw.dueDate).trim().slice(0, 40) : '',
        done: Boolean(raw.done),
      };
      if (clientTaskId) doc.clientTaskId = clientTaskId;

      let createdTask = null;
      try {
        createdTask = await Task.create(doc);
        imported.tasks += 1;
      } catch (err) {
        if (err.code === 11000 && clientTaskId) {
          createdTask = await Task.findOne({ userId, clientTaskId });
        } else {
          throw err;
        }
      }

      if (createdTask) {
        if (clientTaskId) {
          taskByClientId.set(clientTaskId, createdTask);
          guestTaskMap.set(clientTaskId, createdTask);
        }
        if (raw.id) guestTaskMap.set(String(raw.id), createdTask);
      }
    }

    // ── 3. Sync Sessions (deduplicate by clientSessionId; require >= 60s) ───
    const existingSessions = await StudySession.find(
      { userId, clientSessionId: { $exists: true } },
      { clientSessionId: 1 }
    ).lean();
    const existingSessionIds = new Set(existingSessions.map((s) => s.clientSessionId));

    for (const raw of guestSessions) {
      const durationSeconds = Math.round(Number(raw?.durationSeconds));
      if (!Number.isFinite(durationSeconds) || durationSeconds < 60) continue;

      const clientSessionId = String(raw.clientSessionId || raw.id || '').trim() || undefined;
      if (clientSessionId && existingSessionIds.has(clientSessionId)) continue;

      const matchedSubject =
        (raw.subjectId && guestSubMap.get(String(raw.subjectId))) ||
        (raw.subjectName && subjectByName.get(String(raw.subjectName).trim().toLowerCase())) ||
        null;

      const matchedTask = raw.taskId ? guestTaskMap.get(String(raw.taskId)) || null : null;

      const endedAtCandidate = raw.endedAt ? new Date(raw.endedAt) : new Date();
      const endedAt = Number.isNaN(endedAtCandidate.getTime()) ? new Date() : endedAtCandidate;

      const startedAtCandidate = raw.startedAt
        ? new Date(raw.startedAt)
        : new Date(endedAt.getTime() - durationSeconds * 1000);
      const startedAt = Number.isNaN(startedAtCandidate.getTime())
        ? new Date(endedAt.getTime() - durationSeconds * 1000)
        : startedAtCandidate;

      const doc = {
        userId,
        subjectId: matchedSubject ? matchedSubject._id : null,
        subjectName: matchedSubject
          ? matchedSubject.name
          : String(raw.subjectName || 'General').trim().slice(0, 60),
        subjectColor: matchedSubject
          ? matchedSubject.color
          : String(raw.subjectColor || '#475569').trim().slice(0, 30),
        mode: normalizeMode(raw.mode),
        durationSeconds: Math.min(86400, durationSeconds),
        taskId: matchedTask ? matchedTask._id : null,
        taskTitle: String(raw.taskTitle || matchedTask?.title || '').trim().slice(0, 200),
        startedAt,
        endedAt,
        completed: raw.completed !== undefined ? Boolean(raw.completed) : true,
      };
      if (clientSessionId) doc.clientSessionId = clientSessionId;

      try {
        await StudySession.create(doc);
        if (clientSessionId) existingSessionIds.add(clientSessionId);
        imported.sessions += 1;
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
    }

    // ── 4. Sync optional timerSettings & dailyGoalHours ─────────────────────
    if (guestSettings) {
      let dirty = false;
      const user = req.user;

      if (guestSettings.dailyGoalHours !== undefined) {
        const goal = Number(guestSettings.dailyGoalHours);
        if (Number.isFinite(goal) && goal >= 0.5 && goal <= 24) {
          user.dailyGoalHours = goal;
          dirty = true;
        }
      }

      const numRanges = {
        pomodoroMinutes: [1, 180],
        shortBreakMinutes: [1, 60],
        longBreakMinutes: [1, 90],
        longBreakInterval: [1, 12],
      };
      for (const [key, [min, max]] of Object.entries(numRanges)) {
        if (guestSettings[key] !== undefined) {
          const val = Math.round(Number(guestSettings[key]));
          if (Number.isFinite(val) && val >= min && val <= max) {
            user.timerSettings[key] = val;
            dirty = true;
          }
        }
      }

      const boolKeys = [
        'autoStartBreaks',
        'autoStartPomodoros',
        'soundAlerts',
        'desktopNotify',
        'use24Hour',
      ];
      for (const key of boolKeys) {
        if (guestSettings[key] !== undefined) {
          user.timerSettings[key] = Boolean(guestSettings[key]);
          dirty = true;
        }
      }

      if (guestSettings.soundChoice && ALLOWED_SOUNDS.includes(guestSettings.soundChoice)) {
        user.timerSettings.soundChoice = guestSettings.soundChoice;
        dirty = true;
      }

      if (dirty) await user.save();
    }

    const [subjects, sessions, tasks] = await Promise.all([
      Subject.find({ userId, isArchived: { $ne: true } }).sort({ createdAt: 1 }),
      StudySession.find({ userId }).sort({ startedAt: -1 }).limit(500),
      Task.find({ userId }).sort({ done: 1, createdAt: -1 }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        imported,
        subjects: subjects.map((s) => s.toJSON()),
        sessions: sessions.map((s) => s.toJSON()),
        tasks: tasks.map((t) => t.toJSON()),
        user: req.user.toSafeJSON(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
