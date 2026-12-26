import { Link } from 'react-router-dom'
import { Play, Pause } from 'lucide-react'
import { useStudy } from '../context/StudyContext'
import { formatSeconds } from '../hooks/useTimer'

/**
 * Compact header pill showing active global focus timer when navigating away from /focus.
 */
export default function ActiveTimerPill() {
  const { timer, subjects, startTimer, pauseTimer } = useStudy()

  const isActive = timer.running || timer.elapsedSeconds > 0
  if (!isActive) return null

  const activeSubject =
    subjects.find(
      (s) =>
        s.id === timer.subjectId ||
        s._id === timer.subjectId ||
        s.clientSubjectId === timer.subjectId
    ) || subjects[0]

  const isBreak = timer.kind === 'pomodoro' && timer.phase !== 'pomodoro'
  const displayTime =
    timer.kind === 'stopwatch'
      ? formatSeconds(timer.elapsedSeconds)
      : formatSeconds(timer.remainingSeconds)

  const progressPct =
    timer.kind === 'stopwatch' || !timer.totalSeconds
      ? 0
      : Math.min(100, Math.max(0, (timer.elapsedSeconds / timer.totalSeconds) * 100))

  const dotColor = timer.running
    ? isBreak
      ? 'bg-amber-500'
      : 'bg-emerald-500'
    : 'bg-amber-400'

  const label = isBreak
    ? timer.phase === 'longBreak'
      ? 'Long Break'
      : 'Short Break'
    : activeSubject?.name || 'Focus'

  return (
    <div className="inline-flex items-center bg-white border border-slate-200/90 rounded-xl shadow-hairline overflow-hidden">
      <Link
        to="/focus"
        className="relative flex items-center gap-2.5 pl-3 pr-2.5 py-1.5 hover:bg-slate-50 transition-colors"
        title="Return to Focus Timer"
      >
        <span className="relative flex h-2 w-2 flex-shrink-0" aria-hidden="true">
          {timer.running && (
            <span
              className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-60 ${dotColor}`}
            />
          )}
          <span className={`relative inline-flex rounded-full h-2 w-2 ${dotColor}`} />
        </span>

        <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
          {displayTime}
        </span>

        <span className="hidden sm:inline-flex items-center gap-1.5 text-xs text-slate-600 max-w-[120px]">
          <span
            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
            style={{ backgroundColor: isBreak ? '#d97706' : activeSubject?.color || '#2563eb' }}
            aria-hidden="true"
          />
          <span className="truncate">{label}</span>
        </span>

        {timer.kind !== 'stopwatch' && (
          <span
            className="absolute bottom-0 left-0 right-0 h-[2px] bg-slate-100"
            aria-hidden="true"
          >
            <span
              className={`block h-full transition-all duration-300 ${
                isBreak ? 'bg-amber-500' : 'bg-primary-600'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </span>
        )}
      </Link>

      <div className="w-px h-5 bg-slate-200/80" aria-hidden="true" />

      <button
        type="button"
        onClick={timer.running ? pauseTimer : startTimer}
        aria-label={timer.running ? 'Pause active timer' : 'Resume active timer'}
        className="px-2 py-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors"
      >
        {timer.running ? (
          <Pause className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Play className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
    </div>
  )
}
