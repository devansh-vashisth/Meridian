import { useState, useEffect, useRef, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Clock as ClockIcon,
  Timer,
  Flag,
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  Globe,
  Check,
  Save,
  ArrowRight,
} from 'lucide-react'
import PageHeader from '../components/PageHeader'
import SectionCard from '../components/SectionCard'
import LiveClock from '../components/LiveClock'
import { useStudy } from '../context/StudyContext'
import { useStopwatch, useCountdown, formatMs, formatSeconds } from '../hooks/useTimer'
import { playChime } from '../utils/audioChime'
import { computeTotals, formatDuration } from '../utils/studyStats'

const WORLD_TIMEZONES = [
  { city: 'New York', region: 'Americas', tz: 'America/New_York' },
  { city: 'London', region: 'Europe', tz: 'Europe/London' },
  { city: 'Paris', region: 'Europe', tz: 'Europe/Paris' },
  { city: 'Dubai', region: 'Middle East', tz: 'Asia/Dubai' },
  { city: 'Tokyo', region: 'Asia', tz: 'Asia/Tokyo' },
  { city: 'Sydney', region: 'Oceania', tz: 'Australia/Sydney' },
]

const COUNTDOWN_PRESETS = [1, 5, 10, 15, 25, 30, 45, 60]

const TABS = [
  { id: 'clock', label: 'Digital Clock', icon: ClockIcon },
  { id: 'stopwatch', label: 'Stopwatch', icon: Flag },
  { id: 'timer', label: 'Timer', icon: Timer },
]

function formatWorldClockParts(date, timeZone, use24Hour) {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: !use24Hour,
    })
    const parts = formatter.formatToParts(date)
    let hour = '00'
    let minute = '00'
    let second = '00'
    let period = ''
    for (const p of parts) {
      if (p.type === 'hour') hour = p.value
      else if (p.type === 'minute') minute = p.value
      else if (p.type === 'second') second = p.value
      else if (p.type === 'dayPeriod') period = p.value.toUpperCase()
    }
    if (use24Hour && hour === '24') hour = '00'

    const dateLabel = date.toLocaleDateString('en-US', {
      timeZone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    })

    return { hour, minute, second, period, dateLabel }
  } catch {
    return { hour: '--', minute: '--', second: '--', period: '', dateLabel: '' }
  }
}

export default function Clock() {
  const { subjects, sessions, settings, updateSettings, logSession, addToast } = useStudy()

  const [activeTab, setActiveTab] = useState('clock')
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [worldNow, setWorldNow] = useState(() => new Date())

  // Stopwatch state & subject logging
  const sw = useStopwatch()
  const [swSubjectId, setSwSubjectId] = useState(() => subjects[0]?.id || 'subj_general')
  const [swNote, setSwNote] = useState('')
  const [swLogging, setSwLogging] = useState(false)
  const swStartedAtRef = useRef(null)

  // Countdown state & subject logging
  const cd = useCountdown(10 * 60)
  const [customMinutes, setCustomMinutes] = useState('10')
  const [cdSubjectId, setCdSubjectId] = useState(() => subjects[0]?.id || 'subj_general')
  const [cdNote, setCdNote] = useState('')
  const [cdLogging, setCdLogging] = useState(false)
  const cdStartedAtRef = useRef(null)
  const cdLoggedCompletionRef = useRef(false)

  const use24Hour = Boolean(settings.use24Hour)
  const localTimeZone = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Local Time'
    } catch {
      return 'Local Time'
    }
  }, [])

  const todayTotals = useMemo(() => computeTotals(sessions, 'today'), [sessions])

  // Keep selected subjects valid if subjects list changes
  useEffect(() => {
    if (subjects.length === 0) return
    if (!subjects.some((s) => s.id === swSubjectId)) {
      setSwSubjectId(subjects[0].id)
    }
    if (!subjects.some((s) => s.id === cdSubjectId)) {
      setCdSubjectId(subjects[0].id)
    }
  }, [subjects, swSubjectId, cdSubjectId])

  // Single 1-second tick for World Clocks grid (updates all cities on the same frame)
  useEffect(() => {
    if (activeTab !== 'clock') return undefined
    setWorldNow(new Date())
    const id = setInterval(() => setWorldNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [activeTab])

  // Sync fullscreen status
  useEffect(() => {
    const handleFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', handleFsChange)
    return () => document.removeEventListener('fullscreenchange', handleFsChange)
  }, [])

  // Auto-chime and auto-log when Countdown Timer reaches 00:00
  useEffect(() => {
    if (!cd.finished) {
      cdLoggedCompletionRef.current = false
      return
    }
    if (cdLoggedCompletionRef.current) return
    cdLoggedCompletionRef.current = true

    if (settings.soundAlerts) {
      playChime(settings.soundChoice || 'bell')
    }

    if (cd.totalSeconds >= 60) {
      const subj = subjects.find((s) => s.id === cdSubjectId) || subjects[0]
      const endMs = Date.now()
      const startMs = cdStartedAtRef.current || endMs - cd.totalSeconds * 1000
      logSession({
        subjectId: subj?.id || cdSubjectId,
        subjectName: subj?.name || 'General',
        subjectColor: subj?.color || '#475569',
        mode: 'timer',
        durationSeconds: cd.totalSeconds,
        taskTitle: cdNote.trim(),
        startedAt: startMs,
        endedAt: endMs,
        completed: true,
      }).then(() => {
        addToast({
          title: 'Timer session logged',
          description: `${formatDuration(cd.totalSeconds)} of ${subj?.name || 'General'} recorded.`,
          variant: 'success',
        })
      })
    }
  }, [
    cd.finished,
    cd.totalSeconds,
    cdSubjectId,
    cdNote,
    subjects,
    settings.soundAlerts,
    settings.soundChoice,
    logSession,
    addToast,
  ])

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {})
    } else {
      document.exitFullscreen?.().catch(() => {})
    }
  }

  const handleFormatChange = (next24) => {
    if (use24Hour !== next24) {
      updateSettings({ use24Hour: next24 })
    }
  }

  // Stopwatch handlers
  const handleStopwatchStart = () => {
    if (sw.elapsed === 0) {
      swStartedAtRef.current = Date.now()
    }
    sw.start()
  }

  const handleStopwatchReset = () => {
    swStartedAtRef.current = null
    sw.reset()
  }

  const handleLogStopwatch = async () => {
    if (sw.elapsedSeconds < 60 || swLogging) return
    setSwLogging(true)
    try {
      const durationSeconds = sw.elapsedSeconds
      sw.pause()
      const subj = subjects.find((s) => s.id === swSubjectId) || subjects[0]
      const endMs = Date.now()
      const startMs = swStartedAtRef.current || endMs - durationSeconds * 1000
      await logSession({
        subjectId: subj?.id || swSubjectId,
        subjectName: subj?.name || 'General',
        subjectColor: subj?.color || '#475569',
        mode: 'stopwatch',
        durationSeconds,
        taskTitle: swNote.trim(),
        startedAt: startMs,
        endedAt: endMs,
        completed: true,
      })
      addToast({
        title: 'Stopwatch session logged',
        description: `${formatDuration(durationSeconds)} saved to ${subj?.name || 'General'}.`,
        variant: 'success',
      })
      setSwNote('')
      swStartedAtRef.current = null
      sw.reset()
    } finally {
      setSwLogging(false)
    }
  }

  // Countdown handlers
  const handleCountdownPreset = (mins) => {
    cdLoggedCompletionRef.current = false
    cdStartedAtRef.current = null
    setCustomMinutes(String(mins))
    cd.setDuration(mins * 60)
  }

  const handleApplyCustomCountdown = (e) => {
    e.preventDefault()
    const mins = Math.max(1, Math.min(480, Math.round(Number(customMinutes) || 10)))
    setCustomMinutes(String(mins))
    cdLoggedCompletionRef.current = false
    cdStartedAtRef.current = null
    cd.setDuration(mins * 60)
  }

  const handleCountdownStart = () => {
    if (cd.remaining === cd.totalSeconds || cd.finished) {
      cdStartedAtRef.current = Date.now()
      cdLoggedCompletionRef.current = false
    }
    cd.start(cd.finished ? cd.totalSeconds : undefined)
  }

  const handleCountdownReset = () => {
    cdStartedAtRef.current = null
    cdLoggedCompletionRef.current = false
    cd.reset()
  }

  const handleManualLogCountdown = async () => {
    if (cd.elapsedSeconds < 60 || cd.finished || cdLogging) return
    setCdLogging(true)
    try {
      const elapsed = cd.elapsedSeconds
      cd.pause()
      const subj = subjects.find((s) => s.id === cdSubjectId) || subjects[0]
      const endMs = Date.now()
      const startMs = cdStartedAtRef.current || endMs - elapsed * 1000
      await logSession({
        subjectId: subj?.id || cdSubjectId,
        subjectName: subj?.name || 'General',
        subjectColor: subj?.color || '#475569',
        mode: 'timer',
        durationSeconds: elapsed,
        taskTitle: cdNote.trim(),
        startedAt: startMs,
        endedAt: endMs,
        completed: true,
      })
      addToast({
        title: 'Timer session logged',
        description: `${formatDuration(elapsed)} saved to ${subj?.name || 'General'}.`,
        variant: 'success',
      })
      setCdNote('')
      cdStartedAtRef.current = null
      cd.reset()
    } finally {
      setCdLogging(false)
    }
  }

  const swSubject = subjects.find((s) => s.id === swSubjectId) || subjects[0]
  const cdSubject = subjects.find((s) => s.id === cdSubjectId) || subjects[0]

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="TIMEKEEPING"
        title="Clock & Timers"
        subtitle="Distraction-free digital clock, live world time zones, and utility timers with optional subject logging."
      >
        <button
          type="button"
          onClick={toggleFullscreen}
          className="btn-secondary text-xs py-2 px-3"
          aria-pressed={isFullscreen}
        >
          {isFullscreen ? (
            <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
          )}
          <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
        </button>
      </PageHeader>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label="Clock utilities"
        className="flex border-b border-slate-200/80 gap-5 overflow-x-auto"
      >
        {TABS.map((t) => {
          const active = activeTab === t.id
          return (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 pb-3 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? 'border-primary-600 text-primary-600'
                  : 'border-transparent text-slate-500 hover:text-slate-900'
              }`}
            >
              <t.icon className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          )
        })}
      </div>

      {/* ─── Tab 1: Distraction-Free Digital Clock & World Clocks ─── */}
      {activeTab === 'clock' && (
        <div className="space-y-6">
          <section className="bg-white border border-slate-200/80 rounded-2xl shadow-card overflow-hidden">
            {/* Instrument Top Bar */}
            <div className="px-5 sm:px-6 py-3.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <Globe className="w-3.5 h-3.5 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-mono font-medium">{localTimeZone}</span>
              </div>

              {/* 12H / 24H Segmented Switch persisted in settings.use24Hour */}
              <div
                className="inline-flex items-center rounded-lg bg-slate-100 p-0.5 border border-slate-200/70"
                role="group"
                aria-label="Clock time format"
              >
                <button
                  type="button"
                  onClick={() => handleFormatChange(false)}
                  aria-pressed={!use24Hour}
                  className={`px-2.5 py-1 rounded-md font-mono text-xs font-semibold transition-colors ${
                    !use24Hour
                      ? 'bg-white text-slate-900 shadow-hairline'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  12H
                </button>
                <button
                  type="button"
                  onClick={() => handleFormatChange(true)}
                  aria-pressed={use24Hour}
                  className={`px-2.5 py-1 rounded-md font-mono text-xs font-semibold transition-colors ${
                    use24Hour
                      ? 'bg-white text-slate-900 shadow-hairline'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  24H
                </button>
              </div>
            </div>

            {/* Hero Clock Surface */}
            <div className="py-12 sm:py-16 px-4 text-center horological-grid">
              <LiveClock use24Hour={use24Hour} size="xl" showDate showSeconds />
            </div>

            {/* Quiet Footer Strip */}
            <div className="px-5 sm:px-6 py-3.5 bg-white border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-slate-500">
                Logged today:{' '}
                <strong className="font-mono font-semibold tabular-nums text-slate-900">
                  {formatDuration(todayTotals.todaySeconds)}
                </strong>
              </span>
              <Link
                to="/focus"
                className="inline-flex items-center gap-1.5 font-semibold text-primary-600 hover:text-primary-700"
              >
                <span>Open Focus Timer</span>
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={2} aria-hidden="true" />
              </Link>
            </div>
          </section>

          {/* World Clocks Grid */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-base font-semibold text-slate-900 flex items-center gap-2">
                <Globe className="w-4 h-4 text-primary-600" strokeWidth={1.75} aria-hidden="true" />
                <span>World Clocks</span>
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                {use24Hour ? '24-hour format' : '12-hour format'} · Live
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {WORLD_TIMEZONES.map((zone) => {
                const parts = formatWorldClockParts(worldNow, zone.tz, use24Hour)
                return (
                  <div
                    key={zone.tz}
                    className="bg-white border border-slate-200/80 rounded-2xl p-4 shadow-card hover:border-slate-300/90 transition-colors flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold text-slate-900 truncate">
                        {zone.city}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                        {parts.dateLabel} · {zone.region}
                      </p>
                    </div>
                    <div className="flex items-baseline gap-1 font-mono tabular-nums flex-shrink-0">
                      <span className="text-lg font-semibold text-slate-900">
                        {parts.hour}:{parts.minute}
                      </span>
                      <span className="text-xs text-slate-400 font-medium">:{parts.second}</span>
                      {!use24Hour && parts.period && (
                        <span className="ml-1 text-[10px] font-semibold text-slate-600 bg-slate-100 border border-slate-200/80 px-1.5 py-0.5 rounded">
                          {parts.period}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {/* ─── Tab 2: Precision Utility Stopwatch with Subject Logging ─── */}
      {activeTab === 'stopwatch' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-5">
            <section className="bg-white border border-slate-200/80 rounded-2xl shadow-card py-10 sm:py-12 px-5 text-center">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 mb-3">
                PRECISION STOPWATCH
              </p>

              <div className="font-mono text-5xl sm:text-7xl font-semibold tabular-nums tracking-tight text-slate-900 my-4 leading-none">
                {formatMs(sw.elapsed)}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5 mt-8">
                {!sw.running ? (
                  <button
                    type="button"
                    onClick={handleStopwatchStart}
                    className="btn-primary px-7 py-3 text-sm"
                  >
                    <Play className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                    <span>{sw.elapsed > 0 ? 'Resume' : 'Start'}</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={sw.pause}
                    className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl font-semibold text-sm bg-slate-900 text-white hover:bg-slate-800 transition-colors"
                  >
                    <Pause className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                    <span>Pause</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={sw.lap}
                  disabled={!sw.running}
                  className="btn-secondary px-5 py-3 text-sm"
                >
                  <Flag className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Lap</span>
                </button>

                <button
                  type="button"
                  onClick={handleStopwatchReset}
                  disabled={!sw.running && sw.elapsed === 0}
                  className="btn-ghost px-4 py-3 text-sm border border-slate-200/80 bg-white hover:text-rose-600"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </section>

            {/* Recorded Laps */}
            {sw.laps.length > 0 && (
              <SectionCard
                title="Recorded Laps"
                subtitle={`${sw.laps.length} ${sw.laps.length === 1 ? 'split' : 'splits'} recorded`}
              >
                <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
                  {[...sw.laps].reverse().map((l) => (
                    <div
                      key={l.lap}
                      className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between text-xs sm:text-sm"
                    >
                      <span className="font-mono font-semibold text-slate-600 tabular-nums">
                        Lap {String(l.lap).padStart(2, '0')}
                      </span>
                      <span className="font-mono font-semibold text-primary-600 tabular-nums">
                        +{formatMs(l.split)}
                      </span>
                      <span className="font-mono text-slate-500 tabular-nums text-xs">
                        {formatMs(l.total)}
                      </span>
                    </div>
                  ))}
                </div>
              </SectionCard>
            )}
          </div>

          {/* Log to Subject Panel */}
          <div className="lg:col-span-4">
            <SectionCard
              title="Log to Subject"
              subtitle="Save elapsed stopwatch time directly into your analytics"
            >
              <div className="space-y-4">
                <div>
                  <label htmlFor="clock-sw-subject" className="form-label">
                    Subject
                  </label>
                  <div className="relative">
                    <span
                      className="w-2.5 h-2.5 rounded-full absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ backgroundColor: swSubject?.color || '#475569' }}
                      aria-hidden="true"
                    />
                    <select
                      id="clock-sw-subject"
                      value={swSubjectId}
                      onChange={(e) => setSwSubjectId(e.target.value)}
                      className="form-input pl-9 text-xs"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="clock-sw-note" className="form-label">
                    Session note <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="clock-sw-note"
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Timed practice exam"
                    value={swNote}
                    onChange={(e) => setSwNote(e.target.value)}
                    className="form-input text-xs py-2"
                  />
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleLogStopwatch}
                    disabled={sw.elapsedSeconds < 60 || swLogging}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm transition-colors ${
                      sw.elapsedSeconds >= 60
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Save className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {swLogging
                        ? 'Logging...'
                        : sw.elapsedSeconds >= 60
                          ? `Log ${formatDuration(sw.elapsedSeconds)} to Subject`
                          : 'Log to Subject (1m min)'}
                    </span>
                  </button>
                  <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                    {sw.elapsedSeconds >= 60
                      ? 'Logging saves this session and resets the stopwatch cleanly.'
                      : 'Run for at least 60 seconds to enable subject logging.'}
                  </p>
                </div>
              </div>
            </SectionCard>
          </div>
        </div>
      )}

      {/* ─── Tab 3: Utility Countdown Timer with Auto-Log & Chime ─── */}
      {activeTab === 'timer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8">
            <section className="bg-white border border-slate-200/80 rounded-2xl shadow-card py-10 sm:py-12 px-5 text-center">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400 mb-3">
                COUNTDOWN TIMER
              </p>

              <div className="font-mono text-6xl sm:text-7xl font-semibold tabular-nums tracking-tight text-slate-900 my-4 leading-none">
                {formatSeconds(cd.remaining)}
              </div>

              {cd.finished && (
                <div
                  role="status"
                  className="inline-flex items-center gap-2 bg-emerald-50 border border-emerald-200/80 text-emerald-800 px-3.5 py-2 rounded-xl text-xs font-semibold mb-4"
                >
                  <Check className="w-3.5 h-3.5 text-emerald-600" strokeWidth={2} aria-hidden="true" />
                  <span>
                    Countdown complete
                    {cd.totalSeconds >= 60 ? ` · Logged to ${cdSubject?.name || 'Subject'}` : '.'}
                  </span>
                </div>
              )}

              {/* Quick Preset Chips */}
              <div className="flex flex-wrap items-center justify-center gap-1.5 mt-4 mb-4 max-w-lg mx-auto">
                {COUNTDOWN_PRESETS.map((mins) => {
                  const active = cd.totalSeconds === mins * 60
                  return (
                    <button
                      key={mins}
                      type="button"
                      disabled={cd.running}
                      onClick={() => handleCountdownPreset(mins)}
                      className={`px-3 py-1.5 rounded-lg font-mono text-xs font-semibold tabular-nums border transition-colors disabled:opacity-50 ${
                        active
                          ? 'bg-primary-600 text-white border-primary-600'
                          : 'bg-white text-slate-700 border-slate-200/80 hover:bg-slate-50 hover:border-slate-300'
                      }`}
                    >
                      {mins}m
                    </button>
                  )
                })}
              </div>

              {/* Custom Minute Input */}
              <form
                onSubmit={handleApplyCustomCountdown}
                className="flex items-center justify-center gap-2 mb-7"
              >
                <label htmlFor="clock-timer-custom" className="text-xs font-medium text-slate-500">
                  Custom:
                </label>
                <input
                  id="clock-timer-custom"
                  type="number"
                  min="1"
                  max="480"
                  disabled={cd.running}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(e.target.value)}
                  className="w-20 px-2.5 py-1.5 bg-white border border-slate-200/90 rounded-lg font-mono text-xs font-semibold tabular-nums text-slate-900 text-center focus:outline-none focus:ring-2 focus:ring-primary-600/20 focus:border-primary-600 disabled:bg-slate-50 disabled:text-slate-400"
                />
                <span className="text-xs text-slate-500">min</span>
                <button
                  type="submit"
                  disabled={cd.running}
                  className="btn-secondary py-1.5 px-3 text-xs rounded-lg"
                >
                  Set
                </button>
              </form>

              {/* Controls */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {!cd.running ? (
                  <button
                    type="button"
                    onClick={handleCountdownStart}
                    disabled={cd.totalSeconds <= 0}
                    className="btn-primary px-7 py-3 text-sm"
                  >
                    <Play className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                    <span>
                      {cd.elapsedSeconds > 0 && !cd.finished ? 'Resume' : 'Start Timer'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={cd.pause}
                    className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl font-semibold text-sm bg-slate-900 text-white hover:bg-slate-800 transition-colors"
                  >
                    <Pause className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
                    <span>Pause</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCountdownReset}
                  className="btn-secondary px-5 py-3 text-sm"
                >
                  <RotateCcw className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                  <span>Reset</span>
                </button>
              </div>
            </section>
          </div>

          {/* Subject Picker & Manual Log */}
          <div className="lg:col-span-4">
            <SectionCard
              title="Subject & Logging"
              subtitle="Auto-logs on finish (1m+) or log early anytime"
            >
              <div className="space-y-4">
                <div>
                  <label htmlFor="clock-timer-subject" className="form-label">
                    Subject
                  </label>
                  <div className="relative">
                    <span
                      className="w-2.5 h-2.5 rounded-full absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ backgroundColor: cdSubject?.color || '#475569' }}
                      aria-hidden="true"
                    />
                    <select
                      id="clock-timer-subject"
                      value={cdSubjectId}
                      onChange={(e) => setCdSubjectId(e.target.value)}
                      className="form-input pl-9 text-xs"
                    >
                      {subjects.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label htmlFor="clock-timer-note" className="form-label">
                    Session note <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="clock-timer-note"
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Chapter review sprint"
                    value={cdNote}
                    onChange={(e) => setCdNote(e.target.value)}
                    className="form-input text-xs py-2"
                  />
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleManualLogCountdown}
                    disabled={cd.elapsedSeconds < 60 || cd.finished || cdLogging}
                    className={`w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-sm transition-colors ${
                      cd.elapsedSeconds >= 60 && !cd.finished
                        ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                        : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Save className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                    <span>
                      {cdLogging
                        ? 'Logging...'
                        : cd.elapsedSeconds >= 60 && !cd.finished
                          ? `Log Session (${formatDuration(cd.elapsedSeconds)})`
                          : 'Log Session'}
                    </span>
                  </button>
                  <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                    Timers of 1 minute or longer automatically chime and log to your selected
                    subject when they reach 00:00.
                  </p>
                </div>
              </div>
            </SectionCard>
          </div>
        </div>
      )}
    </div>
  )
}
