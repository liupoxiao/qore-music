import type { HttpClient, StorageAdapter } from '@core/adapters/platform'
import type { FallbackSourceManager } from '@core/fallback/manager'
import type { QQLyricFetcher } from '@core/lyrics/pipeline'
import type {
  AudioQuality,
  PlaylistDetail,
  PlaylistSummary,
  PlayUrlResult,
  Track,
  UserAccount
} from '@shared/types'

const MUSICU_URL = 'https://u.y.qq.com/cgi-bin/musicu.fcg'
const LYRIC_URL = 'https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg'
const DISS_DETAIL_URL =
  'https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg'
const PROFILE_URL =
  'https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg'

const COOKIE_STORAGE_KEY = 'qqmusic:cookie'
const ACCOUNT_META_KEY = 'qqmusic:account_meta'

const DEFAULT_HEADERS = {
  Referer: 'https://y.qq.com/',
  Origin: 'https://y.qq.com',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
}

const QUALITY_FILE_PREFIX: Record<AudioQuality, { prefix: string; ext: string }> = {
  standard: { prefix: 'M500', ext: '.mp3' },
  hq: { prefix: 'M800', ext: '.mp3' },
  sq: { prefix: 'F000', ext: '.flac' },
  hr: { prefix: 'RS01', ext: '.flac' }
}

function normalizeHttps(url: string): string {
  if (!url) return ''
  return url.replace(/^http:\/\//i, 'https://')
}

function buildCoverUrl(albumMid: string): string {
  if (!albumMid) return ''
  return `https://y.gtimg.cn/music/photo_new/T002R800x800M000${albumMid}.jpg`
}

function parseCookieField(cookie: string, key: string): string {
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${key}=([^;]+)`))
  return match ? match[1].trim() : ''
}

function extractUin(cookie: string): string {
  const raw =
    parseCookieField(cookie, 'uin') ||
    parseCookieField(cookie, 'p_uin') ||
    parseCookieField(cookie, 'wxuin') ||
    parseCookieField(cookie, 'euin')
  return raw.replace(/^[o0]+/i, '') || '0'
}

function base64Decode(b64: string): string {
  if (!b64) return ''
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(b64, 'base64').toString('utf-8')
  }
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new TextDecoder('utf-8').decode(bytes)
}

function mapRawSongItem(item: Record<string, unknown>): Track {
  const album = (item.album as Record<string, unknown>) ?? {}
  const file = (item.file as Record<string, unknown>) ?? {}
  const singers = (item.singer as Array<{ name?: string }>) ?? []
  const pay = (item.pay as { pay_play?: number; payplay?: number }) ?? {}
  const albumMid = String(album.mid ?? item.albummid ?? '')
  const mid = String(item.mid ?? item.songmid ?? '')
  const mediaMid = String(file.media_mid ?? item.strMediaMid ?? mid)
  return {
    id: String(item.id ?? item.songid ?? ''),
    mid,
    mediaMid: mediaMid || mid,
    name: String(item.title ?? item.name ?? item.songname ?? '未知歌曲'),
    artists: singers.map((s) => s.name || '未知歌手'),
    album: {
      id: String(album.id ?? item.albumid ?? ''),
      mid: albumMid,
      name: String(album.name ?? album.title ?? item.albumname ?? ''),
      coverUrl: buildCoverUrl(albumMid)
    },
    durationMs: Number(item.interval ?? 0) * 1000,
    vip: pay.pay_play === 1 || pay.payplay === 1,
    source: 'qqmusic'
  }
}

/**
 * Checks whether the first 16 bytes of an audio stream match a standard unencrypted
 * Chromium-decodable container (FLAC, MP3/ID3, M4A/MP4 ftyp, Ogg, WAV).
 * Rejects encrypted proprietary containers (e.g. QMC/MFLAC) and HTML/XML 403/404 pages.
 */
function hasPlayableAudioMagicBytes(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 8) return false
  const b = new Uint8Array(buf)
  // "fLaC"
  if (b[0] === 0x66 && b[1] === 0x4c && b[2] === 0x61 && b[3] === 0x43) return true
  // "ID3" (MP3 or ID3-tagged FLAC)
  if (b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) return true
  // Raw MPEG ADTS/MP3 frame sync
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return true
  // ISO BMFF / M4A ("ftyp" at offset 4)
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return true
  // "OggS"
  if (b[0] === 0x4f && b[1] === 0x67 && b[2] === 0x67 && b[3] === 0x53) return true
  // "RIFF" (WAV)
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46) return true
  return false
}

export class QQMusicAdapter implements QQLyricFetcher {
  private cookie = ''
  private cachedNickname?: string
  private cachedAvatarUrl?: string

  constructor(
    private readonly http: HttpClient,
    private readonly storage: StorageAdapter,
    private readonly fallbackManager?: FallbackSourceManager
  ) {}

  async init(): Promise<void> {
    const saved = await this.storage.get<string>(COOKIE_STORAGE_KEY)
    if (saved) {
      this.cookie = saved
    }
    const meta = await this.storage.get<{ nickname?: string; avatarUrl?: string }>(
      ACCOUNT_META_KEY
    )
    if (meta) {
      this.cachedNickname = meta.nickname
      this.cachedAvatarUrl = meta.avatarUrl
    }
  }

  async setCookie(cookie: string): Promise<UserAccount> {
    this.cookie = cookie.trim()
    this.cachedNickname = undefined
    this.cachedAvatarUrl = undefined
    await this.storage.set(COOKIE_STORAGE_KEY, this.cookie)
    await this.storage.delete(ACCOUNT_META_KEY)
    // Eagerly attempt to enrich user profile nickname/avatar
    try {
      const { account } = await this.getUserPlaylists()
      return account
    } catch {
      return this.getAccount()
    }
  }

  async clearCookie(): Promise<UserAccount> {
    this.cookie = ''
    this.cachedNickname = undefined
    this.cachedAvatarUrl = undefined
    await this.storage.delete(COOKIE_STORAGE_KEY)
    await this.storage.delete(ACCOUNT_META_KEY)
    return this.getAccount()
  }

  async getAccount(): Promise<UserAccount> {
    const uin = extractUin(this.cookie)
    const hasAuthKey = Boolean(
      parseCookieField(this.cookie, 'qm_keyst') ||
        parseCookieField(this.cookie, 'qqmusic_key') ||
        parseCookieField(this.cookie, 'wx_access_token')
    )
    const loggedIn = Boolean(this.cookie && (hasAuthKey || (uin && uin !== '0')))
    return {
      loggedIn,
      uin: loggedIn && uin !== '0' ? uin : undefined,
      nickname: loggedIn
        ? this.cachedNickname || (uin !== '0' ? `QQ 音乐 (${uin})` : 'QQ 音乐用户')
        : undefined,
      avatarUrl: loggedIn ? this.cachedAvatarUrl : undefined,
      hasCookie: Boolean(this.cookie)
    }
  }

  private buildHeaders(extra?: Record<string, string>): Record<string, string> {
    return {
      ...DEFAULT_HEADERS,
      ...(this.cookie ? { Cookie: this.cookie } : {}),
      ...extra
    }
  }

  async search(keyword: string, limit = 30): Promise<Track[]> {
    const q = keyword.trim()
    if (!q) return []

    const uin = extractUin(this.cookie)

    // When authenticated with Cookie, try desktop/light musicu.fcg search first
    if (this.cookie && uin !== '0') {
      const payload = {
        comm: {
          ct: 11,
          cv: 1003006,
          v: 1003006,
          tmeAppID: 'qqmusiclight',
          uin
        },
        req: {
          method: 'DoSearchForQQMusicDesktop',
          module: 'music.search.SearchCgiService',
          param: {
            grp: 1,
            num_per_page: limit,
            page_num: 1,
            query: q,
            search_type: 0
          }
        }
      }

      try {
        const res = await this.http.request<Record<string, unknown>>({
          url: MUSICU_URL,
          method: 'POST',
          headers: this.buildHeaders({
            'Content-Type': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Linux; Android 12) AppleWebKit/537.36'
          }),
          body: JSON.stringify(payload),
          responseType: 'json',
          timeoutMs: 6000
        })

        const reqData = res.data?.req as {
          code?: number
          data?: { body?: { song?: { list?: Array<Record<string, unknown>> } } }
        }
        const songList = reqData?.data?.body?.song?.list ?? []
        if (songList.length > 0) {
          return songList.map(mapRawSongItem)
        }
      } catch {
        // Fall through to fast universal CGI search
      }
    }

    // Fast universal search CGI (works reliably both unauthenticated and authenticated)
    const fallbackUrl = `https://c.y.qq.com/soso/fcgi-bin/client_search_cp?p=1&n=${limit}&w=${encodeURIComponent(
      q
    )}&format=json`
    const fbRes = await this.http.request<{
      data?: { song?: { list?: Array<Record<string, unknown>> } }
    }>({
      url: fallbackUrl,
      method: 'GET',
      headers: this.buildHeaders(),
      responseType: 'json',
      timeoutMs: 8000
    })

    const fbList = fbRes.data?.data?.song?.list ?? []
    return fbList.map(mapRawSongItem)
  }

  async getRecommendPlaylists(): Promise<PlaylistSummary[]> {
    const payload = {
      comm: { ct: 24, cv: 0 },
      recomPlaylist: {
        module: 'playlist.HotRecommendServer',
        method: 'get_hot_recommend',
        param: { async: 1, cmd: 2 }
      }
    }

    const res = await this.http.request<Record<string, unknown>>({
      url: MUSICU_URL,
      method: 'POST',
      headers: this.buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
      responseType: 'json',
      timeoutMs: 8000
    })

    const list =
      (
        res.data?.recomPlaylist as {
          data?: { v_hot?: Array<Record<string, unknown>> }
        }
      )?.data?.v_hot ?? []

    return list.slice(0, 16).map((item) => ({
      id: String(item.content_id ?? ''),
      title: String(item.title ?? '推荐歌单'),
      subtitle: String(item.username ?? ''),
      coverUrl: normalizeHttps(String(item.cover ?? '')),
      listenCount: Number(item.listen_num ?? 0),
      kind: 'playlist'
    }))
  }

  async getTopLists(): Promise<PlaylistSummary[]> {
    const payload = {
      comm: { ct: 24, cv: 0 },
      toplist: {
        module: 'music.musicToplist.Toplist',
        method: 'GetAll',
        param: {}
      }
    }

    const res = await this.http.request<Record<string, unknown>>({
      url: MUSICU_URL,
      method: 'POST',
      headers: this.buildHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
      responseType: 'json',
      timeoutMs: 8000
    })

    const groups =
      (
        res.data?.toplist as {
          data?: {
            group?: Array<{
              groupName?: string
              toplist?: Array<Record<string, unknown>>
            }>
          }
        }
      )?.data?.group ?? []

    const out: PlaylistSummary[] = []
    for (const g of groups) {
      for (const t of g.toplist ?? []) {
        if (!t.topId) continue
        out.push({
          id: String(t.topId),
          title: String(t.title ?? '排行榜'),
          subtitle: String(t.updateTips ?? g.groupName ?? ''),
          coverUrl: normalizeHttps(String(t.frontPicUrl || t.headPicUrl || '')),
          listenCount: Number(t.listenNum ?? 0),
          kind: 'toplist'
        })
      }
    }
    return out.slice(0, 16)
  }

  async getPlaylistDetail(
    id: string,
    kind: PlaylistSummary['kind'] = 'playlist'
  ): Promise<PlaylistDetail | null> {
    if (kind === 'toplist') {
      const topId = Number(id)
      const payload = {
        comm: { ct: 24, cv: 0 },
        topDetail: {
          module: 'musicToplist.ToplistInfoServer',
          method: 'GetDetail',
          param: { topId, offset: 0, num: 100 }
        }
      }
      const res = await this.http.request<Record<string, unknown>>({
        url: MUSICU_URL,
        method: 'POST',
        headers: this.buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
        responseType: 'json',
        timeoutMs: 8000
      })

      const data = (res.data?.topDetail as { data?: Record<string, unknown> })?.data
      if (!data) return null
      const info = (data.data as Record<string, unknown>) ?? {}
      const songs = (data.songInfoList as Array<Record<string, unknown>>) ?? []
      return {
        id,
        title: String(info.title ?? '巅峰榜'),
        description: String(info.intro ?? '').replace(/<br\s*\/?>/gi, '\n'),
        coverUrl: normalizeHttps(String(info.frontPicUrl || info.headPicUrl || '')),
        creatorName: 'QQ 音乐官方榜',
        tracks: songs.map(mapRawSongItem),
        kind: 'toplist'
      }
    }

    const url = `${DISS_DETAIL_URL}?type=1&json=1&utf8=1&onlysong=0&new_format=1&disstid=${encodeURIComponent(
      id
    )}&format=json`
    const res = await this.http.request<{
      cdlist?: Array<Record<string, unknown>>
    }>({
      url,
      method: 'GET',
      headers: this.buildHeaders(),
      responseType: 'json',
      timeoutMs: 8000
    })

    const cd = res.data?.cdlist?.[0]
    if (!cd) return null

    const songs = (cd.songlist as Array<Record<string, unknown>>) ?? []
    return {
      id,
      title: String(cd.dissname ?? '歌单'),
      description: String(cd.desc ?? '').replace(/<br\s*\/?>/gi, '\n'),
      coverUrl: normalizeHttps(String(cd.logo ?? '')),
      creatorName: String(cd.nickname ?? ''),
      tracks: songs.map(mapRawSongItem),
      kind
    }
  }

  async getUserPlaylists(): Promise<{
    account: UserAccount
    playlists: PlaylistSummary[]
  }> {
    const account = await this.getAccount()
    if (!account.loggedIn) {
      return { account, playlists: [] }
    }

    const uin = account.uin || '0'
    const url = `${PROFILE_URL}?cid=205360838&userid=${encodeURIComponent(
      uin
    )}&reqfrom=1&format=json`

    const playlists: PlaylistSummary[] = []

    try {
      const res = await this.http.request<{
        code?: number
        data?: {
          creator?: { nick?: string; headpic?: string }
          mymusic?: Array<Record<string, unknown>>
          mydiss?: { list?: Array<Record<string, unknown>> }
        }
      }>({
        url,
        method: 'GET',
        headers: this.buildHeaders(),
        responseType: 'json',
        timeoutMs: 8000
      })

      const data = res.data?.data
      if (data?.creator) {
        if (data.creator.nick) this.cachedNickname = data.creator.nick
        if (data.creator.headpic) {
          this.cachedAvatarUrl = normalizeHttps(data.creator.headpic)
        }
        await this.storage.set(ACCOUNT_META_KEY, {
          nickname: this.cachedNickname,
          avatarUrl: this.cachedAvatarUrl
        })
      }

      // "我喜欢" is typically index 0 of mymusic
      const liked = data?.mymusic?.[0]
      if (liked?.id && String(liked.id) !== '0') {
        playlists.push({
          id: String(liked.id),
          title: String(liked.title || '我喜欢'),
          subtitle: String(liked.subtitle || `${liked.num0 ?? ''} 首`),
          coverUrl: normalizeHttps(String(liked.laypic || liked.picurl || '')),
          trackCount: Number(liked.num0 ?? 0),
          kind: 'liked'
        })
      }

      for (const d of data?.mydiss?.list ?? []) {
        if (!d.dissid) continue
        playlists.push({
          id: String(d.dissid),
          title: String(d.title ?? '自建歌单'),
          subtitle: String(d.subtitle ?? ''),
          coverUrl: normalizeHttps(String(d.picurl ?? '')),
          kind: 'playlist'
        })
      }
    } catch {
      // Ignore profile fetch failures
    }

    const updatedAccount = await this.getAccount()
    return { account: updatedAccount, playlists }
  }

  private async resolveMediaMid(track: Track): Promise<{
    mediaMid: string
    hasHires: boolean
    hasFlac: boolean
    has320: boolean
    has128: boolean
  }> {
    try {
      const payload = {
        comm: { ct: 24, cv: 0 },
        songinfo: {
          module: 'music.pf_song_detail_svr',
          method: 'get_song_detail_yqq',
          param: { song_type: 0, song_mid: track.mid }
        }
      }
      const res = await this.http.request<{
        songinfo?: {
          data?: {
            track_info?: {
              file?: Record<string, unknown>
            }
          }
        }
      }>({
        url: MUSICU_URL,
        method: 'POST',
        headers: this.buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
        responseType: 'json',
        timeoutMs: 4000
      })
      const f = res.data?.songinfo?.data?.track_info?.file
      if (f) {
        return {
          mediaMid: String(f.media_mid || track.mediaMid || track.mid),
          hasHires: Number(f.size_hires ?? 0) > 0,
          hasFlac: Number(f.size_flac ?? 0) > 0,
          has320: Number(f.size_320mp3 ?? 0) > 0,
          has128: Number(f.size_128mp3 ?? 0) > 0 || Number(f.size_96aac ?? 0) > 0
        }
      }
    } catch {
      // Fall back to track's existing mid/mediaMid
    }
    return {
      mediaMid: track.mediaMid || track.mid,
      hasHires: true,
      hasFlac: true,
      has320: true,
      has128: true
    }
  }

  private async verifyStreamUrl(url: string): Promise<string | null> {
    let targetUrl = url
    for (let hop = 0; hop <= 2; hop++) {
      try {
        const res = await this.http.request<ArrayBuffer>({
          url: targetUrl,
          method: 'GET',
          headers: {
            Range: 'bytes=0-15',
            Referer: DEFAULT_HEADERS.Referer,
            'User-Agent': DEFAULT_HEADERS['User-Agent']
          },
          responseType: 'arraybuffer',
          timeoutMs: 5000
        })

        // Manually follow 301/302/303/307/308 redirects (handles cross-scheme https->http on Android HttpURLConnection)
        if (
          res.status === 301 ||
          res.status === 302 ||
          res.status === 303 ||
          res.status === 307 ||
          res.status === 308
        ) {
          const location = res.headers['location']
          if (!location) return null
          targetUrl = new URL(location, targetUrl).toString()
          continue
        }

        if ((res.status === 200 || res.status === 206) && res.data) {
          return hasPlayableAudioMagicBytes(res.data) ? targetUrl : null
        }
        return null
      } catch {
        return null
      }
    }
    return null
  }

  private buildSipCandidates(rawSips: string[] | undefined): string[] {
    const ordered: string[] = []
    const pushUnique = (raw: string) => {
      const trimmed = raw.trim()
      if (!trimmed) return
      const normalized = trimmed.endsWith('/') ? trimmed : `${trimmed}/`
      if (!ordered.includes(normalized)) {
        ordered.push(normalized)
      }
    }

    const rawList = (rawSips ?? []).map((s) => s.trim()).filter(Boolean)
    // 1. HTTPS candidates first (prefer isure.stream.qqmusic.qq.com)
    const httpsList = rawList.map(normalizeHttps)
    httpsList.sort((a, b) => {
      const aIsure = a.includes('isure.stream.qqmusic.qq.com') ? 0 : 1
      const bIsure = b.includes('isure.stream.qqmusic.qq.com') ? 0 : 1
      return aIsure - bIsure
    })
    for (const s of httpsList) pushUnique(s)

    // 2. Preserve original HTTP sip URLs as fallback (for networks/WebViews with HTTPS CDN issues)
    for (const s of rawList) pushUnique(s)

    // 3. Default CDN fallbacks
    pushUnique('https://isure.stream.qqmusic.qq.com/')
    pushUnique('https://ws.stream.qqmusic.qq.com/')
    pushUnique('http://ws.stream.qqmusic.qq.com/')

    return ordered
  }

  async getPlayUrl(track: Track, quality: AudioQuality = 'hq'): Promise<PlayUrlResult> {
    if (track.audioUrl) {
      return {
        url: track.audioUrl,
        quality,
        source: track.source === 'fallback' ? 'fallback' : 'qqmusic'
      }
    }

    const uin = extractUin(this.cookie)
    const fileMeta = await this.resolveMediaMid(track)
    const mediaMid = fileMeta.mediaMid

    const desiredOrder: AudioQuality[] =
      quality === 'hr'
        ? ['hr', 'sq', 'hq', 'standard']
        : quality === 'sq'
          ? ['sq', 'hq', 'standard']
          : quality === 'hq'
            ? ['hq', 'standard']
            : ['standard']

    // Filter out formats that don't exist on server (prevents CgiGetVkey signing 404 RS01/F000 URLs)
    const candidates: Array<{ quality: AudioQuality; filename?: string }> = []
    for (const q of desiredOrder) {
      if (q === 'hr' && !fileMeta.hasHires) continue
      if (q === 'sq' && !fileMeta.hasFlac) continue
      if (q === 'hq' && !fileMeta.has320) continue
      const { prefix, ext } = QUALITY_FILE_PREFIX[q]
      candidates.push({ quality: q, filename: `${prefix}${mediaMid}${ext}` })
    }
    // Always append server-default C400 m4a as universal final candidate
    candidates.push({ quality: 'standard', filename: undefined })

    let unverifiedFallback: {
      url: string
      quality: AudioQuality
      isTrial: boolean
    } | null = null

    for (const cand of candidates) {
      const param: Record<string, unknown> = {
        guid: '7382910456',
        songmid: [track.mid],
        songtype: [0],
        uin,
        loginflag: 1,
        platform: '20'
      }
      if (cand.filename) {
        param.filename = [cand.filename]
      }

      const payload = {
        comm: {
          uin,
          format: 'json',
          ct: 24,
          cv: 0
        },
        req_0: {
          module: 'vkey.GetVkeyServer',
          method: 'CgiGetVkey',
          param
        }
      }

      try {
        const res = await this.http.request<Record<string, unknown>>({
          url: MUSICU_URL,
          method: 'POST',
          headers: this.buildHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(payload),
          responseType: 'json',
          timeoutMs: 6000
        })

        const req0 = res.data?.req_0 as {
          data?: {
            sip?: string[]
            midurlinfo?: Array<{ purl?: string }>
          }
        }
        const sips = this.buildSipCandidates(req0?.data?.sip)
        const purl = req0?.data?.midurlinfo?.[0]?.purl || ''

        if (purl) {
          const isTrial = purl.includes('RS02') || purl.includes('C200')
          if (isTrial && this.fallbackManager) {
            // See if a fallback plugin has full track before accepting trial
            const fb = await this.fallbackManager.resolve(track, cand.quality)
            if (fb) {
              return {
                url: fb.url,
                quality: cand.quality,
                source: 'fallback',
                fallbackSourceName: fb.sourceName
              }
            }
          }

          for (const sip of sips.slice(0, 4)) {
            const fullUrl = `${sip}${purl}`
            const verifiedUrl = await this.verifyStreamUrl(fullUrl)
            if (verifiedUrl) {
              return {
                url: verifiedUrl,
                quality: cand.quality,
                source: 'qqmusic',
                isTrial
              }
            }
          }

          // Record first non-empty purl candidate (preferring standard/hq) in case Range probe timed out or was blocked by CDN
          if (
            !unverifiedFallback ||
            cand.quality === 'standard' ||
            cand.quality === 'hq'
          ) {
            unverifiedFallback = {
              url: `${sips[0]}${purl}`,
              quality: cand.quality,
              isTrial
            }
          }
        }
      } catch {
        // Try next quality candidate
      }
    }

    // Fallback source manager
    if (this.fallbackManager) {
      const fb = await this.fallbackManager.resolve(track, quality)
      if (fb) {
        return {
          url: fb.url,
          quality,
          source: 'fallback',
          fallbackSourceName: fb.sourceName
        }
      }
    }

    if (unverifiedFallback) {
      return {
        url: unverifiedFallback.url,
        quality: unverifiedFallback.quality,
        source: 'qqmusic',
        isTrial: unverifiedFallback.isTrial
      }
    }

    return {
      url: null,
      quality,
      source: 'qqmusic',
      error: this.cookie
        ? '该曲目暂无可用播放链接（可能需要绿钻 VIP 权限或配置扩展音源）'
        : '该曲目受版权/VIP 限制，请点击右上角扫码登录 QQ 音乐后再试'
    }
  }

  async fetchRawLyrics(track: Track): Promise<{
    qrc?: string
    lrc?: string
    trans?: string
    roma?: string
  }> {
    if (!track.mid) return {}

    // Primary: GetPlayLyricInfo on musicu.fcg for authentic syllable-level QRC + trans + roma
    try {
      const payload = {
        comm: {
          ct: '19',
          cv: '1859',
          uin: extractUin(this.cookie)
        },
        lyric: {
          module: 'music.musichallSong.PlayLyricInfo',
          method: 'GetPlayLyricInfo',
          param: {
            songMID: track.mid,
            songID: Number(track.id) || 0,
            crypt: 1,
            qrc: 1,
            trans: 1,
            roma: 1
          }
        }
      }

      const res = await this.http.request<{
        lyric?: {
          code?: number
          data?: {
            lyric?: string
            trans?: string
            roma?: string
          }
        }
      }>({
        url: MUSICU_URL,
        method: 'POST',
        headers: this.buildHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload),
        responseType: 'json',
        timeoutMs: 6500
      })

      const ld = res.data?.lyric?.data
      if (res.ok && ld?.lyric) {
        return {
          qrc: ld.lyric,
          trans: ld.trans || undefined,
          roma: ld.roma || undefined
        }
      }
    } catch {
      // Fall back to legacy LRC endpoint
    }

    // Fallback: Web Base64 LRC endpoint
    try {
      const url = `${LYRIC_URL}?songmid=${encodeURIComponent(track.mid)}&format=json&nobase64=0`
      const res = await this.http.request<{
        lyric?: string
        trans?: string
      }>({
        url,
        method: 'GET',
        headers: this.buildHeaders(),
        responseType: 'json',
        timeoutMs: 6000
      })

      if (res.ok && res.data) {
        return {
          lrc: res.data.lyric ? base64Decode(res.data.lyric) : undefined,
          trans: res.data.trans ? base64Decode(res.data.trans) : undefined
        }
      }
    } catch {
      // Ignore lyric fetch error
    }

    return {}
  }
}
