import { useEffect } from 'react'
import { usePlayerStore } from '@renderer/store/player-store'
import { audioEngine } from '@renderer/engine/audio-engine'
import { MediaPlayback } from '@mobile/native-plugins'
import { isAndroidNative } from '@mobile/platform-env'

/**
 * Bridges player state to:
 * 1) Windows 10/11 SMTC via Chromium `navigator.mediaSession` (throttled to 1Hz)
 * 2) Windows Taskbar Thumbnail Toolbar (`system.updatePlaybackState`)
 * 3) Global Keyboard Shortcuts (`system.onMediaCommand`)
 * 4) Real-time Desktop Floating Lyrics (`desktopLyrics.sync` at 30fps only when open)
 */
export function useWindowsSystemBridge(): void {
  const currentTrack = usePlayerStore((s) => s.currentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const durationMs = usePlayerStore((s) => s.durationMs)
  const isSeekingPulse = usePlayerStore((s) => s.isSeekingPulse)
  const lyrics = usePlayerStore((s) => s.lyrics)
  const showTranslation = usePlayerStore((s) => s.showTranslation)
  const desktopLyricsOpen = usePlayerStore((s) => s.desktopLyricsOpen)

  // 1. Register MediaSession action handlers + IPC global hotkey listener
  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.setActionHandler('play', () => {
        const s = usePlayerStore.getState()
        if (!s.isPlaying) void s.togglePlay()
      })
      navigator.mediaSession.setActionHandler('pause', () => {
        const s = usePlayerStore.getState()
        if (s.isPlaying) void s.togglePlay()
      })
      navigator.mediaSession.setActionHandler('previoustrack', () => {
        void usePlayerStore.getState().playPrev()
      })
      navigator.mediaSession.setActionHandler('nexttrack', () => {
        void usePlayerStore.getState().playNext()
      })
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          usePlayerStore.getState().seek(Math.round(details.seekTime * 1000))
        }
      })
    }

    const offCmd = window.qppleAPI?.system.onMediaCommand((cmd) => {
      const s = usePlayerStore.getState()
      if (cmd === 'play') {
        if (!s.isPlaying) void s.togglePlay()
      } else if (cmd === 'pause') {
        if (s.isPlaying) void s.togglePlay()
      } else if (cmd === 'toggle-play') {
        void s.togglePlay()
      } else if (cmd === 'prev') {
        void s.playPrev()
      } else if (cmd === 'next') {
        void s.playNext()
      }
    })

    const offDesktopState = window.qppleAPI?.desktopLyrics.onStateChange((st) => {
      usePlayerStore.setState({
        desktopLyricsOpen: st.open,
        desktopLyricsLocked: st.locked
      })
    })

    const onNativeSeek = (ev: Event) => {
      const detail = (ev as CustomEvent<{ positionMs?: number }>).detail
      if (typeof detail?.positionMs === 'number') {
        usePlayerStore.getState().seek(Math.round(detail.positionMs))
      }
    }
    window.addEventListener('qore:native-seek', onNativeSeek)

    return () => {
      offCmd?.()
      offDesktopState?.()
      window.removeEventListener('qore:native-seek', onNativeSeek)
    }
  }, [])

  // 2. Sync SMTC & Android Foreground MediaSession Metadata
  useEffect(() => {
    if ('mediaSession' in navigator) {
      if (!currentTrack) {
        navigator.mediaSession.metadata = null
      } else {
        const artwork =
          currentTrack.album.coverUrl && currentTrack.album.coverUrl.startsWith('http')
            ? [{ src: currentTrack.album.coverUrl, sizes: '800x800', type: 'image/jpeg' }]
            : []

        navigator.mediaSession.metadata = new MediaMetadata({
          title: currentTrack.name,
          artist: currentTrack.artists.join(' / '),
          album: currentTrack.album.name || 'Qore Music',
          artwork
        })
      }
    }

    if (isAndroidNative()) {
      if (!currentTrack) {
        void MediaPlayback.stop().catch(() => {})
      } else {
        void MediaPlayback.updateMetadata({
          title: currentTrack.name,
          artist: currentTrack.artists.join(' / '),
          album: currentTrack.album.name || 'Qore Music',
          coverUrl: currentTrack.album.coverUrl || '',
          durationMs: currentTrack.durationMs || durationMs || 0
        }).catch(() => {})
      }
    }
  }, [currentTrack, durationMs])

  // 3. Sync Playback State to SMTC, Windows Taskbar & Android Notification
  useEffect(() => {
    if ('mediaSession' in navigator) {
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused'
    }
    window.qppleAPI?.system.updatePlaybackState(isPlaying)
    if (isAndroidNative() && currentTrack) {
      void MediaPlayback.updatePlaybackState({
        isPlaying,
        positionMs: Math.round(audioEngine.getPreciseTimeMs()),
        durationMs: durationMs || currentTrack.durationMs || 0
      }).catch(() => {})
    }
  }, [isPlaying, currentTrack, durationMs, isSeekingPulse])

  // 4. Low-overhead 1Hz Position Update for Web MediaSession (Android MediaSessionCompat interpolates natively)
  useEffect(() => {
    const hasMedia = 'mediaSession' in navigator
    if (!hasMedia || !isPlaying || durationMs <= 0) return
    const updatePos = () => {
      const posMs = Math.max(0, audioEngine.getPreciseTimeMs())
      const durSec = durationMs / 1000
      const posSec = Math.min(durSec, posMs / 1000)
      try {
        navigator.mediaSession.setPositionState({
          duration: durSec,
          playbackRate: 1,
          position: posSec
        })
      } catch {
        // Ignore transient invalid position state
      }
    }
    updatePos()
    const timer = setInterval(updatePos, 1000)
    return () => clearInterval(timer)
  }, [isPlaying, durationMs, currentTrack])

  // 5. Dedicated 30fps Desktop Floating Lyrics Sync (only runs when desktop lyrics window is open)
  useEffect(() => {
    if (!desktopLyricsOpen || !window.qppleAPI) return
    const mainLines = lyrics?.lines.filter((l) => !l.isBG) ?? []

    const pushFrame = () => {
      const nowMs = audioEngine.getPreciseTimeMs()
      let activeIdx = -1
      for (let i = 0; i < mainLines.length; i++) {
        if (nowMs >= mainLines[i].startTime) {
          activeIdx = i
        } else {
          break
        }
      }
      const currentLine = activeIdx >= 0 ? mainLines[activeIdx] : null
      const nextLine =
        activeIdx + 1 < mainLines.length ? mainLines[activeIdx + 1] : null

      window.qppleAPI.desktopLyrics.sync({
        trackName: currentTrack?.name ?? '',
        artists: currentTrack?.artists.join(' / ') ?? '',
        currentTimeMs: nowMs,
        isPlaying,
        currentLine,
        nextLine,
        showTranslation
      })
    }

    pushFrame()
    if (!isPlaying) return
    const timer = setInterval(pushFrame, 33)
    return () => clearInterval(timer)
  }, [desktopLyricsOpen, lyrics, currentTrack, isPlaying, showTranslation])
}
