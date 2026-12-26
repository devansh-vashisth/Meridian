import { Router } from 'express';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Friendship from '../models/Friendship.js';
import StudySession from '../models/StudySession.js';
import Subject from '../models/Subject.js';
import Task from '../models/Task.js';
import { requireAuth } from '../middleware/auth.js';
import { computeStudyStats } from '../services/stats.service.js';
import {
  evaluatePermissions,
  buildFilteredDashboard,
} from '../services/privacy.service.js';
import { getUserLiveActivity } from '../socket/index.js';

const router = Router();
router.use(requireAuth);

/**
 * GET /api/v1/users/:id/dashboard
 * Strictly enforces profile visibility & granular metric toggles server-side.
 * Returns { user, relationship: 'self'|'friend'|'none', canView, permissions, stats }.
 */
router.get('/:id/dashboard', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid user id.',
      });
    }

    const targetUser = await User.findById(req.params.id);
    if (!targetUser) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'User not found.',
      });
    }

    let relationship = 'none';
    if (targetUser._id.equals(req.user._id)) {
      relationship = 'self';
    } else {
      const isFriend = await Friendship.exists({
        status: 'accepted',
        $or: [
          { requester: req.user._id, recipient: targetUser._id },
          { requester: targetUser._id, recipient: req.user._id },
        ],
      });
      if (isFriend) relationship = 'friend';
    }

    const { canView, permissions } = evaluatePermissions(targetUser, relationship);

    let fullStats = {};
    let liveActivity = null;
    let plannerTasks = [];

    if (canView) {
      const needsSessionStats =
        permissions.showStreak || permissions.showTotalTime || permissions.showSubjectBreakdown;

      const [sessions, subjects, tasks] = await Promise.all([
        needsSessionStats
          ? StudySession.find({ userId: targetUser._id }).sort({ startedAt: -1 }).lean()
          : Promise.resolve([]),
        needsSessionStats
          ? Subject.find({ userId: targetUser._id }).lean()
          : Promise.resolve([]),
        permissions.showPlannerSummary
          ? Task.find({ userId: targetUser._id }).sort({ done: 1, createdAt: -1 }).lean()
          : Promise.resolve([]),
      ]);

      if (needsSessionStats) {
        fullStats = computeStudyStats(sessions, {
          subjects,
          dailyGoalHours: targetUser.dailyGoalHours,
        });
      }
      if (permissions.showCurrentSubject) {
        liveActivity = getUserLiveActivity(targetUser._id.toString());
      }
      if (permissions.showPlannerSummary) {
        plannerTasks = tasks;
      }
    }

    const dashboard = buildFilteredDashboard({
      targetUser,
      relationship,
      fullStats,
      liveActivity,
      plannerTasks,
    });

    return res.status(200).json({
      success: true,
      data: dashboard,
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
