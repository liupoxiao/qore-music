import React from 'react'
import { ChevronLeft, Disc3, Moon, QrCode, Sun } from 'lucide-react'
import { usePlayerStore, type NavTab } from '@renderer/store/player-store'

interface MobileTopBarProps {
  onOpenCookieModal: () => void
  compactHeight?: boolean
}

const TAB_TITLES: Record<NavTab, string> = {
  discover: 'Qore Music',
  search: '搜索曲库',
  library: '我的曲库',
  recent: '最近播放',
  playlist: '歌单详情',
  settings: '音源与设置'
}

/**
 * Dedicated top bar positioned OUTSIDE the scroll container so it never collides
 * with system status bar / camera cutout (eliminates sticky top-0 overlap bug).
 */
export const MobileTopBar: React.FC<MobileTopBarProps> = ({
  onOpenCookieModal,
  compactHeight = false
}) => {
  const activeTab = usePlayerStore((s) => s.activeTab)
  const previousTab = usePlayerStore((s) => s.previousTab)
  const setActiveTab = usePlayerStore((s) => s.setActiveTab)
  const activePlaylist = usePlayerStore((s) => s.activePlaylist)
  const account = usePlayerStore((s) => s.account)
  const themeMode = usePlayerStore((s) => s.themeMode)
  const toggleThemeMode = usePlayerStore((s) => s.toggleThemeMode)

  const isLight = themeMode === 'light'
  const isPlaylist = activeTab === 'playlist'

  return (
    <header
      className="w-full shrink-0 z-30 border-b backdrop-blur-xl transition-colors safe-pt-0"
      style={{
        backgroundColor: 'var(--bg-titlebar)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      <div
        className={`w-full flex items-center justify-between gap-2 safe-px-3 ${
          compactHeight ? 'h-10' : 'h-12'
        }`}
      >
        {isPlaylist ? (
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setActiveTab(previousTab || 'discover')}
              className="h-9 pl-1 pr-2.5 rounded-full flex items-center gap-0.5 text-[#fa2d48] text-sm font-semibold active:opacity-70 shrink-0"
              aria-label="返回"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>返回</span>
            </button>
            <span
              className="text-sm font-semibold truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {activePlaylist?.title || '歌单详情'}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-[#fa2d48] via-[#ec4899] to-[#7c3aed] flex items-center justify-center shadow-sm shrink-0">
              <Disc3 className="w-4 h-4 text-white" />
            </div>
            <span
              className="text-[15px] font-bold tracking-tight truncate"
              style={{ color: 'var(--text-primary)' }}
            >
              {TAB_TITLES[activeTab]}
            </span>
          </div>
        )}

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              const rect = e.currentTarget.getBoundingClientRect()
              toggleThemeMode({
                x: rect.left + rect.width / 2,
                y: rect.top + rect.height / 2
              })
            }}
            aria-label="切换深浅色主题"
            className="w-9 h-9 rounded-full flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10 active:scale-90"
            style={{ color: 'var(--text-secondary)' }}
          >
            {isLight ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={onOpenCookieModal}
            className={`h-8 px-2.5 rounded-full text-xs font-medium flex items-center gap-1.5 border transition-colors max-w-[136px] ${
              account.loggedIn
                ? isLight
                  ? 'bg-emerald-500/15 text-emerald-700 border-emerald-600/25'
                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25'
                : ''
            }`}
            style={
              !account.loggedIn
                ? {
                    backgroundColor: 'var(--bg-pill)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }
                : undefined
            }
          >
            {account.loggedIn && account.avatarUrl ? (
              <img
                src={account.avatarUrl}
                alt={account.nickname || ''}
                className="w-4 h-4 rounded-full object-cover shrink-0"
              />
            ) : (
              <QrCode className="w-3.5 h-3.5 shrink-0" />
            )}
            <span className="truncate">
              {account.loggedIn ? account.nickname || '已登录' : '登录'}
            </span>
          </button>
        </div>
      </div>
    </header>
  )
}
