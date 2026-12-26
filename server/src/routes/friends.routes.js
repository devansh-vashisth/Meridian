import { Router } from 'express';
import mongoose from 'mongoose';
import User from '../models/User.js';
import Friendship from '../models/Friendship.js';
import StudySession from '../models/StudySession.js';
import { requireAuth } from '../middleware/auth.js';
import { computeStudyStats } from '../services/stats.service.js';
import {
  filterFriendSummary,
  canAppearOnLeaderboard,
} from '../services/privacy.service.js';
import { getUserLiveActivity } from '../socket/index.js';

const router = Router();
router.use(requireAuth);

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * GET /api/v1/friends
 * Returns { friends, incomingRequests, outgoingRequests } with privacy-filtered metrics & live activity.
 */
router.get('/', async (req, res, next) => {
  try {
    const me = req.user._id;
    const meStr = me.toString();

    const friendships = await Friendship.find({
      status: { $in: ['accepted', 'pending'] },
      $or: [{ requester: me }, { recipient: me }],
    })
      .populate('requester')
      .populate('recipient')
      .sort({ updatedAt: -1 });

    const acceptedPairs = [];
    const incomingRequests = [];
    const outgoingRequests = [];

    for (const f of friendships) {
      if (!f.requester || !f.recipient) continue;
      const isRequester = f.requester._id.toString() === meStr;
      const otherUser = isRequester ? f.recipient : f.requester;

      if (f.status === 'accepted') {
        acceptedPairs.push({ friendship: f, friendUser: otherUser });
      } else if (f.status === 'pending') {
        if (isRequester) {
          outgoingRequests.push({
            friendshipId: f._id.toString(),
            createdAt: f.createdAt,
            user: otherUser.toPublicProfile(),
          });
        } else {
          incomingRequests.push({
            friendshipId: f._id.toString(),
            createdAt: f.createdAt,
            user: otherUser.toPublicProfile(),
          });
        }
      }
    }

    // Batch-fetch sessions for accepted friends who are not private
    const visibleFriendIds = acceptedPairs
      .filter(({ friendUser }) => (friendUser.privacy?.visibility || 'friends_only') !== 'private')
      .map(({ friendUser }) => friendUser._id);

    const sessionsByUser = new Map();
    if (visibleFriendIds.length > 0) {
      const sessions = await StudySession.find({
        userId: { $in: visibleFriendIds },
      }).lean();

      for (const s of sessions) {
        const key = s.userId.toString();
        if (!sessionsByUser.has(key)) sessionsByUser.set(key, []);
        sessionsByUser.get(key).push(s);
      }
    }

    const friends = acceptedPairs.map(({ friendship, friendUser }) => {
      const fid = friendUser._id.toString();
      const userSessions = sessionsByUser.get(fid) || [];
      const fullStats = computeStudyStats(userSessions, {
        dailyGoalHours: friendUser.dailyGoalHours,
      });
      const liveActivity = getUserLiveActivity(fid);
      const filtered = filterFriendSummary({
        targetUser: friendUser,
        fullStats,
        liveActivity,
      });

      return {
        friendshipId: friendship._id.toString(),
        since: friendship.updatedAt,
        user: friendUser.toPublicProfile(),
        ...filtered,
      };
    });

    return res.status(200).json({
      success: true,
      data: {
        friends,
        incomingRequests,
        outgoingRequests,
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/v1/friends/search?q=
 * Searches ONLY users with privacy.visibility === 'public'. Never leaks email.
 */
router.get('/search', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (!q) {
      return res.status(200).json({
        success: true,
        data: { users: [] },
      });
    }

    const normalized = q.replace(/^@/, '');
    const regex = new RegExp(escapeRegex(normalized), 'i');

    const matches = await User.find({
      _id: { $ne: req.user._id },
      'privacy.visibility': 'public',
      $or: [
        { username: regex },
        { name: regex },
        { friendCode: normalized.toUpperCase() },
      ],
    })
      .limit(20)
      .sort({ name: 1 });

    const matchIds = matches.map((u) => u._id);
    const existingRelations = await Friendship.find({
      status: { $in: ['accepted', 'pending'] },
      $or: [
        { requester: req.user._id, recipient: { $in: matchIds } },
        { requester: { $in: matchIds }, recipient: req.user._id },
      ],
    }).lean();

    const relByUserId = new Map();
    const meStr = req.user._id.toString();
    for (const rel of existingRelations) {
      const isReq = rel.requester.toString() === meStr;
      const otherId = isReq ? rel.recipient.toString() : rel.requester.toString();
      if (rel.status === 'accepted') {
        relByUserId.set(otherId, { relationship: 'friend', friendshipId: rel._id.toString() });
      } else {
        relByUserId.set(otherId, {
          relationship: isReq ? 'pending_outgoing' : 'pending_incoming',
          friendshipId: rel._id.toString(),
        });
      }
    }

    const users = matches.map((u) => {
      const profile = u.toPublicProfile();
      const rel = relByUserId.get(profile.id) || { relationship: 'none', friendshipId: null };
      return {
        ...profile,
        relationship: rel.relationship,
        friendshipId: rel.friendshipId,
      };
    });

    return res.status(200).json({
      success: true,
      data: { users },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/v1/friends/leaderboard
 * Ranks self + accepted friends where visibility !== 'private' and showTotalTime === true.
 */
router.get('/leaderboard', async (req, res, next) => {
  try {
    const me = req.user._id;
    const meStr = me.toString();

    const accepted = await Friendship.find({
      status: 'accepted',
      $or: [{ requester: me }, { recipient: me }],
    })
      .populate('requester')
      .populate('recipient');

    const participants = [{ user: req.user, isSelf: true }];

    for (const f of accepted) {
      if (!f.requester || !f.recipient) continue;
      const friendUser = f.requester._id.toString() === meStr ? f.recipient : f.requester;
      if (canAppearOnLeaderboard(friendUser)) {
        participants.push({ user: friendUser, isSelf: false });
      }
    }

    const userIds = participants.map((p) => p.user._id);
    const sessions = await StudySession.find({ userId: { $in: userIds } }).lean();

    const sessionsByUser = new Map();
    for (const s of sessions) {
      const key = s.userId.toString();
      if (!sessionsByUser.has(key)) sessionsByUser.set(key, []);
      sessionsByUser.get(key).push(s);
    }

    const entries = participants.map(({ user, isSelf }) => {
      const uid = user._id.toString();
      const stats = computeStudyStats(sessionsByUser.get(uid) || [], {
        dailyGoalHours: user.dailyGoalHours,
      });
      const allowStreak = isSelf || Boolean(user.privacy?.showStreak);

      return {
        user: user.toPublicProfile(),
        isSelf,
        weekSeconds: stats.weekSeconds,
        todaySeconds: stats.todaySeconds,
        streak: allowStreak ? stats.currentStreak : null,
      };
    });

    entries.sort((a, b) => {
      if (b.weekSeconds !== a.weekSeconds) return b.weekSeconds - a.weekSeconds;
      if (b.todaySeconds !== a.todaySeconds) return b.todaySeconds - a.todaySeconds;
      return a.user.name.localeCompare(b.user.name);
    });

    const leaderboard = entries.map((entry, idx) => ({
      rank: idx + 1,
      ...entry,
    }));

    const myEntry = leaderboard.find((e) => e.isSelf);

    return res.status(200).json({
      success: true,
      data: {
        leaderboard,
        myRank: myEntry ? myEntry.rank : null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/v1/friends/request
 * Body: { identifier } matching exact lowercase username OR uppercase friendCode.
 */
router.post('/request', async (req, res, next) => {
  try {
    const raw = String(
      req.body.identifier ?? req.body.username ?? req.body.friendCode ?? ''
    ).trim();

    if (!raw) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Please enter a username or friend code.',
      });
    }

    const asUsername = raw.replace(/^@/, '').toLowerCase();
    const asFriendCode = raw.toUpperCase();

    const target = await User.findOne({
      $or: [{ username: asUsername }, { friendCode: asFriendCode }],
    });

    if (!target) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'No user found with that username or friend code.',
      });
    }

    if (target._id.equals(req.user._id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'You cannot send a friend request to yourself.',
      });
    }

    const existing = await Friendship.findOne({
      $or: [
        { requester: req.user._id, recipient: target._id },
        { requester: target._id, recipient: req.user._id },
      ],
    });

    if (existing) {
      if (existing.status === 'accepted') {
        return res.status(409).json({
          success: false,
          status: 409,
          message: 'You are already friends with this user.',
        });
      }

      if (existing.status === 'pending') {
        // If target already sent us a pending request, auto-accept!
        if (existing.requester.equals(target._id)) {
          existing.status = 'accepted';
          await existing.save();
          return res.status(200).json({
            success: true,
            data: {
              friendship: {
                friendshipId: existing._id.toString(),
                status: existing.status,
                user: target.toPublicProfile(),
                createdAt: existing.createdAt,
              },
              autoAccepted: true,
            },
          });
        }

        return res.status(409).json({
          success: false,
          status: 409,
          message: 'A friend request to this user is already pending.',
        });
      }

      // Previously declined — reuse record as a fresh pending request from current user
      existing.requester = req.user._id;
      existing.recipient = target._id;
      existing.status = 'pending';
      await existing.save();

      return res.status(201).json({
        success: true,
        data: {
          friendship: {
            friendshipId: existing._id.toString(),
            status: existing.status,
            user: target.toPublicProfile(),
            createdAt: existing.createdAt,
          },
        },
      });
    }

    const friendship = await Friendship.create({
      requester: req.user._id,
      recipient: target._id,
      status: 'pending',
    });

    return res.status(201).json({
      success: true,
      data: {
        friendship: {
          friendshipId: friendship._id.toString(),
          status: friendship.status,
          user: target.toPublicProfile(),
          createdAt: friendship.createdAt,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/v1/friends/:id
 * Body: { action: 'accept' | 'decline' }
 */
router.patch('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid friendship id.',
      });
    }

    const action = String(req.body.action || '').trim().toLowerCase();
    if (!['accept', 'decline'].includes(action)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Action must be "accept" or "decline".',
      });
    }

    const friendship = await Friendship.findById(req.params.id);
    if (!friendship) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Friend request not found.',
      });
    }

    if (!friendship.recipient.equals(req.user._id)) {
      return res.status(403).json({
        success: false,
        status: 403,
        message: 'Only the recipient can respond to this friend request.',
      });
    }

    if (friendship.status !== 'pending') {
      return res.status(400).json({
        success: false,
        status: 400,
        message: `Friend request has already been ${friendship.status}.`,
      });
    }

    friendship.status = action === 'accept' ? 'accepted' : 'declined';
    await friendship.save();

    return res.status(200).json({
      success: true,
      data: {
        friendship: {
          friendshipId: friendship._id.toString(),
          status: friendship.status,
          requester: friendship.requester.toString(),
          recipient: friendship.recipient.toString(),
          updatedAt: friendship.updatedAt,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/v1/friends/:id
 * Removes an accepted friend or cancels a pending request.
 */
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid friendship id.',
      });
    }

    const friendship = await Friendship.findById(req.params.id);
    if (!friendship) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Friendship record not found.',
      });
    }

    const isParticipant =
      friendship.requester.equals(req.user._id) || friendship.recipient.equals(req.user._id);
    if (!isParticipant) {
      return res.status(403).json({
        success: false,
        status: 403,
        message: 'You are not authorized to remove this friendship.',
      });
    }

    await friendship.deleteOne();

    return res.status(200).json({
      success: true,
      data: {
        deletedId: req.params.id,
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
