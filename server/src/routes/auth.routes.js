import { Router } from 'express';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Subject, { DEFAULT_SUBJECTS } from '../models/Subject.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = Router();

const USERNAME_REGEX = /^[a-z0-9_]{3,24}$/;
const ALLOWED_VISIBILITIES = ['public', 'friends_only', 'private'];
const ALLOWED_SOUNDS = ['bell', 'digital', 'bell2'];

/**
 * POST /api/v1/auth/register
 */
router.post('/register', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');
    const rawUsername = req.body.username !== undefined ? String(req.body.username).trim().toLowerCase() : '';
    const fieldOfStudy = String(req.body.fieldOfStudy || '').trim();
    const institution = String(req.body.institution || '').trim();
    const dailyGoalHours =
      req.body.dailyGoalHours !== undefined ? Number(req.body.dailyGoalHours) : 4;

    if (!name) {
      return res.status(400).json({ success: false, status: 400, message: 'Name is required.' });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'A valid email address is required.',
      });
    }
    if (password.length < 6) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Password must be at least 6 characters long.',
      });
    }

    const existingEmail = await User.exists({ email });
    if (existingEmail) {
      return res.status(409).json({
        success: false,
        status: 409,
        message: 'An account with this email already exists.',
      });
    }

    let username;
    if (rawUsername) {
      const cleaned = rawUsername.replace(/^@/, '');
      if (!USERNAME_REGEX.test(cleaned)) {
        return res.status(400).json({
          success: false,
          status: 400,
          message:
            'Username must be 3-24 characters and contain only lowercase letters, numbers, and underscores.',
        });
      }
      const existingUsername = await User.exists({ username: cleaned });
      if (existingUsername) {
        return res.status(409).json({
          success: false,
          status: 409,
          message: 'This username is already taken.',
        });
      }
      username = cleaned;
    } else {
      username = await User.suggestUniqueUsername(name || email.split('@')[0]);
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const friendCode = await User.generateUniqueFriendCode();

    const user = await User.create({
      name,
      email,
      username,
      passwordHash,
      fieldOfStudy,
      institution,
      dailyGoalHours:
        Number.isFinite(dailyGoalHours) && dailyGoalHours >= 0.5 && dailyGoalHours <= 24
          ? dailyGoalHours
          : 4,
      friendCode,
    });

    // Seed default subjects for the new account
    const subjects = await Subject.insertMany(
      DEFAULT_SUBJECTS.map((sub) => ({
        userId: user._id,
        name: sub.name,
        color: sub.color,
      }))
    );

    const token = signToken(user);

    return res.status(201).json({
      success: true,
      data: {
        token,
        user: user.toSafeJSON(),
        subjects: subjects.map((s) => s.toJSON()),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/v1/auth/login
 * Accepts `email`, `identifier`, or `username` + `password`.
 */
router.post('/login', async (req, res, next) => {
  try {
    const rawIdentifier = String(
      req.body.identifier ?? req.body.email ?? req.body.username ?? ''
    )
      .trim()
      .toLowerCase();
    const password = String(req.body.password || '');

    if (!rawIdentifier || !password) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Email/username and password are required.',
      });
    }

    const normalized = rawIdentifier.replace(/^@/, '');
    const user = await User.findOne({
      $or: [{ email: normalized }, { username: normalized }],
    }).select('+passwordHash');

    if (!user) {
      return res.status(401).json({
        success: false,
        status: 401,
        message: 'Invalid email/username or password.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        status: 401,
        message: 'Invalid email/username or password.',
      });
    }

    const token = signToken(user);

    return res.status(200).json({
      success: true,
      data: {
        token,
        user: user.toSafeJSON(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/v1/auth/me
 */
router.get('/me', requireAuth, (req, res) => {
  return res.status(200).json({
    success: true,
    data: {
      user: req.user.toSafeJSON(),
    },
  });
});

/**
 * PATCH /api/v1/auth/me
 * Updates profile fields, timerSettings, and privacy controls.
 */
router.patch('/me', requireAuth, async (req, res, next) => {
  try {
    const user = req.user;
    const { name, username, fieldOfStudy, institution, dailyGoalHours, privacy, timerSettings } =
      req.body || {};

    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (!trimmed || trimmed.length > 80) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'Name must be between 1 and 80 characters.',
        });
      }
      user.name = trimmed;
    }

    if (username !== undefined) {
      const cleaned = String(username).trim().toLowerCase().replace(/^@/, '');
      if (!USERNAME_REGEX.test(cleaned)) {
        return res.status(400).json({
          success: false,
          status: 400,
          message:
            'Username must be 3-24 characters and contain only lowercase letters, numbers, and underscores.',
        });
      }
      if (cleaned !== user.username) {
        const taken = await User.exists({ username: cleaned, _id: { $ne: user._id } });
        if (taken) {
          return res.status(409).json({
            success: false,
            status: 409,
            message: 'This username is already taken.',
          });
        }
        user.username = cleaned;
      }
    }

    if (fieldOfStudy !== undefined) {
      user.fieldOfStudy = String(fieldOfStudy).trim().slice(0, 100);
    }

    if (institution !== undefined) {
      user.institution = String(institution).trim().slice(0, 120);
    }

    if (dailyGoalHours !== undefined) {
      const goal = Number(dailyGoalHours);
      if (!Number.isFinite(goal) || goal < 0.5 || goal > 24) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'Daily goal hours must be between 0.5 and 24.',
        });
      }
      user.dailyGoalHours = goal;
    }

    if (privacy && typeof privacy === 'object') {
      if (privacy.visibility !== undefined) {
        if (!ALLOWED_VISIBILITIES.includes(privacy.visibility)) {
          return res.status(400).json({
            success: false,
            status: 400,
            message: 'Privacy visibility must be public, friends_only, or private.',
          });
        }
        user.privacy.visibility = privacy.visibility;
      }
      const privacyBooleans = [
        'showStreak',
        'showTotalTime',
        'showSubjectBreakdown',
        'showCurrentSubject',
        'showPlannerSummary',
      ];
      for (const key of privacyBooleans) {
        if (privacy[key] !== undefined) {
          user.privacy[key] = Boolean(privacy[key]);
        }
      }
    }

    if (timerSettings && typeof timerSettings === 'object') {
      const numericRanges = {
        pomodoroMinutes: [1, 180],
        shortBreakMinutes: [1, 60],
        longBreakMinutes: [1, 90],
        longBreakInterval: [1, 12],
      };
      for (const [key, [min, max]] of Object.entries(numericRanges)) {
        if (timerSettings[key] !== undefined) {
          const val = Number(timerSettings[key]);
          if (!Number.isFinite(val) || val < min || val > max) {
            return res.status(400).json({
              success: false,
              status: 400,
              message: `${key} must be between ${min} and ${max}.`,
            });
          }
          user.timerSettings[key] = Math.round(val);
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
        if (timerSettings[key] !== undefined) {
          user.timerSettings[key] = Boolean(timerSettings[key]);
        }
      }

      if (timerSettings.soundChoice !== undefined) {
        if (!ALLOWED_SOUNDS.includes(timerSettings.soundChoice)) {
          return res.status(400).json({
            success: false,
            status: 400,
            message: 'soundChoice must be bell, digital, or bell2.',
          });
        }
        user.timerSettings.soundChoice = timerSettings.soundChoice;
      }
    }

    await user.save();

    return res.status(200).json({
      success: true,
      data: {
        user: user.toSafeJSON(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
