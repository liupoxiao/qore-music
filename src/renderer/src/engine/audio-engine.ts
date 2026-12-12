type TimeListener = (timeMs: number, durationMs: number) => void
type SeekListener = (timeMs: number) => void
type EndedListener = () => void
type ExternalPauseListener = () => void

/**
 * High-precision AudioEngine with monotonic VSync clock interpolation.
 *
 * Why interpolation matters:
 * Chromium's `HTMLAudioElement.currentTime` only advances when WASAPI audio buffers flush
 * (~every 25–45ms), creating staircase jumps on 60Hz/120Hz/144Hz/240Hz monitors.
 * `getPreciseTimeMs()` interpolates smoothly between buffer ticks using `performance.now()`
 * while guaranteeing strict monotonicity so AMLL's SeekDetector never misfires.
 *
 * Meanwhile, Zustand UI listeners (`onTimeUpdate`) are throttled to ~10Hz (100ms)
 * so React never re-renders the UI tree at 144Hz.
 */
class AudioEngine {
  private audio: HTMLAudioElement
  private mode: 'audio' | 'virtual' = 'audio'
  private virtualPlaying = false
  private virtualDurationMs = 0
  private virtualPositionMs = 0
  private virtualLastTick = 0

  // Monotonic interpolation anchors for real HTMLAudioElement
  private lastRawAudioSec = -1
  private anchorAudioMs = 0
  private anchorPerfNow = 0
  private maxEmittedMs = 0

  private uiTimerId: ReturnType<typeof setInterval> | null = null
  private currentUrl = ''
  private intentionalPause = false
  private timeListeners = new Set<TimeListener>()
  private seekListeners = new Set<SeekListener>()
  private endedListeners = new Set<EndedListener>()
  private externalPauseListeners = new Set<ExternalPauseListener>()

  constructor() {
    this.audio = new Audio()
    this.audio.preload = 'auto'
    this.audio.volume = 0.85

    this.audio.addEventListener('ended', () => {
      this.stopUiTimer()
      this.endedListeners.forEach((fn) => fn())
    })

    this.audio.addEventListener('pause', () => {
      const wasIntentional = this.intentionalPause
      this.intentionalPause = false
      if (!wasIntentional && !this.audio.ended && this.mode === 'audio') {
        this.stopUiTimer()
        this.externalPauseListeners.forEach((fn) => fn())
      }
    })

    this.audio.addEventListener('error', () => {
      this.stopUiTimer()
      this.currentUrl = ''
    })

    this.audio.addEventListener('loadedmetadata', () => {
      const dur = Number.isFinite(this.audio.duration) ? this.audio.duration * 1000 : 0
      this.emitTime(this.getPreciseTimeMs(), dur)
    })
  }

  onTimeUpdate(fn: TimeListener): () => void {
    this.timeListeners.add(fn)
    return () => this.timeListeners.delete(fn)
  }

  onSeek(fn: SeekListener): () => void {
    this.seekListeners.add(fn)
    return () => this.seekListeners.delete(fn)
  }

  onEnded(fn: EndedListener): () => void {
    this.endedListeners.add(fn)
    return () => this.endedListeners.delete(fn)
  }

  onExternalPause(fn: ExternalPauseListener): () => void {
    this.externalPauseListeners.add(fn)
    return () => this.externalPauseListeners.delete(fn)
  }

  hasLoadedSource(): boolean {
    if (this.mode === 'virtual') return true
    return Boolean(this.currentUrl && !this.audio.error)
  }

  /**
   * Called directly from AMLL's VSync requestAnimationFrame loop (zero React overhead).
   * Returns strictly monotonic sub-millisecond-smooth playback position in ms.
   */
  getPreciseTimeMs(): number {
    const now = performance.now()

    if (this.mode === 'virtual') {
      if (this.virtualPlaying) {
        const dt = Math.max(0, now - this.virtualLastTick)
        this.virtualLastTick = now
        this.virtualPositionMs += dt
        if (this.virtualDurationMs > 0 && this.virtualPositionMs >= this.virtualDurationMs) {
          this.virtualPositionMs = 0
          this.seekListeners.forEach((fn) => fn(0))
        }
      }
      return this.virtualPositionMs
    }

    const rawSec = this.audio.currentTime
    const rawMs = rawSec * 1000

    if (this.audio.paused || this.audio.ended || this.audio.readyState < 2) {
      this.lastRawAudioSec = rawSec
      this.anchorAudioMs = rawMs
      this.anchorPerfNow = now
      this.maxEmittedMs = rawMs
      return rawMs
    }

    if (rawSec !== this.lastRawAudioSec) {
      this.lastRawAudioSec = rawSec
      this.anchorAudioMs = rawMs
      this.anchorPerfNow = now
    }

    // Extrapolate smoothly up to 65ms (one WASAPI buffer quantum) past the last audio clock sample
    const elapsed = Math.min(65, Math.max(0, now - this.anchorPerfNow))
    const interpolated = this.anchorAudioMs + elapsed * this.audio.playbackRate
    const durMs = Number.isFinite(this.audio.duration)
      ? this.audio.duration * 1000
      : Infinity

    const clamped = Math.min(durMs, Math.max(this.maxEmittedMs, interpolated))
    this.maxEmittedMs = clamped
    return clamped
  }

  getDurationMs(): number {
    if (this.mode === 'virtual') return this.virtualDurationMs
    return Number.isFinite(this.audio.duration) ? this.audio.duration * 1000 : 0
  }

  loadStream(url: string): void {
    this.stopUiTimer()
    this.intentionalPause = true
    this.audio.pause()
    this.intentionalPause = false
    this.mode = 'audio'
    this.virtualPlaying = false
    this.currentUrl = url
    this.resetAnchors(0)
    this.audio.src = url
    this.audio.load()
  }

  loadVirtualDemo(durationMs: number): void {
    this.stopUiTimer()
    this.intentionalPause = true
    this.audio.pause()
    this.intentionalPause = false
    this.currentUrl = ''
    this.audio.removeAttribute('src')
    this.mode = 'virtual'
    this.virtualDurationMs = durationMs
    this.virtualPositionMs = 0
    this.virtualPlaying = false
    this.resetAnchors(0)
    this.emitTime(0, durationMs)
  }

  async play(): Promise<void> {
    if (this.mode === 'virtual') {
      this.virtualPlaying = true
      this.virtualLastTick = performance.now()
      this.startUiTimer()
      return
    }
    this.intentionalPause = false
    await this.audio.play()
    this.resetAnchors(this.audio.currentTime * 1000)
    this.startUiTimer()
  }

  pause(): void {
    if (this.mode === 'virtual') {
      this.virtualPlaying = false
      this.stopUiTimer()
      return
    }
    this.intentionalPause = true
    this.audio.pause()
    this.resetAnchors(this.audio.currentTime * 1000)
    this.stopUiTimer()
  }

  seek(timeMs: number): void {
    const clamped = Math.max(0, timeMs)
    if (this.mode === 'virtual') {
      this.virtualPositionMs = Math.min(clamped, this.virtualDurationMs)
      this.virtualLastTick = performance.now()
      this.resetAnchors(this.virtualPositionMs)
      this.seekListeners.forEach((fn) => fn(this.virtualPositionMs))
      this.emitTime(this.virtualPositionMs, this.virtualDurationMs)
      return
    }
    const targetSec = Number.isFinite(this.audio.duration)
      ? Math.min(clamped / 1000, this.audio.duration)
      : clamped / 1000
    this.audio.currentTime = targetSec
    const actualMs = targetSec * 1000
    this.resetAnchors(actualMs)
    this.seekListeners.forEach((fn) => fn(actualMs))
    this.emitTime(actualMs, this.getDurationMs())
  }

  setVolume(vol: number): void {
    this.audio.volume = Math.max(0, Math.min(1, vol))
  }

  private resetAnchors(ms: number): void {
    this.lastRawAudioSec = ms / 1000
    this.anchorAudioMs = ms
    this.anchorPerfNow = performance.now()
    this.maxEmittedMs = ms
  }

  /**
   * 10Hz (100ms) UI clock for progress bars & timestamps — keeps React main thread completely idle.
   */
  private startUiTimer(): void {
    if (this.uiTimerId !== null) return
    this.uiTimerId = setInterval(() => {
      this.emitTime(this.getPreciseTimeMs(), this.getDurationMs())
    }, 100)
  }

  private stopUiTimer(): void {
    if (this.uiTimerId !== null) {
      clearInterval(this.uiTimerId)
      this.uiTimerId = null
    }
  }

  private emitTime(timeMs: number, durationMs: number): void {
    this.timeListeners.forEach((fn) => fn(timeMs, durationMs))
  }
}

export const audioEngine = new AudioEngine()
