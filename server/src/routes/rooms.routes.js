import { Router } from 'express';
import mongoose from 'mongoose';
import StudyRoom from '../models/StudyRoom.js';
import { requireAuth } from '../middleware/auth.js';
import { seedDefaultRooms } from '../services/roomSeed.service.js';
import {
  getRoomParticipants,
  getRoomMessages,
  clearRoomState,
} from '../socket/index.js';

const router = Router();
router.use(requireAuth);

const ALLOWED_CATEGORIES = ['Silent', 'Lofi', 'STEM', 'Exam', 'Custom'];
const ALLOWED_TIMER_MODES = ['individual', 'synced_pomodoro'];

const serializeRoom = (room, currentUserId, { includeMembers = false } = {}) => {
  const roomId = room._id.toString();
  const meStr = currentUserId.toString();

  const hostIdStr = room.hostId
    ? room.hostId._id
      ? room.hostId._id.toString()
      : room.hostId.toString()
    : null;

  const memberIdStrings = (room.memberIds || []).map((m) =>
    m && m._id ? m._id.toString() : String(m)
  );

  const isHost = Boolean(hostIdStr && hostIdStr === meStr);
  const isMember = isHost || memberIdStrings.includes(meStr);
  const activeCount = getRoomParticipants(roomId).length;

  const base = {
    id: roomId,
    _id: roomId,
    name: room.name,
    description: room.description || '',
    category: room.category || 'Custom',
    isPrivate: Boolean(room.isPrivate),
    inviteCode: !room.isPrivate || isMember ? room.inviteCode : undefined,
    hostId: hostIdStr,
    host:
      room.hostId && room.hostId.username
        ? {
            id: room.hostId._id.toString(),
            name: room.hostId.name,
            username: room.hostId.username,
          }
        : null,
    memberCount: memberIdStrings.length,
    memberIds: memberIdStrings,
    timerMode: room.timerMode || 'individual',
    syncedTimerState: room.syncedTimerState || {
      phase: 'pomodoro',
      durationSeconds: 1500,
      running: false,
      startedAt: null,
      pausedRemainingSeconds: 1500,
    },
    maxParticipants: room.maxParticipants ?? 25,
    isSystemSeed: Boolean(room.isSystemSeed),
    activeCount,
    isMember,
    isHost,
    createdAt: room.createdAt,
    updatedAt: room.updatedAt,
  };

  if (includeMembers) {
    base.members = (room.memberIds || [])
      .filter((m) => m && m.username)
      .map((m) => ({
        id: m._id.toString(),
        name: m.name,
        username: m.username,
        fieldOfStudy: m.fieldOfStudy || '',
        institution: m.institution || '',
      }));
  }

  return base;
};

/**
 * GET /api/v1/rooms
 * Returns { privateRooms, publicRooms } with live activeCount from Socket.IO presence store.
 */
router.get('/', async (req, res, next) => {
  try {
    await seedDefaultRooms();

    const [privateDocs, publicDocs] = await Promise.all([
      StudyRoom.find({
        isPrivate: true,
        $or: [{ memberIds: req.user._id }, { hostId: req.user._id }],
      })
        .populate('hostId', 'name username')
        .sort({ updatedAt: -1 }),
      StudyRoom.find({ isPrivate: false })
        .populate('hostId', 'name username')
        .sort({ isSystemSeed: -1, createdAt: 1 }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        privateRooms: privateDocs.map((r) => serializeRoom(r, req.user._id)),
        publicRooms: publicDocs.map((r) => serializeRoom(r, req.user._id)),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/v1/rooms
 * Creates a room (defaults isPrivate: true, unique 8-char inviteCode, adds host to memberIds).
 */
router.post('/', async (req, res, next) => {
  try {
    const name = String(req.body.name || '').trim();
    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Room name must be between 2 and 80 characters.',
      });
    }

    const description = String(req.body.description || '').trim().slice(0, 300);
    const category = ALLOWED_CATEGORIES.includes(req.body.category)
      ? req.body.category
      : 'Custom';
    const isPrivate = req.body.isPrivate !== undefined ? Boolean(req.body.isPrivate) : true;
    const timerMode = ALLOWED_TIMER_MODES.includes(req.body.timerMode)
      ? req.body.timerMode
      : 'individual';
    const rawMax = Number(req.body.maxParticipants);
    const maxParticipants =
      Number.isFinite(rawMax) && rawMax >= 2 && rawMax <= 100 ? Math.round(rawMax) : 25;

    const inviteCode = await StudyRoom.generateUniqueInviteCode();

    const room = await StudyRoom.create({
      name,
      description,
      category,
      isPrivate,
      inviteCode,
      hostId: req.user._id,
      memberIds: [req.user._id],
      timerMode,
      maxParticipants,
      isSystemSeed: false,
    });

    await room.populate('hostId', 'name username');

    return res.status(201).json({
      success: true,
      data: {
        room: serializeRoom(room, req.user._id),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/v1/rooms/join
 * Body: { inviteCode } — adds user to memberIds and returns { room }.
 */
router.post('/join', async (req, res, next) => {
  try {
    const inviteCode = String(req.body.inviteCode || '')
      .trim()
      .toUpperCase();

    if (!inviteCode) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invite code is required.',
      });
    }

    const room = await StudyRoom.findOne({ inviteCode }).populate('hostId', 'name username');
    if (!room) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Invalid invite code. No study room found.',
      });
    }

    const alreadyMember = room.memberIds.some((id) => id.equals(req.user._id));
    if (!alreadyMember) {
      if (room.isPrivate && room.memberIds.length >= room.maxParticipants) {
        return res.status(403).json({
          success: false,
          status: 403,
          message: 'This study room has reached its maximum participant capacity.',
        });
      }
      room.memberIds.push(req.user._id);
      await room.save();
    }

    return res.status(200).json({
      success: true,
      data: {
        room: serializeRoom(room, req.user._id),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/v1/rooms/:id
 * Enforces membership for private rooms (403 if non-member).
 * Returns { room, participants, messages }.
 */
router.get('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid room id.',
      });
    }

    const room = await StudyRoom.findById(req.params.id)
      .populate('hostId', 'name username')
      .populate('memberIds', 'name username fieldOfStudy institution');

    if (!room) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Study room not found.',
      });
    }

    const meStr = req.user._id.toString();
    const isHost = Boolean(room.hostId && room.hostId._id.toString() === meStr);
    const isMember =
      isHost || room.memberIds.some((m) => (m._id ? m._id.toString() : m.toString()) === meStr);

    if (room.isPrivate && !isMember) {
      return res.status(403).json({
        success: false,
        status: 403,
        message: 'Access denied. Join this private room using its invite code first.',
      });
    }

    const roomId = room._id.toString();
    return res.status(200).json({
      success: true,
      data: {
        room: serializeRoom(room, req.user._id, { includeMembers: true }),
        participants: getRoomParticipants(roomId),
        messages: getRoomMessages(roomId),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * PATCH /api/v1/rooms/:id
 * Host updates room details or timerMode.
 */
router.patch('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid room id.',
      });
    }

    const room = await StudyRoom.findById(req.params.id);
    if (!room) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Study room not found.',
      });
    }

    if (room.isSystemSeed || !room.hostId || !room.hostId.equals(req.user._id)) {
      return res.status(403).json({
        success: false,
        status: 403,
        message: 'Only the room host can update this study room.',
      });
    }

    if (req.body.name !== undefined) {
      const name = String(req.body.name).trim();
      if (name.length < 2 || name.length > 80) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'Room name must be between 2 and 80 characters.',
        });
      }
      room.name = name;
    }

    if (req.body.description !== undefined) {
      room.description = String(req.body.description).trim().slice(0, 300);
    }

    if (req.body.category !== undefined) {
      if (!ALLOWED_CATEGORIES.includes(req.body.category)) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'Invalid room category.',
        });
      }
      room.category = req.body.category;
    }

    if (req.body.isPrivate !== undefined) {
      room.isPrivate = Boolean(req.body.isPrivate);
    }

    if (req.body.timerMode !== undefined) {
      if (!ALLOWED_TIMER_MODES.includes(req.body.timerMode)) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'timerMode must be individual or synced_pomodoro.',
        });
      }
      room.timerMode = req.body.timerMode;
    }

    if (req.body.maxParticipants !== undefined) {
      const mp = Math.round(Number(req.body.maxParticipants));
      if (!Number.isFinite(mp) || mp < 2 || mp > 100) {
        return res.status(400).json({
          success: false,
          status: 400,
          message: 'maxParticipants must be between 2 and 100.',
        });
      }
      room.maxParticipants = mp;
    }

    await room.save();
    await room.populate('hostId', 'name username');

    return res.status(200).json({
      success: true,
      data: {
        room: serializeRoom(room, req.user._id),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/v1/rooms/:id/leave
 * Removes user from room memberIds.
 */
router.post('/:id/leave', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid room id.',
      });
    }

    const room = await StudyRoom.findById(req.params.id);
    if (!room) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Study room not found.',
      });
    }

    await StudyRoom.findByIdAndUpdate(room._id, {
      $pull: { memberIds: req.user._id },
    });

    return res.status(200).json({
      success: true,
      data: {
        leftRoomId: room._id.toString(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * DELETE /api/v1/rooms/:id
 * Host deletes a non-system study room.
 */
router.delete('/:id', async (req, res, next) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({
        success: false,
        status: 400,
        message: 'Invalid room id.',
      });
    }

    const room = await StudyRoom.findById(req.params.id);
    if (!room) {
      return res.status(404).json({
        success: false,
        status: 404,
        message: 'Study room not found.',
      });
    }

    if (room.isSystemSeed) {
      return res.status(403).json({
        success: false,
        status: 403,
        message: 'Default community rooms cannot be deleted.',
      });
    }

    if (!room.hostId || !room.hostId.equals(req.user._id)) {
      return res.status(403).json({
        success: false,
        status: 403,
        message: 'Only the room host can delete this study room.',
      });
    }

    await room.deleteOne();
    clearRoomState(room._id.toString());

    return res.status(200).json({
      success: true,
      data: {
        deletedId: room._id.toString(),
      },
    });
  } catch (err) {
    return next(err);
  }
});

export default router;
