import express from 'express';
import cors from 'cors';

import healthRouter from './routes/health.routes.js';
import authRouter from './routes/auth.routes.js';
import subjectsRouter from './routes/subjects.routes.js';
import sessionsRouter from './routes/sessions.routes.js';
import tasksRouter from './routes/tasks.routes.js';
import syncRouter from './routes/sync.routes.js';
import friendsRouter from './routes/friends.routes.js';
import usersRouter from './routes/users.routes.js';
import roomsRouter from './routes/rooms.routes.js';
import notFound from './middleware/notFound.js';
import errorHandler from './middleware/errorHandler.js';

// ─── CORS configuration ───────────────────────────────────────────────────────
// CLIENT_ORIGIN can be a comma-separated list of allowed origins.
// e.g. "http://localhost:5173,https://focusclock.app"
export const allowedOrigins = (process.env.CLIENT_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

export const corsOptions = {
  origin: (origin, callback) => {
    // Allow requests with no origin (curl, Postman, server-to-server)
    if (!origin || allowedOrigins.includes(origin)) {
      callback(null, true);
    } else {
      callback(new Error(`CORS policy: origin "${origin}" is not allowed.`));
    }
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  credentials: true,
  optionsSuccessStatus: 204,
};

// ─── App factory ──────────────────────────────────────────────────────────────
const createApp = () => {
  const app = express();

  // Global middleware
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '2mb' })); // Parse JSON bodies (throws SyntaxError on bad JSON)
  app.use(express.urlencoded({ extended: true }));

  // ── API routes ────────────────────────────────────────────────────────────
  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/subjects', subjectsRouter);
  app.use('/api/v1/sessions', sessionsRouter);
  app.use('/api/v1/tasks', tasksRouter);
  app.use('/api/v1/sync', syncRouter);
  app.use('/api/v1/friends', friendsRouter);
  app.use('/api/v1/users', usersRouter);
  app.use('/api/v1/rooms', roomsRouter);

  // ── 404 handler — must be after all routes ───────────────────────────────
  app.use('/api', notFound);

  // ── Centralized error handler — must be last ─────────────────────────────
  app.use(errorHandler);

  return app;
};

export default createApp;
