import React from 'react'
import {
  Compass,
  Library,
  ListMusic,
  Music2,
  Pause,
  Play,
  Search,
  Settings,
  SkipForward
} from 'lucide-react'
import { usePlayerStore, type NavTab } from '@renderer/store/player-store'

interface MobileBottomDockProps {
  imeOpen?: boolean
  isTinyWidth?: boolean
}

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Compass }> = [
  { id: 'discover', label: '发现', icon: Compass },
  { id: 'search', label: '搜索', icon: Search },
  { id: 'library', label: '曲库', icon: Library },
  { id: 'settings', label: '设置', icon: Settings }
]

/**
 * Flex-flow bottom dock (Mini Player Capsule + Tab Bar).
 * Participates in normal flex column layout so scrolling content never gets occluded
 * by fixed magic offsets, and automatically collapses when IME soft keyboard opens.
 */
export const MobileBottomDock: React.FC<MobileBottomDockProps> = ({
  imeOpen = false,
  isTinyWidth = false
}) => {
  const activeTab = usePlayerStore((s) => s.activeTab)
  const previousTab = usePlayerStore((s) => s.previousTab)
  const setActiveTab = usePlayerStore((s) => s.setActiveTab)
  const currentTrack = usePlayerStore((s) => s.currentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const currentTimeMs = usePlayerStore((s) => s.currentTimeMs)
  const durationMs = usePlayerStore((s) => s.durationMs)
  const togglePlay = usePlayerStore((s) => s.togglePlay)
  const playNext = usePlayerStore((s) => s.playNext)
  const setFullscreenLyrics = usePlayerStore((s) => s.setFullscreenLyrics)
  const isQueueOpen = usePlayerStore((s) => s.isQueueOpen)
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen)
  const themeMode = usePlayerStore((s) => s.themeMode)

  if (imeOpen) return null

  const isLight = themeMode === 'light'
  const progress = durationMs > 0 ? Math.min(100, (currentTimeMs / durationMs) * 100) : 0
  const highlightedTab =
    activeTab === 'playlist' || activeTab === 'recent'
      ? previousTab === 'search'
        ? 'search'
        : previousTab === 'library' || activeTab === 'recent'
          ? 'library'
          : 'discover'
      : activeTab

  return (
    <div
      className="w-full shrink-0 z-20 border-t backdrop-blur-2xl transition-colors"
      style={{
        backgroundColor: 'var(--bg-playerbar)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      {/* Mini Now-Playing Bar */}
      <div className="safe-px-3 pt-2 pb-1">
        <div
          onClick={() => currentTrack && setFullscreenLyrics(true)}
          className={`relative overflow-hidden rounded-2xl border px-2.5 py-2 flex items-center justify-between gap-2.5 transition-colors ${
            currentTrack ? 'cursor-pointer active:scale-[0.99]' : ''
          }`}
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)'
          }}
        >
          {/* Thin top progress indicator */}
          {currentTrack && (
            <div className="absolute inset-x-0 top-0 h-[2px] bg-black/10 dark:bg-white/10">
              <div
                className="h-full bg-[#fa2d48] transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <div
              className="w-10 h-10 rounded-xl overflow-hidden border shrink-0 flex items-center justify-center"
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
                <Music2 className="w-4 h-4" style={{ color: 'var(--text-muted)' }} />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div
                className="text-[13px] font-semibold truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {currentTrack ? currentTrack.name : '点击歌单或演示体验歌词'}
              </div>
              <div
                className="text-[11px] truncate"
                style={{ color: 'var(--text-muted)' }}
              >
                {currentTrack
                  ? currentTrack.artists.join(' / ')
                  : 'Qore Music · 1:1 逐字流光'}
              </div>
            </div>
          </div>

          <div
            className="flex items-center gap-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => void togglePlay()}
              disabled={!currentTrack}
              aria-label={isPlaying ? '暂停' : '播放'}
              className={`w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-35 transition-transform active:scale-90 ${
                isLight ? 'bg-[#1d1d1f] text-white' : 'bg-white text-black'
              }`}
            >
              {isPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>

            {!isTinyWidth && (
              <button
                type="button"
                onClick={() => void playNext()}
                disabled={!currentTrack}
                aria-label="下一首"
                className="w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-35 active:scale-90"
                style={{ color: 'var(--text-primary)' }}
              >
                <SkipForward className="w-4 h-4 fill-current" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setQueueOpen(!isQueueOpen)}
              aria-label="播放队列"
              className={`w-9 h-9 rounded-full flex items-center justify-center active:scale-90 ${
                isQueueOpen ? 'text-[#fa2d48]' : ''
              }`}
              style={!isQueueOpen ? { color: 'var(--text-secondary)' } : undefined}
            >
              <ListMusic className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Tab Navigation */}
      <nav
        className="safe-px-3 safe-pb-2 pt-0.5 grid grid-cols-4 gap-1"
        aria-label="主导航"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon
          const active = highlightedTab === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[46px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors active:scale-95 ${
                active ? 'text-[#fa2d48]' : ''
              }`}
              style={!active ? { color: 'var(--text-muted)' } : undefined}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="text-[10px] font-semibold leading-none">{item.label}</span>
            </button>
          )
        })}
      </nav>
    </div>
  )
}
