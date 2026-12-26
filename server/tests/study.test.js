import request from 'supertest';
import createApp from '../src/app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from './testDb.js';

const app = createApp();

let token;
let defaultSubjects;

beforeAll(async () => {
  await connectTestDb();
});

beforeEach(async () => {
  await clearTestDb();
  const reg = await request(app).post('/api/v1/auth/register').send({
    name: 'Study Tester',
    email: 'study@example.com',
    username: 'study_tester',
    password: 'password123',
  });
  token = reg.body.data.token;
  defaultSubjects = reg.body.data.subjects;
});

afterAll(async () => {
  await clearTestDb();
  await disconnectTestDb();
});

describe('Subjects, Tasks, Sessions, Summary & Guest Sync', () => {
  it('supports full Subjects CRUD', async () => {
    const listRes = await request(app)
      .get('/api/v1/subjects')
      .set('Authorization', `Bearer ${token}`);
    expect(listRes.statusCode).toBe(200);
    expect(listRes.body.data.subjects).toHaveLength(4);

    const createRes = await request(app)
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Organic Chemistry', color: '#059669' });
    expect(createRes.statusCode).toBe(201);
    const subId = createRes.body.data.subject.id;

    // Duplicate name rejected
    const dupRes = await request(app)
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'organic chemistry', color: '#059669' });
    expect(dupRes.statusCode).toBe(409);

    const patchRes = await request(app)
      .patch(`/api/v1/subjects/${subId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Biochemistry', color: '#10b981' });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.body.data.subject.name).toBe('Biochemistry');

    const delRes = await request(app)
      .delete(`/api/v1/subjects/${subId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(delRes.statusCode).toBe(200);
    expect(delRes.body.data.deletedId).toBe(subId);
  });

  it('validates session >= 60s, increments linked task completedPomodoros, and deduplicates by clientSessionId', async () => {
    const mathSub = defaultSubjects.find((s) => s.name === 'Mathematics');

    // Reject < 60s session
    const shortRes = await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ subjectId: mathSub.id, mode: 'stopwatch', durationSeconds: 45 });
    expect(shortRes.statusCode).toBe(400);

    // Create linked task
    const taskRes = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Linear Algebra Problem Set 4',
        subjectId: mathSub.id,
        priority: 'high',
        pomodoros: 3,
      });
    expect(taskRes.statusCode).toBe(201);
    const taskId = taskRes.body.data.task.id;

    // Log pomodoro linked to task with clientSessionId
    const sess1 = await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        subjectId: mathSub.id,
        mode: 'pomodoro',
        durationSeconds: 1500,
        taskId,
        clientSessionId: 'client-sess-001',
      });
    expect(sess1.statusCode).toBe(201);
    expect(sess1.body.data.task.completedPomodoros).toBe(1);

    // Re-send same clientSessionId -> idempotent 200, no double increment
    const sess1Dup = await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        subjectId: mathSub.id,
        mode: 'pomodoro',
        durationSeconds: 1500,
        taskId,
        clientSessionId: 'client-sess-001',
      });
    expect(sess1Dup.statusCode).toBe(200);
    expect(sess1Dup.body.data.deduplicated).toBe(true);

    // Verify multiple sessions WITHOUT clientSessionId work smoothly (partial index check)
    const noClient1 = await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ subjectId: mathSub.id, mode: 'timer', durationSeconds: 600 });
    const noClient2 = await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({ subjectId: mathSub.id, mode: 'stopwatch', durationSeconds: 900 });
    expect(noClient1.statusCode).toBe(201);
    expect(noClient2.statusCode).toBe(201);

    const tasksRes = await request(app)
      .get('/api/v1/tasks')
      .set('Authorization', `Bearer ${token}`);
    expect(tasksRes.body.data.tasks[0].completedPomodoros).toBe(1);
  });

  it('computes accurate streak, totals, subjectBreakdown, and weeklySeries via GET /api/v1/sessions/summary', async () => {
    const mathSub = defaultSubjects.find((s) => s.name === 'Mathematics');
    const csSub = defaultSubjects.find((s) => s.name === 'Computer Science');

    const now = new Date();
    const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const twoDaysAgo = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000);

    await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        subjectId: mathSub.id,
        mode: 'pomodoro',
        durationSeconds: 1800,
        startedAt: now.toISOString(),
        endedAt: now.toISOString(),
      });

    await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        subjectId: csSub.id,
        mode: 'stopwatch',
        durationSeconds: 3600,
        startedAt: yesterday.toISOString(),
        endedAt: yesterday.toISOString(),
      });

    await request(app)
      .post('/api/v1/sessions')
      .set('Authorization', `Bearer ${token}`)
      .send({
        subjectId: mathSub.id,
        mode: 'timer',
        durationSeconds: 1800,
        startedAt: twoDaysAgo.toISOString(),
        endedAt: twoDaysAgo.toISOString(),
      });

    const summaryRes = await request(app)
      .get('/api/v1/sessions/summary')
      .set('Authorization', `Bearer ${token}`);

    expect(summaryRes.statusCode).toBe(200);
    const data = summaryRes.body.data;
    expect(data.currentStreak).toBe(3);
    expect(data.bestStreak).toBe(3);
    expect(data.todaySeconds).toBe(1800);
    expect(data.weekSeconds).toBe(7200);
    expect(data.allTimeSeconds).toBe(7200);
    expect(data.completedSessions).toBe(3);
    expect(data.weeklySeries).toHaveLength(7);
    expect(data.subjectBreakdown).toHaveLength(2);
    expect(data.subjectBreakdown[0].seconds).toBe(3600);
  });

  it('performs idempotent bulk import on POST /api/v1/sync without duplicating data', async () => {
    const guestPayload = {
      subjects: [
        { id: 'local-math', name: 'Mathematics', color: '#2563eb' }, // matches existing seeded subject
        { id: 'local-hist', name: 'History', color: '#d97706' }, // new subject
      ],
      tasks: [
        {
          id: 'local-task-1',
          title: 'Read Chapter 5',
          subjectId: 'local-hist',
          priority: 'medium',
          pomodoros: 2,
          completedPomodoros: 1,
          done: false,
        },
      ],
      sessions: [
        {
          id: 'local-sess-1',
          subjectId: 'local-hist',
          subjectName: 'History',
          mode: 'countdown', // normalized to timer
          durationSeconds: 1200,
          taskId: 'local-task-1',
        },
        {
          id: 'local-sess-too-short',
          subjectId: 'local-math',
          mode: 'stopwatch',
          durationSeconds: 30, // should be skipped (< 60s)
        },
      ],
      settings: {
        pomodoroMinutes: 40,
        dailyGoalHours: 5,
      },
    };

    const firstSync = await request(app)
      .post('/api/v1/sync')
      .set('Authorization', `Bearer ${token}`)
      .send(guestPayload);

    expect(firstSync.statusCode).toBe(200);
    expect(firstSync.body.data.imported).toEqual({
      subjects: 1,
      sessions: 1,
      tasks: 1,
    });
    expect(firstSync.body.data.subjects).toHaveLength(5);
    expect(firstSync.body.data.sessions).toHaveLength(1);
    expect(firstSync.body.data.sessions[0].mode).toBe('timer');
    expect(firstSync.body.data.tasks).toHaveLength(1);
    expect(firstSync.body.data.user.timerSettings.pomodoroMinutes).toBe(40);
    expect(firstSync.body.data.user.dailyGoalHours).toBe(5);

    // Second identical sync must be 100% idempotent
    const secondSync = await request(app)
      .post('/api/v1/sync')
      .set('Authorization', `Bearer ${token}`)
      .send(guestPayload);

    expect(secondSync.statusCode).toBe(200);
    expect(secondSync.body.data.imported).toEqual({
      subjects: 0,
      sessions: 0,
      tasks: 0,
    });
    expect(secondSync.body.data.subjects).toHaveLength(5);
    expect(secondSync.body.data.sessions).toHaveLength(1);
    expect(secondSync.body.data.tasks).toHaveLength(1);
  });
});
