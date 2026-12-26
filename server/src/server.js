import 'dotenv/config'; // Load .env before anything else
import http from 'http';
import mongoose from 'mongoose';
import createApp, { allowedOrigins } from './app.js';
import connectDB from './config/db.js';
import { seedDefaultRooms } from './services/roomSeed.service.js';
import { attachSocketServer } from './socket/index.js';

const PORT = parseInt(process.env.PORT || '5000', 10);

const startServer = async () => {
  // ── Database ──────────────────────────────────────────────────────────────
  if (process.env.MONGODB_URI) {
    await connectDB();
    try {
      await seedDefaultRooms();
    } catch (err) {
      console.error('[Server] ⚠ Failed to seed default public study rooms:', err.message);
    }
  } else {
    console.warn(
      '[Server] ⚠  MONGODB_URI is not set — starting without a database connection.\n' +
        '          Copy server/.env.example → server/.env and set MONGODB_URI to enable persistence.'
    );
  }

  // ── HTTP + Socket.IO server ───────────────────────────────────────────────
  const app = createApp();
  const httpServer = http.createServer(app);
  const io = attachSocketServer(httpServer, { allowedOrigins });

  httpServer.listen(PORT, () => {
    console.log(
      `[Server] ✔  FocusClock API + Socket.IO listening on http://localhost:${PORT}\n` +
        `[Server]    Health → http://localhost:${PORT}/api/v1/health\n` +
        `[Server]    Environment: ${process.env.NODE_ENV || 'development'}`
    );
  });

  // ── Graceful shutdown ─────────────────────────────────────────────────────
  const shutdown = (signal) => {
    console.log(`\n[Server] ${signal} received — shutting down gracefully…`);
    io.close(() => {
      httpServer.close(async () => {
        if (mongoose.connection.readyState === 1) {
          await mongoose.disconnect();
        }
        console.log('[Server] HTTP & Socket.IO servers closed.');
        process.exit(0);
      });
    });
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  // Handle unhandled promise rejections (e.g. DB drop mid-run)
  process.on('unhandledRejection', (reason) => {
    console.error('[Server] ✖  Unhandled Rejection:', reason);
    httpServer.close(() => process.exit(1));
  });
};

startServer();
