import React, { useEffect, useState } from 'react'
import {
  Search,
  Play,
  Sparkles,
  Compass,
  Clock,
  Heart,
  ListMusic,
  Loader2,
  Crown,
  QrCode,
  Settings
} from 'lucide-react'
import type { PlaylistSummary, Track } from '@shared/types'
import { usePlayerStore } from '@renderer/store/player-store'
import { syncSystemBarAppearance } from '@mobile/capacitor-bridge'
import { useWindowsSystemBridge } from '@renderer/engine/smtc-sync'
import { useViewportLayout } from '@renderer/hooks/useViewportLayout'
import { useAndroidBackHandler } from '@renderer/hooks/useAndroidBackHandler'
import { TitleBar } from '@renderer/components/TitleBar'
import { PlayerBar } from '@renderer/components/PlayerBar'
import { CookieModal } from '@renderer/components/CookieModal'
import { FullscreenLyricsView } from '@renderer/components/FullscreenLyricsView'
import { QueueDrawer } from '@renderer/components/QueueDrawer'
import { MiniPlayerView } from '@renderer/components/MiniPlayerView'
import { SettingsView } from '@renderer/components/SettingsView'
import { MobileTopBar } from '@renderer/components/MobileTopBar'
import { MobileBottomDock } from '@renderer/components/MobileBottomDock'
import { NavigationRail } from '@renderer/components/NavigationRail'
import { LibraryMobileView } from '@renderer/components/LibraryMobileView'

function formatDuration(ms: number): string {
  const totalSec = Math.floor(ms / 1000)
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return `${min}:${sec.toString().padStart(2, '0')}`
}

const QUICK_KEYWORDS = ['周杰伦', '陈奕迅', '林俊杰', '米津玄師', 'Taylor Swift', '陶喆', '邓紫棋']

const TrackTable: React.FC<{
  tracks: Track[]
  currentMid?: string
  onPlay: (track: Track, list: Track[]) => void
}> = React.memo(({ tracks, currentMid, onPlay }) => (
  <div className="space-y-1">
    <div
      className="hidden md:grid grid-cols-[1fr_240px_68px] px-3.5 py-2 text-[11px] font-semibold border-b"
      style={{
        color: 'var(--text-muted)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      <span>歌曲</span>
      <span>专辑</span>
      <span className="text-right">时长</span>
    </div>
    {tracks.map((track, idx) => {
      const isCurrent = currentMid === track.mid
      return (
        <div
          key={`${track.id}-${track.mid}-${idx}`}
          onClick={() => onPlay(track, tracks)}
          className={`group grid grid-cols-[1fr_auto] md:grid-cols-[1fr_240px_68px] items-center px-2.5 md:px-3.5 py-2.5 rounded-xl cursor-pointer transition-colors active:scale-[0.995] ${
            isCurrent
              ? 'bg-[#fa2d48]/15'
              : 'hover:bg-black/[0.045] dark:hover:bg-white/[0.05]'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0 pr-3 md:pr-4">
            <div
              className="relative w-11 h-11 md:w-10 md:h-10 rounded-xl md:rounded-lg overflow-hidden shrink-0 border"
              style={{
                backgroundColor: 'var(--bg-pill)',
                borderColor: 'var(--border-subtle)'
              }}
            >
              {track.album.coverUrl ? (
                <img
                  src={track.album.coverUrl}
                  alt={track.name}
                  loading="lazy"
                  className="w-full h-full object-cover"
                />
              ) : null}
              <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <Play className="w-4 h-4 fill-white text-white" />
              </div>
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-[13px] font-medium truncate ${
                    isCurrent ? 'text-[#fa2d48] font-semibold' : ''
                  }`}
                  style={!isCurrent ? { color: 'var(--text-primary)' } : undefined}
                >
                  {track.name}
                </span>
                {track.vip && (
                  <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-300 text-[10px] font-semibold shrink-0">
                    <Crown className="w-2.5 h-2.5" />
                    VIP
                  </span>
                )}
              </div>
              <div
                className="text-xs truncate mt-0.5"
                style={{ color: 'var(--text-muted)' }}
              >
                {track.artists.join(' / ')}
                <span className="md:hidden">
                  {track.album.name ? ` · ${track.album.name}` : ''}
                </span>
              </div>
            </div>
          </div>

          <div
            className="hidden md:block text-xs truncate pr-4"
            style={{ color: 'var(--text-muted)' }}
          >
            {track.album.name || '—'}
          </div>

          <div
            className="text-[11px] md:text-xs font-mono text-right pl-2"
            style={{ color: 'var(--text-muted)' }}
          >
            {formatDuration(track.durationMs)}
          </div>
        </div>
      )
    })}
  </div>
))

const PlaylistCard: React.FC<{
  item: PlaylistSummary
  onOpen: (item: PlaylistSummary) => void
}> = ({ item, onOpen }) => (
  <div onClick={() => onOpen(item)} className="group cursor-pointer space-y-2 active:scale-[0.98] transition-transform">
    <div
      className="relative aspect-square rounded-2xl overflow-hidden border shadow-sm"
      style={{
        backgroundColor: 'var(--bg-pill)',
        borderColor: 'var(--border-subtle)'
      }}
    >
      {item.coverUrl ? (
        <img
          src={item.coverUrl}
          alt={item.title}
          loading="lazy"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
      ) : null}
      <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-end justify-end p-3">
        <div className="w-9 h-9 rounded-full bg-[#fa2d48] text-white flex items-center justify-center shadow-lg">
          <Play className="w-4 h-4 fill-current ml-0.5" />
        </div>
      </div>
    </div>
    <div>
      <div
        className="text-xs font-semibold line-clamp-1"
        style={{ color: 'var(--text-primary)' }}
      >
        {item.title}
      </div>
      {item.subtitle && (
        <div
          className="text-[11px] line-clamp-1 mt-0.5"
          style={{ color: 'var(--text-muted)' }}
        >
          {item.subtitle}
        </div>
      )}
    </div>
  </div>
)

export const App: React.FC = () => {
  const [keyword, setKeyword] = useState('')
  const [cookieModalOpen, setCookieModalOpen] = useState(false)

  const init = usePlayerStore((s) => s.init)
  const activeTab = usePlayerStore((s) => s.activeTab)
  const setActiveTab = usePlayerStore((s) => s.setActiveTab)
  const isMiniMode = usePlayerStore((s) => s.isMiniMode)
  const themeMode = usePlayerStore((s) => s.themeMode)
  const isFullscreenLyrics = usePlayerStore((s) => s.isFullscreenLyrics)
  const account = usePlayerStore((s) => s.account)
  const userPlaylists = usePlayerStore((s) => s.userPlaylists)
  const recommendPlaylists = usePlayerStore((s) => s.recommendPlaylists)
  const topLists = usePlayerStore((s) => s.topLists)
  const isLoadingDiscover = usePlayerStore((s) => s.isLoadingDiscover)
  const activePlaylist = usePlayerStore((s) => s.activePlaylist)
  const isLoadingPlaylist = usePlayerStore((s) => s.isLoadingPlaylist)
  const openPlaylist = usePlayerStore((s) => s.openPlaylist)
  const recentTracks = usePlayerStore((s) => s.recentTracks)
  const search = usePlayerStore((s) => s.search)
  const searchResults = usePlayerStore((s) => s.searchResults)
  const isSearching = usePlayerStore((s) => s.isSearching)
  const currentMid = usePlayerStore((s) => s.currentTrack?.mid)
  const playTrack = usePlayerStore((s) => s.playTrack)
  const playDemo = usePlayerStore((s) => s.playDemo)
  const toast = usePlayerStore((s) => s.toast)

  const viewport = useViewportLayout()
  const isLight = themeMode === 'light'
  const isCompact = viewport.sizeClass === 'compact'
  const isMedium =
    viewport.sizeClass === 'medium' ||
    (viewport.isLandscapeShort && !viewport.isDesktopElectron)
  const isExpanded = viewport.sizeClass === 'expanded' && !isMedium

  useWindowsSystemBridge()
  useAndroidBackHandler({
    cookieModalOpen,
    onCloseCookieModal: () => setCookieModalOpen(false)
  })

  useEffect(() => {
    void init()
  }, [init])

  useEffect(() => {
    void syncSystemBarAppearance(!isFullscreenLyrics && themeMode === 'light')
  }, [themeMode, isFullscreenLyrics])

  if (isMiniMode && viewport.isDesktopElectron) {
    return <MiniPlayerView />
  }

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault()
    await search(keyword)
  }

  const navBtnClass = (active: boolean) =>
    `w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-colors ${
      active
        ? 'bg-[#fa2d48]/15 text-[#fa2d48] font-semibold'
        : 'hover:bg-black/5 dark:hover:bg-white/[0.06]'
    }`

  const showTopSearchBar =
    !isCompact || activeTab === 'discover' || activeTab === 'search'

  return (
    <div
      className="h-[100dvh] w-full flex flex-col overflow-hidden transition-colors"
      style={{
        backgroundColor: 'var(--bg-app)',
        color: 'var(--text-primary)'
      }}
    >
      {isCompact ? (
        <MobileTopBar
          onOpenCookieModal={() => setCookieModalOpen(true)}
          compactHeight={viewport.isLandscapeShort}
        />
      ) : (
        <TitleBar
          onOpenCookieModal={() => setCookieModalOpen(true)}
          showWindowControls={viewport.isDesktopElectron}
        />
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Expanded Sidebar (>= 840dp) */}
        {isExpanded && (
          <aside
            className="w-[calc(var(--qore-sal)+14rem)] shrink-0 border-r py-3.5 pr-3.5 flex flex-col gap-5 overflow-y-auto overflow-x-hidden transition-colors"
            style={{
              paddingLeft: 'calc(var(--qore-sal) + 0.875rem)',
              backgroundColor: 'var(--bg-sidebar)',
              borderColor: 'var(--border-subtle)'
            }}
          >
            <div className="space-y-1">
              <div
                className="px-3 text-[11px] font-semibold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                Apple Music 体验
              </div>

              <button
                onClick={() => setActiveTab('discover')}
                className={navBtnClass(activeTab === 'discover')}
                style={
                  activeTab !== 'discover' ? { color: 'var(--text-secondary)' } : undefined
                }
              >
                <Compass className="w-4 h-4" />
                <span>发现与巅峰榜</span>
              </button>

              <button
                onClick={() => setActiveTab('search')}
                className={navBtnClass(activeTab === 'search')}
                style={
                  activeTab !== 'search' ? { color: 'var(--text-secondary)' } : undefined
                }
              >
                <Search className="w-4 h-4" />
                <span>QQ 音乐搜索</span>
              </button>

              <button
                onClick={() => setActiveTab('recent')}
                className={navBtnClass(activeTab === 'recent')}
                style={
                  activeTab !== 'recent' ? { color: 'var(--text-secondary)' } : undefined
                }
              >
                <Clock className="w-4 h-4" />
                <span>最近播放</span>
              </button>

              <button
                onClick={() => void playDemo()}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-black/5 dark:hover:bg-white/[0.06] text-[13px] font-medium transition-colors"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Sparkles className="w-4 h-4 text-[#fa2d48]" />
                <span>AMLL 动效演示</span>
              </button>

              <button
                onClick={() => setActiveTab('settings')}
                className={navBtnClass(activeTab === 'settings')}
                style={
                  activeTab !== 'settings' ? { color: 'var(--text-secondary)' } : undefined
                }
              >
                <Settings className="w-4 h-4" />
                <span>扩展音源与设置</span>
              </button>
            </div>

            {/* User Playlists Section */}
            <div className="space-y-1 min-h-0 flex-1 flex flex-col">
              <div
                className="px-3 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider mb-1.5"
                style={{ color: 'var(--text-muted)' }}
              >
                <span>我的 QQ 音乐</span>
              </div>

              {!account.loggedIn ? (
                <div
                  className="mx-1 p-3 rounded-xl border space-y-2.5"
                  style={{
                    backgroundColor: 'var(--bg-card)',
                    borderColor: 'var(--border-subtle)'
                  }}
                >
                  <p
                    className="text-[11px] leading-relaxed"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    扫码登录同步「我喜欢」、自建歌单与会员无损音质。
                  </p>
                  <button
                    onClick={() => setCookieModalOpen(true)}
                    className="w-full py-1.5 rounded-lg bg-[#fa2d48] hover:bg-[#ff3b58] text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5"
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>一键扫码登录</span>
                  </button>
                </div>
              ) : userPlaylists.length === 0 ? (
                <div
                  className="px-3 py-2 text-xs"
                  style={{ color: 'var(--text-muted)' }}
                >
                  暂无公开自建歌单
                </div>
              ) : (
                <div className="space-y-0.5 overflow-y-auto pr-1">
                  {userPlaylists.map((pl) => {
                    const active =
                      activeTab === 'playlist' && activePlaylist?.id === pl.id
                    return (
                      <button
                        key={pl.id}
                        onClick={() => void openPlaylist(pl)}
                        className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-colors text-left ${
                          active
                            ? 'bg-[#fa2d48]/15 text-[#fa2d48] font-semibold'
                            : 'hover:bg-black/5 dark:hover:bg-white/[0.05]'
                        }`}
                        style={!active ? { color: 'var(--text-secondary)' } : undefined}
                      >
                        {pl.kind === 'liked' ? (
                          <Heart className="w-3.5 h-3.5 text-[#fa2d48] fill-[#fa2d48] shrink-0" />
                        ) : (
                          <ListMusic
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: 'var(--text-muted)' }}
                          />
                        )}
                        <span className="truncate">{pl.title}</span>
                      </button>
                    )
                  })}
                </div>
              )}
            </div>
          </aside>
        )}

        {/* Medium Navigation Rail (600–839dp) */}
        {isMedium && <NavigationRail />}

        {/* Main Content */}
        <main
          className="flex-1 flex flex-col min-w-0 overflow-hidden transition-colors"
          style={{
            backgroundImage:
              'linear-gradient(to bottom, var(--bg-main-from), var(--bg-main-to))'
          }}
        >
          {/* Top Search Header */}
          {showTopSearchBar && (
            <div className="w-full max-w-[1520px] mx-auto safe-px-3 md:px-8 pt-3 md:pt-5 pb-2.5 md:pb-3 shrink-0 flex items-center justify-between gap-4">
              <form onSubmit={handleSearch} className="relative flex-1 max-w-xl">
                <Search
                  className="w-4 h-4 absolute left-3.5 md:left-4 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索 QQ 音乐曲库（歌名、歌手、专辑）..."
                  className="w-full h-10 pl-10 md:pl-11 pr-20 rounded-2xl border focus:border-[#fa2d48]/60 focus:outline-none text-xs transition-all"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                />
                <button
                  type="submit"
                  disabled={isSearching || !keyword.trim()}
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3.5 h-7 rounded-xl bg-[#fa2d48] hover:bg-[#ff3b58] disabled:opacity-40 text-xs font-semibold text-white transition-colors flex items-center gap-1"
                >
                  {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '搜索'}
                </button>
              </form>
            </div>
          )}

          {/* Scrollable View Body */}
          <div className="flex-1 overflow-y-auto min-h-0">
            <div
              className={`w-full max-w-[1520px] mx-auto safe-px-3 md:px-8 pb-6 md:pb-10 ${
                showTopSearchBar ? 'pt-1.5 md:pt-2' : 'pt-4 md:pt-5'
              }`}
            >
              {activeTab === 'discover' && (
                <div className="space-y-6 md:space-y-8">
                  {/* Hero Banner */}
                  <div
                    className={`rounded-2xl border p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-6 ${
                      isLight
                        ? 'bg-gradient-to-r from-[#fa2d48]/12 via-[#ec4899]/10 to-[#6366f1]/10 border-black/[0.07]'
                        : 'bg-gradient-to-r from-[#fa2d48]/25 via-[#7c3aed]/20 to-[#0ea5e9]/15 border-white/10'
                    }`}
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#fa2d48]">
                        Apple Music-Like Lyrics Engine
                      </div>
                      <h2 className="text-lg sm:text-xl font-bold leading-snug">
                        QQ 音乐曲库 × 1:1 逐字流体歌词
                      </h2>
                      <p
                        className="text-xs max-w-lg leading-relaxed"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        已打通 AMLL TTML 词库与 QQ 音乐原生 QRC 3DES 解密逐字歌词。点开任意榜单或歌曲，点击播放栏封面即可进入全屏沉浸歌词页。
                      </p>
                    </div>
                    <button
                      onClick={() => void playDemo()}
                      className={`px-4 py-2.5 rounded-full text-xs font-semibold transition-all flex items-center justify-center gap-1.5 shrink-0 shadow-md self-start sm:self-center ${
                        isLight
                          ? 'bg-[#1d1d1f] text-white hover:bg-black'
                          : 'bg-white text-black hover:bg-white/90'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#fa2d48]" />
                      <span>1:1 动效演示</span>
                    </button>
                  </div>

                  {/* Official Top Charts */}
                  <section className="space-y-3">
                    <h3 className="text-base font-bold tracking-tight">
                      QQ 音乐巅峰榜
                    </h3>
                    {isLoadingDiscover && topLists.length === 0 ? (
                      <div
                        className="py-10 flex items-center justify-center text-xs gap-2"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>正在加载榜单与推荐歌单...</span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 sm:gap-5">
                        {topLists.slice(0, 12).map((item) => (
                          <PlaylistCard
                            key={`top-${item.id}`}
                            item={item}
                            onOpen={(pl) => void openPlaylist(pl)}
                          />
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Recommended Playlists */}
                  {recommendPlaylists.length > 0 && (
                    <section className="space-y-3">
                      <h3 className="text-base font-bold tracking-tight">
                        精选推荐歌单
                      </h3>
                      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3.5 sm:gap-5">
                        {recommendPlaylists.slice(0, 12).map((item) => (
                          <PlaylistCard
                            key={`rec-${item.id}`}
                            item={item}
                            onOpen={(pl) => void openPlaylist(pl)}
                          />
                        ))}
                      </div>
                    </section>
                  )}
                </div>
              )}

              {activeTab === 'search' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      快捷搜索：
                    </span>
                    {QUICK_KEYWORDS.map((kw) => (
                      <button
                        key={kw}
                        onClick={() => {
                          setKeyword(kw)
                          void search(kw)
                        }}
                        className="px-2.5 py-1 rounded-full text-xs transition-opacity hover:opacity-80"
                        style={{
                          backgroundColor: 'var(--bg-pill)',
                          color: 'var(--text-secondary)'
                        }}
                      >
                        {kw}
                      </button>
                    ))}
                  </div>

                  {isSearching ? (
                    <div
                      className="py-16 flex items-center justify-center text-xs gap-2"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>正在搜索 QQ 音乐曲库...</span>
                    </div>
                  ) : searchResults.length > 0 ? (
                    <TrackTable
                      tracks={searchResults}
                      currentMid={currentMid}
                      onPlay={(t, list) => void playTrack(t, list)}
                    />
                  ) : (
                    <div
                      className="py-16 text-center text-xs"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      输入关键词或点击上方热门歌手开始搜索
                    </div>
                  )}
                </div>
              )}

              {activeTab === 'library' && (
                <LibraryMobileView onOpenCookieModal={() => setCookieModalOpen(true)} />
              )}

              {activeTab === 'recent' && (
                <div className="space-y-4">
                  <h2 className="text-lg font-bold">最近播放</h2>
                  {recentTracks.length === 0 ? (
                    <div
                      className="py-16 text-center text-xs"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      还没有最近播放记录
                    </div>
                  ) : (
                    <TrackTable
                      tracks={recentTracks}
                      currentMid={currentMid}
                      onPlay={(t, list) => void playTrack(t, list)}
                    />
                  )}
                </div>
              )}

              {activeTab === 'settings' && <SettingsView />}

              {activeTab === 'playlist' && activePlaylist && (
                <div className="space-y-5 sm:space-y-6">
                  <div
                    className="flex flex-col items-center text-center sm:flex-row sm:items-end sm:text-left gap-4 sm:gap-6 pb-5 border-b"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div
                      className="w-[clamp(140px,42vw,190px)] h-[clamp(140px,42vw,190px)] sm:w-40 sm:h-40 rounded-2xl overflow-hidden border shadow-xl shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-pill)',
                        borderColor: 'var(--border-subtle)'
                      }}
                    >
                      {activePlaylist.coverUrl ? (
                        <img
                          src={activePlaylist.coverUrl}
                          alt={activePlaylist.title}
                          className="w-full h-full object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="space-y-2 min-w-0 flex-1 w-full">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-[#fa2d48]">
                        {activePlaylist.kind === 'toplist'
                          ? '官方排行榜'
                          : activePlaylist.kind === 'liked'
                            ? '个人红心曲库'
                            : '精选歌单'}
                      </div>
                      <h1 className="text-xl sm:text-2xl font-bold line-clamp-2 sm:truncate">
                        {activePlaylist.title}
                      </h1>
                      {activePlaylist.description && (
                        <p
                          className="text-xs line-clamp-2 max-w-2xl mx-auto sm:mx-0"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {activePlaylist.description}
                        </p>
                      )}
                      <div className="pt-1 flex items-center justify-center sm:justify-start gap-3">
                        <button
                          disabled={activePlaylist.tracks.length === 0}
                          onClick={() => {
                            if (activePlaylist.tracks.length > 0) {
                              void playTrack(
                                activePlaylist.tracks[0],
                                activePlaylist.tracks
                              )
                            }
                          }}
                          className="px-5 py-2.5 sm:py-2 rounded-full bg-[#fa2d48] hover:bg-[#ff3b58] disabled:opacity-40 text-xs font-semibold text-white transition-colors flex items-center gap-1.5 shadow-md"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>播放全部 ({activePlaylist.tracks.length})</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {isLoadingPlaylist ? (
                    <div
                      className="py-16 flex items-center justify-center text-xs gap-2"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>正在加载曲目列表...</span>
                    </div>
                  ) : (
                    <TrackTable
                      tracks={activePlaylist.tracks}
                      currentMid={currentMid}
                      onPlay={(t, list) => void playTrack(t, list)}
                    />
                  )}
                </div>
              )}
            </div>
          </div>
        </main>
      </div>

      {isCompact ? (
        <MobileBottomDock
          imeOpen={viewport.imeOpen}
          isTinyWidth={viewport.isTinyWidth}
        />
      ) : (
        <PlayerBar
          compactWidth={isMedium}
          showDesktopLyrics={viewport.isDesktopElectron}
        />
      )}

      <FullscreenLyricsView />
      <QueueDrawer />
      <CookieModal open={cookieModalOpen} onClose={() => setCookieModalOpen(false)} />

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed left-1/2 -translate-x-1/2 z-[60] pointer-events-none max-w-[calc(100vw-32px)] px-4 py-2 rounded-full bg-[#1d1d1f]/90 text-white backdrop-blur-xl border border-white/15 text-xs font-medium shadow-2xl text-center ${
            isCompact ? 'bottom-[calc(var(--qore-sab)+136px)]' : 'bottom-24'
          }`}
        >
          {toast}
        </div>
      )}
    </div>
  )
}

export default App
