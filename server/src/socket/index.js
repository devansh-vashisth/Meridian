import crypto from 'crypto';
import { Server } from 'socket.io';
import { verifyToken } from '../middleware/auth.js';
import User from '../models/User.js';
import Friendship from '../models/Friendship.js';
import StudyRoom from '../models/StudyRoom.js';

const MAX_ROOM_MESSAGES = 50;

// ─── In-memory Presence & Room State Store ───────────────────────────────────
// userId -> Set<socketId>
const userSockets = new Map();
// userId -> { userId, status, mode, subjectName, roomId, roomName, elapsedSeconds, remainingSeconds, todayTotalSeconds, updatedAt }
const userLiveActivity = new Map();
// roomId -> Map<userId, participantState>
const roomParticipants = new Map();
// roomId -> Array<chatMessage> (capped at 50)
const roomMessages = new Map();

export const getRoomParticipants = (roomId) => {
  const map = roomParticipants.get(String(roomId));
  if (!map) return [];
  return Array.from(map.values());
};

export const getRoomMessages = (roomId) => {
  return [...(roomMessages.get(String(roomId)) || [])];
};

export const getUserLiveActivity = (userId) => {
  return userLiveActivity.get(String(userId)) || null;
};

export const clearRoomState = (roomId) => {
  const key = String(roomId);
  roomParticipants.delete(key);
  roomMessages.delete(key);
};

export const resetPresenceStore = () => {
  userSockets.clear();
  userLiveActivity.clear();
  roomParticipants.clear();
  roomMessages.clear();
};

const pushRoomMessage = (roomId, msg) => {
  const key = String(roomId);
  const list = roomMessages.get(key) || [];
  list.push(msg);
  if (list.length > MAX_ROOM_MESSAGES) {
    list.splice(0, list.length - MAX_ROOM_MESSAGES);
  }
  roomMessages.set(key, list);
  return msg;
};

const sanitizeStatus = (status) => {
  const allowed = ['studying', 'paused', 'break', 'idle'];
  return allowed.includes(status) ? status : 'idle';
};

const sanitizeMode = (mode) => {
  if (mode === 'countdown') return 'timer';
  const allowed = ['pomodoro', 'timer', 'stopwatch'];
  return allowed.includes(mode) ? mode : 'pomodoro';
};

const hasOtherSocketInRoom = (io, userId, roomId, excludeSocketId) => {
  const sockets = userSockets.get(userId);
  if (!sockets) return false;
  for (const sid of sockets) {
    if (sid === excludeSocketId) continue;
    const sock = io.sockets.sockets.get(sid);
    if (sock && sock.currentRoomId === roomId) return true;
  }
  return false;
};

const leaveCurrentRoom = (io, socket, explicitRoomId = null) => {
  const roomId = explicitRoomId ? String(explicitRoomId) : socket.currentRoomId;
  if (!roomId) return;

  socket.leave(`room:${roomId}`);
  if (socket.currentRoomId === roomId) {
    socket.currentRoomId = null;
    socket.currentRoomName = null;
  }

  if (!hasOtherSocketInRoom(io, socket.userId, roomId, socket.id)) {
    const pMap = roomParticipants.get(roomId);
    if (pMap) {
      pMap.delete(socket.userId);
      if (pMap.size === 0) {
        roomParticipants.delete(roomId);
      }
    }

    const existingActivity = userLiveActivity.get(socket.userId);
    if (existingActivity && existingActivity.roomId === roomId) {
      existingActivity.roomId = null;
      existingActivity.roomName = null;
      existingActivity.updatedAt = new Date().toISOString();
    }

    io.to(`room:${roomId}`).emit('room:presence', {
      roomId,
      participants: getRoomParticipants(roomId),
    });
  }
};

/**
 * Attaches Socket.IO to the given HTTP server with JWT handshake auth and real-time room/presence events.
 */
export const attachSocketServer = (httpServer, { allowedOrigins = [] } = {}) => {
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`Socket CORS policy: origin "${origin}" is not allowed.`));
        }
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // ── JWT Handshake Authentication ──────────────────────────────────────────
  io.use(async (socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const headerAuth = socket.handshake.headers?.authorization || '';
      const rawToken =
        authToken || (headerAuth.startsWith('Bearer ') ? headerAuth.slice(7).trim() : null);

      if (!rawToken) {
        return next(new Error('Authentication required'));
      }

      const decoded = verifyToken(rawToken);
      const user = await User.findById(decoded.sub);
      if (!user) {
        return next(new Error('User not found'));
      }

      socket.user = user;
      socket.userId = user._id.toString();
      socket.currentRoomId = null;
      socket.currentRoomName = null;
      return next();
    } catch {
      return next(new Error('Invalid or expired authentication token'));
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.userId;

    // Track socket & join personal notification channel
    if (!userSockets.has(userId)) {
      userSockets.set(userId, new Set());
    }
    userSockets.get(userId).add(socket.id);
    socket.join(`user:${userId}`);

    if (!userLiveActivity.has(userId)) {
      userLiveActivity.set(userId, {
        userId,
        status: 'idle',
        mode: 'pomodoro',
        subjectName: '',
        roomId: null,
        roomName: null,
        elapsedSeconds: 0,
        remainingSeconds: 0,
        todayTotalSeconds: 0,
        updatedAt: new Date().toISOString(),
      });
    }

    // ── presence:update ─────────────────────────────────────────────────────
    socket.on('presence:update', (payload = {}) => {
      const nowIso = new Date().toISOString();
      const prev = userLiveActivity.get(userId) || {};
      const nextActivity = {
        userId,
        status: payload.status ? sanitizeStatus(payload.status) : prev.status || 'idle',
        mode: payload.mode ? sanitizeMode(payload.mode) : prev.mode || 'pomodoro',
        subjectName:
          payload.subjectName !== undefined
            ? String(payload.subjectName || '').slice(0, 60)
            : prev.subjectName || '',
        roomId: socket.currentRoomId || prev.roomId || null,
        roomName: socket.currentRoomName || prev.roomName || null,
        elapsedSeconds:
          payload.elapsedSeconds !== undefined
            ? Math.max(0, Number(payload.elapsedSeconds) || 0)
            : prev.elapsedSeconds || 0,
        remainingSeconds:
          payload.remainingSeconds !== undefined
            ? Math.max(0, Number(payload.remainingSeconds) || 0)
            : prev.remainingSeconds || 0,
        todayTotalSeconds:
          payload.todayTotalSeconds !== undefined
            ? Math.max(0, Number(payload.todayTotalSeconds) || 0)
            : prev.todayTotalSeconds || 0,
        updatedAt: nowIso,
      };
      userLiveActivity.set(userId, nextActivity);

      const activeRoomId = socket.currentRoomId;
      if (activeRoomId && roomParticipants.has(activeRoomId)) {
        const pMap = roomParticipants.get(activeRoomId);
        const existingP = pMap.get(userId);
        if (existingP) {
          pMap.set(userId, {
            ...existingP,
            status: nextActivity.status,
            mode: nextActivity.mode,
            subjectName: nextActivity.subjectName,
            elapsedSeconds: nextActivity.elapsedSeconds,
            remainingSeconds: nextActivity.remainingSeconds,
            todayTotalSeconds: nextActivity.todayTotalSeconds,
            updatedAt: nowIso,
          });
          io.to(`room:${activeRoomId}`).emit('room:presence', {
            roomId: activeRoomId,
            participants: getRoomParticipants(activeRoomId),
          });
        }
      }
    });

    // ── friend:cheer ────────────────────────────────────────────────────────
    socket.on('friend:cheer', async (payload = {}, ack) => {
      try {
        const targetId = payload.toUserId ? String(payload.toUserId) : '';
        if (!targetId || targetId === userId) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Invalid cheer recipient.' });
          return;
        }

        const isFriend = await Friendship.exists({
          status: 'accepted',
          $or: [
            { requester: userId, recipient: targetId },
            { requester: targetId, recipient: userId },
          ],
        });

        if (!isFriend) {
          if (typeof ack === 'function') ack({ ok: false, error: 'You can only cheer accepted friends.' });
          return;
        }

        const cheerPayload = {
          id: crypto.randomUUID(),
          fromUser: {
            id: userId,
            name: socket.user.name,
            username: socket.user.username,
          },
          message: String(payload.message || 'Sent you a focus cheer!').trim().slice(0, 140),
          emoji: String(payload.emoji || '').slice(0, 12),
          createdAt: new Date().toISOString(),
        };

        io.to(`user:${targetId}`).emit('friend:cheered', cheerPayload);
        if (typeof ack === 'function') ack({ ok: true, cheer: cheerPayload });
      } catch (err) {
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    // ── room:join ───────────────────────────────────────────────────────────
    socket.on('room:join', async (payload = {}, ack) => {
      try {
        const roomId = payload.roomId ? String(payload.roomId) : '';
        if (!roomId) {
          if (typeof ack === 'function') ack({ ok: false, error: 'roomId is required.' });
          return;
        }

        const room = await StudyRoom.findById(roomId);
        if (!room) {
          socket.emit('room:error', { roomId, message: 'Study room not found.' });
          if (typeof ack === 'function') ack({ ok: false, error: 'Study room not found.' });
          return;
        }

        // Enforce membership for private rooms
        if (room.isPrivate) {
          const isHost = room.hostId && room.hostId.toString() === userId;
          const isMember = room.memberIds.some((id) => id.toString() === userId);
          if (!isHost && !isMember) {
            const errorMsg = 'You must join this private room with an invite code first.';
            socket.emit('room:error', { roomId, message: errorMsg });
            if (typeof ack === 'function') ack({ ok: false, error: errorMsg });
            return;
          }
        }

        // Leave previous room if switching
        if (socket.currentRoomId && socket.currentRoomId !== roomId) {
          leaveCurrentRoom(io, socket);
        }

        socket.join(`room:${roomId}`);
        socket.currentRoomId = roomId;
        socket.currentRoomName = room.name;

        if (!roomParticipants.has(roomId)) {
          roomParticipants.set(roomId, new Map());
        }

        const prevActivity = userLiveActivity.get(userId) || {};
        const init = payload.activity || {};
        const nowIso = new Date().toISOString();

        const participant = {
          userId,
          id: userId,
          name: socket.user.name,
          username: socket.user.username,
          status: sanitizeStatus(init.status || prevActivity.status || 'idle'),
          mode: sanitizeMode(init.mode || prevActivity.mode || 'pomodoro'),
          subjectName: String(init.subjectName ?? prevActivity.subjectName ?? '').slice(0, 60),
          elapsedSeconds: Math.max(0, Number(init.elapsedSeconds ?? prevActivity.elapsedSeconds ?? 0) || 0),
          remainingSeconds: Math.max(
            0,
            Number(init.remainingSeconds ?? prevActivity.remainingSeconds ?? 0) || 0
          ),
          todayTotalSeconds: Math.max(
            0,
            Number(init.todayTotalSeconds ?? prevActivity.todayTotalSeconds ?? 0) || 0
          ),
          joinedAt: nowIso,
          updatedAt: nowIso,
        };

        roomParticipants.get(roomId).set(userId, participant);
        userLiveActivity.set(userId, {
          userId,
          status: participant.status,
          mode: participant.mode,
          subjectName: participant.subjectName,
          roomId,
          roomName: room.name,
          elapsedSeconds: participant.elapsedSeconds,
          remainingSeconds: participant.remainingSeconds,
          todayTotalSeconds: participant.todayTotalSeconds,
          updatedAt: nowIso,
        });

        const participants = getRoomParticipants(roomId);
        const messages = getRoomMessages(roomId);

        socket.emit('room:state', {
          roomId,
          room: {
            id: room._id.toString(),
            name: room.name,
            timerMode: room.timerMode,
            syncedTimerState: room.syncedTimerState,
            hostId: room.hostId ? room.hostId.toString() : null,
            isPrivate: room.isPrivate,
          },
          participants,
          messages,
        });

        io.to(`room:${roomId}`).emit('room:presence', {
          roomId,
          participants,
        });

        if (typeof ack === 'function') ack({ ok: true, roomId, participants, messages });
      } catch (err) {
        socket.emit('room:error', { message: err.message });
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    // ── room:leave ──────────────────────────────────────────────────────────
    socket.on('room:leave', (payload = {}, ack) => {
      leaveCurrentRoom(io, socket, payload.roomId || null);
      if (typeof ack === 'function') ack({ ok: true });
    });

    // ── timer:progress ──────────────────────────────────────────────────────
    socket.on('timer:progress', (payload = {}) => {
      const targetRoomId = payload.roomId ? String(payload.roomId) : socket.currentRoomId;
      const nowIso = new Date().toISOString();
      const prev = userLiveActivity.get(userId) || {};

      const status = sanitizeStatus(payload.status || prev.status || 'studying');
      const mode = sanitizeMode(payload.mode || prev.mode || 'pomodoro');
      const subjectName =
        payload.subjectName !== undefined
          ? String(payload.subjectName || '').slice(0, 60)
          : prev.subjectName || '';
      const elapsedSeconds = Math.max(0, Number(payload.elapsedSeconds ?? prev.elapsedSeconds ?? 0) || 0);
      const remainingSeconds = Math.max(
        0,
        Number(payload.remainingSeconds ?? prev.remainingSeconds ?? 0) || 0
      );
      const todayTotalSeconds = Math.max(
        0,
        Number(payload.todayTotalSeconds ?? prev.todayTotalSeconds ?? 0) || 0
      );

      userLiveActivity.set(userId, {
        userId,
        status,
        mode,
        subjectName,
        roomId: targetRoomId || prev.roomId || null,
        roomName: socket.currentRoomName || prev.roomName || null,
        elapsedSeconds,
        remainingSeconds,
        todayTotalSeconds,
        updatedAt: nowIso,
      });

      if (targetRoomId && roomParticipants.has(targetRoomId)) {
        const pMap = roomParticipants.get(targetRoomId);
        const existing = pMap.get(userId) || {
          userId,
          id: userId,
          name: socket.user.name,
          username: socket.user.username,
          joinedAt: nowIso,
        };

        pMap.set(userId, {
          ...existing,
          status,
          mode,
          subjectName,
          elapsedSeconds,
          remainingSeconds,
          todayTotalSeconds,
          updatedAt: nowIso,
        });

        io.to(`room:${targetRoomId}`).emit('room:presence', {
          roomId: targetRoomId,
          participants: getRoomParticipants(targetRoomId),
        });
      }
    });

    // ── room:timer:sync (Host only) ─────────────────────────────────────────
    socket.on('room:timer:sync', async (payload = {}, ack) => {
      try {
        const roomId = payload.roomId ? String(payload.roomId) : socket.currentRoomId;
        if (!roomId) {
          if (typeof ack === 'function') ack({ ok: false, error: 'roomId is required.' });
          return;
        }

        const room = await StudyRoom.findById(roomId);
        if (!room) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Room not found.' });
          return;
        }

        if (!room.hostId || room.hostId.toString() !== userId) {
          const errorMsg = 'Only the room host can control the synced timer.';
          socket.emit('room:error', { roomId, message: errorMsg });
          if (typeof ack === 'function') ack({ ok: false, error: errorMsg });
          return;
        }

        const allowedPhases = ['pomodoro', 'shortBreak', 'longBreak'];
        const current = room.syncedTimerState || {};
        const phase = allowedPhases.includes(payload.phase)
          ? payload.phase
          : current.phase || 'pomodoro';

        const durationSeconds =
          payload.durationSeconds !== undefined
            ? Math.max(60, Number(payload.durationSeconds) || 1500)
            : current.durationSeconds || 1500;

        let running = current.running || false;
        let pausedRemainingSeconds =
          payload.pausedRemainingSeconds !== undefined
            ? Math.max(0, Number(payload.pausedRemainingSeconds) || 0)
            : current.pausedRemainingSeconds ?? durationSeconds;
        let startedAt = current.startedAt || null;

        if (payload.action === 'start' || payload.running === true) {
          running = true;
          startedAt = new Date();
          if (payload.pausedRemainingSeconds === undefined && !current.running) {
            pausedRemainingSeconds = current.pausedRemainingSeconds ?? durationSeconds;
          }
        } else if (payload.action === 'pause' || payload.running === false) {
          if (current.running && current.startedAt && payload.pausedRemainingSeconds === undefined) {
            const elapsed = Math.floor((Date.now() - new Date(current.startedAt).getTime()) / 1000);
            pausedRemainingSeconds = Math.max(
              0,
              (current.pausedRemainingSeconds ?? durationSeconds) - elapsed
            );
          }
          running = false;
          startedAt = null;
        } else if (payload.action === 'reset') {
          running = false;
          startedAt = null;
          pausedRemainingSeconds = durationSeconds;
        }

        room.syncedTimerState = {
          phase,
          durationSeconds,
          running,
          startedAt,
          pausedRemainingSeconds,
        };

        if (payload.timerMode && ['individual', 'synced_pomodoro'].includes(payload.timerMode)) {
          room.timerMode = payload.timerMode;
        }

        await room.save();

        const syncedPayload = {
          roomId,
          timerMode: room.timerMode,
          syncedTimerState: room.syncedTimerState,
        };

        io.to(`room:${roomId}`).emit('room:timer:synced', syncedPayload);
        if (typeof ack === 'function') ack({ ok: true, ...syncedPayload });
      } catch (err) {
        socket.emit('room:error', { message: err.message });
        if (typeof ack === 'function') ack({ ok: false, error: err.message });
      }
    });

    // ── room:chat ───────────────────────────────────────────────────────────
    socket.on('room:chat', (payload = {}, ack) => {
      const roomId = payload.roomId ? String(payload.roomId) : socket.currentRoomId;
      const text = String(payload.text || '').trim().slice(0, 500);
      if (!roomId || !text || socket.currentRoomId !== roomId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Join the room and enter a message.' });
        return;
      }

      const msg = pushRoomMessage(roomId, {
        id: crypto.randomUUID(),
        type: 'chat',
        roomId,
        userId,
        name: socket.user.name,
        username: socket.user.username,
        text,
        createdAt: new Date().toISOString(),
      });

      io.to(`room:${roomId}`).emit('room:chat:message', msg);
      if (typeof ack === 'function') ack({ ok: true, message: msg });
    });

    // ── room:reaction ───────────────────────────────────────────────────────
    socket.on('room:reaction', (payload = {}, ack) => {
      const roomId = payload.roomId ? String(payload.roomId) : socket.currentRoomId;
      if (!roomId || socket.currentRoomId !== roomId) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Join the room first.' });
        return;
      }

      const text = String(payload.text || payload.label || 'Keep going!').trim().slice(0, 120);
      const emoji = String(payload.emoji || '').trim().slice(0, 12);

      const msg = pushRoomMessage(roomId, {
        id: crypto.randomUUID(),
        type: 'reaction',
        roomId,
        userId,
        name: socket.user.name,
        username: socket.user.username,
        text,
        emoji,
        createdAt: new Date().toISOString(),
      });

      io.to(`room:${roomId}`).emit('room:chat:message', msg);
      if (typeof ack === 'function') ack({ ok: true, message: msg });
    });

    // ── disconnect ──────────────────────────────────────────────────────────
    socket.on('disconnect', () => {
      if (socket.currentRoomId) {
        leaveCurrentRoom(io, socket);
      }

      const sockets = userSockets.get(userId);
      if (sockets) {
        sockets.delete(socket.id);
        if (sockets.size === 0) {
          userSockets.delete(userId);
          userLiveActivity.delete(userId);
        }
      }
    });
  });

  return io;
};
