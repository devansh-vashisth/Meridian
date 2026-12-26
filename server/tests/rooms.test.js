import http from 'http';
import request from 'supertest';
import { io as createSocketClient } from 'socket.io-client';
import createApp from '../src/app.js';
import { seedDefaultRooms } from '../src/services/roomSeed.service.js';
import { attachSocketServer } from '../src/socket/index.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from './testDb.js';

const app = createApp();

let hostUser;
let friendUser;

const registerUser = async ({ name, email, username }) => {
  const res = await request(app).post('/api/v1/auth/register').send({
    name,
    email,
    username,
    password: 'password123',
  });
  return { token: res.body.data.token, user: res.body.data.user };
};

const connectSocket = (url, token) =>
  new Promise((resolve, reject) => {
    const client = createSocketClient(url, {
      auth: token ? { token } : {},
      transports: ['websocket'],
      reconnection: false,
    });
    client.once('connect', () => resolve(client));
    client.once('connect_error', (err) => {
      client.close();
      reject(err);
    });
  });

const waitForEvent = (socket, event, timeoutMs = 3000) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${event}`)), timeoutMs);
    socket.once(event, (data) => {
      clearTimeout(timer);
      resolve(data);
    });
  });

beforeAll(async () => {
  await connectTestDb();
});

beforeEach(async () => {
  await clearTestDb();
  hostUser = await registerUser({ name: 'Host Maya', email: 'maya@example.com', username: 'maya_h' });
  friendUser = await registerUser({
    name: 'Member Liam',
    email: 'liam@example.com',
    username: 'liam_m',
  });
});

afterAll(async () => {
  await clearTestDb();
  await disconnectTestDb();
});

describe('Study Rooms API (/api/v1/rooms) & Socket.IO Gateway', () => {
  it('idempotently seeds 4 default Public Community Rooms and blocks deleting them', async () => {
    await seedDefaultRooms();
    await seedDefaultRooms(); // second call must remain idempotent

    const res = await request(app)
      .get('/api/v1/rooms')
      .set('Authorization', `Bearer ${hostUser.token}`);

    expect(res.statusCode).toBe(200);
    expect(res.body.data.publicRooms).toHaveLength(4);
    expect(res.body.data.privateRooms).toHaveLength(0);
    expect(res.body.data.publicRooms[0].activeCount).toBe(0);

    const seededRoomId = res.body.data.publicRooms[0].id;
    const delSeeded = await request(app)
      .delete(`/api/v1/rooms/${seededRoomId}`)
      .set('Authorization', `Bearer ${hostUser.token}`);
    expect(delSeeded.statusCode).toBe(403);
  });

  it('creates private room, blocks non-members (403), allows invite-code join, supports host updates, leave & delete', async () => {
    const createRes = await request(app)
      .post('/api/v1/rooms')
      .set('Authorization', `Bearer ${hostUser.token}`)
      .send({
        name: 'Finals Prep Squad',
        description: 'Quiet 50/10 blocks before exams',
        category: 'Exam',
      });

    expect(createRes.statusCode).toBe(201);
    const room = createRes.body.data.room;
    expect(room.isPrivate).toBe(true);
    expect(room.inviteCode).toMatch(/^[A-Z0-9]{8}$/);
    expect(room.isHost).toBe(true);
    expect(room.isMember).toBe(true);

    // Non-member blocked from viewing private room details
    const blockedRes = await request(app)
      .get(`/api/v1/rooms/${room.id}`)
      .set('Authorization', `Bearer ${friendUser.token}`);
    expect(blockedRes.statusCode).toBe(403);

    // Invalid invite code returns 404
    const badJoin = await request(app)
      .post('/api/v1/rooms/join')
      .set('Authorization', `Bearer ${friendUser.token}`)
      .send({ inviteCode: 'NOPE0000' });
    expect(badJoin.statusCode).toBe(404);

    // Friend joins using invite code
    const joinRes = await request(app)
      .post('/api/v1/rooms/join')
      .set('Authorization', `Bearer ${friendUser.token}`)
      .send({ inviteCode: room.inviteCode.toLowerCase() });
    expect(joinRes.statusCode).toBe(200);
    expect(joinRes.body.data.room.id).toBe(room.id);

    // Now friend can view room details
    const detailRes = await request(app)
      .get(`/api/v1/rooms/${room.id}`)
      .set('Authorization', `Bearer ${friendUser.token}`);
    expect(detailRes.statusCode).toBe(200);
    expect(detailRes.body.data.participants).toEqual([]);
    expect(detailRes.body.data.messages).toEqual([]);

    // Non-host cannot update or delete room
    const nonHostPatch = await request(app)
      .patch(`/api/v1/rooms/${room.id}`)
      .set('Authorization', `Bearer ${friendUser.token}`)
      .send({ timerMode: 'synced_pomodoro' });
    expect(nonHostPatch.statusCode).toBe(403);

    const nonHostDelete = await request(app)
      .delete(`/api/v1/rooms/${room.id}`)
      .set('Authorization', `Bearer ${friendUser.token}`);
    expect(nonHostDelete.statusCode).toBe(403);

    // Host switches room timerMode to synced_pomodoro
    const hostPatch = await request(app)
      .patch(`/api/v1/rooms/${room.id}`)
      .set('Authorization', `Bearer ${hostUser.token}`)
      .send({ timerMode: 'synced_pomodoro' });
    expect(hostPatch.statusCode).toBe(200);
    expect(hostPatch.body.data.room.timerMode).toBe('synced_pomodoro');

    // Friend leaves -> loses access to private room
    const leaveRes = await request(app)
      .post(`/api/v1/rooms/${room.id}/leave`)
      .set('Authorization', `Bearer ${friendUser.token}`);
    expect(leaveRes.statusCode).toBe(200);

    const afterLeave = await request(app)
      .get(`/api/v1/rooms/${room.id}`)
      .set('Authorization', `Bearer ${friendUser.token}`);
    expect(afterLeave.statusCode).toBe(403);

    // Host deletes room
    const delRes = await request(app)
      .delete(`/api/v1/rooms/${room.id}`)
      .set('Authorization', `Bearer ${hostUser.token}`);
    expect(delRes.statusCode).toBe(200);
    expect(delRes.body.data.deletedId).toBe(room.id);
  });

  it('enforces JWT auth, private room join, live presence, host synced timer, chat cap, reactions, cheers, and disconnect cleanup via Socket.IO', async () => {
    const server = http.createServer(app);
    const io = attachSocketServer(server, { allowedOrigins: ['http://localhost:5173'] });

    await new Promise((resolve) => server.listen(0, resolve));
    const { port } = server.address();
    const url = `http://127.0.0.1:${port}`;

    let hostSocket;
    let friendSocket;

    try {
      // 1. Unauthenticated socket is rejected
      await expect(connectSocket(url, null)).rejects.toThrow();

      // 2. Make host & friend accepted friends so friend:cheer works
      const fr = await request(app)
        .post('/api/v1/friends/request')
        .set('Authorization', `Bearer ${hostUser.token}`)
        .send({ identifier: friendUser.user.username });
      await request(app)
        .patch(`/api/v1/friends/${fr.body.data.friendship.friendshipId}`)
        .set('Authorization', `Bearer ${friendUser.token}`)
        .send({ action: 'accept' });

      // 3. Create a private room as host
      const createRes = await request(app)
        .post('/api/v1/rooms')
        .set('Authorization', `Bearer ${hostUser.token}`)
        .send({ name: 'Live Socket Room', category: 'STEM' });
      const room = createRes.body.data.room;

      hostSocket = await connectSocket(url, hostUser.token);
      friendSocket = await connectSocket(url, friendUser.token);

      // 4. Non-member friend cannot socket-join private room before invite join
      const deniedAck = await new Promise((resolve) =>
        friendSocket.emit('room:join', { roomId: room.id }, resolve)
      );
      expect(deniedAck.ok).toBe(false);

      // 5. Friend joins via invite code, then both join via socket
      await request(app)
        .post('/api/v1/rooms/join')
        .set('Authorization', `Bearer ${friendUser.token}`)
        .send({ inviteCode: room.inviteCode });

      const hostJoinAck = await new Promise((resolve) =>
        hostSocket.emit('room:join', { roomId: room.id }, resolve)
      );
      expect(hostJoinAck.ok).toBe(true);

      const presencePromise = waitForEvent(hostSocket, 'room:presence');
      const friendJoinAck = await new Promise((resolve) =>
        friendSocket.emit(
          'room:join',
          { roomId: room.id, activity: { status: 'studying', subjectName: 'Physics' } },
          resolve
        )
      );
      expect(friendJoinAck.ok).toBe(true);
      const presenceUpdate = await presencePromise;
      expect(presenceUpdate.participants).toHaveLength(2);

      // REST GET /api/v1/rooms reflects live activeCount === 2
      const roomsListRes = await request(app)
        .get('/api/v1/rooms')
        .set('Authorization', `Bearer ${hostUser.token}`);
      const liveRoom = roomsListRes.body.data.privateRooms.find((r) => r.id === room.id);
      expect(liveRoom.activeCount).toBe(2);

      // 6. timer:progress broadcasts updated activity & surfaces on GET /api/v1/friends
      const progressPromise = waitForEvent(hostSocket, 'room:presence');
      friendSocket.emit('timer:progress', {
        roomId: room.id,
        status: 'studying',
        mode: 'pomodoro',
        subjectName: 'Computer Science',
        elapsedSeconds: 300,
        remainingSeconds: 1200,
      });
      const progressPresence = await progressPromise;
      const friendDesk = progressPresence.participants.find(
        (p) => p.userId === friendUser.user.id
      );
      expect(friendDesk.subjectName).toBe('Computer Science');
      expect(friendDesk.elapsedSeconds).toBe(300);

      const friendsRes = await request(app)
        .get('/api/v1/friends')
        .set('Authorization', `Bearer ${hostUser.token}`);
      expect(friendsRes.body.data.friends[0].liveActivity.subjectName).toBe('Computer Science');

      // 7. room:timer:sync is host-only and persists syncedTimerState
      const nonHostSync = await new Promise((resolve) =>
        friendSocket.emit('room:timer:sync', { roomId: room.id, action: 'start' }, resolve)
      );
      expect(nonHostSync.ok).toBe(false);

      const syncedEventPromise = waitForEvent(friendSocket, 'room:timer:synced');
      const hostSync = await new Promise((resolve) =>
        hostSocket.emit(
          'room:timer:sync',
          { roomId: room.id, action: 'start', phase: 'pomodoro', durationSeconds: 1500, timerMode: 'synced_pomodoro' },
          resolve
        )
      );
      expect(hostSync.ok).toBe(true);
      const syncedEvent = await syncedEventPromise;
      expect(syncedEvent.syncedTimerState.running).toBe(true);

      // 8. room:chat (capped at 50) & room:reaction
      const reactionPromise = waitForEvent(hostSocket, 'room:chat:message');
      friendSocket.emit('room:reaction', { roomId: room.id, text: 'Great focus!' });
      const reactionMsg = await reactionPromise;
      expect(reactionMsg.type).toBe('reaction');
      expect(reactionMsg.text).toBe('Great focus!');

      for (let i = 0; i < 55; i += 1) {
        await new Promise((resolve) =>
          hostSocket.emit('room:chat', { roomId: room.id, text: `msg-${i}` }, resolve)
        );
      }
      const roomAfterChat = await request(app)
        .get(`/api/v1/rooms/${room.id}`)
        .set('Authorization', `Bearer ${hostUser.token}`);
      expect(roomAfterChat.body.data.messages).toHaveLength(50);
      expect(roomAfterChat.body.data.messages[49].text).toBe('msg-54');

      // 9. friend:cheer -> emits friend:cheered
      const cheerPromise = waitForEvent(friendSocket, 'friend:cheered');
      const cheerAck = await new Promise((resolve) =>
        hostSocket.emit(
          'friend:cheer',
          { toUserId: friendUser.user.id, message: 'Keep crushing it!' },
          resolve
        )
      );
      expect(cheerAck.ok).toBe(true);
      const cheered = await cheerPromise;
      expect(cheered.fromUser.username).toBe('maya_h');
      expect(cheered.message).toBe('Keep crushing it!');

      // 10. Disconnect cleans up presence
      const leavePresencePromise = waitForEvent(hostSocket, 'room:presence');
      friendSocket.disconnect();
      const afterDisconnect = await leavePresencePromise;
      expect(afterDisconnect.participants).toHaveLength(1);

      hostSocket.disconnect();
      await new Promise((resolve) => setTimeout(resolve, 100));

      const afterAllLeave = await request(app)
        .get(`/api/v1/rooms/${room.id}`)
        .set('Authorization', `Bearer ${hostUser.token}`);
      expect(afterAllLeave.body.data.participants).toHaveLength(0);
    } finally {
      if (hostSocket) hostSocket.close();
      if (friendSocket) friendSocket.close();
      await new Promise((resolve) => io.close(() => server.close(resolve)));
    }
  });
});
