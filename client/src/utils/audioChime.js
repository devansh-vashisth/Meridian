/**
 * Zero-dependency Web Audio synthesizer for timer chimes and ambient study soundscapes.
 */

let sharedAudioCtx = null

function getAudioContext() {
  if (typeof window === 'undefined') return null
  const Ctx = window.AudioContext || window.webkitAudioContext
  if (!Ctx) return null

  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new Ctx()
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {})
  }
  return sharedAudioCtx
}

/**
 * Plays a gentle notification chime when a study interval finishes.
 * Supported choices: 'bell' (singing bowl), 'digital' (soft two-tone ping), 'bell2' (classic dual strike)
 */
export function playChime(choice = 'bell') {
  const ctx = getAudioContext()
  if (!ctx) return

  const now = ctx.currentTime

  if (choice === 'digital') {
    const notes = [
      { freq: 880, start: 0, duration: 0.16, peak: 0.14 },
      { freq: 1174.66, start: 0.14, duration: 0.32, peak: 0.16 },
    ]
    for (const note of notes) {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(note.freq, now + note.start)

      gain.gain.setValueAtTime(0.0001, now + note.start)
      gain.gain.linearRampToValueAtTime(note.peak, now + note.start + 0.015)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.start + note.duration)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + note.start)
      osc.stop(now + note.start + note.duration + 0.04)
    }
    return
  }

  if (choice === 'bell2') {
    const strikes = [0, 0.28]
    for (const offset of strikes) {
      const partials = [
        { freq: 659.25, peak: 0.15, decay: 1.1 },
        { freq: 1318.51, peak: 0.06, decay: 0.7 },
        { freq: 1975.53, peak: 0.025, decay: 0.45 },
      ]
      for (const p of partials) {
        const osc = ctx.createOscillator()
        const gain = ctx.createGain()
        osc.type = 'sine'
        osc.frequency.setValueAtTime(p.freq, now + offset)

        gain.gain.setValueAtTime(0.0001, now + offset)
        gain.gain.linearRampToValueAtTime(p.peak, now + offset + 0.012)
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + p.decay)

        osc.connect(gain)
        gain.connect(ctx.destination)
        osc.start(now + offset)
        osc.stop(now + offset + p.decay + 0.05)
      }
    }
    return
  }

  // Default: 'bell' — warm harmonic singing bowl
  const partials = [
    { freq: 528, peak: 0.16, decay: 2.2 },
    { freq: 792, peak: 0.055, decay: 1.5 },
    { freq: 1056, peak: 0.035, decay: 1.1 },
  ]
  for (const p of partials) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(p.freq, now)

    gain.gain.setValueAtTime(0.0001, now)
    gain.gain.linearRampToValueAtTime(p.peak, now + 0.025)
    gain.gain.exponentialRampToValueAtTime(0.0001, now + p.decay)

    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(now)
    osc.stop(now + p.decay + 0.05)
  }
}

function createNoiseBuffer(ctx, type = 'white', durationSec = 4) {
  const sampleRate = ctx.sampleRate
  const length = Math.floor(sampleRate * durationSec)
  const buffer = ctx.createBuffer(1, length, sampleRate)
  const output = buffer.getChannelData(0)

  if (type === 'brown') {
    let lastOut = 0
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1
      lastOut = (lastOut + 0.02 * white) / 1.02
      output[i] = Math.max(-1, Math.min(1, lastOut * 3.5))
    }
  } else {
    // Pink-ish noise using Paul Kellet's filter approximation
    let b0 = 0
    let b1 = 0
    let b2 = 0
    let b3 = 0
    let b4 = 0
    let b5 = 0
    let b6 = 0
    for (let i = 0; i < length; i += 1) {
      const white = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + white * 0.0555179
      b1 = 0.99332 * b1 + white * 0.0750759
      b2 = 0.969 * b2 + white * 0.153852
      b3 = 0.8665 * b3 + white * 0.3104856
      b4 = 0.55 * b4 + white * 0.5329522
      b5 = -0.7616 * b5 - white * 0.016898
      output[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06
      b6 = white * 0.115926
    }
  }
  return buffer
}

/**
 * Creates an ambient soundscape controller supporting 'rain', 'brown', and 'drone'.
 */
export function createAmbientPlayer() {
  let playing = false
  let preset = null
  let currentVolume = 0.35
  let masterGain = null
  let activeNodes = []

  const cleanupNodes = () => {
    for (const node of activeNodes) {
      try {
        if (typeof node.stop === 'function') node.stop()
      } catch {
        // Already stopped
      }
      try {
        node.disconnect()
      } catch {
        // Already disconnected
      }
    }
    activeNodes = []
    if (masterGain) {
      try {
        masterGain.disconnect()
      } catch {
        // Ignore
      }
      masterGain = null
    }
  }

  const stop = () => {
    const ctx = sharedAudioCtx
    if (masterGain && ctx && ctx.state === 'running') {
      try {
        const now = ctx.currentTime
        masterGain.gain.cancelScheduledValues(now)
        masterGain.gain.setValueAtTime(masterGain.gain.value, now)
        masterGain.gain.linearRampToValueAtTime(0.0001, now + 0.15)
        const oldNodes = activeNodes
        const oldGain = masterGain
        activeNodes = []
        masterGain = null
        playing = false
        preset = null
        setTimeout(() => {
          for (const node of oldNodes) {
            try {
              if (typeof node.stop === 'function') node.stop()
              node.disconnect()
            } catch {
              // Ignore
            }
          }
          try {
            oldGain.disconnect()
          } catch {
            // Ignore
          }
        }, 180)
        return
      } catch {
        // Fall through to hard cleanup
      }
    }
    cleanupNodes()
    playing = false
    preset = null
  }

  const start = (nextPreset = 'rain', volume = currentVolume) => {
    const ctx = getAudioContext()
    if (!ctx) return false

    if (playing) {
      cleanupNodes()
    }

    const parsedVol = Number(volume)
    const clampedVol = Math.max(0, Math.min(1, Number.isFinite(parsedVol) ? parsedVol : 0.35))
    currentVolume = clampedVol

    const gainNode = ctx.createGain()
    const now = ctx.currentTime
    gainNode.gain.setValueAtTime(0.0001, now)
    gainNode.connect(ctx.destination)
    masterGain = gainNode

    if (nextPreset === 'brown') {
      const source = ctx.createBufferSource()
      source.buffer = createNoiseBuffer(ctx, 'brown', 5)
      source.loop = true

      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.setValueAtTime(420, now)

      source.connect(lowpass)
      lowpass.connect(gainNode)
      source.start(now)

      gainNode.gain.linearRampToValueAtTime(clampedVol * 0.45, now + 0.3)
      activeNodes = [source, lowpass]
    } else if (nextPreset === 'drone') {
      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.setValueAtTime(520, now)
      lowpass.connect(gainNode)

      const freqs = [110, 164.81, 220, 329.63]
      const levels = [0.22, 0.14, 0.1, 0.05]
      const nodes = [lowpass]

      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator()
        const oscGain = ctx.createGain()
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle'
        osc.frequency.setValueAtTime(f, now)
        oscGain.gain.setValueAtTime(levels[idx], now)
        osc.connect(oscGain)
        oscGain.connect(lowpass)
        osc.start(now)
        nodes.push(osc, oscGain)
      })

      // Subtle slow LFO modulating filter frequency
      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.type = 'sine'
      lfo.frequency.setValueAtTime(0.08, now)
      lfoGain.gain.setValueAtTime(90, now)
      lfo.connect(lfoGain)
      lfoGain.connect(lowpass.frequency)
      lfo.start(now)
      nodes.push(lfo, lfoGain)

      gainNode.gain.linearRampToValueAtTime(clampedVol * 0.32, now + 0.5)
      activeNodes = nodes
    } else {
      // 'rain' — sculpted pink noise with gentle rain-like filter movement
      const source = ctx.createBufferSource()
      source.buffer = createNoiseBuffer(ctx, 'pink', 5)
      source.loop = true

      const highpass = ctx.createBiquadFilter()
      highpass.type = 'highpass'
      highpass.frequency.setValueAtTime(260, now)

      const lowpass = ctx.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.setValueAtTime(2600, now)

      const lfo = ctx.createOscillator()
      const lfoGain = ctx.createGain()
      lfo.type = 'sine'
      lfo.frequency.setValueAtTime(0.15, now)
      lfoGain.gain.setValueAtTime(320, now)
      lfo.connect(lfoGain)
      lfoGain.connect(lowpass.frequency)

      source.connect(highpass)
      highpass.connect(lowpass)
      lowpass.connect(gainNode)

      source.start(now)
      lfo.start(now)

      gainNode.gain.linearRampToValueAtTime(clampedVol * 0.65, now + 0.3)
      activeNodes = [source, highpass, lowpass, lfo, lfoGain]
    }

    playing = true
    preset = nextPreset
    return true
  }

  const setVolume = (v) => {
    const clamped = Math.max(0, Math.min(1, Number(v) || 0))
    currentVolume = clamped
    if (masterGain && sharedAudioCtx && sharedAudioCtx.state === 'running') {
      const scale = preset === 'drone' ? 0.32 : preset === 'brown' ? 0.45 : 0.65
      const now = sharedAudioCtx.currentTime
      masterGain.gain.cancelScheduledValues(now)
      masterGain.gain.setValueAtTime(masterGain.gain.value, now)
      masterGain.gain.linearRampToValueAtTime(Math.max(0.0001, clamped * scale), now + 0.08)
    }
  }

  return {
    start,
    stop,
    setVolume,
    isPlaying: () => playing,
    currentPreset: () => preset,
    getVolume: () => currentVolume,
  }
}

export const ambientAudio = createAmbientPlayer()
