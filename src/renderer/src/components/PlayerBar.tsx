import React from 'react'
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Maximize2,
  Music2,
  Repeat,
  Repeat1,
  Shuffle,
  ListMusic,
  Captions
} from 'lucide-react'
import { usePlayerStore } from '@renderer/store/player-store'
import { QualitySelector } from '@renderer/components/QualitySelector'

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return `${min}:${sec.toString().padStart(2, '0')}`
}

const PlayerBarScrubber: React.FC<{ isLight: boolean }> = ({ isLight }) => {
  const currentTimeMs = usePlayerStore((s) => s.currentTimeMs)
  const durationMs = usePlayerStore((s) => s.durationMs)
  const seek = usePlayerStore((s) => s.seek)

  const progress = durationMs > 0 ? Math.min(100, (currentTimeMs / durationMs) * 100) : 0

  return (
    <div
      className="w-full flex items-center gap-2.5 text-[11px] font-mono"
      style={{ color: 'var(--text-muted)' }}
    >
      <span className="w-9 text-right">{formatTime(currentTimeMs)}</span>
      <div
        className={`flex-1 h-1.5 rounded-full cursor-pointer relative group ${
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
          className={`h-full rounded-full transition-colors ${
            isLight
              ? 'bg-[#1d1d1f]/80 group-hover:bg-[#fa2d48]'
              : 'bg-white group-hover:bg-[#fa2d48]'
          }`}
          style={{ width: `${progress}%` }}
        />
      </div>
      <span className="w-9">{formatTime(durationMs)}</span>
    </div>
  )
}

interface PlayerBarProps {
  compactWidth?: boolean
  showDesktopLyrics?: boolean
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  compactWidth = false,
  showDesktopLyrics = true
}) => {
  const currentTrack = usePlayerStore((s) => s.currentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const volume = usePlayerStore((s) => s.volume)
  const playMode = usePlayerStore((s) => s.playMode)
  const activeSourceLabel = usePlayerStore((s) => s.activeSourceLabel)
  const desktopLyricsOpen = usePlayerStore((s) => s.desktopLyricsOpen)
  const queueCount = usePlayerStore((s) => s.queue.length)
  const isQueueOpen = usePlayerStore((s) => s.isQueueOpen)
  const themeMode = usePlayerStore((s) => s.themeMode)

  const togglePlay = usePlayerStore((s) => s.togglePlay)
  const setVolume = usePlayerStore((s) => s.setVolume)
  const playNext = usePlayerStore((s) => s.playNext)
  const playPrev = usePlayerStore((s) => s.playPrev)
  const cyclePlayMode = usePlayerStore((s) => s.cyclePlayMode)
  const toggleDesktopLyrics = usePlayerStore((s) => s.toggleDesktopLyrics)
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen)
  const setFullscreenLyrics = usePlayerStore((s) => s.setFullscreenLyrics)

  const isLight = themeMode === 'light'

  return (
    <footer
      className="min-h-[78px] w-full safe-px-4 safe-pb-0 backdrop-blur-2xl border-t flex items-center justify-between gap-3 lg:gap-6 shrink-0 z-20 transition-colors"
      style={{
        backgroundColor: 'var(--bg-playerbar)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      {/* Track Info */}
      <div className="flex items-center gap-3 basis-[28%] max-w-[280px] min-w-[160px] py-2">
        <button
          onClick={() => currentTrack && setFullscreenLyrics(true)}
          disabled={!currentTrack}
          className="group relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border shadow-md"
          style={{
            backgroundColor: 'var(--bg-pill)',
            borderColor: 'var(--border-subtle)'
          }}
          title="展开 1:1 Apple Music 全屏歌词"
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
              <Music2 className="w-5 h-5" />
            </div>
          )}
          {currentTrack && (
            <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
              <Maximize2 className="w-4 h-4 text-white" />
            </div>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span
              className="text-[13px] font-semibold truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {currentTrack ? currentTrack.name : '未在播放'}
            </span>
            {activeSourceLabel && (
              <span className="px-1.5 py-0.5 rounded bg-[#fa2d48]/15 text-[#fa2d48] text-[9px] font-semibold shrink-0">
                {activeSourceLabel}
              </span>
            )}
          </div>
          <div
            className="text-xs truncate mt-0.5"
            style={{ color: 'var(--text-muted)' }}
          >
            {currentTrack ? currentTrack.artists.join(' / ') : '选择歌单或搜索歌曲开始播放'}
          </div>
        </div>
      </div>

      {/* Playback Controls + Progress */}
      <div className="flex-1 max-w-xl flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-5">
          <button
            onClick={cyclePlayMode}
            className="transition-opacity hover:opacity-100 opacity-75"
            style={{ color: 'var(--text-secondary)' }}
            title={
              playMode === 'list'
                ? '列表循环'
                : playMode === 'single'
                  ? '单曲循环'
                  : '列表随机（不重复）'
            }
          >
            {playMode === 'single' ? (
              <Repeat1 className="w-4 h-4 text-[#fa2d48]" />
            ) : playMode === 'shuffle' ? (
              <Shuffle className="w-4 h-4 text-[#fa2d48]" />
            ) : (
              <Repeat className="w-4 h-4" />
            )}
          </button>

          <button
            onClick={() => void playPrev()}
            className="transition-opacity hover:opacity-100 opacity-80"
            style={{ color: 'var(--text-primary)' }}
            title="上一首"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </button>

          <button
            onClick={() => void togglePlay()}
            disabled={!currentTrack}
            className={`w-9 h-9 rounded-full hover:scale-105 active:scale-95 disabled:opacity-40 transition-transform flex items-center justify-center shadow-md ${
              isLight ? 'bg-[#1d1d1f] text-white' : 'bg-white text-black'
            }`}
            title={isPlaying ? '暂停' : '播放'}
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            onClick={() => void playNext()}
            className="transition-opacity hover:opacity-100 opacity-80"
            style={{ color: 'var(--text-primary)' }}
            title="下一首"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </button>

          <QualitySelector placement="top" variant="bar" />
        </div>

        <PlayerBarScrubber isLight={isLight} />
      </div>

      {/* Volume + Desktop Lyrics + Queue + Fullscreen Lyrics */}
      <div className="flex items-center justify-end gap-1.5 lg:gap-2 basis-[28%] max-w-[290px] min-w-0">
        {!compactWidth && (
          <div className="hidden lg:flex items-center gap-2 w-24">
            <Volume2
              className="w-4 h-4 shrink-0"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => setVolume(parseFloat(e.target.value))}
              className={`w-full h-1 rounded-lg cursor-pointer ${
                isLight ? 'accent-[#1d1d1f] bg-black/15' : 'accent-white bg-white/20'
              }`}
            />
          </div>
        )}

        {showDesktopLyrics && (
          <button
            onClick={() => void toggleDesktopLyrics()}
            className={`p-2 rounded-lg transition-colors ${
              desktopLyricsOpen
                ? 'bg-[#fa2d48]/15 text-[#fa2d48]'
                : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
            style={!desktopLyricsOpen ? { color: 'var(--text-secondary)' } : undefined}
            title="悬浮桌面歌词 (Ctrl+Alt+L)"
          >
            <Captions className="w-4 h-4" />
          </button>
        )}

        <button
          onClick={() => setQueueOpen(!isQueueOpen)}
          className={`relative p-2 rounded-lg transition-colors ${
            isQueueOpen
              ? 'bg-[#fa2d48]/15 text-[#fa2d48]'
              : 'hover:bg-black/5 dark:hover:bg-white/10'
          }`}
          style={!isQueueOpen ? { color: 'var(--text-secondary)' } : undefined}
          title="播放队列"
        >
          <ListMusic className="w-4 h-4" />
          {queueCount > 0 && (
            <span
              className="absolute -top-0.5 -right-0.5 px-1 min-w-[14px] h-[14px] rounded-full text-[9px] font-semibold flex items-center justify-center"
              style={{
                backgroundColor: 'var(--bg-pill)',
                color: 'var(--text-secondary)'
              }}
            >
              {queueCount}
            </span>
          )}
        </button>

        <button
          onClick={() => currentTrack && setFullscreenLyrics(true)}
          disabled={!currentTrack}
          className="px-2.5 lg:px-3 py-1.5 rounded-lg disabled:opacity-35 text-xs font-semibold transition-opacity hover:opacity-85 shrink-0"
          style={{
            backgroundColor: 'var(--bg-pill)',
            color: 'var(--text-primary)'
          }}
        >
          {compactWidth ? '歌词' : '沉浸歌词'}
        </button>
      </div>
    </footer>
  )
}
