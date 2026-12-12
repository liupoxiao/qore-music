import { create } from 'zustand'
import { flushSync } from 'react-dom'
import type {
  AudioQuality,
  FallbackPluginSummary,
  LyricResult,
  PerformanceMode,
  PlaylistDetail,
  PlaylistSummary,
  PlayMode,
  ThemeMode,
  Track,
  UserAccount
} from '@shared/types'
import { audioEngine } from '@renderer/engine/audio-engine'
import { DEMO_LYRICS, DEMO_TRACK } from '@renderer/data/demo-track'
import { buildShuffleOrder } from '@core/player/shuffle'
import { syncSystemBarAppearance } from '@mobile/capacitor-bridge'

export type NavTab =
  | 'discover'
  | 'search'
  | 'library'
  | 'recent'
  | 'playlist'
  | 'settings'

const RECENT_STORAGE_KEY = 'qpple:recent_tracks'
const QUALITY_STORAGE_KEY = 'qpple:preferred_quality'
const PLAYMODE_STORAGE_KEY = 'qpple:play_mode'
const PERF_STORAGE_KEY = 'qpple:perf_mode'
const THEME_STORAGE_KEY = 'qpple:theme_mode'
const VOLUME_STORAGE_KEY = 'qpple:volume'
const TRANS_STORAGE_KEY = 'qpple:show_translation'
const ROMA_STORAGE_KEY = 'qpple:show_roman'

function loadSavedVolume(): number {
  try {
    const raw = localStorage.getItem(VOLUME_STORAGE_KEY)
    if (raw !== null) {
      const parsed = parseFloat(raw)
      if (Number.isFinite(parsed)) {
        return Math.max(0, Math.min(1, parsed))
      }
    }
  } catch {
    // Ignore
  }
  return 0.85
}

export interface ThemeTransitionOrigin {
  x: number
  y: number
}

interface ViewTransitionLike {
  ready: Promise<void>
  finished: Promise<void>
}

let themeFallbackTimer: ReturnType<typeof setTimeout> | null = null

function applyDocumentTheme(mode: ThemeMode): void {
  if (typeof document === 'undefined') return
  document.documentElement.classList.toggle('theme-light', mode === 'light')
  document.documentElement.classList.toggle('dark', mode === 'dark')
  void syncSystemBarAppearance(mode === 'light')
}

function transitionDocumentTheme(
  mode: ThemeMode,
  commitState: () => void,
  origin?: ThemeTransitionOrigin
): void {
  if (typeof document === 'undefined') {
    commitState()
    return
  }

  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  const doc = document as Document & {
    startViewTransition?: (cb: () => void) => ViewTransitionLike
  }

  if (!doc.startViewTransition || prefersReducedMotion) {
    document.documentElement.classList.add('theme-transitioning')
    applyDocumentTheme(mode)
    commitState()
    if (themeFallbackTimer) clearTimeout(themeFallbackTimer)
    themeFallbackTimer = setTimeout(() => {
      document.documentElement.classList.remove('theme-transitioning')
    }, 340)
    return
  }

  const x = origin?.x ?? window.innerWidth - 130
  const y = origin?.y ?? 22
  const endRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  )

  const transition = doc.startViewTransition(() => {
    applyDocumentTheme(mode)
    flushSync(() => {
      commitState()
    })
  })

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`
          ]
        },
        {
          duration: 480,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)'
        }
      )
    })
    .catch(() => {
      // Ignore transition interruption if user clicks rapidly
    })
}

function loadRecentFromLocal(): Track[] {
  try {
    const raw = localStorage.getItem(RECENT_STORAGE_KEY)
    return raw ? (JSON.parse(raw) as Track[]) : []
  } catch {
    return []
  }
}

function saveRecentToLocal(tracks: Track[]): void {
  try {
    localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(tracks.slice(0, 100)))
  } catch {
    // Ignore storage quota error
  }
}

interface PlayerState {
  activeTab: NavTab
  previousTab: NavTab
  currentTrack: Track | null
  queue: Track[]
  shuffleOrder: string[]
  isPlaying: boolean
  currentTimeMs: number
  durationMs: number
  isSeekingPulse: boolean
  volume: number
  playMode: PlayMode
  preferredQuality: AudioQuality
  activeQuality: AudioQuality | null
  activeSourceLabel: string | null
  isQueueOpen: boolean
  isMiniMode: boolean

  desktopLyricsOpen: boolean
  desktopLyricsLocked: boolean

  plugins: FallbackPluginSummary[]

  lyrics: LyricResult | null
  isLoadingLyrics: boolean
  isFullscreenLyrics: boolean
  showTranslation: boolean
  showRoman: boolean
  performanceMode: PerformanceMode
  themeMode: ThemeMode

  account: UserAccount
  isLoggingIn: boolean
  userPlaylists: PlaylistSummary[]
  isLoadingLibrary: boolean

  recommendPlaylists: PlaylistSummary[]
  topLists: PlaylistSummary[]
  isLoadingDiscover: boolean

  activePlaylist: PlaylistDetail | null
  isLoadingPlaylist: boolean

  recentTracks: Track[]
  searchResults: Track[]
  isSearching: boolean
  toast: string | null

  // Actions
  init: () => Promise<void>
  setActiveTab: (tab: NavTab) => void
  loadDiscover: () => Promise<void>
  loadUserPlaylists: () => Promise<void>
  openPlaylist: (summary: PlaylistSummary) => Promise<void>
  search: (keyword: string) => Promise<void>
  playTrack: (track: Track, newQueue?: Track[]) => Promise<void>
  playDemo: () => Promise<void>
  togglePlay: () => Promise<void>
  seek: (timeMs: number) => void
  setVolume: (vol: number) => void
  playNext: (fromEnded?: boolean) => Promise<void>
  playPrev: () => Promise<void>
  cyclePlayMode: () => void
  setPreferredQuality: (q: AudioQuality) => void
  setQueueOpen: (open: boolean) => void
  removeFromQueue: (mid: string) => void
  clearQueue: () => void
  toggleMiniMode: (enable?: boolean) => Promise<void>
  toggleDesktopLyrics: (enable?: boolean) => Promise<void>
  setDesktopLyricsLocked: (locked: boolean) => Promise<void>
  importPluginFromFile: () => Promise<boolean>
  importPluginFromUrl: (url: string) => Promise<boolean>
  importPluginFromCode: (code: string) => Promise<boolean>
  togglePluginEnabled: (id: string, enabled: boolean) => Promise<void>
  removePlugin: (id: string) => Promise<void>
  setFullscreenLyrics: (open: boolean) => void
  toggleTranslation: () => void
  toggleRoman: () => void
  setPerformanceMode: (mode: PerformanceMode) => void
  cyclePerformanceMode: () => void
  setThemeMode: (mode: ThemeMode, origin?: ThemeTransitionOrigin) => void
  toggleThemeMode: (origin?: ThemeTransitionOrigin) => void
  openQrLogin: () => Promise<boolean>
  setCookie: (cookie: string) => Promise<void>
  clearCookie: () => Promise<void>
  showToast: (msg: string) => void
}

let toastTimer: ReturnType<typeof setTimeout> | null = null
let seekPulseTimer: ReturnType<typeof setTimeout> | null = null
let playRequestSeq = 0

export const usePlayerStore = create<PlayerState>((set, get) => {
  audioEngine.onTimeUpdate((timeMs, durationMs) => {
    set((state) => ({
      currentTimeMs: timeMs,
      durationMs: durationMs > 0 ? durationMs : state.durationMs
    }))
  })

  audioEngine.onEnded(() => {
    void get().playNext(true)
  })

  audioEngine.onExternalPause(() => {
    if (get().isPlaying) {
      set({ isPlaying: false })
    }
  })

  const savedQuality =
    (localStorage.getItem(QUALITY_STORAGE_KEY) as AudioQuality | null) || 'hq'
  const savedMode =
    (localStorage.getItem(PLAYMODE_STORAGE_KEY) as PlayMode | null) || 'list'
  const savedPerf =
    (localStorage.getItem(PERF_STORAGE_KEY) as PerformanceMode | null) || 'high'
  const savedTheme =
    (localStorage.getItem(THEME_STORAGE_KEY) as ThemeMode | null) || 'dark'
  const savedVolume = loadSavedVolume()
  const savedShowTrans = localStorage.getItem(TRANS_STORAGE_KEY) !== 'false'
  const savedShowRoma = localStorage.getItem(ROMA_STORAGE_KEY) === 'true'
  applyDocumentTheme(savedTheme)
  audioEngine.setVolume(savedVolume)

  return {
    activeTab: 'discover',
    previousTab: 'discover',
    currentTrack: null,
    queue: [],
    shuffleOrder: [],
    isPlaying: false,
    currentTimeMs: 0,
    durationMs: 0,
    isSeekingPulse: false,
    volume: savedVolume,
    playMode: savedMode,
    preferredQuality: savedQuality,
    activeQuality: null,
    activeSourceLabel: null,
    isQueueOpen: false,
    isMiniMode: false,

    desktopLyricsOpen: false,
    desktopLyricsLocked: false,

    plugins: [],

    lyrics: null,
    isLoadingLyrics: false,
    isFullscreenLyrics: false,
    showTranslation: savedShowTrans,
    showRoman: savedShowRoma,
    performanceMode: savedPerf,
    themeMode: savedTheme,

    account: { loggedIn: false, hasCookie: false },
    isLoggingIn: false,
    userPlaylists: [],
    isLoadingLibrary: false,

    recommendPlaylists: [],
    topLists: [],
    isLoadingDiscover: false,

    activePlaylist: null,
    isLoadingPlaylist: false,

    recentTracks: loadRecentFromLocal(),
    searchResults: [],
    isSearching: false,
    toast: null,

    init: async () => {
      if (!window.qppleAPI) return
      const [account, plugins, dlState] = await Promise.all([
        window.qppleAPI.qqmusic.getAccount(),
        window.qppleAPI.fallback.listPlugins(),
        window.qppleAPI.desktopLyrics.getState()
      ])
      set({
        account,
        plugins,
        desktopLyricsOpen: dlState.open,
        desktopLyricsLocked: dlState.locked
      })
      void get().loadDiscover()
      if (account.loggedIn) {
        void get().loadUserPlaylists()
      }
    },

    setActiveTab: (tab: NavTab) =>
      set((s) => ({
        activeTab: tab,
        previousTab: s.activeTab !== 'playlist' ? s.activeTab : s.previousTab
      })),

    showToast: (msg: string) => {
      set({ toast: msg })
      if (toastTimer) clearTimeout(toastTimer)
      toastTimer = setTimeout(() => {
        set({ toast: null })
      }, 3600)
    },

    loadDiscover: async () => {
      if (!window.qppleAPI) return
      set({ isLoadingDiscover: true })
      try {
        const [topLists, recommendPlaylists] = await Promise.all([
          window.qppleAPI.qqmusic.getTopLists(),
          window.qppleAPI.qqmusic.getRecommendPlaylists()
        ])
        set({ topLists, recommendPlaylists })
      } catch {
        // Ignore silent discover failure
      } finally {
        set({ isLoadingDiscover: false })
      }
    },

    loadUserPlaylists: async () => {
      if (!window.qppleAPI) return
      set({ isLoadingLibrary: true })
      try {
        const { account, playlists } = await window.qppleAPI.qqmusic.getUserPlaylists()
        set({ account, userPlaylists: playlists })
      } catch {
        // Ignore
      } finally {
        set({ isLoadingLibrary: false })
      }
    },

    openPlaylist: async (summary: PlaylistSummary) => {
      if (!window.qppleAPI) return
      set((s) => ({
        previousTab: s.activeTab !== 'playlist' ? s.activeTab : s.previousTab,
        activeTab: 'playlist',
        isLoadingPlaylist: true,
        activePlaylist: {
          id: summary.id,
          title: summary.title,
          coverUrl: summary.coverUrl,
          tracks: [],
          kind: summary.kind
        }
      }))
      try {
        const detail = await window.qppleAPI.qqmusic.getPlaylistDetail(
          summary.id,
          summary.kind
        )
        if (detail) {
          set({
            activePlaylist: {
              ...detail,
              coverUrl: detail.coverUrl || summary.coverUrl,
              title: detail.title || summary.title
            }
          })
        } else {
          get().showToast('暂时无法读取该歌单详情')
        }
      } catch (err) {
        get().showToast(`加载歌单失败：${err instanceof Error ? err.message : '网络错误'}`)
      } finally {
        set({ isLoadingPlaylist: false })
      }
    },

    search: async (keyword: string) => {
      const q = keyword.trim()
      if (!q) return
      set({ activeTab: 'search', isSearching: true })
      try {
        const results = await window.qppleAPI.qqmusic.search(q, 35)
        set({ searchResults: results })
        if (results.length === 0) {
          get().showToast('未找到相关歌曲，请尝试换个关键词')
        }
      } catch (err) {
        get().showToast(`搜索失败：${err instanceof Error ? err.message : '网络异常'}`)
      } finally {
        set({ isSearching: false })
      }
    },

    playDemo: async () => {
      playRequestSeq++
      set({
        currentTrack: DEMO_TRACK,
        queue: [DEMO_TRACK],
        durationMs: DEMO_TRACK.durationMs,
        currentTimeMs: 0,
        activeQuality: 'sq',
        activeSourceLabel: null,
        lyrics: DEMO_LYRICS,
        isLoadingLyrics: false,
        isFullscreenLyrics: !get().isMiniMode
      })
      audioEngine.loadVirtualDemo(DEMO_TRACK.durationMs)
      await audioEngine.play()
      set({ isPlaying: true })
    },

    playTrack: async (track: Track, newQueue?: Track[]) => {
      if (track.source === 'demo') {
        await get().playDemo()
        return
      }

      const reqId = ++playRequestSeq

      const updatedRecent = [
        track,
        ...get().recentTracks.filter((t) => t.mid !== track.mid)
      ].slice(0, 100)
      saveRecentToLocal(updatedRecent)

      set((state) => {
        const nextQueue =
          newQueue ??
          (state.queue.some((t) => t.mid === track.mid)
            ? state.queue
            : [track, ...state.queue])

        let nextShuffleOrder = state.shuffleOrder
        if (newQueue) {
          // New playlist/queue: create a fresh non-repeating shuffle deck with current track first
          nextShuffleOrder = buildShuffleOrder(
            nextQueue.map((t) => t.mid),
            { pinFirstMid: track.mid }
          )
        } else if (nextShuffleOrder.length !== nextQueue.length) {
          // Single track prepended or deck out of sync
          if (
            nextShuffleOrder.length > 0 &&
            !nextShuffleOrder.includes(track.mid) &&
            nextShuffleOrder.length + 1 === nextQueue.length
          ) {
            nextShuffleOrder = [track.mid, ...nextShuffleOrder]
          } else {
            nextShuffleOrder = buildShuffleOrder(
              nextQueue.map((t) => t.mid),
              { pinFirstMid: track.mid }
            )
          }
        }

        return {
          currentTrack: track,
          queue: nextQueue,
          shuffleOrder: nextShuffleOrder,
          recentTracks: updatedRecent,
          durationMs: track.durationMs,
          currentTimeMs: 0,
          activeQuality: null,
          activeSourceLabel: null,
          isLoadingLyrics: true,
          lyrics: null
        }
      })

      const lyricsPromise = window.qppleAPI.lyrics
        .fetch(track)
        .then((res) => {
          if (reqId === playRequestSeq && get().currentTrack?.mid === track.mid) {
            set({ lyrics: res, isLoadingLyrics: false })
          }
        })
        .catch(() => {
          if (reqId === playRequestSeq && get().currentTrack?.mid === track.mid) {
            set({ isLoadingLyrics: false })
          }
        })

      try {
        let urlRes = await window.qppleAPI.qqmusic.getPlayUrl(
          track,
          get().preferredQuality
        )
        if (reqId !== playRequestSeq) return

        if (!urlRes.url) {
          get().showToast(urlRes.error || '无法获取播放链接')
          set({ isPlaying: false })
          await lyricsPromise
          return
        }

        const applyRes = async (res: typeof urlRes) => {
          if (reqId !== playRequestSeq) return
          set({
            activeQuality: res.quality,
            activeSourceLabel:
              res.source === 'fallback'
                ? `扩展音源: ${res.fallbackSourceName || '自定义'}`
                : null
          })
          audioEngine.loadStream(res.url!)
          await audioEngine.play()
        }

        try {
          await applyRes(urlRes)
        } catch (playErr) {
          if (reqId !== playRequestSeq) return
          if (urlRes.quality === 'hr' || urlRes.quality === 'sq') {
            const retryRes = await window.qppleAPI.qqmusic.getPlayUrl(track, 'hq')
            if (reqId !== playRequestSeq) return
            if (retryRes.url) {
              urlRes = retryRes
              await applyRes(retryRes)
            } else {
              throw playErr
            }
          } else {
            throw playErr
          }
        }

        if (reqId !== playRequestSeq) return
        set({ isPlaying: true })
        if (urlRes.source === 'fallback') {
          get().showToast(`已通过扩展音源「${urlRes.fallbackSourceName}」兜底播放`)
        } else if (urlRes.isTrial) {
          get().showToast('当前为试听片段，可在「设置」导入扩展音源或登录 VIP 解锁完整版')
        }
      } catch (err) {
        if (reqId !== playRequestSeq) return
        get().showToast(`播放失败：${err instanceof Error ? err.message : '音频源不可用'}`)
        set({ isPlaying: false })
      }

      await lyricsPromise
    },

    togglePlay: async () => {
      const { isPlaying, currentTrack } = get()
      if (!currentTrack) return
      if (isPlaying) {
        audioEngine.pause()
        set({ isPlaying: false })
        return
      }

      if (!audioEngine.hasLoadedSource()) {
        await get().playTrack(currentTrack)
        return
      }

      try {
        await audioEngine.play()
        set({ isPlaying: true })
      } catch (err) {
        if (currentTrack.source !== 'demo') {
          await get().playTrack(currentTrack)
          return
        }
        set({ isPlaying: false })
        get().showToast(`播放失败：${err instanceof Error ? err.message : '无法恢复播放'}`)
      }
    },

    seek: (timeMs: number) => {
      audioEngine.seek(timeMs)
      if (seekPulseTimer) clearTimeout(seekPulseTimer)
      set({ currentTimeMs: timeMs, isSeekingPulse: true })
      seekPulseTimer = setTimeout(() => {
        set({ isSeekingPulse: false })
      }, 120)
    },

    setVolume: (vol: number) => {
      const clamped = Math.max(0, Math.min(1, vol))
      audioEngine.setVolume(clamped)
      try {
        localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped))
      } catch {
        // Ignore
      }
      set({ volume: clamped })
    },

    playNext: async (fromEnded = false) => {
      const { queue, currentTrack, playMode } = get()
      if (queue.length === 0 || !currentTrack) return

      if (fromEnded && playMode === 'single') {
        get().seek(0)
        await audioEngine.play()
        set({ isPlaying: true })
        return
      }

      if (queue.length === 1) {
        get().seek(0)
        await audioEngine.play()
        set({ isPlaying: true })
        return
      }

      if (playMode === 'shuffle') {
        let order = get().shuffleOrder
        const queueMids = queue.map((t) => t.mid)
        if (order.length !== queue.length || !order.includes(currentTrack.mid)) {
          order = buildShuffleOrder(queueMids, { pinFirstMid: currentTrack.mid })
          set({ shuffleOrder: order })
        }
        const pos = order.indexOf(currentTrack.mid)
        let nextMid: string
        if (pos >= 0 && pos < order.length - 1) {
          nextMid = order[pos + 1]
        } else {
          // Entire list played once without repeats -> reshuffle a fresh round
          const newOrder = buildShuffleOrder(queueMids, {
            avoidFirstMid: currentTrack.mid
          })
          set({ shuffleOrder: newOrder })
          nextMid = newOrder[0]
        }
        const next = queue.find((t) => t.mid === nextMid) ?? queue[0]
        if (next) await get().playTrack(next)
        return
      }

      const idx = queue.findIndex((t) => t.mid === currentTrack.mid)
      const nextIdx = (idx + 1) % queue.length
      const next = queue[nextIdx]
      if (next) await get().playTrack(next)
    },

    playPrev: async () => {
      const { queue, currentTrack, playMode } = get()
      if (queue.length === 0 || !currentTrack) return
      if (queue.length === 1) {
        get().seek(0)
        return
      }

      if (playMode === 'shuffle') {
        let order = get().shuffleOrder
        if (order.length !== queue.length || !order.includes(currentTrack.mid)) {
          order = buildShuffleOrder(
            queue.map((t) => t.mid),
            { pinFirstMid: currentTrack.mid }
          )
          set({ shuffleOrder: order })
        }
        const pos = order.indexOf(currentTrack.mid)
        const prevPos = (pos - 1 + order.length) % order.length
        const prev = queue.find((t) => t.mid === order[prevPos]) ?? queue[0]
        if (prev) await get().playTrack(prev)
        return
      }

      const idx = queue.findIndex((t) => t.mid === currentTrack.mid)
      const prevIdx = (idx - 1 + queue.length) % queue.length
      const prev = queue[prevIdx]
      if (prev) await get().playTrack(prev)
    },

    cyclePlayMode: () => {
      const order: PlayMode[] = ['list', 'single', 'shuffle']
      const next = order[(order.indexOf(get().playMode) + 1) % order.length]
      localStorage.setItem(PLAYMODE_STORAGE_KEY, next)
      if (next === 'shuffle') {
        const { queue, currentTrack } = get()
        const shuffleOrder = buildShuffleOrder(
          queue.map((t) => t.mid),
          { pinFirstMid: currentTrack?.mid }
        )
        set({ playMode: next, shuffleOrder })
      } else {
        set({ playMode: next })
      }
      const labels: Record<PlayMode, string> = {
        list: '播放模式：列表循环',
        single: '播放模式：单曲循环',
        shuffle: '播放模式：列表随机（不重复）'
      }
      get().showToast(labels[next])
    },

    setPreferredQuality: (q: AudioQuality) => {
      localStorage.setItem(QUALITY_STORAGE_KEY, q)
      set({ preferredQuality: q })
      const labels: Record<AudioQuality, string> = {
        standard: '标准 128k',
        hq: 'HQ 高品 320k',
        sq: 'SQ 无损 FLAC',
        hr: '臻品 Hi-Res'
      }

      const { currentTrack, currentTimeMs, isPlaying } = get()
      if (!currentTrack || currentTrack.source === 'demo') {
        get().showToast(`已切换偏好音质：${labels[q]}`)
        return
      }

      // Live hot-switch current playing track at the current timestamp
      const resumeMs = currentTimeMs
      const shouldPlay = isPlaying
      get().showToast(`正在切换至 ${labels[q]}...`)

      void window.qppleAPI.qqmusic
        .getPlayUrl(currentTrack, q)
        .then(async (res) => {
          if (get().currentTrack?.mid !== currentTrack.mid) return
          if (!res.url) {
            get().showToast(res.error || '该档位音质不可用')
            return
          }
          set({
            activeQuality: res.quality,
            activeSourceLabel:
              res.source === 'fallback'
                ? `扩展音源: ${res.fallbackSourceName || '自定义'}`
                : null
          })
          audioEngine.loadStream(res.url)
          audioEngine.seek(resumeMs)
          if (shouldPlay) {
            await audioEngine.play()
            set({ isPlaying: true })
          }
          if (res.quality !== q) {
            get().showToast(
              `该曲目无 ${labels[q]}，已自动匹配最高可用档：${labels[res.quality]}`
            )
          } else {
            get().showToast(`已切换至 ${labels[res.quality]}`)
          }
        })
        .catch(() => {
          get().showToast('切换音质失败，已保持当前播放')
        })
    },

    setQueueOpen: (open: boolean) => set({ isQueueOpen: open }),

    removeFromQueue: (mid: string) => {
      set((s) => ({
        queue: s.queue.filter((t) => t.mid !== mid),
        shuffleOrder: s.shuffleOrder.filter((id) => id !== mid)
      }))
    },

    clearQueue: () => {
      audioEngine.pause()
      set({
        queue: [],
        shuffleOrder: [],
        currentTrack: null,
        isPlaying: false,
        lyrics: null
      })
    },

    toggleMiniMode: async (enable?: boolean) => {
      if (!window.qppleAPI) return
      const mini = await window.qppleAPI.window.toggleMiniMode(enable)
      set({ isMiniMode: mini, isFullscreenLyrics: false, isQueueOpen: false })
    },

    toggleDesktopLyrics: async (enable?: boolean) => {
      if (!window.qppleAPI) return
      const open = await window.qppleAPI.desktopLyrics.toggle(enable)
      set({ desktopLyricsOpen: open })
    },

    setDesktopLyricsLocked: async (locked: boolean) => {
      if (!window.qppleAPI) return
      const newLocked = await window.qppleAPI.desktopLyrics.setLocked(locked)
      set({ desktopLyricsLocked: newLocked })
      get().showToast(
        newLocked ? '桌面歌词已锁定（鼠标点击可穿透）' : '桌面歌词已解锁'
      )
    },

    importPluginFromFile: async () => {
      try {
        const added = await window.qppleAPI.fallback.importFromFile()
        if (!added) return false
        const plugins = await window.qppleAPI.fallback.listPlugins()
        set({ plugins })
        get().showToast(`成功导入扩展音源：${added.name} (v${added.version})`)
        return true
      } catch (err) {
        get().showToast(`导入失败：${err instanceof Error ? err.message : '脚本异常'}`)
        return false
      }
    },

    importPluginFromUrl: async (url: string) => {
      try {
        const added = await window.qppleAPI.fallback.importFromUrl(url)
        const plugins = await window.qppleAPI.fallback.listPlugins()
        set({ plugins })
        get().showToast(`成功导入扩展音源：${added.name} (v${added.version})`)
        return true
      } catch (err) {
        get().showToast(`URL 导入失败：${err instanceof Error ? err.message : '网络或脚本异常'}`)
        return false
      }
    },

    importPluginFromCode: async (code: string) => {
      try {
        const added = await window.qppleAPI.fallback.importFromCode(code)
        const plugins = await window.qppleAPI.fallback.listPlugins()
        set({ plugins })
        get().showToast(`成功添加扩展音源：${added.name}`)
        return true
      } catch (err) {
        get().showToast(`脚本解析失败：${err instanceof Error ? err.message : '语法错误'}`)
        return false
      }
    },

    togglePluginEnabled: async (id: string, enabled: boolean) => {
      const plugins = await window.qppleAPI.fallback.setEnabled(id, enabled)
      set({ plugins })
    },

    removePlugin: async (id: string) => {
      const plugins = await window.qppleAPI.fallback.remove(id)
      set({ plugins })
      get().showToast('已移除扩展音源')
    },

    setFullscreenLyrics: (open: boolean) => {
      set({ isFullscreenLyrics: open })
      if (open) {
        void syncSystemBarAppearance(false)
      } else {
        void syncSystemBarAppearance(get().themeMode === 'light')
      }
    },
    toggleTranslation: () =>
      set((s) => {
        const next = !s.showTranslation
        localStorage.setItem(TRANS_STORAGE_KEY, String(next))
        return { showTranslation: next }
      }),
    toggleRoman: () =>
      set((s) => {
        const next = !s.showRoman
        localStorage.setItem(ROMA_STORAGE_KEY, String(next))
        return { showRoman: next }
      }),

    setPerformanceMode: (mode: PerformanceMode) => {
      localStorage.setItem(PERF_STORAGE_KEY, mode)
      set({ performanceMode: mode })
      const labels: Record<PerformanceMode, string> = {
        unlimited: '流光动效：无限制（显示器原生高刷）',
        high: '流光动效：流畅 60fps',
        balanced: '流光动效：节能 30fps',
        static: '流光动效：静态毛玻璃'
      }
      get().showToast(labels[mode])
    },

    cyclePerformanceMode: () => {
      const order: PerformanceMode[] = ['unlimited', 'high', 'balanced', 'static']
      const next = order[(order.indexOf(get().performanceMode) + 1) % order.length]
      get().setPerformanceMode(next)
    },

    setThemeMode: (mode: ThemeMode, origin?: ThemeTransitionOrigin) => {
      if (get().themeMode === mode) return
      localStorage.setItem(THEME_STORAGE_KEY, mode)
      transitionDocumentTheme(mode, () => set({ themeMode: mode }), origin)
    },

    toggleThemeMode: (origin?: ThemeTransitionOrigin) => {
      const next: ThemeMode = get().themeMode === 'dark' ? 'light' : 'dark'
      get().setThemeMode(next, origin)
    },

    openQrLogin: async () => {
      set({ isLoggingIn: true })
      try {
        const account = await window.qppleAPI.qqmusic.openQrLogin()
        set({ account })
        if (account.loggedIn) {
          await get().loadUserPlaylists()
          get().showToast(`登录成功：${get().account.nickname || 'QQ 音乐用户'}`)
          return true
        }
        return false
      } catch (err) {
        get().showToast(
          err instanceof Error ? err.message : '登录窗无法打开，请尝试手动粘贴 Cookie'
        )
        return false
      } finally {
        set({ isLoggingIn: false })
      }
    },

    setCookie: async (cookie: string) => {
      const account = await window.qppleAPI.qqmusic.setCookie(cookie)
      set({ account })
      if (account.loggedIn) {
        await get().loadUserPlaylists()
      }
      get().showToast(
        get().account.loggedIn ? `已登录 ${get().account.nickname}` : 'Cookie 已保存'
      )
    },

    clearCookie: async () => {
      const account = await window.qppleAPI.qqmusic.clearCookie()
      set({ account, userPlaylists: [] })
      get().showToast('已退出 QQ 音乐登录')
    }
  }
})
