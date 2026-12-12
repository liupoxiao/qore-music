import React from 'react'
import {
  Minus,
  Square,
  X,
  QrCode,
  Disc3,
  PictureInPicture2,
  Sun,
  Moon
} from 'lucide-react'
import { usePlayerStore } from '@renderer/store/player-store'

interface TitleBarProps {
  onOpenCookieModal: () => void
  showWindowControls?: boolean
}

export const TitleBar: React.FC<TitleBarProps> = ({
  onOpenCookieModal,
  showWindowControls = true
}) => {
  const account = usePlayerStore((s) => s.account)
  const themeMode = usePlayerStore((s) => s.themeMode)
  const toggleThemeMode = usePlayerStore((s) => s.toggleThemeMode)
  const toggleMiniMode = usePlayerStore((s) => s.toggleMiniMode)
  const isLight = themeMode === 'light'

  return (
    <header
      className="app-drag w-full backdrop-blur-xl border-b shrink-0 z-30 transition-colors safe-pt-0"
      style={{
        backgroundColor: 'var(--bg-titlebar)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      <div className="h-11 w-full flex items-center justify-between safe-px-4 gap-2">
      <div className="flex items-center gap-2.5">
        <div className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#fa2d48] via-[#ec4899] to-[#7c3aed] flex items-center justify-center shadow-md shadow-pink-500/20">
          <Disc3 className="w-3.5 h-3.5 text-white" />
        </div>
        <span
          className="text-[13px] font-semibold tracking-tight"
          style={{ color: 'var(--text-primary)' }}
        >
          Qore Music
        </span>
      </div>

      <div className="app-no-drag flex items-center gap-1.5">
        <button
          onClick={onOpenCookieModal}
          className={`flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
            account.loggedIn
              ? isLight
                ? 'bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 border border-emerald-600/25'
                : 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 border border-emerald-500/25'
              : 'hover:opacity-90 border'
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
              alt=""
              className="w-4 h-4 rounded-full object-cover"
            />
          ) : (
            <QrCode className="w-3.5 h-3.5" />
          )}
          <span>{account.loggedIn ? account.nickname : '扫码登录 QQ 音乐'}</span>
        </button>

        <div
          className="w-px h-4 mx-1"
          style={{ backgroundColor: 'var(--border-subtle)' }}
        />

        <button
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect()
            toggleThemeMode({
              x: rect.left + rect.width / 2,
              y: rect.top + rect.height / 2
            })
          }}
          aria-label="切换深色/浅色主题"
          title={isLight ? '切换至深色模式' : '切换至浅色模式'}
          className="w-8 h-7 rounded-md flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10 active:scale-90"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span className="relative w-3.5 h-3.5 flex items-center justify-center">
            <Sun
              className={`w-3.5 h-3.5 absolute transition-all duration-300 ease-out ${
                isLight
                  ? 'opacity-0 -rotate-90 scale-50'
                  : 'opacity-100 rotate-0 scale-100'
              }`}
            />
            <Moon
              className={`w-3.5 h-3.5 absolute transition-all duration-300 ease-out ${
                isLight
                  ? 'opacity-100 rotate-0 scale-100'
                  : 'opacity-0 rotate-90 scale-50'
              }`}
            />
          </span>
        </button>

        {showWindowControls && (
          <>
            <button
              onClick={() => void toggleMiniMode(true)}
              aria-label="迷你悬浮窗"
              title="切换迷你悬浮窗模式"
              className="w-8 h-7 rounded-md flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => window.qppleAPI?.window.minimize()}
              aria-label="最小化"
              className="w-8 h-7 rounded-md flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            <button
              onClick={() => window.qppleAPI?.window.maximize()}
              aria-label="最大化"
              className="w-8 h-7 rounded-md flex items-center justify-center transition-colors hover:bg-black/5 dark:hover:bg-white/10"
              style={{ color: 'var(--text-secondary)' }}
            >
              <Square className="w-3 h-3" />
            </button>

            <button
              onClick={() => window.qppleAPI?.window.close()}
              aria-label="关闭"
              className="w-8 h-7 rounded-md flex items-center justify-center transition-colors hover:!text-white hover:bg-[#fa2d48]"
              style={{ color: 'var(--text-secondary)' }}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
      </div>
    </header>
  )
}
