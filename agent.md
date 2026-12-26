# FocusClock — Living Project Handbook (`agent.md`)

> **Purpose:** Single source of truth for LLM agents and human contributors working in `d:\FocusClock`. Read this file before modifying code, and keep Section 5 (Progress Tracker) synchronized as phases complete.
>
> **Last Updated:** Phase 5 Complete — All Phases (0–5) Implemented & Verified (`npm test` 17/17 pass, `npm run lint` 0 errors / 0 warnings, `npm run build` green, live two-user Chrome E2E pass with 0 console errors/warnings)

---

## 1. Project Overview & Vision

**FocusClock** is a two-mode study web application built around a calm, high-craft Swiss/horological focus workspace. It bridges distraction-free solo studying with real-time social accountability without forcing sign-up upfront.

### Two-Mode Architecture

| Dimension | Personal Mode (No Login Required) | Group Mode (Authenticated) |
| :--- | :--- | :--- |
| **Entry & Persistence** | Instant local-first use; persisted in `localStorage` (`focusclock_v1_*`) | 7-day JWT auth; cloud-synced to MongoDB via Express REST API |
| **Core Focus Tools** | Global persistent timer (Pomodoro, Custom Countdown, Subject Stopwatch), Fullscreen Digital Clock + World Clocks, Web Audio chimes & ambient soundscapes | All Personal Mode features synced across sessions, with automatic guest-to-account migration on login/register |
| **Analytics & Planning** | Real derived Streak, Total Study Time, Subject Breakdown, Time-of-Day distribution, Weekly/Monthly/All-Time charts, Subject-linked Planner tasks | Cloud-persisted history & tasks; powers privacy-filtered Friend Dashboards and Weekly Leaderboard |
| **Social & Real-Time** | Gated cleanly behind `GroupModeGate` with Sign In / Register CTA | Friends (username/friendCode + public search), Privacy-Controlled `/friends/:id` Dashboards, Weekly Leaderboard, Socket.IO Cheers, and Private/Public Study Rooms with live desks & optional Host Synced Pomodoro |

### System & Data-Flow Architecture

```mermaid
flowchart LR
  subgraph Client["React Client (Vite :5173)"]
    UI["Pages: Landing, Focus, Clock, Dashboard, Analytics, Planner, Friends, Rooms, Settings"]
    AuthCtx["AuthContext (JWT, User, Guest Sync)"]
    StudyCtx["StudyContext (Global Persistent Timer, Subjects, Sessions, Tasks, Settings, Toasts)"]
    Local["localStorage (focusclock_v1_* & focusclock_auth_token)"]
    SocketClient["SocketContext / useSocket (Single Socket.IO Client)"]
    UI --> AuthCtx
    UI --> StudyCtx
    StudyCtx <-->|"Personal Mode / Active Timer"| Local
    AuthCtx -->|"Authenticated (JWT)"| SocketClient
  end

  subgraph Server["Express + Socket.IO (:5000)"]
    REST["REST API /api/v1/*"]
    Privacy["Privacy Filter Service (privacy.service.js)"]
    Stats["Stats Service (stats.service.js)"]
    WS["Socket.IO Gateway (Presence, Live Timers, Cheers, Chat)"]
    DB[("MongoDB via Mongoose")]
    REST --> Privacy --> DB
    REST --> Stats --> DB
    WS --> DB
  end

  StudyCtx <-->|"Authenticated CRUD & /sync"| REST
  SocketClient <-->|"Real-Time Events (/socket.io)"| WS
```

### Guest-to-Group Transition Flow

1. Unauthenticated visitors start immediately in **Personal Mode** (`localStorage`).
2. Clicking **Friends** or **Study Rooms** displays `GroupModeGate` explaining Group Mode and linking to `/login` or `/register`.
3. On login or registration, `AuthContext` detects any unsynced guest data in `focusclock_v1_*`, runs an idempotent `POST /api/v1/sync`, shows a confirmation toast summarizing imported records, and hydrates state from MongoDB.
4. On logout, both `focusclock_auth_token` and local `focusclock_v1_*` caches are cleared so shared browsers start clean.

---

## 2. Finalized Design Decisions

All contributors must adhere to these locked product, technical, and visual decisions:

### Timer, Session Logging & Streaks
- **Global Persistent Timer (`StudyContext`):** Runs at application root and survives route navigation and full browser refresh via `startedAt` / `endAt` timestamps stored in `focusclock_v1_active_timer`.
- **Header Live Indicator (`ActiveTimerPill`):** Compact live indicator pill displayed in `DashboardLayout` header whenever the global timer is active/paused and the user is away from `/focus`.
- **Session Logging Threshold (`>= 1 min`):** Only sessions with `durationSeconds >= 60` are persisted (enforced on both client and backend). Supports **auto-log on completion** (Pomodoro focus / Countdown reaching `0`) and manual **"Finish & Log"** for Stopwatch or early completion. Completed Pomodoro sessions linked to a Planner task automatically increment `task.completedPomodoros`.
- **Streak Definition:** Calendar-day normalized in local timezone (client) / ISO calendar day (server). **Any calendar day with `>= 1` logged session (`>= 60s`) counts** toward `currentStreak` and `bestStreak`.

### Focus Hub vs. Clock Workspace
- **`/focus` (Unified Study Hub):** Supports three modes inside the global persistent timer — **Pomodoro** (configurable focus / short break / long break + auto-start options), **Custom Countdown**, and **Subject Stopwatch** (with laps) — plus inline subject creation, Planner task linking, Web Audio chime alerts, and ambient soundscapes.
- **`/clock` (Digital Clock & Utility Timers):** Fullscreen-capable **Digital Clock** with wired **12h/24h toggle** (`LiveClock` `use24Hour` prop), **World Clocks**, and utility Stopwatch / Timer tabs with optional **"Log to Subject"** (`>= 1 min`) integration into `StudyContext`.

### Authentication & Sync
- **JWT Transport:** 7-day Bearer JWT (`JWT_EXPIRES_IN=7d`) stored in `localStorage` under `focusclock_auth_token`, sent via `Authorization: Bearer <token>` for REST and `socket.handshake.auth.token` for Socket.IO.
- **Registration & Identity:** Editable lowercase `username` (`3–24` chars, `[a-z0-9_]`, auto-suggested from full name until edited) + auto-generated unique uppercase `friendCode` (`FC-XXXXXX`) + 4 default subjects seeded (`Mathematics`, `Computer Science`, `Physics`, `General`). Login accepts either **email or username** (`identifier` / `email`) + password.
- **Idempotent Guest Sync:** `POST /api/v1/sync` deduplicates by `clientSubjectId`/name, `clientSessionId` (sparse unique index `{ userId, clientSessionId }`), and `clientTaskId`, surfacing a confirmation toast with counts imported.
- **Logout Hygiene:** Clears `focusclock_auth_token` and all `focusclock_v1_*` keys.
- **No Fake Demo Auth:** Replace legacy fake "1-Click Demo Login" with **"Continue in Personal Mode (No Account Needed)"** linking directly to `/focus`.

### Friends & Server-Enforced Privacy
- **Visibility Tiers:** `privacy.visibility` ∈ `public` | `friends_only` (default) | `private`.
- **Granular Metric Toggles:**
  - `showStreak` (default `true`)
  - `showTotalTime` (default `true`)
  - `showSubjectBreakdown` (default `true`)
  - `showCurrentSubject` (default `true`)
  - `showPlannerSummary` (default `false`)
- **Strict Server-Side Filtering:** `server/src/services/privacy.service.js` strips disallowed metrics **before** JSON leaves the server. Private/disallowed fields are strictly omitted rather than hidden only in CSS.
- **Discovery & Social Features:**
  - Add friends by exact `username` or `friendCode`.
  - Directory search (`GET /api/v1/friends/search?q=`) returns **only** `visibility === 'public'` profiles and never exposes email.
  - Dedicated shared dashboard route `/friends/:id` rendering only permitted sections (with clean restricted placeholders for hidden metrics).
  - Privacy-filtered **Weekly Leaderboard** (`GET /api/v1/friends/leaderboard`) ranking self + accepted friends with `visibility !== 'private'` and `showTotalTime === true`.
  - Real-time **Socket.IO Cheers** (`friend:cheer` → `friend:cheered`) triggering live toasts and header notifications.

### Study Rooms & Audio
- **Timer Modes:** Each room defaults to `timerMode: 'individual'` (every member runs their own subject-wise timer/stopwatch while broadcasting live status, subject, elapsed/remaining time, and today's total to the room) with an optional **Host Synced Pomodoro** toggle (`timerMode: 'synced_pomodoro'`).
- **Room Discovery & Access:** 4 idempotently seeded public community rooms (`isSystemSeed: true`) + **My Private Rooms** + **Join by Invite Code** (unique 8-char uppercase `inviteCode`) + **Create Room** (defaults to `isPrivate: true`). Private room REST details and Socket.IO joins strictly enforce membership (`403` / socket error for non-members).
- **Zero-Dependency Web Audio (`audioChime.js`):**
  - Completion chimes: `bell` (warm harmonic singing bowl), `digital` (crisp two-tone soft ping), `bell2` (classic dual strike).
  - Ambient soundscapes for Study Rooms / Focus: `rain`, `brown` (Brown Noise), and `drone` (Soft Drone) with volume control — zero external MP3 dependencies.
- **Room Chat:** Real-time quiet study chat and cheers stored **in memory** on the server, capped at the **last 50 messages** per room.

### Visual & UX Design Standard (Anti-AI-Slop)
- **Aesthetic:** Crisp Swiss/horological minimal productivity workspace (Linear / Things 3 / Cron discipline).
- **Color Palette:**
  - Canvas: Porcelain `#F8FAFC`
  - Elevated Surface: Crisp White `#FFFFFF` with 1px hairline borders (`border-slate-200/80`) — avoid heavy drop shadows, neon glows, or decorative blur blobs.
  - Primary Ink: `#0F172A`; Secondary Slate: `#475569`.
  - Primary Accent: Disciplined Cobalt Blue `#2563EB`.
  - Semantic Status: Emerald (active/completed), Amber (break/paused), Rose (high priority/error).
- **Typography:** `Plus Jakarta Sans` (headings/UI display), `Inter` (body/controls), `JetBrains Mono` with `font-variant-numeric: tabular-nums` (`tabular-nums`) on **all** clocks, timers, metrics, and counters.
- **Iconography & Copy:** Zero structural emojis (`🎓`, `👋`, `🔥`, `🚀`, `❤️`) anywhere in headings, badges, nav, or cards. Use Lucide icons with consistent `1.75px` stroke (`aria-hidden="true"` next to text labels). No fabricated social proof or fake testimonials on `Landing.jsx`.
- **Accessibility:** WCAG AA contrast, semantic landmarks, keyboard-focusable controls, visible focus rings, and `aria-live` status updates where appropriate.

---

## 3. Tech Stack & Exact Repository Layout

### Tech Stack

| Layer | Technology & Version |
| :--- | :--- |
| **Monorepo Orchestration** | Node.js ESM (`"type": "module"`), `scripts/dev.mjs` |
| **Frontend Core** | React `18.3.1`, Vite `6.0.1`, React Router `6.27.0`, Tailwind CSS `3.4.15` |
| **Frontend UI & Realtime** | Lucide React `0.460.0`, Recharts `2.13.3`, Framer Motion `11.11.17`, `socket.io-client`, Web Audio API |
| **Frontend Quality** | ESLint `9.x` flat config (`client/eslint.config.js`, `@eslint/js`, `globals`, `eslint-plugin-react`, `react-hooks`, `react-refresh`) |
| **Backend Core** | Express `4.21.1`, Mongoose `8.8.1`, `cors`, `dotenv` |
| **Backend Auth & Realtime** | `bcryptjs`, `jsonwebtoken`, `socket.io` |
| **Backend Testing** | Jest `29.7.0` (`--experimental-vm-modules`), Supertest `7.0.0`, `socket.io-client` (devDep for Socket.IO E2E), MongoDB (`focusclock_test` DB for test isolation) |

### Environment Variables & Environment Notes (`server/.env`)

| Variable | Default / Example | Notes |
| :--- | :--- | :--- |
| `PORT` | `5000` | Express HTTP + Socket.IO server port |
| `NODE_ENV` | `development` | Controls stack traces in error responses & dev DB fallback |
| `MONGODB_URI` | `mongodb://localhost:27017/focusclock` | Primary MongoDB connection URI (kept untouched in local `server/.env`) |
| `MONGODB_FALLBACK_URI` | `mongodb://127.0.0.1:27017` | Non-production fallback in `server/src/config/db.js` if `MONGODB_URI` DNS/connection fails |
| `TEST_MONGODB_URI` | `mongodb://127.0.0.1:27017` | Used by Jest suites targeting isolated `dbName: 'focusclock_test'` |
| `CLIENT_ORIGIN` | `http://localhost:5173` | Comma-separated CORS origins for REST & Socket.IO |
| `JWT_SECRET` | *(configured in `.env`)* | Signing secret for 7-day Bearer JWTs (never commit secrets) |
| `JWT_EXPIRES_IN` | `7d` | Access token lifetime |

> **Environment Note (MongoDB Atlas DNS & Local Fallback):** During development and verification, the pre-existing Atlas SRV `MONGODB_URI` in `server/.env` failed DNS resolution (`querySrv ENOTFOUND` / NXDOMAIN). That key was deliberately left untouched so no user credentials are overwritten. Instead, `server/src/config/db.js` implements a clean non-production fallback (`NODE_ENV !== 'production'`): it attempts `MONGODB_URI` first and, on DNS/connection failure, logs a clear warning and falls back to `process.env.MONGODB_FALLBACK_URI || 'mongodb://127.0.0.1:27017'` (with `dbName`). Jest tests connect directly to `process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017'` with `dbName: 'focusclock_test'`. For production deployments, update `MONGODB_URI` to a reachable Atlas cluster URI.

### `localStorage` Key Schema

| Key | Purpose | Cleared on Logout? |
| :--- | :--- | :--- |
| `focusclock_auth_token` | Bearer JWT string | Yes |
| `focusclock_v1_subjects` | Array of subjects (`id`, `name`, `color`) | Yes |
| `focusclock_v1_sessions` | Array of logged study sessions (`>= 60s`) | Yes |
| `focusclock_v1_tasks` | Array of Planner tasks | Yes |
| `focusclock_v1_settings` | Timer, audio, daily goal, and 12h/24h preferences | Yes |
| `focusclock_v1_active_timer` | Persistent timer snapshot (`startedAt`, `endAt`, mode, phase, subject/task target, laps) | Yes |

### Exact Repository Layout

> Legend: `[done]` = implemented in workspace. *(Phase 0 cleanup removed legacy starter files: `root.md`, `client/frontend.md`, `client/tsconfig.json`, `client/src/counter.ts`, `client/src/main.ts`, `client/src/style.css`.)*

```text
d:\FocusClock\
├── agent.md                           # [done] This living project handbook
├── imp.md                             # [done] Original Two-Mode execution plan
├── package.json                       # [done] Root workspace scripts
├── scripts/
│   └── dev.mjs                        # [done] Concurrent server + client dev runner
├── client/
│   ├── eslint.config.js               # [done] ESLint v9 flat config (React, hooks, refresh overrides, Node config globals)
│   ├── index.html                     # [done] Loads Plus Jakarta Sans, Inter, JetBrains Mono
│   ├── package.json                   # [done] Includes socket.io-client, @eslint/js, globals, ESLint v9 lint script
│   ├── postcss.config.js              # [done]
│   ├── tailwind.config.js             # [done] Swiss/horological design tokens & font families
│   ├── vite.config.js                 # [done] /api & /socket.io ws proxy -> :5000
│   ├── public/
│   │   ├── favicon.svg                # [done]
│   │   └── icons.svg                  # [done]
│   └── src/
│       ├── main.jsx                   # [done] Mounts BrowserRouter (v7 future flags) + Auth/Study/Socket providers + ToastHost
│       ├── App.jsx                    # [done] Routes incl. /friends/:id
│       ├── index.css                  # [done] Porcelain #F8FAFC theme, hairline cards & tabular-nums
│       ├── assets/                    # [done] hero.png, typescript.svg, vite.svg
│       ├── utils/
│       │   ├── api.js                 # [done] Bearer fetch wrapper (unwraps data) + ApiError + 401 handler
│       │   ├── studyStats.js          # [done] Pure streak, totals, breakdown, daily, time-of-day & formatters
│       │   └── audioChime.js          # [done] Web Audio chimes (bell/digital/bell2) + ambientAudio (rain/brown/drone)
│       ├── context/
│       │   ├── AuthContext.jsx        # [done] JWT auth, profile/privacy updates, auto guest sync, clean logout
│       │   └── StudyContext.jsx       # [done] Local/cloud study data, global persistent timer, toast queue
│       ├── hooks/
│       │   ├── useTimer.js            # [done] useStopwatch, useCountdown (pause snapshot + elapsedSeconds), formatters
│       │   └── useSocket.js           # [done] Singleton SocketProvider/useSocket + transition-based presence:update + friend:cheered
│       ├── components/
│       │   ├── ActiveTimerPill.jsx    # [done] Compact header live timer pill
│       │   ├── GroupModeGate.jsx      # [done] Clean auth prompt for Group routes in Personal Mode
│       │   ├── LiveClock.jsx          # [done] Digital clock supporting use24Hour, size, showDate, showSeconds, timeZone
│       │   ├── PageHeader.jsx         # [done] Standardized minimal page header
│       │   ├── SectionCard.jsx        # [done] 1px hairline porcelain surface card
│       │   ├── StatCard.jsx           # [done] Tabular-nums metric card
│       │   └── ToastHost.jsx          # [done] Accessible toast stack
│       ├── layouts/
│       │   ├── PublicLayout.jsx       # [done] Marketing & Auth layout
│       │   └── DashboardLayout.jsx    # [done] Personal/Group nav, ActiveTimerPill, notifications, user/guest footer
│       └── pages/
│           ├── Landing.jsx            # [done] Authentic Two-Mode hero + interactive 12h/24h LiveClock preview
│           ├── Login.jsx              # [done] Real login (email/username) + "Continue in Personal Mode"
│           ├── Register.jsx           # [done] Real register with auto-suggested editable username + guest auto-sync
│           ├── NotFound.jsx           # [done] Clean 404 page
│           ├── Focus.jsx              # [done] Unified Study Hub (Pomodoro / Custom Countdown / Stopwatch, SVG ring, shortcuts, audio chime)
│           ├── Clock.jsx              # [done] Fullscreen Digital Clock (12h/24h persisted) + 6-city World Clocks + Utility Stopwatch/Timer
│           ├── Dashboard.jsx          # [done] Live Streak, Totals, Subject Breakdown, Weekly Chart, Quick Launchers, Priorities
│           ├── Analytics.jsx          # [done] Multi-range (7d/30d/all) charts, Time-of-Day, real observations & session history
│           ├── Planner.jsx            # [done] Persistent subject-linked tasks, inline subject creation & direct Launch to /focus
│           ├── Settings.jsx           # [done] Timer & Goals, Subject Manager, Sound & Alerts, Profile & 5-toggle Privacy Controls
│           ├── Friends.jsx            # [done] Friend code bar, username/code requests, public search, Weekly Leaderboard, Socket.IO Cheers
│           ├── FriendDashboard.jsx    # [done] Privacy-enforced /friends/:id shared dashboard with 5 granular permission gates
│           ├── Rooms.jsx              # [done] Seeded Public Rooms, My Private Rooms, Create (default Private) & Join by Invite Code
│           └── RoomDetail.jsx         # [done] Live Active Study Desks, individual/synced Pomodoro, ambientAudio soundscapes, 50-msg chat
└── server/
    ├── .env                           # [done] Local runtime secrets + generated dev JWT_SECRET (gitignored)
    ├── .env.example                   # [done] Documents PORT, MONGODB_URI, CLIENT_ORIGIN, JWT_SECRET, JWT_EXPIRES_IN
    ├── package.json                   # [done] Includes bcryptjs, jsonwebtoken, socket.io (+ socket.io-client devDep)
    ├── src/
    │   ├── server.js                  # [done] HTTP server + DB connect + room seeding + Socket.IO attachment
    │   ├── app.js                     # [done] Express app factory registering all /api/v1/* routers
    │   ├── config/
    │   │   └── db.js                  # [done] Mongoose connector with non-production local MongoDB fallback
    │   ├── middleware/
    │   │   ├── auth.js                # [done] signToken, verifyToken, requireAuth, optionalAuth
    │   │   ├── notFound.js            # [done] /api 404 handler
    │   │   └── errorHandler.js        # [done] Enhanced centralized JSON error handler
    │   ├── models/
    │   │   ├── User.js                # [done] Profile, FC-XXXXXX friendCode, privacy, timerSettings, toSafeJSON()
    │   │   ├── Subject.js             # [done] User subjects with color & clientSubjectId
    │   │   ├── StudySession.js        # [done] Logged sessions (>= 60s) with partial unique clientSessionId index
    │   │   ├── Task.js                # [done] Subject-linked planner tasks with clientTaskId
    │   │   ├── Friendship.js          # [done] Requester/recipient relationships with unique compound index
    │   │   └── StudyRoom.js           # [done] Private/public rooms, inviteCode, timerMode, syncedTimerState
    │   ├── services/
    │   │   ├── stats.service.js       # [done] Streak, totals, subject breakdown, weekly series aggregations
    │   │   ├── privacy.service.js     # [done] Strict server-side visibility & toggle enforcement
    │   │   └── roomSeed.service.js    # [done] Idempotent seeding of 4 public community rooms
    │   ├── routes/
    │   │   ├── health.routes.js       # [done] GET /api/v1/health
    │   │   ├── auth.routes.js         # [done] /api/v1/auth/*
    │   │   ├── subjects.routes.js     # [done] /api/v1/subjects/*
    │   │   ├── sessions.routes.js     # [done] /api/v1/sessions/* (incl. /summary)
    │   │   ├── tasks.routes.js        # [done] /api/v1/tasks/*
    │   │   ├── sync.routes.js         # [done] POST /api/v1/sync (idempotent guest migration)
    │   │   ├── friends.routes.js      # [done] /api/v1/friends/* (list, public search, leaderboard, requests)
    │   │   ├── users.routes.js        # [done] GET /api/v1/users/:id/dashboard (server-side privacy filtering)
    │   │   └── rooms.routes.js        # [done] /api/v1/rooms/* (list, create, join, detail, patch, leave, delete)
    │   └── socket/
    │       └── index.js               # [done] Authenticated Socket.IO gateway & in-memory presence/chat store
    └── tests/
        ├── testDb.js                  # [done] Isolated focusclock_test connection & cleanup helper
        ├── health.test.js             # [done] Health check & 404/error tests
        ├── auth.test.js               # [done] Register, login, duplicate checks, 401 guards
        ├── study.test.js              # [done] Subjects/sessions/tasks CRUD, >=60s rule, idempotent /sync
        ├── privacy.test.js            # [done] Friend requests, search visibility, strict dashboard filtering, leaderboard
        └── rooms.test.js              # [done] Private room creation, invite code join, 403 enforcement, Socket.IO E2E
```

---

## 4. Data Models, API & Socket.IO Contract Reference

### 4.1 Response Envelope

- **Success:** `{ "success": true, "data": { ... } }` *(Note: `GET /api/v1/health` preserves its existing top-level health payload for backwards compatibility with `health.test.js`.)*
- **Error:** `{ "success": false, "status": <HTTP_CODE>, "message": "<human-readable error>" }` (`stack` included only when `NODE_ENV=development`).

### 4.2 Mongoose Data Models

| Model | Key Fields & Defaults | Indexes / Constraints |
| :--- | :--- | :--- |
| **`User`** | `name`, `email` (lowercase), `username` (lowercase `3–24` `[a-z0-9_]`), `passwordHash` (`select: false`), `fieldOfStudy`, `institution`, `dailyGoalHours` (`4`), `friendCode` (`FC-XXXXXX`), `privacy`: `{ visibility: 'friends_only', showStreak: true, showTotalTime: true, showSubjectBreakdown: true, showCurrentSubject: true, showPlannerSummary: false }`, `timerSettings`: `{ pomodoroMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, longBreakInterval: 4, autoStartBreaks: false, autoStartPomodoros: false, soundAlerts: true, soundChoice: 'bell', desktopNotify: false, use24Hour: false }` | Unique: `email`, `username`, `friendCode`. Always serialize via `toSafeJSON()` / `toPublicProfile()`. |
| **`Subject`** | `userId`, `name`, `color`, `clientSubjectId`, `isArchived` (`false`) | Index: `{ userId, name }` |
| **`StudySession`** | `userId`, `subjectId`, `subjectName`, `subjectColor`, `mode` (`pomodoro` \| `timer` \| `stopwatch`), `durationSeconds` (`min: 60`), `taskId`, `taskTitle`, `startedAt`, `endedAt`, `completed` (`true`), `clientSessionId` | Partial unique compound index: `{ userId: 1, clientSessionId: 1 }` |
| **`Task`** | `userId`, `title`, `subjectId`, `subjectName`, `priority` (`low` \| `medium` \| `high`), `pomodoros` (`2`), `completedPomodoros` (`0`), `dueDate`, `done` (`false`), `clientTaskId` | Scoped by `userId` |
| **`Friendship`** | `requester` (`User`), `recipient` (`User`), `status` (`pending` \| `accepted` \| `declined`) | Unique compound index: `{ requester: 1, recipient: 1 }` |
| **`StudyRoom`** | `name`, `description`, `category` (`Silent` \| `Lofi` \| `STEM` \| `Exam` \| `Custom`), `isPrivate` (`true`), `inviteCode` (unique 8-char uppercase), `hostId` (nullable for system rooms), `memberIds` (`[ObjectId]`), `timerMode` (`individual` \| `synced_pomodoro`), `syncedTimerState`: `{ phase, durationSeconds: 1500, running: false, startedAt, pausedRemainingSeconds: 1500 }`, `maxParticipants` (`25`), `isSystemSeed` (`false`) | Unique: `inviteCode` |

### 4.3 REST API Reference (`/api/v1`)

| Group | Method & Path | Auth | Request / Behavior & Key Response Data |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /api/v1/health` | Public | Service liveness check (`status`, `service`, `version`, `timestamp`) |
| **Auth** | `POST /api/v1/auth/register` | Public | `{ name, username?, email, password, fieldOfStudy?, institution? }` → creates user + unique `friendCode` + 4 default subjects → `{ token, user }` |
| | `POST /api/v1/auth/login` | Public | `{ email? / identifier?, password }` → supports email or username → `{ token, user }` |
| | `GET /api/v1/auth/me` | Bearer | Returns `{ user }` (`toSafeJSON()`) |
| | `PATCH /api/v1/auth/me` | Bearer | Updates profile (`name`, `username`, `fieldOfStudy`, `institution`, `dailyGoalHours`), `timerSettings`, and/or `privacy` → `{ user }` |
| **Subjects** | `GET /api/v1/subjects` | Bearer | Lists active subjects for user |
| | `POST /api/v1/subjects` | Bearer | Creates subject (`name`, `color`, `clientSubjectId?`) |
| | `PATCH /api/v1/subjects/:id` | Bearer | Updates subject name/color/archive state |
| | `DELETE /api/v1/subjects/:id` | Bearer | Deletes/archives subject owned by user |
| **Sessions** | `GET /api/v1/sessions` | Bearer | Optional `?from=&to=&limit=`; returns user's logged sessions |
| | `POST /api/v1/sessions` | Bearer | Validates `durationSeconds >= 60`; idempotent on `clientSessionId`; increments `task.completedPomodoros` if `taskId` provided & `mode === 'pomodoro'` |
| | `DELETE /api/v1/sessions/:id` | Bearer | Deletes session owned by user |
| | `GET /api/v1/sessions/summary` | Bearer | Returns `stats.service.js` summary (`currentStreak`, `bestStreak`, `todaySeconds`, `weekSeconds`, `allTimeSeconds`, `completedSessions`, `subjectBreakdown`, `weeklySeries`) |
| **Tasks** | `GET /api/v1/tasks` | Bearer | Lists user's Planner tasks |
| | `POST /api/v1/tasks` | Bearer | Creates Planner task |
| | `PATCH /api/v1/tasks/:id` | Bearer | Updates task fields / completion toggle / pomodoro count |
| | `DELETE /api/v1/tasks/:id` | Bearer | Deletes task owned by user |
| **Guest Sync** | `POST /api/v1/sync` | Bearer | Idempotent bulk import of `{ subjects, sessions, tasks, settings }` deduplicating by client IDs/names → `{ imported: { subjects, sessions, tasks }, subjects, sessions, tasks, user }` |
| **Friends & Privacy** | `GET /api/v1/friends` | Bearer | `{ friends, incomingRequests, outgoingRequests }` with privacy-filtered `liveActivity`, `streak`, `weekSeconds` per friend |
| | `GET /api/v1/friends/search?q=` | Bearer | `{ users }` — **strictly** filters `privacy.visibility === 'public'`; never exposes email |
| | `GET /api/v1/friends/leaderboard` | Bearer | `{ leaderboard, myRank }` — weekly study time ranking self + accepted friends where `visibility !== 'private'` and `showTotalTime === true` |
| | `POST /api/v1/friends/request` | Bearer | `{ identifier }` matching exact lowercase `username` OR uppercase `friendCode` |
| | `PATCH /api/v1/friends/:id` | Bearer | `{ action: 'accept' \| 'decline' }` (recipient only) |
| | `DELETE /api/v1/friends/:id` | Bearer | Removes accepted friend or cancels pending request |
| | `GET /api/v1/users/:id/dashboard` | Bearer | Server-side `privacy.service.js` enforcement → `{ user, relationship: 'self' \| 'friend' \| 'none', canView, permissions, stats }` with disallowed fields strictly omitted |
| **Study Rooms** | `GET /api/v1/rooms` | Bearer | `{ privateRooms, publicRooms }` enriched with live `activeCount` from Socket.IO presence store |
| | `POST /api/v1/rooms` | Bearer | Creates room (defaults `isPrivate: true`), generates unique 8-char `inviteCode`, adds host to `memberIds` |
| | `POST /api/v1/rooms/join` | Bearer | `{ inviteCode }` adds user to `memberIds` → `{ room }` |
| | `GET /api/v1/rooms/:id` | Bearer | Enforces membership on private rooms (`403` otherwise) → `{ room, participants, messages }` |
| | `PATCH /api/v1/rooms/:id` | Bearer | Host-only room settings & `timerMode` update |
| | `POST /api/v1/rooms/:id/leave` | Bearer | Removes user from `memberIds` |
| | `DELETE /api/v1/rooms/:id` | Bearer | Host-only deletion of non-system rooms |

### 4.4 Socket.IO Real-Time Contract

- **Endpoint:** Same HTTP server (`:5000`), proxied via Vite `/socket.io` (WebSocket enabled).
- **Authentication:** `io('/', { auth: { token } })` — server verifies JWT in handshake middleware and binds `socket.user`.
- **In-Memory Stores (exported by `server/src/socket/index.js`):**
  - `getRoomParticipants(roomId)` — live room presence map
  - `getRoomMessages(roomId)` — last 50 chat/reaction messages per room
  - `getUserLiveActivity(userId)` — current timer/study status for Friend lists & dashboards

| Direction | Event | Payload & Behavior |
| :--- | :--- | :--- |
| Client → Server | `presence:update` | `{ status: 'studying' \| 'paused' \| 'break' \| 'idle', mode, subjectName, elapsedSeconds, remainingSeconds }` — updates user's live activity globally |
| Client → Server | `friend:cheer` | `{ toUserId, message? }` — sends real-time encouragement to an online friend |
| Server → Client | `friend:cheered` | `{ fromUser: { id, name, username }, message, timestamp }` — triggers live toast & notification badge |
| Client → Server | `room:join` | `{ roomId }` — enforces private room membership; joins socket room, emits `room:state` to joiner, broadcasts `room:presence` |
| Server → Client | `room:state` | `{ room, participants, messages, syncedTimerState }` — initial state snapshot on join |
| Server → Client | `room:presence` | `{ roomId, participants }` — live Active Study Desks list broadcast on join/leave/timer update/disconnect |
| Client → Server | `room:leave` | `{ roomId }` — removes user from room presence and broadcasts `room:presence` |
| Client → Server | `timer:progress` | `{ roomId, status, mode, subjectName, elapsedSeconds, remainingSeconds, todayTotalSeconds }` — updates room desk & broadcasts `room:presence` |
| Client → Server | `room:timer:sync` | `{ roomId, action: 'start' \| 'pause' \| 'reset' \| 'phase', phase?, durationSeconds? }` — **host only**; persists `syncedTimerState` and broadcasts `room:timer:synced` |
| Server → Client | `room:timer:synced` | `{ roomId, timerMode, syncedTimerState }` — synchronizes room members when Host Synced Pomodoro is active |
| Client → Server | `room:chat` | `{ roomId, text }` — appends message to in-memory ring buffer (max 50) and broadcasts `room:chat:message` |
| Client → Server | `room:reaction` | `{ roomId, reaction }` — broadcasts `room:chat:message` with `type: 'reaction'` |
| Server → Client | `room:chat:message` | `{ id, roomId, type: 'chat' \| 'reaction', user: { id, name, username }, text, timestamp }` |

### 4.5 Frontend Core Context & Utility Contracts

- **`api.js`:** Exports `api` (`get`, `post`, `patch`, `put`, `delete` → `/api/v1/...`), auto-attaches Bearer JWT from `focusclock_auth_token`, **unwraps `{ success: true, data }` to return `data` directly**, throws `ApiError(message, status, data)`, and fires `registerUnauthorizedHandler` on `401`.
- **`AuthContext` (`useAuth`):** `{ user, token, isAuthenticated, loading, authError, login, register, logout, updateProfile, updatePrivacy, refreshUser, clearError }`
- **`StudyContext` (`useStudy`):** `{ mode, syncing, subjects, sessions, tasks, settings, activeFocusTarget, timer, startTimer, pauseTimer, resetTimer, switchTimerKind, switchPomodoroPhase, setCountdownMinutes, setTimerSubject, setTimerTarget, lapStopwatch, finishAndLogSession, skipPhase, addSubject, updateSubject, deleteSubject, logSession, deleteSession, addTask, updateTask, toggleTask, deleteTask, updateSettings, setActiveFocusTarget, refreshStudyData, toasts, addToast, dismissToast }`
- **`useSocket` (`SocketProvider` / `SocketContext`):** `{ socket, connected, notifications, pendingFriendRequests, unreadCount, addNotification, markAllRead, markRead, clearNotifications, refreshFriendRequests, sendCheer }` — single authenticated socket instance auto-emitting `presence:update` on timer changes and handling `friend:cheered`.
- **`studyStats.js`:** `computeStreak`, `computeTotals`, `computeSubjectBreakdown`, `computeDailySeries` (+ `computeWeeklySeries`), `computeTimeOfDay`, `filterSessionsByRange`, `formatDuration`, `formatHours`, `getLocalDateKey`.
- **`audioChime.js`:** `playChime('bell' | 'digital' | 'bell2')`, `createAmbientPlayer()`, singleton `ambientAudio` (`rain` | `brown` | `drone`).
- **`useTimer.js`:** `useStopwatch`, `useCountdown` (accurate pause snapshot + `elapsedSeconds`), `formatMs`, `formatSeconds`.

---

## 5. Progress Tracker

### 5.1 Progress Done

| Milestone / Area | Status | Notes |
| :--- | :---: | :--- |
| Monorepo setup & concurrent dev runner (`package.json`, `scripts/dev.mjs`) | Done | Starts Express (`:5000`) + Vite (`:5173`) together via `npm run dev` |
| Initial Express skeleton & React UI baseline (`imp.md`) | Done | Architecture, privacy, timer, auth, room, and aesthetic decisions finalized |
| **Phase 0: Living Project Handbook (`d:\FocusClock\agent.md`) & Cleanup** | **Done** | Created `agent.md`; removed legacy starter files (`counter.ts`, `main.ts`, `style.css`, `tsconfig.json`, `root.md`, `client/frontend.md`); added Vite `/api` & `/socket.io` (ws) proxy |
| **Wave 1 — Frontend Core Infrastructure (`frontend-core`)** | **Done** | Installed `socket.io-client`; implemented Swiss/horological theme (`index.html`, `tailwind.config.js`, `index.css`), `api.js`, `studyStats.js`, `audioChime.js` (chimes + `ambientAudio`), `AuthContext`, `StudyContext` (global persistent timer + toasts), `useTimer.js`, `SocketProvider`/`useSocket`, shared components (`ActiveTimerPill`, `GroupModeGate`, `LiveClock`, `PageHeader`, `SectionCard`, `StatCard`, `ToastHost`), `DashboardLayout`, `PublicLayout`, `App.jsx` (incl. `/friends/:id` stub), `Landing.jsx`, `Login.jsx`, `Register.jsx`, `NotFound.jsx`. Verified via `npm --prefix client run build` (`✓ 2610 modules`, exit 0). |
| **Wave 1 — Complete Backend, Privacy Engine, Rooms & Socket.IO (`backend`)** | **Done** | Installed `bcryptjs`, `jsonwebtoken`, `socket.io` (+ `socket.io-client` devDep); added `JWT_SECRET`/`JWT_EXPIRES_IN=7d` and non-production local MongoDB fallback in `db.js`; implemented all 6 Mongoose models (`User`, `Subject`, `StudySession`, `Task`, `Friendship`, `StudyRoom`), services (`stats`, `privacy`, `roomSeed`), JWT auth middleware, all `/api/v1/*` routes, and authenticated Socket.IO gateway with in-memory presence & 50-msg chat. Verified via `npm --prefix server test`: **5/5 suites, 17/17 tests passed** (`health`, `auth`, `study`, `privacy`, `rooms` incl. Socket.IO E2E). |
| **Phase 1 — Personal Mode Pages Wiring (`frontend-personal`)** | **Done** | Wired all 6 Personal Mode pages (`Focus.jsx`, `Clock.jsx`, `Dashboard.jsx`, `Analytics.jsx`, `Planner.jsx`, `Settings.jsx`) strictly to live `useStudy()` / `useAuth()` / `studyStats.js` / `audioChime.js` / `useTimer.js` with zero mock data, zero structural emojis, full Swiss/horological styling, and WCAG keyboard labels (incl. Profile & 5-toggle Privacy Controls in `Settings.jsx`). Verified via `npm --prefix client run build` (`✓ 2610 modules`, exit 0). |
| **Phase 2 — End-to-End Auth, Cloud Sync & Privacy Controls (`backend`, `frontend-core`, `frontend-personal`)** | **Done** | Verified 7-day Bearer JWT auth (email or username login, auto-suggested username & `FC-XXXXXX` friend code on register), automatic idempotent guest-to-account migration via `POST /api/v1/sync` with confirmation toast, cloud CRUD hydration, server-enforced visibility + 5 granular privacy toggles, and full `localStorage` wipe on logout. |
| **Phases 3 & 4 — Group Mode Social & Study Rooms Wiring (`frontend-social`)** | **Done** | Wired all 4 Group Mode pages (`Friends.jsx`, `FriendDashboard.jsx`, `Rooms.jsx`, `RoomDetail.jsx`) with `<GroupModeGate />` auth gating, 100% REST & Socket.IO parity (`friends`, `users`, `rooms` routes & socket gateway), server-enforced 5-toggle privacy dashboard views, Weekly Leaderboard, real-time Socket.IO Cheers, Create/Join Private Rooms by Invite Code, live interpolated Active Study Desks, optional Host Synced Pomodoro, `ambientAudio` soundscapes, and 50-message quiet chat. |
| **Phase 5 — Full-Stack Verification, Quality Fixes & Final Sync (`verifier`, `frontend-core`, `frontend-personal`, `docs`)** | **Done** | Resolved all Pass 1 lint/hygiene findings (`client/eslint.config.js` ESLint v9 flat config, `audioChime.js` finite-volume guard, `StudyContext.jsx` & `Planner.jsx` hook deps, `useSocket.js` transition-only `presence:update` eliminating 1Hz broadcast flood, React Router v7 future flags in `main.jsx`). **Pass 2 Final Gates:** `npm test` **5/5 suites, 17/17 tests passed**; `npm run lint` **0 errors, 0 warnings**; `npm run build` **`✓ 2610 modules` (exit 0)**; static audit clean (no starter leftovers, zero mock data, zero structural emojis); live two-user headless Chrome (`1440×900`) E2E passed across Personal Mode & Group Mode with **0 console errors, 0 console warnings, 0 uncaught exceptions, 0 failed HTTP requests** and all temporary servers/test DB data cleaned up. |

### 5.2 Current Active Phase

| Workstream | Owner | Scope | Status |
| :--- | :--- | :--- | :---: |
| **None — All Planned Phases (0–5) Complete** | — | FocusClock Two-Mode MVP (Personal Mode + Group Mode + Automated/Live E2E Verification + `agent.md` sync) is complete and verified. | Complete |

### 5.3 Optional Future Enhancements (Post-Roadmap Backlog)

> The items below are **outside** the completed Phases 0–5 plan and represent optional future enhancements if desired later:

| Area | Optional Enhancement Idea | Priority |
| :--- | :--- | :---: |
| **Infrastructure / Deployment** | Update `server/.env` with a reachable production MongoDB Atlas URI, add GitHub Actions CI running `npm test`, `npm run lint`, and `npm run build`, and configure production hosting (e.g., Vercel + Render/Fly.io) | Optional |
| **Auth Hardening** | Add refresh-token rotation / `HttpOnly` cookie session option, email verification, and password reset flow | Optional |
| **Analytics & Data Portability** | Add CSV/JSON export & import for study sessions, subject goals/budgets, and year-long contribution heatmap | Optional |
| **Clock & Focus Polish** | Add customizable World Clock city picker (beyond the 6 presets), Pomodoro break sound differentiation, and PWA manifest/service worker for offline installability | Optional |
| **Study Rooms Scaling** | Add optional MongoDB-persisted room chat history, Redis adapter for multi-instance Socket.IO horizontal scaling, and room invite deep links (`/rooms/join/:code`) | Optional |

---

## 6. Dev Commands & Coding Conventions

### Dev & Verification Commands (Run from `d:\FocusClock`)

| Command | Action |
| :--- | :--- |
| `npm run install:all` | Install dependencies for both `client/` and `server/` |
| `npm run dev` | Run Express backend (`:5000`) and Vite frontend (`:5173`) concurrently via `scripts/dev.mjs` |
| `npm run dev:server` | Run backend only (`nodemon src/server.js`) |
| `npm run dev:client` | Run frontend only (`vite`) |
| `npm run build` | Production build check (`npm --prefix client run build`) |
| `npm run lint` | Strict ESLint v9 flat-config check (`eslint . --report-unused-disable-directives --max-warnings 0`) |
| `npm test` | Run backend Jest + Supertest suite (`node --experimental-vm-modules node_modules/jest/bin/jest.js --forceExit`) |

### Coding Conventions & Guardrails

1. **ESM Everywhere:** Root, `client/`, and `server/` all use `"type": "module"`. On the server, always include explicit `.js` extensions on relative imports (e.g., `import User from '../models/User.js'`).
2. **Never Leak Private or Sensitive Data:**
   - Never return `passwordHash` from any endpoint (`select: false` + `toSafeJSON()`).
   - Never expose user emails in public search, friend lists, room presence, or shared dashboards.
   - Always enforce `privacy.visibility` and granular `privacy.*` toggles inside `server/src/services/privacy.service.js` before serializing responses.
   - Never print `.env` secrets or commit `server/.env`.
3. **Database Test Isolation:** Backend Jest tests must target a dedicated test database (`focusclock_test`) and clean test collections before/after runs without touching local development data.
4. **Session & Metric Parity:** Keep `client/src/utils/studyStats.js` and `server/src/services/stats.service.js` mathematically aligned (`durationSeconds >= 60`, calendar-day streak with `>= 1` session).
5. **UI Craft & Accessibility:**
   - Apply `tabular-nums` (`JetBrains Mono`) to every ticking clock, countdown, stopwatch, duration, percentage, and streak number.
   - Keep zero structural emojis in UI chrome; use Lucide icons (`strokeWidth={1.75}`).
   - Prefer crisp 1px borders (`border-slate-200/80`) on `#FFFFFF` cards over `#F8FAFC` canvas.
6. **Living Handbook Discipline:** Whenever a wave or phase completes, update **Section 5 (Progress Tracker)** and any changed file paths or API contracts in `d:\FocusClock\agent.md`.
