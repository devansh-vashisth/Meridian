import request from 'supertest';
import createApp from '../src/app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from './testDb.js';

const app = createApp();

beforeAll(async () => {
  await connectTestDb();
});

beforeEach(async () => {
  await clearTestDb();
});

afterAll(async () => {
  await clearTestDb();
  await disconnectTestDb();
});

describe('Auth API (/api/v1/auth)', () => {
  it('registers a user, auto-suggests username, generates friendCode, seeds 4 subjects, and hides passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Ada Lovelace',
      email: 'ADA@Example.com',
      password: 'password123',
      fieldOfStudy: 'Computer Science',
      institution: 'Oxford',
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.success).toBe(true);
    expect(typeof res.body.data.token).toBe('string');

    const { user, subjects } = res.body.data;
    expect(user.email).toBe('ada@example.com');
    expect(user.username).toMatch(/^[a-z0-9_]{3,24}$/);
    expect(user.friendCode).toMatch(/^FC-[A-Z0-9]{6}$/);
    expect(user.passwordHash).toBeUndefined();
    expect(user.privacy.visibility).toBe('friends_only');
    expect(user.timerSettings.pomodoroMinutes).toBe(25);

    expect(subjects).toHaveLength(4);
    expect(subjects.map((s) => s.name)).toEqual(
      expect.arrayContaining(['Mathematics', 'Computer Science', 'Physics', 'General'])
    );
  });

  it('validates explicit username and rejects duplicates (email & username)', async () => {
    const invalid = await request(app).post('/api/v1/auth/register').send({
      name: 'Invalid User',
      email: 'bad@example.com',
      username: 'bad-user!',
      password: 'password123',
    });
    expect(invalid.statusCode).toBe(400);
    expect(invalid.body.success).toBe(false);

    const first = await request(app).post('/api/v1/auth/register').send({
      name: 'Grace Hopper',
      email: 'grace@example.com',
      username: 'grace_hopper',
      password: 'password123',
    });
    expect(first.statusCode).toBe(201);
    expect(first.body.data.user.username).toBe('grace_hopper');

    const dupEmail = await request(app).post('/api/v1/auth/register').send({
      name: 'Grace Clone',
      email: 'GRACE@example.com',
      username: 'grace_clone',
      password: 'password123',
    });
    expect(dupEmail.statusCode).toBe(409);

    const dupUsername = await request(app).post('/api/v1/auth/register').send({
      name: 'Other Grace',
      email: 'other@example.com',
      username: 'grace_hopper',
      password: 'password123',
    });
    expect(dupUsername.statusCode).toBe(409);
  });

  it('logs in via email or username identifier and rejects wrong credentials', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Alan Turing',
      email: 'alan@example.com',
      username: 'alan_t',
      password: 'enigmaPassword',
    });

    const byEmail = await request(app).post('/api/v1/auth/login').send({
      email: 'alan@example.com',
      password: 'enigmaPassword',
    });
    expect(byEmail.statusCode).toBe(200);
    expect(byEmail.body.data.token).toBeTruthy();

    const byUsername = await request(app).post('/api/v1/auth/login').send({
      identifier: 'alan_t',
      password: 'enigmaPassword',
    });
    expect(byUsername.statusCode).toBe(200);
    expect(byUsername.body.data.user.username).toBe('alan_t');

    const wrongPass = await request(app).post('/api/v1/auth/login').send({
      identifier: 'alan_t',
      password: 'wrongPassword',
    });
    expect(wrongPass.statusCode).toBe(401);
    expect(wrongPass.body.success).toBe(false);
  });

  it('enforces Bearer auth on /me and updates profile, timerSettings, and privacy via PATCH /me', async () => {
    const unauth = await request(app).get('/api/v1/auth/me');
    expect(unauth.statusCode).toBe(401);

    const badToken = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(badToken.statusCode).toBe(401);

    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Marie Curie',
      email: 'marie@example.com',
      username: 'marie_c',
      password: 'password123',
    });
    const token = reg.body.data.token;

    const patchRes = await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({
        dailyGoalHours: 6,
        institution: 'Sorbonne',
        privacy: {
          visibility: 'public',
          showPlannerSummary: true,
          showStreak: false,
        },
        timerSettings: {
          pomodoroMinutes: 50,
          shortBreakMinutes: 10,
          soundChoice: 'digital',
          use24Hour: true,
        },
      });

    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.body.data.user.dailyGoalHours).toBe(6);
    expect(patchRes.body.data.user.institution).toBe('Sorbonne');
    expect(patchRes.body.data.user.privacy.visibility).toBe('public');
    expect(patchRes.body.data.user.privacy.showPlannerSummary).toBe(true);
    expect(patchRes.body.data.user.privacy.showStreak).toBe(false);
    expect(patchRes.body.data.user.timerSettings.pomodoroMinutes).toBe(50);
    expect(patchRes.body.data.user.timerSettings.soundChoice).toBe('digital');
    expect(patchRes.body.data.user.timerSettings.use24Hour).toBe(true);

    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meRes.statusCode).toBe(200);
    expect(meRes.body.data.user.timerSettings.pomodoroMinutes).toBe(50);
    expect(meRes.body.data.user.passwordHash).toBeUndefined();
  });
});
