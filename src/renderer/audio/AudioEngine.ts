import { EQUALIZER_BANDS_HZ, Track } from '@core/types/media';

export interface EqualizerConfig {
  enabled: boolean;
  preampDb: number;
  gains: number[]; // 10 bands
}

/**
 * High-precision Web Audio API + HTML5 Audio Engine:
 * - Monotonic VSync-interpolated clock (`getPreciseTimeMs()`) for 60/120/144/240Hz word-by-word lyrics
 * - 10-band real-time BiquadFilterNode Equalizer (31Hz..16kHz) + Preamp
 * - Smooth Crossfade / AutoMix gain ramp with clean reset
 * - Windows SMTC & macOS Now Playing MediaSession metadata
 */
export class QoreAudioEngine {
  private audio: HTMLAudioElement;
  private directAudio: HTMLAudioElement;
  private usingDirectAudio = false;
  private ctx: AudioContext | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private preampNode: GainNode | null = null;
  private eqNodes: BiquadFilterNode[] = [];
  private masterGain: GainNode | null = null;

  private eqConfig: EqualizerConfig = {
    enabled: false,
    preampDb: 0,
    gains: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
  };

  private anchorMediaMs = 0;
  private anchorPerfMs = 0;
  private isPlayingState = false;
  private crossfadeSeconds = 0;
  private currentVolume = 0.82;
  private fallbackDurationMs = 240_000;
  private manualSeekMs = 0;
  private hasSource = false;
  private loadSeq = 0;

  public onEnded?: () => void;
  public onTimeUpdate?: (currentMs: number, durationMs: number) => void;
  public onPlayStateChange?: (playing: boolean) => void;
  public onError?: (message: string) => void;

  constructor() {
    this.audio = new Audio();
    this.audio.crossOrigin = 'anonymous';
    this.audio.preload = 'auto';
    this.audio.muted = false;

    // Non-CORS fallback element in case a third-party redirect CDN lacks CORS headers
    this.directAudio = new Audio();
    this.directAudio.preload = 'auto';
    this.directAudio.muted = false;

    const bindEvents = (el: HTMLAudioElement, isDirect: boolean) => {
      el.addEventListener('playing', () => {
        if (this.usingDirectAudio !== isDirect) return;
        this.isPlayingState = true;
        this.syncClockAnchor();
        this.onPlayStateChange?.(true);
      });
      el.addEventListener('pause', () => {
        if (this.usingDirectAudio !== isDirect) return;
        this.isPlayingState = false;
        this.syncClockAnchor();
        if (!el.ended) {
          this.onPlayStateChange?.(false);
        }
      });
      el.addEventListener('seeked', () => {
        if (this.usingDirectAudio !== isDirect) return;
        this.syncClockAnchor();
      });
      el.addEventListener('loadedmetadata', () => {
        if (this.usingDirectAudio !== isDirect) return;
        this.onTimeUpdate?.(el.currentTime * 1000, this.getDurationMs());
      });
      el.addEventListener('durationchange', () => {
        if (this.usingDirectAudio !== isDirect) return;
        this.onTimeUpdate?.(el.currentTime * 1000, this.getDurationMs());
      });
      el.addEventListener('ended', () => {
        if (this.usingDirectAudio !== isDirect) return;
        this.isPlayingState = false;
        this.onPlayStateChange?.(false);
        this.onEnded?.();
      });
      el.addEventListener('timeupdate', () => {
        if (this.usingDirectAudio !== isDirect || !this.hasSource) return;
        this.syncClockAnchor();
        this.onTimeUpdate?.(el.currentTime * 1000, this.getDurationMs());
      });
      el.addEventListener('error', () => {
        if (this.usingDirectAudio !== isDirect || !this.hasSource) return;
        // If WebAudio CORS element failed, seamlessly retry without CORS taint
        if (!isDirect && this.audio.src) {
          const fallbackSrc = this.audio.src;
          this.usingDirectAudio = true;
          this.directAudio.volume = this.currentVolume;
          this.directAudio.muted = false;
          this.directAudio.src = fallbackSrc;
          void this.directAudio.play().catch(() => {
            this.isPlayingState = false;
            this.hasSource = false;
            this.onPlayStateChange?.(false);
            this.onError?.('音频流加载失败，请检查网络连接或音源登录状态');
          });
          return;
        }
        this.isPlayingState = false;
        this.hasSource = false;
        this.onPlayStateChange?.(false);
        this.onError?.('音频流加载失败，请检查网络连接或音源登录状态');
      });
    };

    bindEvents(this.audio, false);
    bindEvents(this.directAudio, true);
  }

  private activeElement(): HTMLAudioElement {
    return this.usingDirectAudio ? this.directAudio : this.audio;
  }

  hasLoadedSource(): boolean {
    const el = this.activeElement();
    return this.hasSource && Boolean(el.src);
  }

  private ensureAudioGraph() {
    if (this.ctx) return;
    const AudioCtx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.sourceNode = this.ctx.createMediaElementSource(this.audio);
    this.preampNode = this.ctx.createGain();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 1;

    this.eqNodes = EQUALIZER_BANDS_HZ.map((freq, idx) => {
      const filter = this.ctx!.createBiquadFilter();
      filter.type = idx === 0 ? 'lowshelf' : idx === EQUALIZER_BANDS_HZ.length - 1 ? 'highshelf' : 'peaking';
      filter.frequency.value = freq;
      filter.Q.value = 1.4;
      filter.gain.value = 0;
      return filter;
    });

    let chain: AudioNode = this.sourceNode;
    chain.connect(this.preampNode);
    chain = this.preampNode;
    for (const node of this.eqNodes) {
      chain.connect(node);
      chain = node;
    }
    chain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
    this.applyEq();
  }

  private syncClockAnchor() {
    const el = this.activeElement();
    this.anchorMediaMs = this.hasSource ? el.currentTime * 1000 : this.manualSeekMs;
    this.anchorPerfMs = performance.now();
  }

  /** Monotonic VSync-interpolated playback position in milliseconds. */
  getPreciseTimeMs(): number {
    if (!this.hasSource) {
      return this.manualSeekMs;
    }
    const el = this.activeElement();
    if (!this.isPlayingState) {
      return el.currentTime * 1000;
    }
    const elapsed = performance.now() - this.anchorPerfMs;
    const interpolated = this.anchorMediaMs + elapsed;
    const rawMs = el.currentTime * 1000;
    if (Math.abs(interpolated - rawMs) > 160) {
      this.syncClockAnchor();
      return rawMs;
    }
    return Math.max(0, interpolated);
  }

  getDurationMs(): number {
    const el = this.activeElement();
    return Number.isFinite(el.duration) && el.duration > 0
      ? el.duration * 1000
      : this.fallbackDurationMs;
  }

  setVolume(vol: number) {
    this.currentVolume = Math.max(0, Math.min(1, vol));
    this.audio.volume = this.currentVolume;
    this.audio.muted = false;
    this.directAudio.volume = this.currentVolume;
    this.directAudio.muted = false;
  }

  setCrossfadeSeconds(sec: number) {
    this.crossfadeSeconds = Math.max(0, Math.min(12, sec));
  }

  setEqualizer(config: EqualizerConfig) {
    this.eqConfig = { ...config, gains: [...config.gains] };
    this.applyEq();
  }

  private applyEq() {
    if (!this.ctx || !this.preampNode) return;
    const linearPreamp = this.eqConfig.enabled ? Math.pow(10, this.eqConfig.preampDb / 20) : 1;
    this.preampNode.gain.setTargetAtTime(linearPreamp, this.ctx.currentTime, 0.02);
    this.eqNodes.forEach((node, i) => {
      const gainDb = this.eqConfig.enabled ? (this.eqConfig.gains[i] ?? 0) : 0;
      node.gain.setTargetAtTime(gainDb, this.ctx!.currentTime, 0.02);
    });
  }

  async loadAndPlay(track: Track, streamUrl: string | null): Promise<boolean> {
    const seq = ++this.loadSeq;
    this.fallbackDurationMs = track.durationMs > 0 ? track.durationMs : 269_000;
    this.manualSeekMs = 0;
    this.updateMediaSession(track);

    if (!streamUrl) {
      this.hasSource = false;
      this.isPlayingState = false;
      this.audio.pause();
      this.directAudio.pause();
      this.audio.removeAttribute('src');
      this.directAudio.removeAttribute('src');
      this.audio.load();
      this.directAudio.load();
      this.onPlayStateChange?.(false);
      this.onTimeUpdate?.(0, this.fallbackDurationMs);
      return false;
    }

    this.directAudio.pause();
    this.directAudio.removeAttribute('src');
    this.usingDirectAudio = false;

    this.ensureAudioGraph();
    if (this.ctx?.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }

    this.audio.muted = false;
    this.audio.volume = this.currentVolume;

    if (this.masterGain && this.ctx) {
      this.masterGain.gain.cancelScheduledValues(this.ctx.currentTime);
      if (this.crossfadeSeconds > 0) {
        this.masterGain.gain.setValueAtTime(0.08, this.ctx.currentTime);
        this.masterGain.gain.linearRampToValueAtTime(1, this.ctx.currentTime + Math.min(this.crossfadeSeconds, 3));
      } else {
        this.masterGain.gain.setValueAtTime(1, this.ctx.currentTime);
      }
    }

    this.hasSource = true;
    this.audio.src = streamUrl;
    this.audio.currentTime = 0;

    try {
      await this.audio.play();
      if (seq !== this.loadSeq) return false;
      if (this.ctx?.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
      return true;
    } catch (err: any) {
      if (seq !== this.loadSeq || err?.name === 'AbortError') {
        return false;
      }
      // Retry once without CORS constraint before failing
      try {
        this.audio.pause();
        this.usingDirectAudio = true;
        this.directAudio.muted = false;
        this.directAudio.volume = this.currentVolume;
        this.directAudio.src = streamUrl;
        this.directAudio.currentTime = 0;
        await this.directAudio.play();
        return seq === this.loadSeq;
      } catch (err2: any) {
        if (seq !== this.loadSeq || err2?.name === 'AbortError') {
          return false;
        }
        this.hasSource = false;
        this.isPlayingState = false;
        this.onPlayStateChange?.(false);
        this.onError?.('音频流播放失败，请检查音源权限或切换到其他曲目');
        return false;
      }
    }
  }

  async togglePlayPause(): Promise<boolean> {
    const el = this.activeElement();
    if (!this.hasSource || !el.src) {
      return false;
    }
    if (!this.usingDirectAudio) {
      this.ensureAudioGraph();
      if (this.ctx?.state === 'suspended') {
        await this.ctx.resume().catch(() => {});
      }
    }
    if (el.paused) {
      try {
        await el.play();
        return true;
      } catch {
        this.onPlayStateChange?.(false);
        return false;
      }
    }
    el.pause();
    return false;
  }

  pause() {
    if (this.hasSource) {
      this.audio.pause();
      this.directAudio.pause();
    }
    this.isPlayingState = false;
    this.onPlayStateChange?.(false);
  }

  seekToMs(ms: number) {
    const clamped = Math.max(0, Math.min(ms, this.getDurationMs()));
    this.manualSeekMs = clamped;
    if (this.hasSource) {
      this.activeElement().currentTime = clamped / 1000;
    }
    this.syncClockAnchor();
    this.onTimeUpdate?.(clamped, this.getDurationMs());
  }

  private updateMediaSession(track: Track) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artists.map((a) => a.name).join(' / '),
        album: track.album.title,
        artwork: track.coverUrl ? [{ src: track.coverUrl, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
    } catch {}
  }
}
