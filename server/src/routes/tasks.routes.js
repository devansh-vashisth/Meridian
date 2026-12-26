import { Router } from 'express';
import mongoose from 'mongoose';
import Task from '../models/Task.js';
import Subject from '../models/Subject.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

const ALLOWED_PRIORITIES = ['low', 'medium', 'high'];

/**
 * GET /api/v1/tasks
 */
router.get('/', async (req, res, next) => {
  try {
    const tasks = await Task.find({ userId: req.user._id }).sort({ done: 1, createdAt: -1 });
    return res.status(200).json({
      success: true,
      data: {
        tasks: tasks.map((t) => t.toJSON()),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/v1/tasks
 */
router.post('/', async (req, res, next) => {
  try {
    const title = String(req.body.title || '').trim();
    if (!title) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Task title is required.',
      });
    }

    const clientTaskId = req.body.clientTaskId
      ? String(req.body.clientTaskId).trim()
      : undefined;

    if (clientTaskId) {
      const existing = await Task.findOne({ userId: req.user._id, clientTaskId });
      if (existing) {
        return res.status(200).json({
          success: true,
          data: { task: existing.toJSON(), deduplicated: true },
        });
      }
    }

    const priority = ALLOWED_PRIORITIES.includes(req.body.priority)
      ? req.body.priority
      : 'medium';

    const pomodoros =
      req.body.pomodoros !== undefined ? Math.max(1, Math.min(50, Math.round(Number(req.body.pomodoros) || 2))) : 2;
    const completedPomodoros =
      req.body.completedPomodoros !== undefined
        ? Math.max(0, Math.round(Number(req.body.completedPomodoros) || 0))
        : 0;

    let resolvedSubjectId = null;
    let subjectName = String(req.body.subjectName || '').trim();
    if (req.body.subjectId && mongoose.isValidObjectId(req.body.subjectId)) {
      const subject = await Subject.findOne({
        _id: req.body.subjectId,
        userId: req.user._id,
      });
      if (subject) {
        resolvedSubjectId = subject._id;
        if (!subjectName) subjectName = subject.name;
      }
    }
    if (!subjectName) subjectName = 'General';

    const doc = {
      userId: req.user._id,
      title,
      subjectId: resolvedSubjectId,
      subjectName,
      priority,
      pomodoros,
      completedPomodoros,
      dueDate: req.body.dueDate ? String(req.body.dueDate).trim().slice(0, 40) : '',
      done: Boolean(req.body.done),
    };
    if (clientTaskId) doc.clientTaskId = clientTaskId;

    const task = await Task.create(doc);

    return res.status(201).json({
      success: true,
      data: {
        task: task.toJSON(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/v1/tasks/:id
 */
router.patch('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid task id.',
      });
    }

    const task = await Task.findOne({ _id: req.params.id, userId: req.user._id });
    if (!task) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Task not found.',
      });
    }

    if (req.body.title !== undefined) {
      const title = String(req.body.title).trim();
      if (!title) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'Task title cannot be empty.',
        });
      }
      task.title = title;
    }

    if (req.body.subjectId !== undefined) {
      if (req.body.subjectId && mongoose.isValidObjectId(req.body.subjectId)) {
        const subject = await Subject.findOne({
          _id: req.body.subjectId,
          userId: req.user._id,
        });
        if (subject) {
          task.subjectId = subject._id;
          if (req.body.subjectName === undefined) {
            task.subjectName = subject.name;
          }
        }
      } else if (req.body.subjectId === null || req.body.subjectId === '') {
        task.subjectId = null;
      }
    }

    if (req.body.subjectName !== undefined) {
      task.subjectName = String(req.body.subjectName).trim() || 'General';
    }

    if (req.body.priority !== undefined) {
      if (!ALLOWED_PRIORITIES.includes(req.body.priority)) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'Priority must be low, medium, or high.',
        });
      }
      task.priority = req.body.priority;
    }

    if (req.body.pomodoros !== undefined) {
      const p = Math.round(Number(req.body.pomodoros));
      if (!Number.isFinite(p) || p < 1 || p > 50) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'Pomodoros must be between 1 and 50.',
        });
      }
      task.pomodoros = p;
    }

    if (req.body.completedPomodoros !== undefined) {
      const cp = Math.round(Number(req.body.completedPomodoros));
      if (!Number.isFinite(cp) || cp < 0) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'completedPomodoros cannot be negative.',
        });
      }
      task.completedPomodoros = cp;
    }

    if (req.body.dueDate !== undefined) {
      task.dueDate = req.body.dueDate ? String(req.body.dueDate).trim().slice(0, 40) : '';
    }

    if (req.body.done !== undefined) {
      task.done = Boolean(req.body.done);
    }

    await task.save();

    return res.status(200).json({
      success: true,
      data: {
        task: task.toJSON(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/v1/tasks/:id
 */
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid task id.',
      });
    }

    const deleted = await Task.findOneAndDelete({
      _id: req.params.id,
      userId: req.user._id,
    });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Task not found.',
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
