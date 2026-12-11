import React, { useMemo } from 'react'
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Maximize2,
  Captions,
  Music2,
  X
} from 'lucide-react'
import { usePlayerStore } from '@renderer/store/player-store'

export const MiniPlayerView: React.FC = () => {
  const currentTrack = usePlayerStore((s) => s.currentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const currentTimeMs = usePlayerStore((s) => s.currentTimeMs)
  const durationMs = usePlayerStore((s) => s.durationMs)
  const lyrics = usePlayerStore((s) => s.lyrics)
  const desktopLyricsOpen = usePlayerStore((s) => s.desktopLyricsOpen)
  const themeMode = usePlayerStore((s) => s.themeMode)

  const togglePlay = usePlayerStore((s) => s.togglePlay)
  const playPrev = usePlayerStore((s) => s.playPrev)
  const playNext = usePlayerStore((s) => s.playNext)
  const seek = usePlayerStore((s) => s.seek)
  const toggleMiniMode = usePlayerStore((s) => s.toggleMiniMode)
  const toggleDesktopLyrics = usePlayerStore((s) => s.toggleDesktopLyrics)

  const isLight = themeMode === 'light'
  const progress = durationMs > 0 ? Math.min(100, (currentTimeMs / durationMs) * 100) : 0

  const activeLineText = useMemo(() => {
    if (!lyrics?.lines?.length) return ''
    const line =
      lyrics.lines.find(
        (l) => !l.isBG && currentTimeMs >= l.startTime && currentTimeMs <= l.endTime + 400
      ) ||
      [...lyrics.lines]
        .reverse()
        .find((l) => !l.isBG && currentTimeMs >= l.startTime)
    return line ? line.words.map((w) => w.word).join('') : ''
  }, [lyrics, currentTimeMs])

  return (
    <div
      className="app-drag h-screen w-screen backdrop-blur-2xl border flex flex-col justify-between p-3.5 select-none overflow-hidden transition-colors"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        color: 'var(--text-primary)'
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="w-14 h-14 rounded-xl overflow-hidden border shadow-md shrink-0"
          style={{
            backgroundColor: 'var(--bg-pill)',
            borderColor: 'var(--border-subtle)'
          }}
        >
          {currentTrack?.album.coverUrl ? (
            <img
              src={currentTrack.album.coverUrl}
              alt={currentTrack.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center"
              style={{ color: 'var(--text-muted)' }}
            >
              <Music2 className="w-6 h-6" />
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold truncate">
            {currentTrack ? currentTrack.name : 'Qore Music'}
          </div>
          <div
            className="text-[11px] truncate"
            style={{ color: 'var(--text-muted)' }}
          >
            {currentTrack ? currentTrack.artists.join(' / ') : '未在播放'}
          </div>
          {activeLineText && (
            <div className="text-[11px] font-medium text-[#fa2d48] truncate mt-1">
              {activeLineText}
            </div>
          )}
        </div>

        <div className="app-no-drag flex items-center gap-1 self-start">
          <button
            onClick={() => void toggleMiniMode(false)}
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
            style={{ color: 'var(--text-secondary)' }}
            title="退出迷你窗口"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => window.qppleAPI?.window.close()}
            className="w-7 h-7 rounded-lg flex items-center justify-center hover:!text-white hover:bg-[#fa2d48] transition-colors"
            style={{ color: 'var(--text-secondary)' }}
            title="关闭"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        className={`app-no-drag w-full h-1.5 rounded-full cursor-pointer overflow-hidden ${
          isLight ? 'bg-black/10' : 'bg-white/15'
        }`}
        onClick={(e) => {
          if (!durationMs) return
          const rect = e.currentTarget.getBoundingClientRect()
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
          seek(Math.round(ratio * durationMs))
        }}
      >
        <div
          className="h-full bg-[#fa2d48] rounded-full"
          style={{ width: `${progress}%` }}
        />
      </div>

      <div className="app-no-drag flex items-center justify-between px-1">
        <button
          onClick={() => void toggleDesktopLyrics()}
          className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 transition-colors ${
            desktopLyricsOpen
              ? 'bg-[#fa2d48]/15 text-[#fa2d48]'
              : 'hover:bg-black/5 dark:hover:bg-white/10'
          }`}
          style={!desktopLyricsOpen ? { color: 'var(--text-secondary)' } : undefined}
          title="悬浮桌面歌词"
        >
          <Captions className="w-3.5 h-3.5" />
          <span>词</span>
        </button>

        <div className="flex items-center gap-5">
          <button
            onClick={() => void playPrev()}
            className="opacity-80 hover:opacity-100"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>
          <button
            onClick={() => void togglePlay()}
            disabled={!currentTrack}
            className={`w-8 h-8 rounded-full flex items-center justify-center shadow-md disabled:opacity-40 ${
              isLight ? 'bg-[#1d1d1f] text-white' : 'bg-white text-black'
            }`}
          >
            {isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current ml-0.5" />
            )}
          </button>
          <button
            onClick={() => void playNext()}
            className="opacity-80 hover:opacity-100"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>
        </div>

        <button
          onClick={() => void toggleMiniMode(false)}
          className="px-2 py-1 rounded-md text-[11px] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          style={{ color: 'var(--text-secondary)' }}
        >
          完整窗口
        </button>
      </div>
    </div>
  )
}
