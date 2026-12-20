import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';
import type {
  AlbumDetail,
  AlbumRef,
  ArtistDetail,
  ArtistRef,
  AudioQuality,
  CommentItem,
  PlaylistDetail,
  PlaylistSummary,
  Track,
} from '@core/types/media';

interface NeteaseState {
  cookie: string;
  nickname?: string;
  userId?: string;
  avatarUrl?: string;
  isVip?: boolean;
  vipLabel?: string;
}

const HEADERS_BASE = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  Referer: 'https://music.163.com/',
};

function mapNeteaseSong(s: any, liked = false): Track {
  const al = s.al ?? s.album ?? {};
  const ar = s.ar ?? s.artists ?? [];
  return {
    id: String(s.id),
    providerId: 'netease',
    title: s.name ?? '未知曲目',
    artists: Array.isArray(ar)
      ? ar.map((a: any) => ({ id: String(a?.id ?? ''), name: a?.name ?? '未知歌手' }))
      : [{ id: '', name: '未知歌手' }],
    album: {
      id: String(al?.id ?? ''),
      title: al?.name ?? '',
      coverUrl: al?.picUrl ?? '',
    },
    durationMs: Number(s.dt ?? s.duration ?? 0),
    coverUrl: (al?.picUrl ?? '').replace(/^http:\/\//i, 'https://'),
    quality: 'hq_320',
    availableQualities: ['standard_128', 'hq_320', 'sq_flac'],
    ...(liked ? { liked: true } : {}),
  };
}

export class NeteaseAdapter {
  private stateFile: string;
  private state: NeteaseState = { cookie: '' };

  constructor(userDataDir?: string) {
    const dir = path.join(userDataDir ?? app.getPath('userData'), 'netease-state');
    fs.mkdirSync(dir, { recursive: true });
    this.stateFile = path.join(dir, 'session.json');
    if (fs.existsSync(this.stateFile)) {
      try {
        this.state = JSON.parse(fs.readFileSync(this.stateFile, 'utf8'));
      } catch {
        this.state = { cookie: '' };
      }
    }
  }

  getSession() {
    return {
      loggedIn: this.state.cookie.includes('MUSIC_U='),
      nickname: this.state.nickname ?? '',
      userId: this.state.userId ?? '',
      avatarUrl: this.state.avatarUrl ?? '',
      isVip: Boolean(this.state.isVip),
      vipLabel: this.state.vipLabel ?? '',
    };
  }

  async ensureSessionProfile() {
    if (!this.state.cookie.includes('MUSIC_U=')) {
      return this.getSession();
    }
    if (this.state.userId && this.state.nickname && this.state.vipLabel !== undefined) {
      return this.getSession();
    }
    await this.fetchAccountProfile().catch(() => {});
    return this.getSession();
  }

  async fetchAccountProfile() {
    if (!this.state.cookie) return this.getSession();
    const data = await this.requestJson('https://music.163.com/api/nuser/account/get');
    const profile = data?.profile ?? data?.account;
    if (profile && (profile.userId || profile.id)) {
      this.state.userId = String(profile.userId ?? profile.id);
      this.state.nickname = profile.nickname ?? profile.userName ?? this.state.nickname ?? '云音乐用户';
      this.state.avatarUrl = (profile.avatarUrl ?? '').replace(/^http:\/\//i, 'https://');
      const rawVipType = Number(profile.vipType ?? data?.account?.vipType ?? 0);
      let isVip = rawVipType > 0;
      let vipLabel = rawVipType >= 11 ? '黑胶VIP' : rawVipType > 0 ? '音乐包会员' : '';

      try {
        const vipRes = await this.requestJson('https://music.163.com/api/music-vip-membership/client/vip/info');
        const vd = vipRes?.data;
        if (vd) {
          const redPlus = vd.redplus?.vipCode > 0 && Number(vd.redplus?.expireTime) > Date.now();
          const assoc = vd.associator?.vipCode > 0 && Number(vd.associator?.expireTime) > Date.now();
          const pkg = vd.musicPackage?.vipCode > 0 && Number(vd.musicPackage?.expireTime) > Date.now();
          const level = Number(vd.redVipLevel ?? 0);
          const lvlStr = level > 0 ? ` Lv.${level}` : '';
          if (redPlus) {
            isVip = true;
            vipLabel = `黑胶SVIP${lvlStr}`;
          } else if (assoc) {
            isVip = true;
            vipLabel = `黑胶VIP${lvlStr}`;
          } else if (pkg) {
            isVip = true;
            vipLabel = `音乐包${lvlStr}`;
          }
        }
      } catch {}

      this.state.isVip = isVip;
      this.state.vipLabel = vipLabel;
      this.persist();
    }
    return this.getSession();
  }

  setCookie(cookie: string) {
    this.state.cookie = cookie;
    this.persist();
    void this.fetchAccountProfile().catch(() => {});
  }

  async setCookieAndFetchProfile(cookie: string) {
    this.state.cookie = cookie;
    this.persist();
    return this.fetchAccountProfile().catch(() => this.getSession());
  }

  logout() {
    this.state = { cookie: '' };
    this.persist();
  }

  private persist() {
    fs.writeFileSync(this.stateFile, JSON.stringify(this.state, null, 2), 'utf8');
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    const headers: Record<string, string> = {
      ...HEADERS_BASE,
      ...extra,
    };
    if (this.state.cookie) {
      const hasOs = /(?:^|;\s*)os=/i.test(this.state.cookie);
      headers.Cookie = hasOs ? this.state.cookie : `os=pc; appver=3.0.18.203152; ${this.state.cookie}`;
    } else {
      headers.Cookie = 'os=pc; appver=3.0.18.203152';
    }
    return headers;
  }

  private async requestJson(url: string, init?: RequestInit): Promise<any> {
    const headers = this.buildHeaders(init?.headers as Record<string, string> | undefined);
    const res = await fetch(url, { ...init, headers });
    return res.json();
  }

  async searchTracks(keyword: string, limit = 30): Promise<Track[]> {
    const url = `https://music.163.com/api/cloudsearch/pc?s=${encodeURIComponent(keyword)}&type=1&limit=${limit}&offset=0`;
    const data = await this.requestJson(url, { method: 'POST' });
    const songs = data?.result?.songs ?? [];
    if (Array.isArray(songs) && songs.length > 0) {
      return songs.map((s: any) => mapNeteaseSong(s));
    }
    // Fallback to classic search endpoint
    const fallbackUrl = `https://music.163.com/api/search/get/web?s=${encodeURIComponent(keyword)}&type=1&limit=${limit}&offset=0`;
    const fb = await this.requestJson(fallbackUrl, { method: 'POST' }).catch(() => null);
    const fbSongs = fb?.result?.songs ?? [];
    return Array.isArray(fbSongs) ? fbSongs.map((s: any) => mapNeteaseSong(s)) : [];
  }

  async getToplists(): Promise<PlaylistSummary[]> {
    const data = await this.requestJson('https://music.163.com/api/toplist');
    const list = data?.list ?? [];
    return list.slice(0, 20).map((item: any) => ({
      id: String(item.id),
      providerId: 'netease',
      title: item.name ?? '',
      description: item.description ?? item.updateFrequency ?? '',
      coverUrl: (item.coverImgUrl ?? '').replace(/^http:\/\//i, 'https://'),
      trackCount: Number(item.trackCount ?? 0),
      playCount: Number(item.playCount ?? 0),
      isToplist: true,
    }));
  }

  async getSongDetailsByIds(ids: string[]): Promise<Track[]> {
    const cleanIds = ids.filter((id) => /^\d+$/.test(id)).slice(0, 2000);
    if (cleanIds.length === 0) return [];
    const results: Track[] = [];
    for (let offset = 0; offset < cleanIds.length; offset += 200) {
      const chunk = cleanIds.slice(offset, offset + 200);
      const cParam = JSON.stringify(chunk.map((id) => ({ id: Number(id) })));
      const body = `c=${encodeURIComponent(cParam)}&ids=${encodeURIComponent(JSON.stringify(chunk.map(Number)))}`;
      const data = await this.requestJson('https://music.163.com/api/v3/song/detail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
      }).catch(() => null);
      const songs = data?.songs ?? [];
      if (Array.isArray(songs)) {
        results.push(...songs.map((s: any) => mapNeteaseSong(s)));
      }
    }
    return results;
  }

  async getPlaylistDetail(playlistId: string): Promise<PlaylistDetail> {
    const body = `id=${encodeURIComponent(playlistId)}&n=1000&s=0`;
    const data = await this.requestJson('https://music.163.com/api/v6/playlist/detail', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body,
    });
    const pl = data?.playlist ?? {};
    let tracks: Track[] = Array.isArray(pl.tracks) ? pl.tracks.map((s: any) => mapNeteaseSong(s)) : [];
    const trackIds: string[] = Array.isArray(pl.trackIds)
      ? pl.trackIds.map((t: any) => String(t?.id ?? '')).filter(Boolean)
      : [];

    if (trackIds.length > tracks.length) {
      const hydrated = await this.getSongDetailsByIds(trackIds).catch(() => []);
      if (hydrated.length > tracks.length) {
        tracks = hydrated;
      }
    }

    return {
      id: String(pl.id ?? playlistId),
      providerId: 'netease',
      title: pl.name ?? '歌单',
      description: pl.description ?? '',
      coverUrl: (pl.coverImgUrl ?? '').replace(/^http:\/\//i, 'https://'),
      trackCount: Number(pl.trackCount ?? (trackIds.length || tracks.length)),
      playCount: Number(pl.playCount ?? 0),
      creatorName: pl.creator?.nickname ?? '',
      tracks,
    };
  }

  async getUserPlaylists(): Promise<{ likedPlaylistId: string | null; playlists: PlaylistSummary[] }> {
    const session = await this.ensureSessionProfile();
    if (!session.loggedIn || !session.userId) {
      return { likedPlaylistId: null, playlists: [] };
    }
    let likedPlaylistId: string | null = null;
    const playlists: PlaylistSummary[] = [];
    const seen = new Set<string>();

    for (let offset = 0; offset < 500; offset += 100) {
      const data = await this.requestJson(
        `https://music.163.com/api/user/playlist?uid=${encodeURIComponent(session.userId)}&limit=100&offset=${offset}`,
      ).catch(() => null);
      const rawList: any[] = Array.isArray(data?.playlist) ? data.playlist : [];
      if (rawList.length === 0) break;

      for (const item of rawList) {
        const id = String(item?.id ?? '');
        if (!id || seen.has(id)) continue;
        seen.add(id);
        if (Number(item?.specialType) === 5 && !likedPlaylistId) {
          likedPlaylistId = id;
        }
        playlists.push({
          id,
          providerId: 'netease',
          title: item.name ?? '歌单',
          description: item.description || (item.creator?.nickname ? `创建者：${item.creator.nickname}` : '网易云歌单'),
          coverUrl: (item.coverImgUrl ?? '').replace(/^http:\/\//i, 'https://'),
          trackCount: Number(item.trackCount ?? 0),
          playCount: Number(item.playCount ?? 0),
          creatorName: item.creator?.nickname ?? '',
        });
      }

      if (!data?.more || rawList.length < 100) break;
    }

    return { likedPlaylistId, playlists };
  }

  async getLikedTracks(): Promise<Track[]> {
    const session = await this.ensureSessionProfile();
    if (!session.loggedIn || !session.userId) return [];

    const { likedPlaylistId } = await this.getUserPlaylists().catch(() => ({ likedPlaylistId: null, playlists: [] }));
    if (likedPlaylistId) {
      const detail = await this.getPlaylistDetail(likedPlaylistId).catch(() => null);
      if (detail && detail.tracks.length > 0) {
        return detail.tracks.map((t) => ({ ...t, liked: true }));
      }
    }

    const likeData = await this.requestJson(
      `https://music.163.com/api/song/like/get?uid=${encodeURIComponent(session.userId)}`,
    ).catch(() => null);
    const ids: string[] = Array.isArray(likeData?.ids) ? likeData.ids.map((id: any) => String(id)) : [];
    if (ids.length === 0) return [];
    const tracks = await this.getSongDetailsByIds(ids.slice(0, 200)).catch(() => []);
    return tracks.map((t) => ({ ...t, liked: true }));
  }

  async likeTrack(songId: string, like: boolean): Promise<boolean> {
    if (!this.getSession().loggedIn) return false;
    const data = await this.requestJson(
      `https://music.163.com/api/radio/like?alg=itembased&trackId=${encodeURIComponent(songId)}&like=${like ? 'true' : 'false'}&time=25`,
      { method: 'POST' },
    ).catch(() => null);
    return Number(data?.code) === 200;
  }

  async getSavedAlbums(): Promise<Array<AlbumRef & { providerId: string; artistName?: string; trackCount?: number }>> {
    if (!this.getSession().loggedIn) return [];
    const data = await this.requestJson('https://music.163.com/api/album/sublist?limit=50&offset=0').catch(() => null);
    const list: any[] = Array.isArray(data?.data) ? data.data : [];
    return list.map((a) => ({
      id: String(a.id ?? ''),
      providerId: 'netease',
      title: a.name ?? '未知专辑',
      coverUrl: (a.picUrl ?? '').replace(/^http:\/\//i, 'https://'),
      artistName: Array.isArray(a.artists) ? a.artists.map((ar: any) => ar.name).join(' / ') : a.artist?.name ?? '',
      trackCount: Number(a.size ?? 0),
    }));
  }

  async getFollowedArtists(): Promise<Array<ArtistRef & { providerId: string }>> {
    if (!this.getSession().loggedIn) return [];
    const data = await this.requestJson('https://music.163.com/api/artist/sublist?limit=50&offset=0').catch(() => null);
    const list: any[] = Array.isArray(data?.data) ? data.data : [];
    return list.map((ar) => ({
      id: String(ar.id ?? ''),
      providerId: 'netease',
      name: ar.name ?? '未知歌手',
      avatarUrl: (ar.picUrl ?? ar.img1v1Url ?? '').replace(/^http:\/\//i, 'https://'),
    }));
  }

  async getAlbumDetail(albumId: string): Promise<AlbumDetail> {
    const data = await this.requestJson(`https://music.163.com/api/v1/album/${encodeURIComponent(albumId)}`);
    const album = data?.album ?? {};
    const songs = Array.isArray(data?.songs) ? data.songs.map((s: any) => mapNeteaseSong(s)) : [];
    return {
      id: String(album.id ?? albumId),
      providerId: 'netease',
      title: album.name ?? '专辑',
      artistName: album.artist?.name ?? '',
      artistId: album.artist?.id ? String(album.artist.id) : undefined,
      coverUrl: (album.picUrl ?? '').replace(/^http:\/\//i, 'https://'),
      description: album.description ?? '',
      tracks: songs,
    };
  }

  async getArtistDetail(artistId: string): Promise<ArtistDetail> {
    const data = await this.requestJson(`https://music.163.com/api/v1/artist/${encodeURIComponent(artistId)}`);
    const artist = data?.artist ?? {};
    const hotSongs = Array.isArray(data?.hotSongs) ? data.hotSongs.map((s: any) => mapNeteaseSong(s)) : [];
    return {
      id: String(artist.id ?? artistId),
      providerId: 'netease',
      name: artist.name ?? '歌手',
      avatarUrl: (artist.picUrl ?? artist.img1v1Url ?? '').replace(/^http:\/\//i, 'https://'),
      bio: artist.briefDesc ?? '',
      hotTracks: hotSongs,
      albums: [],
    };
  }

  async getCloudTracks(): Promise<Track[]> {
    if (!this.getSession().loggedIn) return [];
    const data = await this.requestJson('https://music.163.com/api/v1/cloud/get?limit=100&offset=0').catch(() => null);
    const list: any[] = Array.isArray(data?.data) ? data.data : [];
    return list
      .map((entry) => {
        if (entry?.simpleSong?.id) {
          const t = mapNeteaseSong(entry.simpleSong);
          return {
            ...t,
            title: t.title && t.title !== '未知曲目' ? t.title : entry.songName || '云盘曲目',
          };
        }
        if (entry?.songId) {
          return {
            id: String(entry.songId),
            providerId: 'netease',
            title: entry.songName || entry.fileName || '云盘曲目',
            artists: [{ id: '', name: entry.artist || '未知歌手' }],
            album: { id: '', title: entry.album || '网易云盘' },
            durationMs: 0,
            coverUrl: '',
            quality: 'sq_flac' as AudioQuality,
          };
        }
        return null;
      })
      .filter((t): t is Track => Boolean(t));
  }

  async getLyrics(songId: string): Promise<{ lrc: string; tlyric?: string; romalrc?: string; yrc?: string }> {
    const data = await this.requestJson(
      `https://music.163.com/api/song/lyric?id=${encodeURIComponent(songId)}&lv=1&kv=1&tv=-1&rv=-1&yv=1`,
    );
    return {
      lrc: data?.lrc?.lyric ?? '',
      tlyric: data?.tlyric?.lyric ?? '',
      romalrc: data?.romalrc?.lyric ?? '',
      yrc: data?.yrc?.lyric ?? '',
    };
  }

  async getComments(songId: string, limit = 25): Promise<{ hot: CommentItem[]; latest: CommentItem[] }> {
    const data = await this.requestJson(
      `https://music.163.com/api/v1/resource/comments/R_SO_4_${encodeURIComponent(songId)}?limit=${limit}&offset=0`,
    );
    const mapComment = (c: any): CommentItem => ({
      id: String(c.commentId ?? ''),
      userNickname: c.user?.nickname ?? '音乐听众',
      userAvatarUrl: (c.user?.avatarUrl ?? '').replace(/^http:\/\//i, 'https://'),
      content: c.content ?? '',
      timeMs: Number(c.time ?? Date.now()),
      likedCount: Number(c.likedCount ?? 0),
      liked: Boolean(c.liked),
      replyCount: Array.isArray(c.beReplied) ? c.beReplied.length : 0,
    });
    return {
      hot: (data?.hotComments ?? []).map(mapComment),
      latest: (data?.comments ?? []).map(mapComment),
    };
  }

  async resolvePlayUrl(
    songId: string,
    quality: AudioQuality = 'hq_320',
    allowTrial = false,
  ): Promise<string | null> {
    if (!/^\d+$/.test(songId)) return null;

    const levelChain: Array<{ level: string; br: number }> =
      quality === 'hires'
        ? [
            { level: 'hires', br: 999000 },
            { level: 'lossless', br: 999000 },
            { level: 'exhigh', br: 320000 },
            { level: 'standard', br: 128000 },
          ]
        : quality === 'sq_flac'
          ? [
              { level: 'lossless', br: 999000 },
              { level: 'exhigh', br: 320000 },
              { level: 'standard', br: 128000 },
            ]
          : quality === 'hq_320'
            ? [
                { level: 'exhigh', br: 320000 },
                { level: 'standard', br: 128000 },
              ]
            : [{ level: 'standard', br: 128000 }];

    let sawTrialOnly = false;

    for (const step of levelChain) {
      try {
        const v1 = await this.requestJson(
          `https://music.163.com/api/song/enhance/player/url/v1?ids=[${encodeURIComponent(songId)}]&level=${step.level}&encodeType=flac`,
        );
        const item = v1?.data?.[0];
        if (item?.url) {
          if (!item.freeTrialInfo) {
            return String(item.url).replace(/^http:\/\//i, 'https://');
          }
          sawTrialOnly = true;
          if (allowTrial && step.level === 'standard') {
            return String(item.url).replace(/^http:\/\//i, 'https://');
          }
        }
      } catch {}

      try {
        const legacy = await this.requestJson(
          `https://music.163.com/api/song/enhance/player/url?ids=[${encodeURIComponent(songId)}]&br=${step.br}`,
        );
        const item = legacy?.data?.[0];
        if (item?.url) {
          if (!item.freeTrialInfo) {
            return String(item.url).replace(/^http:\/\//i, 'https://');
          }
          sawTrialOnly = true;
          if (allowTrial && step.level === 'standard') {
            return String(item.url).replace(/^http:\/\//i, 'https://');
          }
        }
      } catch {}
    }

    // Do not fall back to outer/url if API already confirmed this track only has a 30s VIP trial
    if (sawTrialOnly && !allowTrial) {
      return null;
    }

    // Verify outer redirect URL instead of returning a broken 404 redirect
    try {
      const outerUrl = `https://music.163.com/song/media/outer/url?id=${encodeURIComponent(songId)}.mp3`;
      const probe = await fetch(outerUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          ...this.buildHeaders({ Range: 'bytes=0-0' }),
        },
      });
      const loc = probe.headers.get('location') || '';
      if (loc && !/\/404(?:\?|$)/i.test(loc)) {
        return loc.replace(/^http:\/\//i, 'https://');
      }
      if (probe.status >= 200 && probe.status < 300) {
        const ct = (probe.headers.get('content-type') || '').toLowerCase();
        if (ct.startsWith('audio/') || ct.includes('octet-stream')) {
          return outerUrl;
        }
      }
    } catch {}

    return null;
  }
}
