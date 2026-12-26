import request from 'supertest';
import createApp from '../src/app.js';
import { connectTestDb, clearTestDb, disconnectTestDb } from './testDb.js';

const app = createApp();

let alice;
let bob;
let charlie;

const registerUser = async ({ name, email, username }) => {
  const res = await request(app).post('/api/v1/auth/register').send({
    name,
    email,
    username,
    password: 'password123',
  });
  return { token: res.body.data.token, user: res.body.data.user, subjects: res.body.data.subjects };
};

beforeAll(async () => {
  await connectTestDb();
});

beforeEach(async () => {
  await clearTestDb();
  alice = await registerUser({ name: 'Alice Chen', email: 'alice@example.com', username: 'alice_c' });
  bob = await registerUser({ name: 'Bob Singh', email: 'bob@example.com', username: 'bob_s' });
  charlie = await registerUser({
    name: 'Charlie Diaz',
    email: 'charlie@example.com',
    username: 'charlie_d',
  });

  // Give Alice study sessions & a planner task
  await request(app)
    .post('/api/v1/sessions')
    .set('Authorization', `Bearer ${alice.token}`)
    .send({
      subjectId: alice.subjects[0].id,
      mode: 'pomodoro',
      durationSeconds: 3600,
    });

  await request(app)
    .post('/api/v1/tasks')
    .set('Authorization', `Bearer ${alice.token}`)
    .send({
      title: 'Prepare algorithms notes',
      subjectId: alice.subjects[1].id,
      priority: 'high',
      pomodoros: 4,
    });

  // Give Bob a smaller session for leaderboard comparison
  await request(app)
    .post('/api/v1/sessions')
    .set('Authorization', `Bearer ${bob.token}`)
    .send({
      subjectId: bob.subjects[0].id,
      mode: 'pomodoro',
      durationSeconds: 1800,
    });
});

afterAll(async () => {
  await clearTestDb();
  await disconnectTestDb();
});

describe('Friends, Leaderboard & Server-Side Privacy Enforcement', () => {
  it('returns ONLY public profiles from /api/v1/friends/search and never leaks email', async () => {
    // Initially all users default to friends_only
    const emptySearch = await request(app)
      .get('/api/v1/friends/search?q=alice')
      .set('Authorization', `Bearer ${charlie.token}`);
    expect(emptySearch.statusCode).toBe(200);
    expect(emptySearch.body.data.users).toHaveLength(0);

    // Alice switches to public
    await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ privacy: { visibility: 'public' } });

    const pubSearch = await request(app)
      .get('/api/v1/friends/search?q=alice')
      .set('Authorization', `Bearer ${charlie.token}`);
    expect(pubSearch.statusCode).toBe(200);
    expect(pubSearch.body.data.users).toHaveLength(1);
    expect(pubSearch.body.data.users[0].username).toBe('alice_c');
    expect(pubSearch.body.data.users[0].email).toBeUndefined();
  });

  it('completes friend request flow and strictly enforces visibility & granular toggles on /users/:id/dashboard', async () => {
    // Alice sends friend request to Bob using Bob's friendCode
    const reqRes = await request(app)
      .post('/api/v1/friends/request')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ identifier: bob.user.friendCode });
    expect(reqRes.statusCode).toBe(201);
    const friendshipId = reqRes.body.data.friendship.friendshipId;

    // Alice cannot accept her own outgoing request
    const forbiddenAccept = await request(app)
      .patch(`/api/v1/friends/${friendshipId}`)
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ action: 'accept' });
    expect(forbiddenAccept.statusCode).toBe(403);

    // Bob accepts
    const acceptRes = await request(app)
      .patch(`/api/v1/friends/${friendshipId}`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ action: 'accept' });
    expect(acceptRes.statusCode).toBe(200);
    expect(acceptRes.body.data.friendship.status).toBe('accepted');

    // 1. Default friends_only: Stranger (Charlie) sees canView: false and empty stats {}
    const strangerView = await request(app)
      .get(`/api/v1/users/${alice.user.id}/dashboard`)
      .set('Authorization', `Bearer ${charlie.token}`);
    expect(strangerView.statusCode).toBe(200);
    expect(strangerView.body.data.relationship).toBe('none');
    expect(strangerView.body.data.canView).toBe(false);
    expect(strangerView.body.data.stats).toEqual({});
    expect('todaySeconds' in strangerView.body.data.stats).toBe(false);
    expect('currentStreak' in strangerView.body.data.stats).toBe(false);

    // 2. Friend (Bob) sees allowed toggles, while showPlannerSummary (default false) is strictly omitted
    const friendView1 = await request(app)
      .get(`/api/v1/users/${alice.user.id}/dashboard`)
      .set('Authorization', `Bearer ${bob.token}`);
    expect(friendView1.statusCode).toBe(200);
    expect(friendView1.body.data.relationship).toBe('friend');
    expect(friendView1.body.data.canView).toBe(true);
    expect(friendView1.body.data.stats.todaySeconds).toBe(3600);
    expect(friendView1.body.data.stats.currentStreak).toBe(1);
    expect(friendView1.body.data.stats.subjectBreakdown).toHaveLength(1);
    expect('plannerSummary' in friendView1.body.data.stats).toBe(false);

    // 3. Alice turns OFF showStreak & showSubjectBreakdown and turns ON showPlannerSummary
    await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({
        privacy: {
          showStreak: false,
          showSubjectBreakdown: false,
          showPlannerSummary: true,
        },
      });

    const friendView2 = await request(app)
      .get(`/api/v1/users/${alice.user.id}/dashboard`)
      .set('Authorization', `Bearer ${bob.token}`);
    expect(friendView2.statusCode).toBe(200);
    expect('currentStreak' in friendView2.body.data.stats).toBe(false);
    expect('subjectBreakdown' in friendView2.body.data.stats).toBe(false);
    expect(friendView2.body.data.stats.todaySeconds).toBe(3600);
    expect(friendView2.body.data.stats.plannerSummary.totalTasks).toBe(1);

    // 4. Alice switches to visibility: 'private' -> even accepted friend Bob gets empty stats!
    await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ privacy: { visibility: 'private' } });

    const privateFriendView = await request(app)
      .get(`/api/v1/users/${alice.user.id}/dashboard`)
      .set('Authorization', `Bearer ${bob.token}`);
    expect(privateFriendView.statusCode).toBe(200);
    expect(privateFriendView.body.data.canView).toBe(false);
    expect(privateFriendView.body.data.stats).toEqual({});

    // Self still sees full dashboard even when private
    const selfView = await request(app)
      .get(`/api/v1/users/${alice.user.id}/dashboard`)
      .set('Authorization', `Bearer ${alice.token}`);
    expect(selfView.body.data.relationship).toBe('self');
    expect(selfView.body.data.canView).toBe(true);
    expect(selfView.body.data.stats.todaySeconds).toBe(3600);
    expect(selfView.body.data.stats.plannerSummary.totalTasks).toBe(1);
  });

  it('filters leaderboard strictly by visibility !== private and showTotalTime === true', async () => {
    // Make Alice & Bob friends
    const reqRes = await request(app)
      .post('/api/v1/friends/request')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ identifier: 'bob_s' });
    await request(app)
      .patch(`/api/v1/friends/${reqRes.body.data.friendship.friendshipId}`)
      .set('Authorization', `Bearer ${bob.token}`)
      .send({ action: 'accept' });

    // Both visible -> Alice #1 (3600s), Bob #2 (1800s)
    const lb1 = await request(app)
      .get('/api/v1/friends/leaderboard')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(lb1.statusCode).toBe(200);
    expect(lb1.body.data.leaderboard).toHaveLength(2);
    expect(lb1.body.data.leaderboard[0].user.username).toBe('alice_c');
    expect(lb1.body.data.leaderboard[0].rank).toBe(1);
    expect(lb1.body.data.myRank).toBe(2);

    // Alice disables showTotalTime -> removed from Bob's leaderboard
    await request(app)
      .patch('/api/v1/auth/me')
      .set('Authorization', `Bearer ${alice.token}`)
      .send({ privacy: { showTotalTime: false } });

    const lb2 = await request(app)
      .get('/api/v1/friends/leaderboard')
      .set('Authorization', `Bearer ${bob.token}`);
    expect(lb2.body.data.leaderboard).toHaveLength(1);
    expect(lb2.body.data.leaderboard[0].user.username).toBe('bob_s');
    expect(lb2.body.data.myRank).toBe(1);

    // Remove friendship
    const delRes = await request(app)
      .delete(`/api/v1/friends/${reqRes.body.data.friendship.friendshipId}`)
      .set('Authorization', `Bearer ${alice.token}`);
    expect(delRes.statusCode).toBe(200);
  });
});
