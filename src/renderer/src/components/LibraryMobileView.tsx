import React from 'react'
import { ChevronRight, Clock, Heart, ListMusic, Loader2, QrCode, Sparkles } from 'lucide-react'
import { usePlayerStore } from '@renderer/store/player-store'

interface LibraryMobileViewProps {
  onOpenCookieModal: () => void
}

export const LibraryMobileView: React.FC<LibraryMobileViewProps> = ({
  onOpenCookieModal
}) => {
  const account = usePlayerStore((s) => s.account)
  const userPlaylists = usePlayerStore((s) => s.userPlaylists)
  const isLoadingLibrary = usePlayerStore((s) => s.isLoadingLibrary)
  const recentTracks = usePlayerStore((s) => s.recentTracks)
  const openPlaylist = usePlayerStore((s) => s.openPlaylist)
  const setActiveTab = usePlayerStore((s) => s.setActiveTab)
  const playDemo = usePlayerStore((s) => s.playDemo)

  return (
    <div className="space-y-5">
      {/* Account Summary Card */}
      <section
        className="rounded-2xl border p-4 flex items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {account.loggedIn && account.avatarUrl ? (
            <img
              src={account.avatarUrl}
              alt={account.nickname || ''}
              className="w-11 h-11 rounded-full object-cover border shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-[#fa2d48]/15 text-[#fa2d48] flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold truncate">
              {account.loggedIn ? account.nickname || 'QQ 音乐用户' : '未连接 QQ 音乐账号'}
            </div>
            <div className="text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {account.loggedIn
                ? `已同步 ${userPlaylists.length} 个歌单`
                : '登录后同步「我喜欢」与自建歌单'}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenCookieModal}
          className="px-3.5 py-2 rounded-xl bg-[#fa2d48] text-white text-xs font-semibold shrink-0 active:scale-95 transition-transform"
        >
          {account.loggedIn ? '账号管理' : '立即登录'}
        </button>
      </section>

      {/* Quick Access Row */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setActiveTab('recent')}
          className="p-3.5 rounded-2xl border flex items-center justify-between gap-2 text-left active:scale-[0.99] transition-transform"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)'
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
              <Clock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">最近播放</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {recentTracks.length} 首
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
        </button>

        <button
          type="button"
          onClick={() => void playDemo()}
          className="p-3.5 rounded-2xl border flex items-center justify-between gap-2 text-left active:scale-[0.99] transition-transform"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)'
          }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#fa2d48]/15 text-[#fa2d48] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold truncate">AMLL 演示</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                1:1 逐字歌词
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
        </button>
      </div>

      {/* User Playlists */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold tracking-tight">我的歌单</h3>

        {!account.loggedIn ? (
          <div
            className="py-10 px-4 rounded-2xl border border-dashed text-center text-xs"
            style={{
              borderColor: 'var(--border-strong)',
              color: 'var(--text-muted)'
            }}
          >
            登录后即可在这里浏览「我喜欢」与你的 QQ 音乐自建歌单
          </div>
        ) : isLoadingLibrary ? (
          <div
            className="py-10 flex items-center justify-center gap-2 text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>正在同步歌单...</span>
          </div>
        ) : userPlaylists.length === 0 ? (
          <div
            className="py-10 text-center text-xs"
            style={{ color: 'var(--text-muted)' }}
          >
            暂无公开自建歌单
          </div>
        ) : (
          <div className="space-y-2">
            {userPlaylists.map((pl) => (
              <button
                key={pl.id}
                type="button"
                onClick={() => void openPlaylist(pl)}
                className="w-full p-2.5 rounded-2xl border flex items-center gap-3 text-left transition-colors active:scale-[0.99]"
                style={{
                  backgroundColor: 'var(--bg-card)',
                  borderColor: 'var(--border-subtle)'
                }}
              >
                <div
                  className="w-12 h-12 rounded-xl overflow-hidden shrink-0 border flex items-center justify-center"
                  style={{
                    backgroundColor: 'var(--bg-pill)',
                    borderColor: 'var(--border-subtle)'
                  }}
                >
                  {pl.coverUrl ? (
                    <img
                      src={pl.coverUrl}
                      alt={pl.title}
                      className="w-full h-full object-cover"
                    />
                  ) : pl.kind === 'liked' ? (
                    <Heart className="w-5 h-5 text-[#fa2d48] fill-[#fa2d48]" />
                  ) : (
                    <ListMusic className="w-5 h-5" style={{ color: 'var(--text-muted)' }} />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold truncate">{pl.title}</div>
                  {pl.subtitle && (
                    <div
                      className="text-xs truncate mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {pl.subtitle}
                    </div>
                  )}
                </div>

                <ChevronRight
                  className="w-4 h-4 shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                />
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  )
}
