export type AudioQuality = 'standard' | 'hq' | 'sq' | 'hr'

export type PlayMode = 'list' | 'single' | 'shuffle'

export type PerformanceMode = 'unlimited' | 'high' | 'balanced' | 'static'

export type ThemeMode = 'dark' | 'light'

export interface TrackAlbum {
  id: string
  mid: string
  name: string
  coverUrl: string
}

export interface Track {
  /** QQ Music numeric songid */
  id: string
  /** QQ Music alphanumeric songmid */
  mid: string
  /** Optional underlying file media_mid when different from songmid */
  mediaMid?: string
  name: string
  artists: string[]
  album: TrackAlbum
  /** Duration in milliseconds */
  durationMs: number
  vip?: boolean
  source?: 'qqmusic' | 'fallback' | 'demo'
  fallbackSourceName?: string
  audioUrl?: string
}

export interface PlaylistSummary {
  id: string
  title: string
  subtitle?: string
  coverUrl: string
  trackCount?: number
  listenCount?: number
  kind: 'playlist' | 'toplist' | 'liked'
}

export interface PlaylistDetail {
  id: string
  title: string
  description?: string
  coverUrl: string
  creatorName?: string
  tracks: Track[]
  kind: 'playlist' | 'toplist' | 'liked'
}

export interface LyricWord {
  word: string
  startTime: number
  endTime: number
  obsolete?: boolean
  romanWord?: string
}

/**
 * 100% compatible with @applemusic-like-lyrics/core LyricLine
 */
export interface LyricLine {
  words: LyricWord[]
  translatedLyric: string
  romanLyric: string
  startTime: number
  endTime: number
  isBG: boolean
  isDuet: boolean
}

export type LyricSourceType = 'amll-ttml' | 'qq-qrc' | 'qq-lrc' | 'demo' | 'none'

export interface LyricResult {
  lines: LyricLine[]
  source: LyricSourceType
  hasSyllable: boolean
  hasTranslation: boolean
  hasRoman: boolean
}

export interface PlayUrlResult {
  url: string | null
  quality: AudioQuality
  source: 'qqmusic' | 'fallback'
  fallbackSourceName?: string
  isTrial?: boolean
  error?: string
}

export interface UserAccount {
  loggedIn: boolean
  uin?: string
  nickname?: string
  avatarUrl?: string
  hasCookie: boolean
}

export interface FallbackSourcePlugin {
  id: string
  name: string
  version: string
  description?: string
  author?: string
  format?: 'qpple' | 'lx'
  supportedQualities?: AudioQuality[]
  enabled: boolean
  resolveUrl: (track: Track, quality: AudioQuality) => Promise<string | null>
}

export interface FallbackPluginRecord {
  id: string
  name: string
  version: string
  description?: string
  author?: string
  format: 'qpple' | 'lx'
  supportedQualities?: AudioQuality[]
  enabled: boolean
  scriptCode: string
}

export type FallbackPluginSummary = Omit<FallbackPluginRecord, 'scriptCode'>

export interface DesktopLyricSyncPayload {
  trackName: string
  artists: string
  currentTimeMs: number
  isPlaying: boolean
  currentLine: LyricLine | null
  nextLine: LyricLine | null
  showTranslation: boolean
}

export type SystemMediaCommand =
  | 'play'
  | 'pause'
  | 'toggle-play'
  | 'prev'
  | 'next'
  | 'toggle-desktop-lyrics'

export interface QppleBridgeAPI {
  window: {
    minimize: () => Promise<void>
    maximize: () => Promise<void>
    close: () => Promise<void>
    isMaximized: () => Promise<boolean>
    toggleMiniMode: (enable?: boolean) => Promise<boolean>
  }
  qqmusic: {
    search: (keyword: string, limit?: number) => Promise<Track[]>
    getPlayUrl: (track: Track, quality?: AudioQuality) => Promise<PlayUrlResult>
    getRecommendPlaylists: () => Promise<PlaylistSummary[]>
    getTopLists: () => Promise<PlaylistSummary[]>
    getPlaylistDetail: (
      id: string,
      kind?: PlaylistSummary['kind']
    ) => Promise<PlaylistDetail | null>
    getUserPlaylists: () => Promise<{ account: UserAccount; playlists: PlaylistSummary[] }>
    openQrLogin: () => Promise<UserAccount>
    setCookie: (cookie: string) => Promise<UserAccount>
    clearCookie: () => Promise<UserAccount>
    getAccount: () => Promise<UserAccount>
  }
  lyrics: {
    fetch: (track: Track) => Promise<LyricResult>
  }
  fallback: {
    listPlugins: () => Promise<FallbackPluginSummary[]>
    importFromFile: () => Promise<FallbackPluginSummary | null>
    importFromCode: (code: string, filenameHint?: string) => Promise<FallbackPluginSummary>
    importFromUrl: (url: string) => Promise<FallbackPluginSummary>
    setEnabled: (id: string, enabled: boolean) => Promise<FallbackPluginSummary[]>
    remove: (id: string) => Promise<FallbackPluginSummary[]>
  }
  desktopLyrics: {
    toggle: (enable?: boolean) => Promise<boolean>
    setLocked: (locked: boolean) => Promise<boolean>
    getState: () => Promise<{ open: boolean; locked: boolean }>
    sync: (payload: DesktopLyricSyncPayload) => void
    onStateChange: (
      cb: (state: { open: boolean; locked: boolean }) => void
    ) => () => void
  }
  system: {
    updatePlaybackState: (isPlaying: boolean) => void
    onMediaCommand: (cb: (cmd: SystemMediaCommand) => void) => () => void
  }
}
