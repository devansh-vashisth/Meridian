import { useState, useEffect, useRef, useCallback } from 'react'

/**
 * useStopwatch — drift-free stopwatch using Date.now() deltas.
 * Exposes elapsed (ms), elapsedSeconds (s), running, laps, start, pause, reset, lap.
 */
export function useStopwatch() {
  const [elapsed, setElapsed] = useState(0) // ms
  const [running, setRunning] = useState(false)
  const [laps, setLaps] = useState([])
  const startTimeRef = useRef(null)
  const baseElapsedRef = useRef(0)
  const rafRef = useRef(null)

  const tick = useCallback(() => {
    if (startTimeRef.current !== null) {
      setElapsed(baseElapsedRef.current + (Date.now() - startTimeRef.current))
      rafRef.current = requestAnimationFrame(tick)
    }
  }, [])

  const start = useCallback(() => {
    if (startTimeRef.current !== null) return
    startTimeRef.current = Date.now()
    setRunning(true)
    rafRef.current = requestAnimationFrame(tick)
  }, [tick])

  const pause = useCallback(() => {
    if (startTimeRef.current !== null) {
      const next = baseElapsedRef.current + (Date.now() - startTimeRef.current)
      baseElapsedRef.current = next
      startTimeRef.current = null
      setElapsed(next)
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    setRunning(false)
  }, [])

  const reset = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current)
      rafRef.current = null
    }
    startTimeRef.current = null
    baseElapsedRef.current = 0
    setElapsed(0)
    setRunning(false)
    setLaps([])
  }, [])

  const lap = useCallback(() => {
    const currentElapsed =
      startTimeRef.current !== null
        ? baseElapsedRef.current + (Date.now() - startTimeRef.current)
        : baseElapsedRef.current

    setLaps((prev) => {
      const prevTotal = prev.length > 0 ? prev[prev.length - 1].total : 0
      const lapTime = Math.max(0, currentElapsed - prevTotal)
      return [...prev, { lap: prev.length + 1, split: lapTime, total: currentElapsed }]
    })
  }, [])

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  return {
    elapsed,
    elapsedSeconds: Math.floor(elapsed / 1000),
    running,
    laps,
    start,
    pause,
    reset,
    lap,
  }
}

/**
 * useCountdown — drift-free countdown timer using Date.now() end timestamp.
 * Accurately snapshots remaining seconds on pause and exposes elapsedSeconds.
 */
export function useCountdown(initialSeconds = 5 * 60) {
  const [totalSeconds, setTotalSeconds] = useState(initialSeconds)
  const [remaining, setRemaining] = useState(initialSeconds)
  const [running, setRunning] = useState(false)
  const [finished, setFinished] = useState(false)
  const endTimeRef = useRef(null)
  const intervalRef = useRef(null)

  const clearTimer = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const tick = useCallback(() => {
    if (endTimeRef.current === null) return
    const left = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000))
    setRemaining(left)
    if (left <= 0) {
      clearTimer()
      endTimeRef.current = null
      setRunning(false)
      setFinished(true)
    }
  }, [clearTimer])

  const start = useCallback(
    (seconds) => {
      const secs = seconds ?? remaining
      if (secs <= 0) return
      clearTimer()
      endTimeRef.current = Date.now() + secs * 1000
      setRemaining(secs)
      setFinished(false)
      setRunning(true)
      intervalRef.current = setInterval(tick, 200)
    },
    [remaining, tick, clearTimer]
  )

  const pause = useCallback(() => {
    if (endTimeRef.current !== null) {
      const left = Math.max(0, Math.ceil((endTimeRef.current - Date.now()) / 1000))
      setRemaining(left)
      endTimeRef.current = null
    }
    clearTimer()
    setRunning(false)
  }, [clearTimer])

  const reset = useCallback(
    (newSeconds) => {
      clearTimer()
      const secs = newSeconds ?? totalSeconds
      setTotalSeconds(secs)
      setRemaining(secs)
      setRunning(false)
      setFinished(false)
      endTimeRef.current = null
    },
    [totalSeconds, clearTimer]
  )

  const setDuration = useCallback(
    (secs) => {
      clearTimer()
      const validSecs = Math.max(0, Number(secs) || 0)
      setTotalSeconds(validSecs)
      setRemaining(validSecs)
      setRunning(false)
      setFinished(false)
      endTimeRef.current = null
    },
    [clearTimer]
  )

  useEffect(() => {
    return () => clearTimer()
  }, [clearTimer])

  return {
    remaining,
    elapsedSeconds: Math.max(0, totalSeconds - remaining),
    running,
    finished,
    totalSeconds,
    start,
    pause,
    reset,
    setDuration,
  }
}

/**
 * Format ms to HH:MM:SS.cc or MM:SS.cc string.
 */
export function formatMs(ms) {
  const totalMs = Math.max(0, Math.floor(Number(ms) || 0))
  const cs = Math.floor((totalMs % 1000) / 10)
  const secs = Math.floor(totalMs / 1000) % 60
  const mins = Math.floor(totalMs / 60000) % 60
  const hrs = Math.floor(totalMs / 3600000)
  const pad = (n) => String(n).padStart(2, '0')
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}.${pad(cs)}`
  return `${pad(mins)}:${pad(secs)}.${pad(cs)}`
}

/**
 * Format seconds to HH:MM:SS (when >= 1 hour) or MM:SS.
 */
export function formatSeconds(secs) {
  const total = Math.max(0, Math.floor(Number(secs) || 0))
  const hrs = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const s = total % 60
  const pad = (n) => String(n).padStart(2, '0')
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(s)}`
  return `${pad(mins)}:${pad(s)}`
}
