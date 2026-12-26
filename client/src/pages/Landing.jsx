import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Timer,
  Clock,
  BarChart2,
  Users,
  CalendarCheck,
  ShieldCheck,
  ArrowRight,
  Check,
  HardDrive,
  Cloud,
  Play,
  Sliders,
} from 'lucide-react'
import LiveClock from '../components/LiveClock'
import { useStudy } from '../context/StudyContext'
import { computeStreak, computeTotals, formatDuration } from '../utils/studyStats'

const personalBullets = [
  'Zero sign-up required — data persists locally in your browser',
  'Pomodoro, custom countdown, and subject-tagged stopwatch',
  'Persistent global timer that stays live across every page',
  'Real study streaks, subject breakdowns, and time-of-day trends',
  'Task planner wired directly into focus intervals',
  'Built-in Web Audio chimes and ambient focus soundscapes',
]

const groupBullets = [
  'Cloud sync across devices with automatic Personal Mode import',
  'Private study rooms with shareable 8-character invite codes',
  'Live Socket.IO study desks showing subjects and session state',
  'Optional host-synced Pomodoro mode for shared intervals',
  'Granular privacy controls: Public, Friends Only, or Private',
  'Privacy-filtered friend dashboards, leaderboard, and cheers',
]

const features = [
  {
    icon: Timer,
    title: 'Unified Focus Hub',
    description:
      'Switch cleanly between Pomodoro intervals, custom countdowns, and a subject-wise stopwatch. Sessions over one minute log automatically or on finish.',
    to: '/focus',
  },
  {
    icon: Clock,
    title: 'Horological Desk Clock',
    description:
      'Distraction-free digital clock with 12-hour and 24-hour precision formatting, world time zones, and utility timers you can log directly to a subject.',
    to: '/clock',
  },
  {
    icon: BarChart2,
    title: 'True Study Analytics',
    description:
      'Every metric is computed from real logged sessions: calendar-day streaks, daily goal progress, subject distributions, and peak focus hours.',
    to: '/analytics',
  },
  {
    icon: CalendarCheck,
    title: 'Session-Linked Planner',
    description:
      'Organize coursework by subject and priority with Pomodoro estimates. Launch any task into the focus timer and track completed blocks automatically.',
    to: '/planner',
  },
  {
    icon: Users,
    title: 'Private Study Rooms',
    description:
      'Create invite-only rooms for your cohort or join quiet community rooms. Run your own subject timer or follow a host-synced Pomodoro cycle.',
    to: '/rooms',
  },
  {
    icon: ShieldCheck,
    title: 'Server-Enforced Privacy',
    description:
      'Decide whether your profile is Public, Friends Only, or Private, and toggle five granular visibility switches enforced before data leaves the server.',
    to: '/friends',
  },
]

const steps = [
  {
    index: '01',
    title: 'Open and choose a subject',
    description:
      'Start immediately in Personal Mode with Mathematics, Computer Science, Physics, or your own custom subjects—no registration wall.',
  },
  {
    index: '02',
    title: 'Focus without friction',
    description:
      'Run a Pomodoro block, custom timer, or stopwatch. Your active session stays pinned in the header as you check tasks or analytics.',
  },
  {
    index: '03',
    title: 'Sync when you want company',
    description:
      'Create a Group Mode account anytime. Local sessions, subjects, and tasks import automatically so you can study with friends seamlessly.',
  },
]

export default function Landing() {
  const { sessions, settings, subjects } = useStudy()
  const [preview24h, setPreview24h] = useState(Boolean(settings.use24Hour))

  const totals = computeTotals(sessions, 'today')
  const streak = computeStreak(sessions)
  const goalSeconds = (Number(settings.dailyGoalHours) || 4) * 3600
  const goalPct = Math.min(100, Math.round((totals.todaySeconds / goalSeconds) * 100))

  return (
    <div className="bg-[#F8FAFC]">
      {/* ─── Hero ─────────────────────────────────────────────────── */}
      <section className="horological-grid border-b border-slate-200/80 py-16 sm:py-24">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left column: Value prop & Two-Mode CTAs */}
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-slate-200/90 shadow-hairline mb-6">
                <span className="w-1.5 h-1.5 rounded-full bg-primary-600" aria-hidden="true" />
                <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-slate-600">
                  Personal Local-First · Group Real-Time
                </span>
              </div>

              <h1 className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 leading-[1.08] mb-5">
                A calm, precision workspace for{' '}
                <span className="text-primary-600">deep study sessions.</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl mb-8">
                Start timing subjects, tracking streaks, and planning coursework right away in
                local-first Personal Mode—or create a Group account for cloud sync, private
                study rooms, and privacy-controlled friend dashboards.
              </p>

              <div className="flex flex-wrap items-center gap-3 mb-8">
                <Link
                  to="/focus"
                  id="hero-start-studying"
                  className="btn-primary px-5 py-3 text-sm sm:text-base"
                >
                  <Play className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                  Start Studying Now
                </Link>
                <Link
                  to="/register"
                  id="hero-create-account"
                  className="btn-secondary px-5 py-3 text-sm sm:text-base"
                >
                  Create Group Account
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                  No login required for Personal Mode
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                  Automatic guest-to-cloud sync
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                  Granular friend privacy
                </span>
              </div>
            </div>

            {/* Right column: Interactive Horological LiveClock Card */}
            <div className="lg:col-span-5">
              <div className="bg-white border border-slate-200/90 rounded-2xl shadow-card overflow-hidden">
                {/* Instrument header */}
                <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clock
                      className="w-4 h-4 text-primary-600"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[11px] font-semibold uppercase tracking-widest text-slate-500">
                      Local Time
                    </span>
                  </div>

                  {/* Interactive 12h / 24h segmented switch */}
                  <div
                    className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/70"
                    role="group"
                    aria-label="Clock format"
                  >
                    <button
                      type="button"
                      onClick={() => setPreview24h(false)}
                      aria-pressed={!preview24h}
                      className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold transition-colors ${
                        !preview24h
                          ? 'bg-white text-slate-900 shadow-hairline'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      12H
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreview24h(true)}
                      aria-pressed={preview24h}
                      className={`px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold transition-colors ${
                        preview24h
                          ? 'bg-white text-slate-900 shadow-hairline'
                          : 'text-slate-500 hover:text-slate-800'
                      }`}
                    >
                      24H
                    </button>
                  </div>
                </div>

                {/* LiveClock display */}
                <div className="px-6 py-8 border-b border-slate-100 bg-slate-50/40">
                  <LiveClock
                    use24Hour={preview24h}
                    size="md"
                    showDate
                    showSeconds
                  />
                </div>

                {/* Real workspace status readout */}
                <div className="p-5 space-y-4">
                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <span className="font-medium text-slate-600">Today&apos;s Focus Goal</span>
                      <span className="font-mono font-semibold tabular-nums text-slate-900">
                        {formatDuration(totals.todaySeconds)} / {settings.dailyGoalHours}h
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-primary-600 rounded-full transition-all duration-500"
                        style={{ width: `${goalPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2.5">
                      <p className="font-mono text-base font-semibold tabular-nums text-slate-900">
                        {totals.todaySessions}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Sessions</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2.5">
                      <p className="font-mono text-base font-semibold tabular-nums text-slate-900">
                        {streak.currentStreak}d
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Streak</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2.5">
                      <p className="font-mono text-base font-semibold tabular-nums text-slate-900">
                        {subjects.length}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">Subjects</p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <Link
                      to="/clock"
                      className="text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
                    >
                      Open fullscreen clock
                    </Link>
                    <Link
                      to="/focus"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary-600 hover:text-primary-700 transition-colors"
                    >
                      Launch {settings.pomodoroMinutes}:00 Pomodoro
                      <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Two-Mode Architecture Comparison ─────────────────────── */}
      <section className="py-16 sm:py-20 bg-white border-b border-slate-200/80" id="modes">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-primary-600 mb-2">
              Two Modes
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-3">
              Start locally in seconds. Upgrade to Group Study whenever you want.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              FocusClock never forces an account for solo work. When you sign in later, your
              Personal Mode subjects, sessions, and tasks merge automatically into your account.
            </p>
          </div>

          <div className="grid md:grid-cols-2 gap-6">
            {/* Personal Mode Card */}
            <div className="bg-[#F8FAFC] border border-slate-200/90 rounded-2xl p-6 sm:p-8 flex flex-col">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center">
                  <HardDrive
                    className="w-5 h-5 text-slate-700"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
                <span className="badge-slate font-mono text-[11px]">NO LOGIN REQUIRED</span>
              </div>

              <h3 className="font-display text-xl font-bold text-slate-900 mb-1.5">
                Personal Mode
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Everything you need for distraction-free individual study, persisted directly in
                your browser&apos;s local storage.
              </p>

              <ul className="space-y-2.5 mb-8 flex-1">
                {personalBullets.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <Check
                      className="w-4 h-4 text-emerald-600 flex-shrink-0 mt-0.5"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <Link to="/focus" className="btn-secondary w-full py-2.5">
                Start in Personal Mode
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>

            {/* Group Mode Card */}
            <div className="bg-white border border-primary-200 rounded-2xl p-6 sm:p-8 shadow-card flex flex-col">
              <div className="flex items-center justify-between gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-primary-50 border border-primary-100 flex items-center justify-center">
                  <Cloud
                    className="w-5 h-5 text-primary-600"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
                <span className="badge-blue font-mono text-[11px]">CLOUD SYNC &amp; SOCIAL</span>
              </div>

              <h3 className="font-display text-xl font-bold text-slate-900 mb-1.5">
                Group Mode
              </h3>
              <p className="text-sm text-slate-600 leading-relaxed mb-6">
                Full MongoDB cloud persistence plus real-time private study rooms and
                privacy-filtered accountability with friends.
              </p>

              <ul className="space-y-2.5 mb-8 flex-1">
                {groupBullets.map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-slate-700">
                    <Check
                      className="w-4 h-4 text-primary-600 flex-shrink-0 mt-0.5"
                      strokeWidth={2}
                      aria-hidden="true"
                    />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>

              <Link to="/register" className="btn-primary w-full py-2.5">
                Create Group Account
                <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* ─── Feature Grid ─────────────────────────────────────────── */}
      <section className="py-16 sm:py-20 border-b border-slate-200/80" id="features">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-primary-600 mb-2">
              Capabilities
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-3">
              Designed like an instrument, not a noisy dashboard.
            </h2>
            <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
              Every tool connects to the same study log—so timers, planner tasks, analytics,
              and study rooms stay continuously in sync.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {features.map((f) => (
              <Link
                key={f.title}
                to={f.to}
                className="group bg-white border border-slate-200/80 rounded-2xl p-6 shadow-card transition-all duration-150 hover:border-slate-300 hover:shadow-card-hover flex flex-col"
              >
                <div className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center justify-center mb-4 group-hover:bg-primary-50 group-hover:border-primary-100 transition-colors">
                  <f.icon
                    className="w-4.5 h-4.5 w-[18px] h-[18px] text-slate-700 group-hover:text-primary-600 transition-colors"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </div>
                <h3 className="font-display font-semibold text-base text-slate-900 mb-2">
                  {f.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed flex-1">
                  {f.description}
                </p>
                <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary-600 group-hover:text-primary-700">
                  Open tool
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* ─── How It Works ─────────────────────────────────────────── */}
      <section className="py-16 sm:py-20 bg-white border-b border-slate-200/80" id="how-it-works">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-primary-600 mb-2">
              Workflow
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Three steps from opening the tab to logged progress.
            </h2>
          </div>

          <div className="grid md:grid-cols-3 gap-6">
            {steps.map((step) => (
              <div
                key={step.index}
                className="bg-[#F8FAFC] border border-slate-200/80 rounded-2xl p-6"
              >
                <span className="inline-block font-mono text-xs font-semibold tabular-nums text-primary-600 bg-primary-50 border border-primary-100 rounded-md px-2 py-0.5 mb-4">
                  {step.index}
                </span>
                <h3 className="font-display font-semibold text-base text-slate-900 mb-2">
                  {step.title}
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Final Action Band ────────────────────────────────────── */}
      <section className="py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="bg-white border border-slate-200/90 rounded-2xl p-8 sm:p-10 shadow-card flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-widest text-slate-500 mb-2">
                <Sliders className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                Ready when you are
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mb-2">
                Begin your next focus block cleanly.
              </h2>
              <p className="text-sm sm:text-base text-slate-600">
                Open the timer immediately without an account, or register to invite friends into
                a private study room.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 flex-shrink-0">
              <Link to="/focus" className="btn-primary px-5 py-3">
                <Play className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                Start Studying Now
              </Link>
              <Link to="/register" className="btn-secondary px-5 py-3">
                Create Group Account
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
