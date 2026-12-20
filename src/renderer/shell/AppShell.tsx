import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ShellTabId } from '@core/types/navigation';
import {
  AlbumRef,
  ArtistRef,
  AudioQuality,
  CommentItem,
  DownloadTask,
  PlayMode,
  PlaylistSummary,
  SourcePluginInfo,
  Track,
} from '@core/types/media';
import { DynamicFrameRateMode } from '@core/types/theme';
import {
  buildShuffleOrder,
  createInitialQueueState,
  getNextIndex,
  getPreviousIndex,
  insertPlayNext,
  QueueState,
  recordHistory,
  removeQueueTrack,
} from '@core/playback/queue';
import { evaluateLyricTimeline, parseLyricsAuto } from '@core/lyrics/parser';
import { EqualizerConfig, QoreAudioEngine } from '@renderer/audio/AudioEngine';
import { CollapsibleHeader } from '@renderer/components/glasmio/CollapsibleHeader';
import { FloatingMiniPlayer } from '@renderer/components/glasmio/FloatingMiniPlayer';
import { GlasmioAlertDialog } from '@renderer/components/glasmio/GlasmioAlertDialog';
import { GlasmioTabBar } from '@renderer/components/glasmio/GlasmioTabBar';
import {
  AppleMusicTabletPlayer,
  TabletDetailMode,
} from '@renderer/components/player/AppleMusicTabletPlayer';
import { PlaybackQueuePopover } from '@renderer/components/player/PlaybackQueuePopover';
import { DEMO_KARAOKE_TTML, SEED_PLAYLISTS, SEED_TRACKS } from '@renderer/data/seedCatalog';
import {
  formatTrackSubtitle,
  isTrackMetadataIncomplete,
  mapMeisourcePlaylist,
  mapMeisourceTrack,
} from '@renderer/utils/mediaMap';
import { ExplorePage } from '@renderer/pages/ExplorePage';
import { AccountSummaryInfo, LibraryPage, LibrarySubPage } from '@renderer/pages/LibraryPage';
import { SearchPage } from '@renderer/pages/SearchPage';
import { DetailOverlay, DetailViewState } from '@renderer/pages/DetailOverlay';
import { SettingsPage, SettingsSection } from '@renderer/pages/SettingsPage';
import { TitleBar } from './TitleBar';
import { HomeView } from './HomeView';

declare global {
  interface Window {
    qoreDesktop?: any;
    __qoreDebug?: {
      setTheme: (theme: 'light' | 'dark') => void;
      setTab: (tab: ShellTabId) => void;
      setForcedLens: (state: { index: number; velocityX?: number } | null) => void;
      setScrollTop: (y: number) => void;
      setDialogOpen: (open: boolean) => void;
      setPlayerOpen: (open: boolean, detail?: TabletDetailMode) => void;
      setLyricDemoTime: (ms: number) => void;
      setSettingsSection: (sec: SettingsSection) => void;
    };
  }
}

const SETTINGS_STORAGE_KEY = 'qore_desktop_settings_v1';

interface CachedSettingsSnapshot {
  isDark?: boolean;
  settingsSection?: SettingsSection;
  frameRateMode?: DynamicFrameRateMode;
  defaultQuality?: AudioQuality;
  crossfadeSec?: number;
  eqConfig?: EqualizerConfig;
  lyricFontSize?: number;
  lyricOffsetMs?: number;
  showTranslation?: boolean;
  showRomanization?: boolean;
  desktopLyricsLocked?: boolean;
  betaUpdates?: boolean;
  activeSource?: string;
  volume?: number;
  playMode?: PlayMode;
  localFolders?: string[];
  localLikedTracks?: Track[];
  localPlaylists?: PlaylistSummary[];
  localPlaylistTracks?: Record<string, Track[]>;
  queueTracks?: Track[];
  queueIndex?: number;
  history?: QueueState['history'];
  searchHistory?: string[];
}

function loadLocalSnapshot(): CachedSettingsSnapshot | null {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as CachedSettingsSnapshot) : null;
  } catch {
    return null;
  }
}

function trackKey(track: Pick<Track, 'providerId' | 'id'>): string {
  return `${track.providerId || 'qqmusic'}:${track.id}`;
}

const DEFAULT_SEED_LIKE_KEYS = new Set(
  SEED_TRACKS.filter((t) => t.liked).map((t) => trackKey(t)),
);

const TAB_TITLES: Record<ShellTabId, string> = {
  home: '首页',
  find_music: '发现',
  library: '媒体库',
  setting: '设置',
  search: '搜索',
};

const DEMO_COMMENTS: CommentItem[] = [
  {
    id: 'c1',
    userNickname: '晴天小黄花',
    userAvatarUrl: '',
    content: '前奏响起的那一秒，整个青春都回来了。Qore Music 桌面版的逐字歌词首字抬升和流体背景质感太顶了！',
    timeMs: Date.now() - 3600_000,
    likedCount: 2841,
    liked: true,
    replyCount: 32,
  },
  {
    id: 'c2',
    userNickname: 'HiRes 发烧友',
    userAvatarUrl: '',
    content: '开启 10 段均衡器「清晰人声」预设配合无损 FLAC，木吉他扫弦的泛音细节非常清透。',
    timeMs: Date.now() - 86400_000,
    likedCount: 916,
    liked: false,
    replyCount: 11,
  },
];

export const AppShell: React.FC = () => {
  const initialSnap = useMemo(() => loadLocalSnapshot(), []);

  const [isDark, setIsDark] = useState<boolean>(() => initialSnap?.isDark ?? false);
  const [activeTab, setActiveTab] = useState<ShellTabId>('home');
  const [librarySubPage, setLibrarySubPage] = useState<LibrarySubPage>('root');
  const [scrollProgress, setScrollProgress] = useState(0);
  const [detailView, setDetailView] = useState<DetailViewState>(null);

  // Playback & Queue state (restored from persisted snapshot, starting paused until user plays)
  const [queueState, setQueueState] = useState<QueueState>(() => {
    const savedTracks =
      Array.isArray(initialSnap?.queueTracks) && initialSnap!.queueTracks!.length > 0
        ? initialSnap!.queueTracks!
        : SEED_TRACKS;
    const base = createInitialQueueState(savedTracks);
    const validIdx =
      typeof initialSnap?.queueIndex === 'number' &&
      initialSnap.queueIndex >= 0 &&
      initialSnap.queueIndex < savedTracks.length
        ? initialSnap.queueIndex
        : base.currentIndex;
    const mode = initialSnap?.playMode ?? 'list_loop';
    return {
      ...base,
      currentIndex: validIdx,
      playMode: mode,
      shuffleOrder: buildShuffleOrder(savedTracks.length, validIdx),
      history: Array.isArray(initialSnap?.history) ? initialSnap!.history! : [],
    };
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [isResolvingAudio, setIsResolvingAudio] = useState(false);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [durationMs, setDurationMs] = useState(269_000);
  const [volume, setVolume] = useState<number>(() => initialSnap?.volume ?? 0.82);
  const [queuePopoverOpen, setQueuePopoverOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Persisted Local Liked Tracks & Local Custom Playlists + Remote Account Synced Library
  const [localLikedTracks, setLocalLikedTracks] = useState<Track[]>(() =>
    Array.isArray(initialSnap?.localLikedTracks)
      ? initialSnap!.localLikedTracks!
      : SEED_TRACKS.filter((t) => t.liked),
  );
  const [unlikedKeys, setUnlikedKeys] = useState<Set<string>>(() => new Set());
  const [remoteLikedTracks, setRemoteLikedTracks] = useState<Track[]>([]);

  const [localPlaylists, setLocalPlaylists] = useState<PlaylistSummary[]>(() =>
    Array.isArray(initialSnap?.localPlaylists) ? initialSnap!.localPlaylists! : [],
  );
  const [localPlaylistTracks, setLocalPlaylistTracks] = useState<Record<string, Track[]>>(
    () => initialSnap?.localPlaylistTracks ?? {},
  );
  const [remotePlaylists, setRemotePlaylists] = useState<PlaylistSummary[]>([]);
  const [savedAlbums, setSavedAlbums] = useState<
    Array<AlbumRef & { providerId: string; artistName?: string; trackCount?: number }>
  >([]);
  const [followedArtists, setFollowedArtists] = useState<Array<ArtistRef & { providerId: string }>>([]);
  const [cloudTracks, setCloudTracks] = useState<Track[]>([]);
  const [syncingLibrary, setSyncingLibrary] = useState(false);
  const [accountInfo, setAccountInfo] = useState<AccountSummaryInfo>({
    qqLoggedIn: false,
    neteaseLoggedIn: false,
  });

  // Fullscreen Tablet Player state
  const [playerOpen, setPlayerOpen] = useState(false);
  const [tabletDetailMode, setTabletDetailMode] = useState<TabletDetailMode>('lyrics');
  const [rawLyricPayload, setRawLyricPayload] = useState<{
    ttml?: string;
    qrc?: string;
    lrc?: string;
    tlyric?: string;
    romalrc?: string;
    yrc?: string;
  }>({
    ttml: DEMO_KARAOKE_TTML,
  });
  const [showTranslation, setShowTranslation] = useState<boolean>(() => initialSnap?.showTranslation ?? true);
  const [showRomanization, setShowRomanization] = useState<boolean>(() => initialSnap?.showRomanization ?? false);

  // Settings & Desktop Native state (persisted across tab switches and restarts)
  const [settingsSection, setSettingsSection] = useState<SettingsSection>(
    () => (initialSnap?.settingsSection as SettingsSection) || 'overview',
  );
  const [frameRateMode, setFrameRateMode] = useState<DynamicFrameRateMode>(
    () => initialSnap?.frameRateMode ?? 'standard_60',
  );
  const [defaultQuality, setDefaultQuality] = useState<AudioQuality>(
    () => initialSnap?.defaultQuality ?? 'sq_flac',
  );
  const [crossfadeSec, setCrossfadeSec] = useState<number>(() => initialSnap?.crossfadeSec ?? 2);
  const [eqConfig, setEqConfig] = useState<EqualizerConfig>(
    () =>
      initialSnap?.eqConfig ?? {
        enabled: true,
        preampDb: 0,
        gains: [-1, 1.5, 3, 2.5, 1, -0.5, -1, 1, 2, 2.5],
      },
  );
  const [lyricFontSize, setLyricFontSize] = useState<number>(() => initialSnap?.lyricFontSize ?? 30);
  const [lyricOffsetMs, setLyricOffsetMs] = useState<number>(() => initialSnap?.lyricOffsetMs ?? 0);
  const [desktopLyricsOpen, setDesktopLyricsOpen] = useState(false);
  const [desktopLyricsLocked, setDesktopLyricsLocked] = useState<boolean>(
    () => initialSnap?.desktopLyricsLocked ?? false,
  );
  const [betaUpdates, setBetaUpdates] = useState<boolean>(() => initialSnap?.betaUpdates ?? false);
  const [updateDialogOpen, setUpdateDialogOpen] = useState(false);
  const [cacheClearedText, setCacheClearedText] = useState('');

  // Sources, Local Library, Search History, Downloads & Logs
  const [sources, setSources] = useState<SourcePluginInfo[]>([
    {
      id: 'org.meilox.qqmusic',
      providerId: 'qqmusic',
      name: 'QQ 音乐',
      author: 'MeiloX contributors',
      version: '0.6.1',
      description: '内置 .meisource 音源包，支持个性化推荐、榜单、搜索、逐字歌词与高品音质。',
      enabled: true,
      builtIn: true,
      capabilities: ['catalog.search', 'feed.home', 'lyrics.get', 'playback.resolve'],
      hasSession: false,
    },
  ]);
  const [activeSource, setActiveSource] = useState<string>(() => initialSnap?.activeSource ?? 'qqmusic');
  const [localFolders, setLocalFolders] = useState<string[]>(() => initialSnap?.localFolders ?? []);
  const [localTracks, setLocalTracks] = useState<Track[]>([]);
  const [searchHistory, setSearchHistory] = useState<string[]>(
    () => initialSnap?.searchHistory ?? ['晴天', '修炼爱情', '方大同'],
  );
  const [downloads, setDownloads] = useState<DownloadTask[]>([]);
  const [downloadDir, setDownloadDir] = useState('');
  const [logs, setLogs] = useState<string[]>([]);
  const [forcedLens, setForcedLens] = useState<{ index: number; velocityX?: number } | null>(null);

  const engineRef = useRef<QoreAudioEngine | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const hydratedFromDiskRef = useRef(Boolean(initialSnap));
  const defaultQualityRef = useRef<AudioQuality>(defaultQuality);
  const queueStateRef = useRef<QueueState>(queueState);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    defaultQualityRef.current = defaultQuality;
  }, [defaultQuality]);

  useEffect(() => {
    queueStateRef.current = queueState;
  }, [queueState]);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 5200);
  }, []);

  const currentTrack = queueState.tracks[queueState.currentIndex] ?? SEED_TRACKS[0];
  const parsedLyrics = useMemo(() => parseLyricsAuto(rawLyricPayload), [rawLyricPayload]);

  // Apply theme attribute
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  }, [isDark]);

  // Repair any previously cached QQ Music tracks missing artist/album/cover metadata via batch `catalog.tracks`
  const repairIncompleteCachedTracks = useCallback(async () => {
    if (!window.qoreDesktop?.invokeSource) return;
    const allCandidates = [
      ...queueStateRef.current.tracks,
      ...localLikedTracks,
      ...queueStateRef.current.history.map((h) => h.track),
    ];
    const missingIds = Array.from(
      new Set(
        allCandidates
          .filter((t) => t.providerId === 'qqmusic' && isTrackMetadataIncomplete(t) && /^[A-Za-z0-9]{8,32}$/.test(t.id))
          .map((t) => t.id),
      ),
    );
    if (missingIds.length === 0) return;

    const repairedMap = new Map<string, Track>();
    for (let offset = 0; offset < missingIds.length; offset += 100) {
      const batch = missingIds.slice(offset, offset + 100);
      try {
        const res: any = await window.qoreDesktop.invokeSource('qqmusic', 'catalog.tracks', { trackIds: batch });
        const arr: any[] = Array.isArray(res) ? res : res?.items ?? res?.tracks ?? [];
        for (const raw of arr) {
          const mapped = mapMeisourceTrack(raw, 'qqmusic');
          if (mapped) repairedMap.set(mapped.id, mapped);
        }
      } catch {}
    }

    if (repairedMap.size === 0) return;

    const patchTrack = (t: Track): Track => {
      if (t.providerId !== 'qqmusic') return t;
      const hit = repairedMap.get(t.id);
      if (!hit) return t;
      return {
        ...t,
        title: hit.title || t.title,
        artists: hit.artists.length > 0 ? hit.artists : t.artists,
        album: hit.album.title ? hit.album : t.album,
        durationMs: hit.durationMs > 0 ? hit.durationMs : t.durationMs,
        coverUrl: hit.coverUrl || t.coverUrl,
      };
    };

    setQueueState((prev) => ({
      ...prev,
      tracks: prev.tracks.map(patchTrack),
      history: prev.history.map((h) => ({ ...h, track: patchTrack(h.track) })),
    }));
    setLocalLikedTracks((prev) => prev.map(patchTrack));
  }, [localLikedTracks]);

  // Sync account libraries (QQ Music .meisource & NetEase Cloud Music) with full pagination & VIP detection
  const syncAccountLibraries = useCallback(async () => {
    if (!window.qoreDesktop) return;
    setSyncingLibrary(true);
    try {
      const nextLiked: Track[] = [];
      const nextPlaylists: PlaylistSummary[] = [];
      const nextAlbums: Array<AlbumRef & { providerId: string; artistName?: string; trackCount?: number }> = [];
      const nextArtists: Array<ArtistRef & { providerId: string }> = [];
      const nextCloud: Track[] = [];
      let qqLoggedIn = false;
      let qqNickname: string | undefined;
      let qqAvatarUrl: string | undefined;
      let qqIsVip = false;
      let qqVipLabel: string | undefined;
      let neteaseLoggedIn = false;
      let neteaseNickname: string | undefined;
      let neteaseAvatarUrl: string | undefined;
      let neteaseIsVip = false;
      let neteaseVipLabel: string | undefined;

      // 1. QQ Music account, VIP membership & full paginated library via .meisource
      const pluginList: SourcePluginInfo[] = await window.qoreDesktop.listSources?.().catch(() => []);
      if (Array.isArray(pluginList) && pluginList.length > 0) {
        setSources(pluginList);
      }
      const qqPlugin = (Array.isArray(pluginList) ? pluginList : sources).find((s) => s.providerId === 'qqmusic');
      if (qqPlugin?.enabled && window.qoreDesktop.invokeSource) {
        const vipProfile = await window.qoreDesktop.getQqVipProfile?.().catch(() => null);
        if (vipProfile?.loggedIn) {
          qqLoggedIn = true;
          qqNickname = vipProfile.nickname;
          qqAvatarUrl = vipProfile.avatarUrl;
          qqIsVip = Boolean(vipProfile.isVip);
          qqVipLabel = vipProfile.vipLabel;
        } else {
          const acc: any = await window.qoreDesktop.invokeSource('qqmusic', 'account.get', {}).catch(() => null);
          if (acc && (acc.displayName || acc.accountId)) {
            qqLoggedIn = true;
            qqNickname = acc.displayName;
            qqAvatarUrl = acc.avatarUrl;
            qqVipLabel = acc.membership?.label;
            qqIsVip = Boolean(qqVipLabel);
          } else if (qqPlugin.hasSession) {
            qqLoggedIn = true;
          }
        }

        if (qqLoggedIn) {
          // Paginate ALL liked tracks (up to 60 pages = 1,800 songs) without truncating at 90!
          const fetchAllQqPages = async (op: string, maxPages: number): Promise<any[]> => {
            const allItems: any[] = [];
            let cursor: string | undefined;
            for (let page = 0; page < maxPages; page++) {
              const res: any = await window.qoreDesktop
                .invokeSource('qqmusic', op, cursor ? { cursor, limit: 30 } : { offset: 0, limit: 30 })
                .catch(() => null);
              const items: any[] = res?.items ?? [];
              if (items.length === 0) break;
              allItems.push(...items);
              if (!res?.hasMore || !res?.nextCursor) break;
              cursor = String(res.nextCursor);
            }
            return allItems;
          };

          const [likedRaw, createdRaw, savedPlRaw, savedAlRaw, followedArRaw, qqCloudRes] = await Promise.all([
            fetchAllQqPages('library.likedTracks', 60),
            fetchAllQqPages('library.createdPlaylists', 20),
            fetchAllQqPages('library.savedPlaylists', 20),
            fetchAllQqPages('library.savedAlbums', 10),
            fetchAllQqPages('library.followedArtists', 10),
            window.qoreDesktop
              .invokeSource('qqmusic', 'feature.invoke', {
                feature: 'cloud',
                action: 'cloudSongs',
                parameters: { offset: 0, limit: 100 },
              })
              .catch(() => null),
          ]);

          for (const raw of likedRaw) {
            const t = mapMeisourceTrack(raw, 'qqmusic');
            if (t) nextLiked.push({ ...t, liked: true });
          }
          for (const raw of [...createdRaw, ...savedPlRaw]) {
            const pl = mapMeisourcePlaylist(raw, 'qqmusic');
            if (pl) nextPlaylists.push(pl);
          }
          for (const raw of savedAlRaw) {
            const a = raw?.album ?? raw;
            if (a && (a.albumId || a.id) && a.title) {
              nextAlbums.push({
                id: String(a.albumId ?? a.id),
                providerId: 'qqmusic',
                title: a.title,
                coverUrl: String(a.artworkUrl ?? '').replace(/^http:\/\//i, 'https://'),
                artistName: Array.isArray(a.artists) ? a.artists.map((ar: any) => ar.name).join(' / ') : '',
                trackCount: a.trackCount ? Number(a.trackCount) : undefined,
              });
            }
          }
          for (const raw of followedArRaw) {
            const ar = raw?.artist ?? raw;
            if (ar && (ar.artistId || ar.id) && ar.name) {
              nextArtists.push({
                id: String(ar.artistId ?? ar.id),
                providerId: 'qqmusic',
                name: ar.name,
                avatarUrl: String(ar.artworkUrl ?? '').replace(/^http:\/\//i, 'https://'),
              });
            }
          }
          for (const raw of qqCloudRes?.items ?? qqCloudRes?.tracks ?? []) {
            const t = mapMeisourceTrack(raw, 'qqmusic');
            if (t) nextCloud.push(t);
          }
        }
      }

      // 2. NetEase account, VIP membership & full paginated library
      const neSession = await window.qoreDesktop.neteaseSession?.().catch(() => null);
      if (neSession?.loggedIn) {
        neteaseLoggedIn = true;
        neteaseNickname = neSession.nickname || '云音乐用户';
        neteaseAvatarUrl = neSession.avatarUrl || undefined;
        neteaseIsVip = Boolean(neSession.isVip);
        neteaseVipLabel = neSession.vipLabel || undefined;

        const [neLiked, nePlWrap, neAlbums, neArtists, neCloud] = await Promise.all([
          window.qoreDesktop.neteaseLikedTracks?.().catch(() => []),
          window.qoreDesktop.neteaseUserPlaylists?.().catch(() => ({ playlists: [] })),
          window.qoreDesktop.neteaseSavedAlbums?.().catch(() => []),
          window.qoreDesktop.neteaseFollowedArtists?.().catch(() => []),
          window.qoreDesktop.neteaseCloudTracks?.().catch(() => []),
        ]);

        if (Array.isArray(neLiked)) nextLiked.push(...neLiked);
        if (Array.isArray(nePlWrap?.playlists)) nextPlaylists.push(...nePlWrap.playlists);
        if (Array.isArray(neAlbums)) nextAlbums.push(...neAlbums);
        if (Array.isArray(neArtists)) nextArtists.push(...neArtists);
        if (Array.isArray(neCloud)) nextCloud.push(...neCloud);
      }

      setAccountInfo({
        qqLoggedIn,
        qqNickname,
        qqAvatarUrl,
        qqIsVip,
        qqVipLabel,
        neteaseLoggedIn,
        neteaseNickname,
        neteaseAvatarUrl,
        neteaseIsVip,
        neteaseVipLabel,
      });
      setRemoteLikedTracks(nextLiked);
      setRemotePlaylists(nextPlaylists);
      setSavedAlbums(nextAlbums);
      setFollowedArtists(nextArtists);
      setCloudTracks(nextCloud);
    } finally {
      setSyncingLibrary(false);
    }
  }, [sources]);

  // Hydrate settings from Electron main process disk store + scan persisted local folders + sync accounts
  useEffect(() => {
    let alive = true;
    const init = async () => {
      if (!window.qoreDesktop) {
        hydratedFromDiskRef.current = true;
        return;
      }

      try {
        const disk = await window.qoreDesktop.getSettings?.();
        if (alive && disk && !initialSnap) {
          setIsDark(Boolean(disk.isDark));
          if (disk.settingsSection) setSettingsSection(disk.settingsSection as SettingsSection);
          if (disk.frameRateMode) setFrameRateMode(disk.frameRateMode);
          if (disk.defaultQuality) setDefaultQuality(disk.defaultQuality);
          if (typeof disk.crossfadeSec === 'number') setCrossfadeSec(disk.crossfadeSec);
          if (disk.eqConfig) setEqConfig(disk.eqConfig);
          if (typeof disk.lyricFontSize === 'number') setLyricFontSize(disk.lyricFontSize);
          if (typeof disk.lyricOffsetMs === 'number') setLyricOffsetMs(disk.lyricOffsetMs);
          if (typeof disk.showTranslation === 'boolean') setShowTranslation(disk.showTranslation);
          if (typeof disk.showRomanization === 'boolean') setShowRomanization(disk.showRomanization);
          if (typeof disk.desktopLyricsLocked === 'boolean') setDesktopLyricsLocked(disk.desktopLyricsLocked);
          if (typeof disk.betaUpdates === 'boolean') setBetaUpdates(disk.betaUpdates);
          if (disk.activeSource) setActiveSource(disk.activeSource);
          if (typeof disk.volume === 'number') setVolume(disk.volume);
          if (Array.isArray(disk.localFolders)) setLocalFolders(disk.localFolders);
          if (Array.isArray(disk.localLikedTracks) && disk.localLikedTracks.length > 0) {
            setLocalLikedTracks(disk.localLikedTracks);
          }
          if (Array.isArray(disk.localPlaylists)) setLocalPlaylists(disk.localPlaylists);
          if (disk.localPlaylistTracks) setLocalPlaylistTracks(disk.localPlaylistTracks);
          if (Array.isArray(disk.searchHistory) && disk.searchHistory.length > 0) {
            setSearchHistory(disk.searchHistory);
          }
          if (Array.isArray(disk.queueTracks) && disk.queueTracks.length > 0) {
            const idx =
              typeof disk.queueIndex === 'number' &&
              disk.queueIndex >= 0 &&
              disk.queueIndex < disk.queueTracks.length
                ? disk.queueIndex
                : 0;
            setQueueState({
              tracks: disk.queueTracks,
              currentIndex: idx,
              playMode: disk.playMode ?? 'list_loop',
              shuffleOrder: buildShuffleOrder(disk.queueTracks.length, idx),
              autoplay: true,
              privateFmMode: false,
              history: Array.isArray(disk.history) ? disk.history : [],
            });
          }
        }
      } catch {}

      hydratedFromDiskRef.current = true;

      window.qoreDesktop.listDownloads?.().then((list: DownloadTask[]) => {
        if (alive && Array.isArray(list)) setDownloads(list);
      }).catch(() => {});
      window.qoreDesktop.getDownloadDir?.().then((dir: string) => {
        if (alive && dir) setDownloadDir(dir);
      }).catch(() => {});
      window.qoreDesktop.getLogs?.().then((list: string[]) => {
        if (alive && Array.isArray(list)) setLogs(list);
      }).catch(() => {});
      window.qoreDesktop.getDesktopLyricsStatus?.().then((st: { open: boolean; locked: boolean }) => {
        if (alive && st) {
          setDesktopLyricsOpen(Boolean(st.open));
          setDesktopLyricsLocked(Boolean(st.locked));
        }
      }).catch(() => {});

      const dirsToScan = initialSnap?.localFolders ?? (await window.qoreDesktop.getSettings?.().then((d: any) => d?.localFolders).catch(() => [])) ?? [];
      if (Array.isArray(dirsToScan) && dirsToScan.length > 0) {
        const scanned = await window.qoreDesktop.scanLocalFolders?.(dirsToScan).catch(() => []);
        if (alive && Array.isArray(scanned)) setLocalTracks(scanned);
      }

      if (alive) {
        void repairIncompleteCachedTracks();
        await syncAccountLibraries();
      }
    };
    init();

    const offLyrics = window.qoreDesktop?.onDesktopLyricsStateChange?.((st: { open: boolean; locked: boolean }) => {
      setDesktopLyricsOpen(Boolean(st.open));
      setDesktopLyricsLocked(Boolean(st.locked));
    });

    return () => {
      alive = false;
      offLyrics?.();
    };
  }, []);

  // Persist all user settings & library/queue state automatically whenever changed
  useEffect(() => {
    const snapshot: CachedSettingsSnapshot = {
      isDark,
      settingsSection,
      frameRateMode,
      defaultQuality,
      crossfadeSec,
      eqConfig,
      lyricFontSize,
      lyricOffsetMs,
      showTranslation,
      showRomanization,
      desktopLyricsLocked,
      betaUpdates,
      activeSource,
      volume,
      playMode: queueState.playMode,
      localFolders,
      localLikedTracks,
      localPlaylists,
      localPlaylistTracks,
      queueTracks: queueState.tracks,
      queueIndex: queueState.currentIndex,
      history: queueState.history,
      searchHistory,
    };
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {}
    if (hydratedFromDiskRef.current) {
      window.qoreDesktop?.patchSettings?.(snapshot).catch(() => {});
    }
  }, [
    isDark,
    settingsSection,
    frameRateMode,
    defaultQuality,
    crossfadeSec,
    eqConfig,
    lyricFontSize,
    lyricOffsetMs,
    showTranslation,
    showRomanization,
    desktopLyricsLocked,
    betaUpdates,
    activeSource,
    volume,
    queueState.playMode,
    queueState.tracks,
    queueState.currentIndex,
    queueState.history,
    localFolders,
    localLikedTracks,
    localPlaylists,
    localPlaylistTracks,
    searchHistory,
  ]);

  const loadLyricsForTrack = useCallback(async (track: Track) => {
    // 1. Unified main-process resolver (handles QQ .meisource `text` + 3DES `encodedQrc`, NetEase YRC/LRC, local .lrc/.ttml, and cross-source fallback)
    if (window.qoreDesktop?.resolveLyrics) {
      const resolved = await window.qoreDesktop.resolveLyrics(track).catch(() => null);
      if (resolved && (resolved.ttml || resolved.qrc || resolved.yrc || resolved.lrc)) {
        setRawLyricPayload(resolved);
        return;
      }
    }

    // 2. Direct bridge fallback (handles `lyr.text` from qq-music.meisource!)
    if (track.providerId === 'netease' && window.qoreDesktop?.neteaseLyrics) {
      const lyr = await window.qoreDesktop.neteaseLyrics(track.id).catch(() => null);
      if (lyr && (lyr.yrc || lyr.lrc)) {
        setRawLyricPayload(lyr);
        return;
      }
    } else if (track.providerId === 'qqmusic' && window.qoreDesktop?.invokeSource) {
      const lyr: any = await window.qoreDesktop
        .invokeSource('qqmusic', 'lyrics.get', { trackId: track.id })
        .catch(() => null);
      if (lyr && (lyr.ttml || lyr.qrc || lyr.lrc || lyr.lyric || lyr.text)) {
        setRawLyricPayload({
          ttml: lyr.ttml,
          qrc: lyr.qrc,
          lrc: lyr.lrc ?? lyr.lyric ?? lyr.text,
          tlyric: lyr.translation ?? lyr.tlyric,
          romalrc: lyr.romanization ?? lyr.romalrc,
        });
        return;
      }
    }

    if (track.lyricHint) {
      setRawLyricPayload({ ttml: track.lyricHint });
    } else {
      setRawLyricPayload({});
    }
  }, []);

  // Automatically load real lyrics for currentTrack on startup & whenever currentTrack changes
  useEffect(() => {
    void loadLyricsForTrack(currentTrack);
  }, [currentTrack.id, currentTrack.providerId, loadLyricsForTrack]);

  const playTrackFromQueue = useCallback(
    async (inputTrack: Track, list?: Track[]) => {
      let track = inputTrack;

      // Hydrate on-the-fly if playing a track that had incomplete cached metadata
      if (track.providerId === 'qqmusic' && isTrackMetadataIncomplete(track) && window.qoreDesktop?.invokeSource) {
        const detail: any = await window.qoreDesktop
          .invokeSource('qqmusic', 'catalog.track', { trackId: track.id })
          .catch(() => null);
        const mapped = detail ? mapMeisourceTrack(detail, 'qqmusic') : null;
        if (mapped) {
          track = {
            ...track,
            title: mapped.title || track.title,
            artists: mapped.artists.length > 0 ? mapped.artists : track.artists,
            album: mapped.album.title ? mapped.album : track.album,
            durationMs: mapped.durationMs > 0 ? mapped.durationMs : track.durationMs,
            coverUrl: mapped.coverUrl || track.coverUrl,
          };
        }
      }

      setQueueState((prev) => {
        const baseList =
          list && list.length > 0
            ? list.map((t) => (t.id === track.id && t.providerId === track.providerId ? track : t))
            : prev.tracks.some((t) => t.id === track.id && t.providerId === track.providerId)
              ? prev.tracks.map((t) => (t.id === track.id && t.providerId === track.providerId ? track : t))
              : [track, ...prev.tracks];
        const idx = Math.max(
          0,
          baseList.findIndex((t) => t.id === track.id && t.providerId === track.providerId),
        );
        return {
          ...prev,
          tracks: baseList,
          currentIndex: idx,
          shuffleOrder: buildShuffleOrder(baseList.length, idx),
          history: recordHistory(prev.history, track),
        };
      });

      setIsResolvingAudio(true);
      setCurrentTimeMs(0);
      setDurationMs(track.durationMs > 0 ? track.durationMs : 269_000);
      void loadLyricsForTrack(track);

      // Resolve live playable stream URL via unified main-process resolver
      let streamUrl: string | null = null;
      let errorReason: string | undefined;
      let resolvedQuality: AudioQuality | undefined;
      const quality = defaultQualityRef.current;

      if (window.qoreDesktop?.resolveStream) {
        const resolved = await window.qoreDesktop.resolveStream(track, quality).catch(() => null);
        streamUrl = resolved?.url ?? null;
        errorReason = resolved?.errorReason;
        resolvedQuality = resolved?.resolvedQuality;
      } else if (track.localPath) {
        streamUrl = `qore-local://file/${encodeURIComponent(track.localPath)}`;
      } else if (track.providerId === 'netease' && window.qoreDesktop?.neteasePlayUrl) {
        streamUrl = await window.qoreDesktop.neteasePlayUrl(track.id, quality).catch(() => null);
      } else if (window.qoreDesktop?.invokeSource) {
        for (const q of ['lossless', 'exhigh', 'standard']) {
          const res: any = await window.qoreDesktop
            .invokeSource(track.providerId || 'qqmusic', 'playback.resolve', { trackId: track.id, quality: q })
            .catch(() => null);
          const resolvedUri = res?.uri ?? res?.url;
          if (resolvedUri) {
            streamUrl = resolvedUri;
            break;
          }
        }
      }

      if (resolvedQuality) {
        setQueueState((prev) => ({
          ...prev,
          tracks: prev.tracks.map((t, i) => (i === prev.currentIndex ? { ...t, quality: resolvedQuality } : t)),
        }));
      }

      setIsResolvingAudio(false);
      const started = await engineRef.current?.loadAndPlay(track, streamUrl);
      if (!streamUrl || !started) {
        showToast(errorReason || `《${track.title}》暂时无法获取可播放音频流，请登录音源账号或尝试其他曲目`);
      }
    },
    [loadLyricsForTrack, showToast],
  );

  // Initialize high-precision AudioEngine
  useEffect(() => {
    const engine = new QoreAudioEngine();
    engineRef.current = engine;
    engine.setVolume(volume);
    engine.setEqualizer(eqConfig);
    engine.setCrossfadeSeconds(crossfadeSec);
    engine.onPlayStateChange = (playing) => setIsPlaying(playing);
    engine.onTimeUpdate = (ms, dur) => {
      setCurrentTimeMs(ms);
      if (dur > 0) setDurationMs(dur);
    };
    engine.onError = (msg) => {
      showToast(msg);
    };
    engine.onEnded = () => {
      const latestQueue = queueStateRef.current;
      const nextIdx = getNextIndex(latestQueue, false);
      if (nextIdx >= 0 && latestQueue.tracks[nextIdx]) {
        void playTrackFromQueue(latestQueue.tracks[nextIdx]);
      }
    };
    return () => {
      engine.pause();
      engineRef.current = null;
    };
  }, [playTrackFromQueue, showToast]);

  // Sync EQ, volume & crossfade changes to Web Audio graph
  useEffect(() => {
    engineRef.current?.setEqualizer(eqConfig);
  }, [eqConfig]);

  useEffect(() => {
    engineRef.current?.setCrossfadeSeconds(crossfadeSec);
  }, [crossfadeSec]);

  useEffect(() => {
    engineRef.current?.setVolume(volume);
  }, [volume]);

  // High-precision VSync rAF loop for silky 60/120/144/240Hz word-by-word lyrics & desktop floating lyrics
  useEffect(() => {
    let rafId = 0;
    let lastLyricSent = '';
    const tick = () => {
      if (engineRef.current && isPlaying && (playerOpen || desktopLyricsOpen)) {
        const ms = engineRef.current.getPreciseTimeMs();
        setCurrentTimeMs(ms);
        setDurationMs(engineRef.current.getDurationMs());

        if (desktopLyricsOpen && parsedLyrics.lines.length > 0) {
          const { anchorIndex } = evaluateLyricTimeline(parsedLyrics.lines, ms, lyricOffsetMs);
          const line = parsedLyrics.lines[anchorIndex];
          if (line && line.text !== lastLyricSent) {
            lastLyricSent = line.text;
            window.qoreDesktop?.updateDesktopLyrics?.({
              line: line.text,
              translation: showTranslation ? line.translation : '',
              title: currentTrack.title,
            });
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, playerOpen, desktopLyricsOpen, parsedLyrics, lyricOffsetMs, showTranslation, currentTrack.title]);

  const handleTogglePlay = useCallback(() => {
    if (!engineRef.current?.hasLoadedSource()) {
      const target = queueStateRef.current.tracks[queueStateRef.current.currentIndex] ?? SEED_TRACKS[0];
      if (target) {
        void playTrackFromQueue(target);
      }
      return;
    }
    void engineRef.current.togglePlayPause();
  }, [playTrackFromQueue]);

  const handleNext = useCallback(() => {
    const nextIdx = getNextIndex(queueState, true);
    if (nextIdx >= 0 && queueState.tracks[nextIdx]) {
      void playTrackFromQueue(queueState.tracks[nextIdx]);
    }
  }, [queueState, playTrackFromQueue]);

  const handlePrev = useCallback(() => {
    const prevIdx = getPreviousIndex(queueState);
    if (prevIdx >= 0 && queueState.tracks[prevIdx]) {
      void playTrackFromQueue(queueState.tracks[prevIdx]);
    }
  }, [queueState, playTrackFromQueue]);

  // Listen for global media keys & tray controls
  useEffect(() => {
    return window.qoreDesktop?.onMediaKey?.((action: 'playpause' | 'next' | 'prev') => {
      if (action === 'playpause') handleTogglePlay();
      else if (action === 'next') handleNext();
      else if (action === 'prev') handlePrev();
    });
  }, [handleTogglePlay, handleNext, handlePrev]);

  // Debug hook for automated real-window screenshots
  useEffect(() => {
    window.__qoreDebug = {
      setTheme: (theme) => setIsDark(theme === 'dark'),
      setTab: (tab) => {
        setDetailView(null);
        setActiveTab(tab);
        if (scrollRef.current) scrollRef.current.scrollTop = 0;
        setScrollProgress(0);
      },
      setForcedLens: (state) => setForcedLens(state),
      setScrollTop: (y) => {
        if (scrollRef.current) {
          scrollRef.current.scrollTop = y;
          setScrollProgress(Math.min(1, y / 56));
        }
      },
      setDialogOpen: (open) => setUpdateDialogOpen(open),
      setPlayerOpen: (open, detail) => {
        setPlayerOpen(open);
        if (detail) setTabletDetailMode(detail);
      },
      setLyricDemoTime: (ms) => {
        setCurrentTimeMs(ms);
        engineRef.current?.seekToMs(ms);
      },
      setSettingsSection: (sec) => setSettingsSection(sec),
    };
    return () => {
      delete window.__qoreDebug;
    };
  }, []);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setScrollProgress(Math.min(1, e.currentTarget.scrollTop / 56));
  };

  const handleTabChange = (tab: ShellTabId) => {
    setDetailView(null);
    setQueuePopoverOpen(false);
    setActiveTab(tab);
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setScrollProgress(0);
  };

  const handleAddLocalFolder = async () => {
    const dir = await window.qoreDesktop?.pickLocalFolder?.();
    if (!dir) return;
    const nextDirs = Array.from(new Set([...localFolders, dir]));
    setLocalFolders(nextDirs);
    const scanned = await window.qoreDesktop?.scanLocalFolders?.(nextDirs);
    if (Array.isArray(scanned)) setLocalTracks(scanned);
  };

  const handleRescanLocal = async () => {
    if (localFolders.length === 0) return;
    const scanned = await window.qoreDesktop?.scanLocalFolders?.(localFolders);
    if (Array.isArray(scanned)) setLocalTracks(scanned);
  };

  const handleOpenWebLogin = async (provider: 'qqmusic' | 'netease') => {
    const res = await window.qoreDesktop?.openWebLogin?.(provider);
    const updated = await window.qoreDesktop?.listSources?.();
    if (Array.isArray(updated)) setSources(updated);
    if (res?.success) {
      showToast(`${provider === 'qqmusic' ? 'QQ 音乐' : '网易云音乐'}登录成功，正在同步你的歌单与喜欢的歌曲…`);
      await syncAccountLibraries();
    }
  };

  const handleLogoutProvider = async (provider: 'qqmusic' | 'netease') => {
    if (provider === 'netease') {
      await window.qoreDesktop?.neteaseLogout?.();
    } else {
      await window.qoreDesktop?.updateSourceConfig?.('qqmusic', { cookie: '', uin: '' });
      await window.qoreDesktop
        ?.invokeSource?.('qqmusic', 'feature.invoke', { feature: 'login', action: 'logout', parameters: {} })
        .catch(() => {});
    }
    await syncAccountLibraries();
    showToast(`已退出${provider === 'qqmusic' ? ' QQ 音乐' : '网易云音乐'}账号`);
  };

  // Merge localLikedTracks + remoteLikedTracks cleanly (filtering out default demo seed tracks once real remote likes exist)
  const likedTracks = useMemo(() => {
    const seen = new Set<string>();
    const merged: Track[] = [];
    const hasRemote = remoteLikedTracks.length > 0;
    const remoteKeySet = new Set(remoteLikedTracks.map(trackKey));
    const filteredLocal = hasRemote
      ? localLikedTracks.filter((t) => {
          const k = trackKey(t);
          // Drop untouched seed demo likes unless also present in remote account likes
          if (DEFAULT_SEED_LIKE_KEYS.has(k) && t.lyricHint && !remoteKeySet.has(k)) {
            return false;
          }
          return true;
        })
      : localLikedTracks;

    for (const t of [...filteredLocal, ...remoteLikedTracks]) {
      const k = trackKey(t);
      if (unlikedKeys.has(k) || seen.has(k)) continue;
      seen.add(k);
      merged.push({ ...t, liked: true });
    }
    return merged;
  }, [localLikedTracks, remoteLikedTracks, unlikedKeys]);

  const likedKeySet = useMemo(() => new Set(likedTracks.map(trackKey)), [likedTracks]);

  const isTrackLiked = useCallback(
    (track: Track) => likedKeySet.has(trackKey(track)),
    [likedKeySet],
  );

  const handleToggleLikeTrack = useCallback(
    (track: Track) => {
      const k = trackKey(track);
      const currentlyLiked = likedKeySet.has(k);
      const nextLiked = !currentlyLiked;

      if (nextLiked) {
        setUnlikedKeys((prev) => {
          const next = new Set(prev);
          next.delete(k);
          return next;
        });
        setLocalLikedTracks((prev) => [{ ...track, liked: true }, ...prev.filter((item) => trackKey(item) !== k)]);
      } else {
        setUnlikedKeys((prev) => new Set(prev).add(k));
        setLocalLikedTracks((prev) => prev.filter((item) => trackKey(item) !== k));
      }

      // Sync to remote provider if logged in
      if (track.providerId === 'qqmusic' && accountInfo.qqLoggedIn && window.qoreDesktop?.invokeSource) {
        void window.qoreDesktop
          .invokeSource('qqmusic', 'track.like', { trackId: track.id, liked: nextLiked })
          .catch(() => {});
      } else if (track.providerId === 'netease' && accountInfo.neteaseLoggedIn && window.qoreDesktop?.neteaseLikeTrack) {
        void window.qoreDesktop.neteaseLikeTrack(track.id, nextLiked).catch(() => {});
      }
    },
    [likedKeySet, accountInfo.qqLoggedIn, accountInfo.neteaseLoggedIn],
  );

  // Merge user's local playlists + synced remote account playlists + default featured playlists
  const libraryPlaylists = useMemo(() => {
    const seen = new Set<string>();
    const merged: PlaylistSummary[] = [];
    const baseList =
      remotePlaylists.length > 0
        ? [...localPlaylists, ...remotePlaylists]
        : [...localPlaylists, ...SEED_PLAYLISTS];
    for (const pl of baseList) {
      const k = `${pl.providerId}:${pl.id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      if (pl.providerId === 'local') {
        merged.push({
          ...pl,
          trackCount: (localPlaylistTracks[pl.id] ?? []).length,
        });
      } else {
        merged.push(pl);
      }
    }
    return merged;
  }, [localPlaylists, remotePlaylists, localPlaylistTracks]);

  const handleCreateLocalPlaylist = useCallback((title: string) => {
    const id = `local-pl-${Date.now()}`;
    const created: PlaylistSummary = {
      id,
      providerId: 'local',
      title,
      description: '本地自建歌单',
      coverUrl: '',
      trackCount: 0,
      creatorName: '我',
    };
    setLocalPlaylists((prev) => [created, ...prev]);
    setLocalPlaylistTracks((prev) => ({ ...prev, [id]: [] }));
  }, []);

  const handleDeleteLocalPlaylist = useCallback((playlistId: string) => {
    setLocalPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
    setLocalPlaylistTracks((prev) => {
      const next = { ...prev };
      delete next[playlistId];
      return next;
    });
  }, []);

  const handleCycleAllPlayModes = useCallback(() => {
    setQueueState((prev) => {
      const nextMode: PlayMode =
        prev.playMode === 'list_loop'
          ? 'single_loop'
          : prev.playMode === 'single_loop'
            ? 'shuffle'
            : 'list_loop';
      return {
        ...prev,
        playMode: nextMode,
        shuffleOrder:
          nextMode === 'shuffle'
            ? buildShuffleOrder(prev.tracks.length, prev.currentIndex)
            : prev.shuffleOrder,
      };
    });
  }, []);

  const headerBackAction = detailView
    ? () => setDetailView(null)
    : activeTab === 'library' && librarySubPage !== 'root'
      ? () => setLibrarySubPage('root')
      : activeTab === 'setting' && settingsSection !== 'overview'
        ? () => setSettingsSection('overview')
        : activeTab === 'search'
          ? () => handleTabChange('home')
          : undefined;

  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        background: 'var(--bg-page)',
        color: 'var(--text-primary)',
        transition: 'background 240ms ease, color 240ms ease',
      }}
    >
      <TitleBar />

      {/* Main Scrollable Viewport (Pages kept alive across tab switches so state never resets) */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'hidden',
          position: 'relative',
        }}
      >
        <CollapsibleHeader
          title={detailView ? '详情' : TAB_TITLES[activeTab]}
          scrollProgress={scrollProgress}
          isDark={isDark}
          onBack={headerBackAction}
          vipBadge={accountInfo.qqVipLabel || accountInfo.neteaseVipLabel}
          onClickVip={() => setDetailView({ kind: 'account' })}
          actions={[
            {
              id: 'theme',
              icon: isDark ? 'sun' : 'moon',
              label: isDark ? '切换浅色外观' : '切换深色外观',
              onClick: () => setIsDark((d) => !d),
            },
            {
              id: 'account',
              icon: 'person',
              label: '账号与登录',
              onClick: () => setDetailView({ kind: 'account' }),
            },
          ]}
        />

        {detailView && (
          <DetailOverlay
            detail={detailView}
            localPlaylistTracks={localPlaylistTracks}
            accountInfo={accountInfo}
            syncingLibrary={syncingLibrary}
            isTrackLiked={isTrackLiked}
            onToggleLikeTrack={handleToggleLikeTrack}
            onClose={() => setDetailView(null)}
            onPlayTrack={playTrackFromQueue}
            onPlayNext={(track) => setQueueState((prev) => insertPlayNext(prev, track))}
            onOpenWebLogin={handleOpenWebLogin}
            onLogoutProvider={handleLogoutProvider}
            onSyncLibrary={syncAccountLibraries}
          />
        )}

        <div style={{ display: !detailView && activeTab === 'home' ? 'block' : 'none' }}>
          <HomeView
            activeSource={activeSource}
            onSelectTrack={playTrackFromQueue}
            onOpenPlaylist={(pl) => setDetailView({ kind: 'playlist', playlist: pl })}
          />
        </div>

        <div style={{ display: !detailView && activeTab === 'find_music' ? 'block' : 'none' }}>
          <ExplorePage
            sources={sources}
            activeSource={activeSource}
            onChangeSource={setActiveSource}
            onOpenPlaylist={(pl: PlaylistSummary) => setDetailView({ kind: 'playlist', playlist: pl })}
          />
        </div>

        <div style={{ display: !detailView && activeTab === 'library' ? 'block' : 'none' }}>
          <LibraryPage
            subPage={librarySubPage}
            onChangeSubPage={setLibrarySubPage}
            likedTracks={likedTracks}
            playlists={libraryPlaylists}
            savedAlbums={savedAlbums}
            followedArtists={followedArtists}
            cloudTracks={cloudTracks}
            history={queueState.history}
            downloads={downloads}
            localFolders={localFolders}
            localTracks={localTracks}
            syncingLibrary={syncingLibrary}
            accountInfo={accountInfo}
            isTrackLiked={isTrackLiked}
            onToggleLikeTrack={handleToggleLikeTrack}
            onSyncLibrary={syncAccountLibraries}
            onCreateLocalPlaylist={handleCreateLocalPlaylist}
            onDeleteLocalPlaylist={handleDeleteLocalPlaylist}
            onAddLocalFolder={handleAddLocalFolder}
            onRescanLocal={handleRescanLocal}
            onPlayTrack={playTrackFromQueue}
            onPlayNext={(track) => setQueueState((prev) => insertPlayNext(prev, track))}
            onOpenPlaylist={(pl) => setDetailView({ kind: 'playlist', playlist: pl })}
            onOpenAlbum={(album) => setDetailView({ kind: 'album', album })}
            onOpenArtist={(artist) => setDetailView({ kind: 'artist', artist })}
            onRemoveDownload={async (id) => {
              await window.qoreDesktop?.removeDownload?.(id);
              setDownloads((prev) => prev.filter((d) => d.id !== id));
            }}
            onOpenSpecialRoute={(route) => setDetailView({ kind: route })}
          />
        </div>

        <div style={{ display: !detailView && activeTab === 'search' ? 'block' : 'none' }}>
          <SearchPage
            sources={sources}
            activeSource={activeSource}
            history={searchHistory}
            onUpdateHistory={setSearchHistory}
            isTrackLiked={isTrackLiked}
            onToggleLikeTrack={handleToggleLikeTrack}
            onChangeSource={setActiveSource}
            onPlayTrack={playTrackFromQueue}
            onPlayNext={(track) => setQueueState((prev) => insertPlayNext(prev, track))}
          />
        </div>

        <div style={{ display: !detailView && activeTab === 'setting' ? 'block' : 'none' }}>
          <SettingsPage
            section={settingsSection}
            onChangeSection={(sec) => {
              setSettingsSection(sec);
              if (sec === 'logs') {
                window.qoreDesktop?.getLogs?.().then((l: string[]) => Array.isArray(l) && setLogs(l)).catch(() => {});
              }
            }}
            isDark={isDark}
            onToggleDark={setIsDark}
            frameRateMode={frameRateMode}
            onChangeFrameRateMode={setFrameRateMode}
            defaultQuality={defaultQuality}
            onChangeDefaultQuality={setDefaultQuality}
            crossfadeSec={crossfadeSec}
            onChangeCrossfadeSec={setCrossfadeSec}
            eqConfig={eqConfig}
            onChangeEqConfig={setEqConfig}
            lyricFontSize={lyricFontSize}
            onChangeLyricFontSize={setLyricFontSize}
            lyricOffsetMs={lyricOffsetMs}
            onChangeLyricOffsetMs={setLyricOffsetMs}
            desktopLyricsOpen={desktopLyricsOpen}
            desktopLyricsLocked={desktopLyricsLocked}
            onToggleDesktopLyrics={async (open) => {
              const res = await window.qoreDesktop?.toggleDesktopLyrics?.(open);
              setDesktopLyricsOpen(Boolean(res));
            }}
            onToggleDesktopLyricsLock={async (locked) => {
              await window.qoreDesktop?.setDesktopLyricsLock?.(locked);
              setDesktopLyricsLocked(locked);
            }}
            betaUpdates={betaUpdates}
            onToggleBetaUpdates={setBetaUpdates}
            sources={sources}
            onImportSource={async () => {
              await window.qoreDesktop?.importSource?.();
              const list = await window.qoreDesktop?.listSources?.();
              if (Array.isArray(list)) setSources(list);
            }}
            onToggleSource={async (providerId, enabled) => {
              await window.qoreDesktop?.toggleSource?.(providerId, enabled);
              setSources((prev) => {
                const updated = prev.map((s) => (s.providerId === providerId ? { ...s, enabled } : s));
                if (!enabled && activeSource === providerId) {
                  const fallbackSrc = updated.find((s) => s.enabled)?.providerId ?? 'netease';
                  setActiveSource(fallbackSrc);
                }
                return updated;
              });
            }}
            onOpenWebLogin={handleOpenWebLogin}
            downloadDir={downloadDir}
            onPickDownloadDir={async () => {
              const dir = await window.qoreDesktop?.pickDownloadDir?.();
              if (dir) setDownloadDir(dir);
            }}
            onClearCache={async () => {
              await window.qoreDesktop?.clearCache?.();
              setCacheClearedText('已清理缓存 ✓');
              window.setTimeout(() => setCacheClearedText(''), 3000);
            }}
            cacheClearedText={cacheClearedText}
            accountInfo={accountInfo}
            logs={logs}
            onCheckUpdate={() => setUpdateDialogOpen(true)}
          />
        </div>
      </div>

      {/* Non-blocking Playback / Auth Toast Notification */}
      {toastMessage && (
        <div
          style={{
            position: 'fixed',
            top: '56px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 95,
            padding: '10px 18px',
            borderRadius: '999px',
            background: isDark ? 'rgba(36, 36, 40, 0.94)' : 'rgba(255, 255, 255, 0.94)',
            backdropFilter: 'blur(18px) saturate(1.6)',
            WebkitBackdropFilter: 'blur(18px) saturate(1.6)',
            border: '1px solid var(--divider)',
            boxShadow: '0 10px 28px rgba(0,0,0,0.22)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '13px',
            fontWeight: 600,
            maxWidth: 'calc(100vw - 48px)',
          }}
        >
          <span>{toastMessage}</span>
          {!accountInfo.qqLoggedIn && !accountInfo.neteaseLoggedIn && (
            <button
              onClick={() => {
                setToastMessage(null);
                setPlayerOpen(false);
                setDetailView({ kind: 'account' });
              }}
              style={{
                padding: '4px 11px',
                borderRadius: '999px',
                background: 'var(--accent)',
                color: '#FFFFFF',
                fontSize: '12px',
                fontWeight: 700,
                flexShrink: 0,
              }}
            >
              去登录
            </button>
          )}
          <button
            onClick={() => setToastMessage(null)}
            style={{ color: 'var(--text-secondary)', fontSize: '12px', flexShrink: 0 }}
          >
            ✕
          </button>
        </div>
      )}

      {/* Floating Playback Queue Popover (播放列表) accessible directly from MiniPlayer on ANY page */}
      <PlaybackQueuePopover
        open={queuePopoverOpen}
        isDark={isDark}
        tracks={queueState.tracks}
        currentIndex={queueState.currentIndex}
        isPlaying={isPlaying}
        playMode={queueState.playMode}
        isTrackLiked={isTrackLiked}
        onClose={() => setQueuePopoverOpen(false)}
        onSelectIndex={(idx) => {
          const target = queueState.tracks[idx];
          if (target) void playTrackFromQueue(target);
        }}
        onRemoveIndex={(idx) => setQueueState((prev) => removeQueueTrack(prev, idx))}
        onClearQueue={() => {
          engineRef.current?.pause();
          setQueueState((prev) => ({
            ...prev,
            tracks: [],
            currentIndex: -1,
            shuffleOrder: [],
          }));
        }}
        onCyclePlayMode={handleCycleAllPlayModes}
        onToggleLikeTrack={handleToggleLikeTrack}
      />

      {/* Bottom Floating Liquid Glass Chrome (MiniPlayer + Interactive Capsule Tab Bar) */}
      <div
        style={{
          position: 'fixed',
          left: 0,
          right: 0,
          bottom: '16px',
          zIndex: 50,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '10px',
          pointerEvents: 'none',
        }}
      >
        <FloatingMiniPlayer
          title={currentTrack.title}
          artist={formatTrackSubtitle(currentTrack)}
          coverUrl={currentTrack.coverUrl}
          coverGradient="linear-gradient(135deg, #FF3B30 0%, #FF9F0A 100%)"
          isPlaying={isPlaying}
          isLoading={isResolvingAudio}
          isDark={isDark}
          queueCount={queueState.tracks.length}
          queueOpen={queuePopoverOpen}
          onPrev={handlePrev}
          onTogglePlay={handleTogglePlay}
          onNext={handleNext}
          onToggleQueue={() => setQueuePopoverOpen((v) => !v)}
          onOpenPlayer={() => {
            setQueuePopoverOpen(false);
            setPlayerOpen(true);
          }}
        />

        <GlasmioTabBar
          activeTab={activeTab}
          onSelectTab={handleTabChange}
          isDark={isDark}
          forcedLensState={forcedLens}
        />
      </div>

      {/* 1:1 AppleMusicTabletLayout Fullscreen Player Sheet */}
      <AppleMusicTabletPlayer
        open={playerOpen}
        track={currentTrack}
        queue={queueState.tracks}
        currentIndex={queueState.currentIndex}
        isPlaying={isPlaying}
        currentTimeMs={currentTimeMs}
        durationMs={durationMs}
        volume={volume}
        playMode={queueState.playMode}
        liked={isTrackLiked(currentTrack)}
        parsedLyrics={parsedLyrics}
        lyricOffsetMs={lyricOffsetMs}
        lyricFontSize={lyricFontSize}
        lyricFontWeight={700}
        showTranslation={showTranslation}
        showRomanization={showRomanization}
        frameRateMode={frameRateMode}
        detailMode={tabletDetailMode}
        onChangeDetailMode={setTabletDetailMode}
        onClose={() => setPlayerOpen(false)}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeekMs={(ms) => {
          setCurrentTimeMs(ms);
          engineRef.current?.seekToMs(ms);
        }}
        onVolumeChange={(v) => {
          setVolume(v);
          engineRef.current?.setVolume(v);
        }}
        onCyclePlayMode={() =>
          setQueueState((prev) => ({
            ...prev,
            playMode: prev.playMode === 'list_loop' ? 'single_loop' : 'list_loop',
          }))
        }
        onToggleShuffle={() =>
          setQueueState((prev) => ({
            ...prev,
            playMode: prev.playMode === 'shuffle' ? 'list_loop' : 'shuffle',
            shuffleOrder: buildShuffleOrder(prev.tracks.length, prev.currentIndex),
          }))
        }
        onToggleLike={() => handleToggleLikeTrack(currentTrack)}
        onToggleTranslation={() => setShowTranslation((v) => !v)}
        onToggleRomanization={() => setShowRomanization((v) => !v)}
        onSelectQueueIndex={(idx) => {
          const target = queueState.tracks[idx];
          if (target) void playTrackFromQueue(target);
        }}
        onRemoveQueueIndex={(idx) => setQueueState((prev) => removeQueueTrack(prev, idx))}
        onOpenComments={() => {
          setPlayerOpen(false);
          setDetailView({ kind: 'comments', track: currentTrack, comments: DEMO_COMMENTS });
        }}
      />

      {/* Apple-Style Liquid Glass Update Alert Dialog */}
      <GlasmioAlertDialog
        open={updateDialogOpen}
        title="当前版本 v1.2.0"
        message={'Qore Music 桌面版（Electron）v1.2.0\n包含 Glasmio 液态玻璃、.meisource 运行时、VIP 播放与逐字歌词引擎'}
        secondaryLabel="稍后再说"
        primaryLabel="前往 GitHub"
        isDark={isDark}
        onSecondary={() => setUpdateDialogOpen(false)}
        onPrimary={() => {
          setUpdateDialogOpen(false);
          window.qoreDesktop?.openExternal?.('https://github.com/liupoxiao/qore-music');
        }}
      />
    </div>
  );
};
