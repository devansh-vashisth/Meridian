import { Router } from 'express';
import mongoose from 'mongoose';
import StudySession from '../models/StudySession.js';
import Subject from '../models/Subject.js';
import Task from '../models/Task.js';
import { requireAuth } from '../middleware/auth.js';
import { computeStudyStats } from '../services/stats.service.js';

const router = Router();
router.use(requireAuth);

const ALLOWED_MODES = ['pomodoro', 'timer', 'stopwatch'];

const normalizeMode = (raw) => {
  if (!raw) return 'pomodoro';
  const lowered = String(raw).trim().toLowerCase();
  if (lowered === 'countdown') return 'timer';
  return lowered;
};

/**
 * GET /api/v1/sessions/summary
 * Must be defined before /:id
 */
router.get('/summary', async (req, res, next) => {
  try {
    const filter = { userId: req.user._id };
    if (req.query.from || req.query.to) {
      filter.startedAt = {};
      if (req.query.from) {
        const fromDate = new Date(req.query.from);
        if (!Number.isNaN(fromDate.getTime())) filter.startedAt.$gte = fromDate;
      }
      if (req.query.to) {
        const toDate = new Date(req.query.to);
        if (!Number.isNaN(toDate.getTime())) filter.startedAt.$lte = toDate;
      }
      if (Object.keys(filter.startedAt).length === 0) delete filter.startedAt;
    }

    const [sessions, subjects] = await Promise.all([
      StudySession.find(filter).sort({ startedAt: -1 }).lean(),
      Subject.find({ userId: req.user._id }).lean(),
    ]);

    const summary = computeStudyStats(sessions, {
      subjects,
      dailyGoalHours: req.user.dailyGoalHours,
    });

    return res.status(200).json({
      success: true,
      data: summary,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/v1/sessions
 * Supports optional ?from=&to=&limit=&subjectId=
 */
router.get('/', async (req, res, next) => {
  try {
    const filter = { userId: req.user._id };

    if (req.query.from || req.query.to) {
      filter.startedAt = {};
      if (req.query.from) {
        const fromDate = new Date(req.query.from);
        if (!Number.isNaN(fromDate.getTime())) filter.startedAt.$gte = fromDate;
      }
      if (req.query.to) {
        const toDate = new Date(req.query.to);
        if (!Number.isNaN(toDate.getTime())) filter.startedAt.$lte = toDate;
      }
      if (Object.keys(filter.startedAt).length === 0) delete filter.startedAt;
    }

    if (req.query.subjectId && mongoose.isValidObjectId(req.query.subjectId)) {
      filter.subjectId = req.query.subjectId;
    }

    const rawLimit = Number(req.query.limit);
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(Math.floor(rawLimit), 2000) : 500;

    const sessions = await StudySession.find(filter).sort({ startedAt: -1 }).limit(limit);

    return res.status(200).json({
      success: true,
      data: {
        sessions: sessions.map((s) => s.toJSON()),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/v1/sessions
 * Validates durationSeconds >= 60, idempotent by clientSessionId,
 * increments linked Task.completedPomodoros when taskId is provided & mode is pomodoro.
 */
router.post('/', async (req, res, next) => {
  try {
    const durationSeconds = Math.round(Number(req.body.durationSeconds));
    if (!Number.isFinite(durationSeconds) || durationSeconds < 60) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Session duration must be at least 60 seconds.',
      });
    }

    const mode = normalizeMode(req.body.mode);
    if (!ALLOWED_MODES.includes(mode)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Session mode must be pomodoro, timer, or stopwatch.',
      });
    }

    const clientSessionId = req.body.clientSessionId
      ? String(req.body.clientSessionId).trim()
      : undefined;

    // Idempotency check by clientSessionId
    if (clientSessionId) {
      const existing = await StudySession.findOne({
        userId: req.user._id,
        clientSessionId,
      });
      if (existing) {
        return res.status(200).json({
          success: true,
          data: {
            session: existing.toJSON(),
            deduplicated: true,
          },
        });
      }
    }

    // Resolve optional subject
    let resolvedSubjectId = null;
    let subjectName = String(req.body.subjectName || '').trim();
    let subjectColor = String(req.body.subjectColor || '').trim();

    if (req.body.subjectId && mongoose.isValidObjectId(req.body.subjectId)) {
      const subject = await Subject.findOne({
        _id: req.body.subjectId,
        userId: req.user._id,
      });
      if (subject) {
        resolvedSubjectId = subject._id;
        if (!subjectName) subjectName = subject.name;
        if (!subjectColor) subjectColor = subject.color;
      }
    }

    if (!subjectName) subjectName = 'General';
    if (!subjectColor) subjectColor = '#475569';

    // Resolve optional linked task
    let linkedTask = null;
    let taskTitle = String(req.body.taskTitle || '').trim();
    if (req.body.taskId && mongoose.isValidObjectId(req.body.taskId)) {
      linkedTask = await Task.findOne({
        _id: req.body.taskId,
        userId: req.user._id,
      });
      if (linkedTask && !taskTitle) {
        taskTitle = linkedTask.title;
      }
    }

    // Timestamps
    const endedAt = req.body.endedAt ? new Date(req.body.endedAt) : new Date();
    if (Number.isNaN(endedAt.getTime())) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid endedAt timestamp.',
      });
    }

    const startedAt = req.body.startedAt
      ? new Date(req.body.startedAt)
      : new Date(endedAt.getTime() - durationSeconds * 1000);
    if (Number.isNaN(startedAt.getTime())) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid startedAt timestamp.',
      });
    }

    const doc = {
      userId: req.user._id,
      subjectId: resolvedSubjectId,
      subjectName,
      subjectColor,
      mode,
      durationSeconds,
      taskId: linkedTask ? linkedTask._id : null,
      taskTitle,
      startedAt,
      endedAt,
      completed: req.body.completed !== undefined ? Boolean(req.body.completed) : true,
    };
    if (clientSessionId) doc.clientSessionId = clientSessionId;

    let session;
    try {
      session = await StudySession.create(doc);
    } catch (err) {
      if (err.code === 11000 && clientSessionId) {
        const existing = await StudySession.findOne({
          userId: req.user._id,
          clientSessionId,
        });
        if (existing) {
          return res.status(200).json({
            success: true,
            data: {
              session: existing.toJSON(),
              deduplicated: true,
            },
          });
        }
      }
      throw err;
    }

    // Increment linked task completedPomodoros when mode is pomodoro
    let updatedTask = null;
    if (linkedTask && mode === 'pomodoro') {
      updatedTask = await Task.findByIdAndUpdate(
        linkedTask._id,
        { $inc: { completedPomodoros: 1 } },
        { new: true }
      );
    }

    return res.status(201).json({
      success: true,
      data: {
        session: session.toJSON(),
        task: updatedTask ? updatedTask.toJSON() : null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/v1/sessions/:id
 */
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid session id.',
      });
    }

    const deleted = await StudySession.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Study session not found.',
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        deletedId: deleted._id.toString(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
