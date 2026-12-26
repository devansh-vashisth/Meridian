import { useEffect, useState } from 'react'

/**
 * Live digital clock component with Swiss horological tabular typography.
 * Props:
 *  - use24Hour: boolean (default false -> 12h with crisp AM/PM badge)
 *  - size: 'sm' | 'md' | 'lg' | 'xl'
 *  - showDate: boolean
 *  - showSeconds: boolean
 *  - timeZone: optional IANA timezone string
 */
const sizeMap = {
  sm: {
    time: 'text-2xl',
    seconds: 'text-lg',
    period: 'text-[10px] px-1.5 py-0.5',
    date: 'text-xs',
  },
  md: {
    time: 'text-4xl sm:text-5xl',
    seconds: 'text-2xl sm:text-3xl',
    period: 'text-xs px-2 py-0.5',
    date: 'text-xs sm:text-sm',
  },
  lg: {
    time: 'text-5xl sm:text-6xl',
    seconds: 'text-3xl sm:text-4xl',
    period: 'text-xs px-2 py-1',
    date: 'text-sm',
  },
  xl: {
    time: 'text-6xl sm:text-8xl',
    seconds: 'text-4xl sm:text-5xl',
    period: 'text-sm px-2.5 py-1',
    date: 'text-base',
  },
}

function getTimeParts(date, use24Hour, timeZone) {
  const options = {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: !use24Hour,
    ...(timeZone ? { timeZone } : {}),
  }

  try {
    const formatter = new Intl.DateTimeFormat('en-US', options)
    const parts = formatter.formatToParts(date)
    let hour = '00'
    let minute = '00'
    let second = '00'
    let dayPeriod = ''

    for (const part of parts) {
      if (part.type === 'hour') hour = part.value
      else if (part.type === 'minute') minute = part.value
      else if (part.type === 'second') second = part.value
      else if (part.type === 'dayPeriod') dayPeriod = part.value.toUpperCase()
    }

    if (use24Hour && hour === '24') hour = '00'
    return { hour, minute, second, dayPeriod }
  } catch {
    const pad = (n) => String(n).padStart(2, '0')
    const rawH = date.getHours()
    const hour = use24Hour ? pad(rawH) : pad(rawH % 12 || 12)
    return {
      hour,
      minute: pad(date.getMinutes()),
      second: pad(date.getSeconds()),
      dayPeriod: use24Hour ? '' : rawH >= 12 ? 'PM' : 'AM',
    }
  }
}

export default function LiveClock({
  use24Hour = false,
  size = 'lg',
  showDate = true,
  showSeconds = true,
  timeZone,
  className = '',
}) {
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(id)
  }, [])

  const s = sizeMap[size] ?? sizeMap.lg
  const { hour, minute, second, dayPeriod } = getTimeParts(now, use24Hour, timeZone)

  const dateStr = now.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    ...(timeZone ? { timeZone } : {}),
  })

  return (
    <div className={`flex flex-col items-center gap-2 ${className}`}>
      <div
        className={`font-mono font-semibold tabular-nums tracking-tight text-slate-900 flex items-baseline leading-none ${s.time}`}
        aria-live="off"
      >
        <span>{hour}</span>
        <span className="text-slate-300 mx-0.5 select-none" aria-hidden="true">
          :
        </span>
        <span>{minute}</span>
        {showSeconds && (
          <>
            <span className="text-slate-300 mx-0.5 select-none" aria-hidden="true">
              :
            </span>
            <span className={`${s.seconds} text-slate-400 font-medium`}>{second}</span>
          </>
        )}
        {!use24Hour && dayPeriod && (
          <span
            className={`${s.period} ml-2.5 self-center font-mono font-semibold tracking-widest text-slate-600 bg-slate-100 border border-slate-200/80 rounded-md`}
          >
            {dayPeriod}
          </span>
        )}
      </div>
      {showDate && (
        <p className={`${s.date} text-slate-500 font-medium tracking-normal`}>{dateStr}</p>
      )}
    </div>
  )
}
