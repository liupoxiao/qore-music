import crypto from 'node:crypto';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import type { AudioQuality, Track } from '@core/types/media';
import type { MeisourceRuntime } from './sourceRuntime';
import type { NeteaseAdapter } from './neteaseAdapter';

export interface ResolvedStreamResult {
  url: string | null;
  resolvedProvider?: string;
  resolvedQuality?: AudioQuality;
  fallbackUsed?: boolean;
  isTrial?: boolean;
  errorReason?: string;
}

export interface QqVipProfileResult {
  loggedIn: boolean;
  nickname?: string;
  avatarUrl?: string;
  isVip: boolean;
  vipLabel?: string;
}

const QQ_QUALITY_CHAIN: Record<AudioQuality, string[]> = {
  hires: ['hires', 'lossless', 'exhigh', 'standard'],
  sq_flac: ['lossless', 'exhigh', 'standard'],
  hq_320: ['exhigh', 'standard'],
  standard_128: ['standard'],
};

const MEISOURCE_TO_QUALITY: Record<string, AudioQuality> = {
  hires: 'hires',
  lossless: 'sq_flac',
  exhigh: 'hq_320',
  standard: 'standard_128',
};

const QQ_DIRECT_FILES: Array<{ quality: AudioQuality; prefix: string; ext: string }> = [
  { quality: 'hires', prefix: 'RS01', ext: '.flac' },
  { quality: 'sq_flac', prefix: 'F000', ext: '.flac' },
  { quality: 'hq_320', prefix: 'M800', ext: '.mp3' },
  { quality: 'standard_128', prefix: 'M500', ext: '.mp3' },
  { quality: 'standard_128', prefix: 'C400', ext: '.m4a' },
];

const UA_DESKTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36';

const ZZC_SIGN_MASK = [89, 39, 179, 150, 218, 82, 58, 252, 177, 52, 186, 123, 120, 64, 242, 133, 143, 161, 121, 179];
const ZZC_FIRST_INDEXES = [23, 14, 6, 36, 16, 40, 7, 19];
const ZZC_LAST_INDEXES = [16, 1, 32, 12, 19, 27, 8, 5];

/** Computes QQ Music `musics.fcg?sign=zzc...` SHA-1 request signature. */
export function computeQqZzcSign(bodyStr: string): string {
  const digest = crypto.createHash('sha1').update(bodyStr, 'utf8').digest();
  const hexUpper = digest.toString('hex').toUpperCase();
  const head = ZZC_FIRST_INDEXES.map((idx) => hexUpper[idx] ?? '').join('');
  const tail = ZZC_LAST_INDEXES.map((idx) => hexUpper[idx] ?? '').join('');
  const xored = Buffer.alloc(20);
  for (let i = 0; i < 20; i++) {
    xored[i] = digest[i] ^ ZZC_SIGN_MASK[i];
  }
  const mid = xored.toString('base64').replace(/[+/=]/g, '');
  return `zzc${head}${mid}${tail}`.toLowerCase();
}

function detectQualityFromFilename(filename: string, fallback: AudioQuality): AudioQuality {
  const upper = filename.toUpperCase();
  if (upper.startsWith('RS01')) return 'hires';
  if (upper.startsWith('F000')) return 'sq_flac';
  if (upper.startsWith('M800')) return 'hq_320';
  return fallback === 'hires' || fallback === 'sq_flac' || fallback === 'hq_320' ? 'standard_128' : fallback;
}

function computeGtk(cookie: string): number {
  const m = /(?:^|;\s*)(?:qqmusic_key|p_skey|skey|qm_keyst)=([^;]+)/.exec(cookie);
  const str = m ? decodeURIComponent(m[1]) : '';
  let hash = 5381;
  for (let i = 0; i < str.length; i++) {
    hash += (hash << 5) + str.charCodeAt(i);
  }
  return hash & 2147483647;
}

function isTrialVkeyItem(info: any, purl: string): boolean {
  if (!info || !purl) return false;
  if ((info.is_trial && String(info.is_trial) !== '0') || (info.isTry && String(info.isTry) !== '0')) {
    return true;
  }
  const filePart = purl.split(/[?#]/)[0].split('/').pop() || '';
  return /^RS02|^O400|^TRY/i.test(filePart);
}

/**
 * Queries QQ Music VIP / SVIP / 绿钻 membership status directly using the authenticated session.
 * Handles both QQ (`uin`) and WeChat (`wxuin`) accounts even when `infoMap` keys differ from cookie `uin`.
 */
export async function queryQqVipProfile(sourceRuntime: MeisourceRuntime): Promise<QqVipProfileResult> {
  const auth = sourceRuntime.getPluginAuthMaterial('qqmusic');
  let loggedIn = false;
  let nickname: string | undefined;
  let avatarUrl: string | undefined;
  let vipLabel: string | undefined;

  // 1. Try .meisource account.get first
  try {
    const acc: any = await sourceRuntime.invoke('qqmusic', 'account.get', {});
    if (acc && (acc.displayName || acc.accountId)) {
      loggedIn = true;
      nickname = acc.displayName;
      avatarUrl = acc.avatarUrl;
      if (acc.membership?.label) {
        vipLabel = String(acc.membership.label);
      }
    }
  } catch {}

  if (!auth.hasSession && !loggedIn) {
    return { loggedIn: false, isVip: false };
  }
  loggedIn = true;

  // 2. If membership wasn't populated (e.g., WeChat wxuin vs numeric uin mismatch in infoMap), query directly
  if (!vipLabel && auth.cookie) {
    const gtk = computeGtk(auth.cookie);
    let realUin = auth.uin || '0';

    try {
      const hpUrl = `https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg?cid=205360838&ct=20&userid=0&reqfrom=1&reqtype=0&format=json&inCharset=utf-8&outCharset=utf-8&g_tk=${gtk}&g_tk_new_20200303=${gtk}`;
      const hpRes = await fetch(hpUrl, {
        headers: {
          Accept: 'application/json',
          Referer: 'https://y.qq.com/',
          'User-Agent': UA_DESKTOP,
          Cookie: auth.cookie,
        },
      });
      const hpJson: any = await hpRes.json();
      const creator = hpJson?.data?.creator;
      if (creator) {
        if (!nickname && creator.nick) nickname = String(creator.nick);
        if (!avatarUrl && creator.headpic) avatarUrl = String(creator.headpic).replace(/^http:/i, 'https:');
        if (creator.uin) realUin = String(creator.uin).replace(/^[oO]0*/, '');
        const cfVip = creator.cfinfo?.vip ?? creator.vip_type ?? creator.is_vip;
        const lvIcons: any[] = Array.isArray(creator.lvinfo) ? creator.lvinfo : [];
        const hasSvipIcon = lvIcons.some((ic) => /svip|huge/i.test(String(ic?.iconurl ?? '')));
        const hasVipIcon = lvIcons.some((ic) => /vip|sui/i.test(String(ic?.iconurl ?? '')));
        if (!vipLabel) {
          if (hasSvipIcon) vipLabel = '超级会员 SVIP';
          else if (Number(cfVip) > 0 || hasVipIcon) vipLabel = '绿钻 VIP';
        }
      }
    } catch {}

    try {
      const uinCandidates = Array.from(new Set([realUin, auth.uin].filter((u) => u && u !== '0')));
      if (uinCandidates.length > 0) {
        const vipBody = {
          comm: {
            cv: 4747474,
            ct: 24,
            format: 'json',
            inCharset: 'utf-8',
            outCharset: 'utf-8',
            notice: 0,
            platform: 'yqq.json',
            needNewCode: 1,
            uin: realUin.length < 15 ? Number(realUin) || 0 : realUin,
            g_tk: gtk,
            g_tk_new_20200303: gtk,
          },
          membership: {
            module: 'userInfo.VipQueryServer',
            method: 'SRFVipQuery_V2',
            param: { uin_list: uinCandidates },
          },
        };
        const vipBodyStr = JSON.stringify(vipBody);
        const sign = computeQqZzcSign(vipBodyStr);
        const vipRes = await fetch(`https://u.y.qq.com/cgi-bin/musics.fcg?_=${Date.now()}&sign=${sign}`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Origin: 'https://y.qq.com',
            Referer: 'https://y.qq.com/',
            'User-Agent': UA_DESKTOP,
            Cookie: auth.cookie,
          },
          body: vipBodyStr,
        });
        const vipJson: any = await vipRes.json();
        const infoMap = vipJson?.membership?.data?.infoMap;
        if (infoMap && typeof infoMap === 'object') {
          const entry: any =
            infoMap[realUin] ??
            infoMap[auth.uin] ??
            Object.values(infoMap).find((v: any) => v && typeof v === 'object');
          if (entry) {
            const level = Number(entry.iCurLevel || entry.FfbLevel || 0);
            const lvlSuffix = level > 0 ? ` Lv.${level}` : '';
            if (Number(entry.HugeVip) === 1) {
              vipLabel = `${Number(entry.HugeYearFlag) === 1 ? '年费' : ''}超级会员${lvlSuffix}`;
            } else if (Number(entry.iVipFlag) === 1) {
              const isSuper = Number(entry.iSuperVip) === 1;
              const isYear = Number(entry.iYearFlag) === 1;
              vipLabel = `${isYear ? '年费' : ''}${isSuper ? '绿钻豪华版' : '绿钻'}${lvlSuffix}`;
            } else if (Number(entry.ieight) === 1) {
              const isTwelve = Number(entry.itwelve) === 1;
              const isYear = Number(entry.Ffbyear) === 1;
              vipLabel = `${isYear ? '年费' : ''}${isTwelve ? '豪华付费音乐包' : '付费音乐包'}${lvlSuffix}`;
            }
          }
        }
      }
    } catch {}
  }

  return {
    loggedIn,
    nickname,
    avatarUrl,
    isVip: Boolean(vipLabel),
    vipLabel,
  };
}

function normalizeTitle(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s*\((?:remaster(?:ed)?|live|version|ver\.?|feat\.?[^)]*)\)\s*/gi, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

function scoreCandidate(target: Track, candidate: Track): number {
  let score = 0;
  const tTitle = normalizeTitle(target.title);
  const cTitle = normalizeTitle(candidate.title);
  if (!cTitle) return -100;
  if (tTitle === cTitle) score += 60;
  else if (cTitle.includes(tTitle) || tTitle.includes(cTitle)) score += 35;
  else return -20;

  const targetArtists = target.artists.map((a) => a.name.toLowerCase().trim()).filter(Boolean);
  const candArtists = candidate.artists.map((a) => a.name.toLowerCase().trim()).filter(Boolean);
  if (
    targetArtists.some((ta) =>
      candArtists.some((ca) => ca === ta || ca.includes(ta) || ta.includes(ca)),
    )
  ) {
    score += 40;
  }

  if (target.durationMs > 0 && candidate.durationMs > 0) {
    const diff = Math.abs(target.durationMs - candidate.durationMs);
    if (diff < 4000) score += 15;
    else if (diff < 12000) score += 6;
    else if (diff > 45000) score -= 15;
  }
  return score;
}

async function resolveQqDirectVkey(
  songMid: string,
  preferredQuality: AudioQuality,
  auth: { cookie: string; uin: string; musicKeys?: string[]; isWechat?: boolean; hasSession: boolean },
  logDiag: (msg: string) => void,
  allowTrial = false,
): Promise<{ url: string | null; quality?: AudioQuality; isTrial?: boolean }> {
  if (!/^[A-Za-z0-9]{8,32}$/.test(songMid)) return { url: null };
  const guid = '7332953645';
  const uin = auth.hasSession && auth.uin ? auth.uin : '0';
  const gtk = auth.hasSession ? computeGtk(auth.cookie) : 5381;
  const webHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    Origin: 'https://y.qq.com',
    Referer: 'https://y.qq.com/',
    'User-Agent': UA_DESKTOP,
  };
  if (auth.hasSession && auth.cookie) {
    webHeaders.Cookie = auth.cookie;
  }

  // Fetch real media_mid & songtype via zzc-signed musics.fcg
  let mediaMid = songMid;
  let songType = 0;
  try {
    const detailBody = JSON.stringify({
      comm: { ct: 24, cv: 4747474, format: 'json', uin: uin.length < 15 ? Number(uin) || 0 : uin, g_tk: gtk },
      detail: {
        module: 'music.pf_song_detail_svr',
        method: 'get_song_detail_yqq',
        param: { song_mid: songMid },
      },
    });
    const dRes = await fetch(
      `https://u.y.qq.com/cgi-bin/musics.fcg?_=${Date.now()}&sign=${computeQqZzcSign(detailBody)}`,
      { method: 'POST', headers: webHeaders, body: detailBody },
    );
    const dJson: any = await dRes.json();
    const ti = dJson?.detail?.data?.track_info;
    if (typeof ti?.file?.media_mid === 'string' && /^[A-Za-z0-9]{8,40}$/.test(ti.file.media_mid)) {
      mediaMid = ti.file.media_mid;
    }
    if (typeof ti?.type === 'number') {
      songType = ti.type;
    }
  } catch {}

  const startIdx =
    preferredQuality === 'hires'
      ? 0
      : preferredQuality === 'sq_flac'
        ? 1
        : preferredQuality === 'hq_320'
          ? 2
          : 3;
  const candidates = auth.hasSession ? QQ_DIRECT_FILES.slice(startIdx) : QQ_DIRECT_FILES.slice(3);

  const extractPlayableFromVkeyData = (
    vkeyData: any,
    requestedQuality: AudioQuality,
  ): { url: string; quality: AudioQuality; isTrial: boolean } | null => {
    const info = vkeyData?.midurlinfo?.[0];
    const purl: string = info?.purl || '';
    if (!purl) return null;
    const filePart = (info?.filename || purl.split(/[?#]/)[0].split('/').pop() || '').trim();
    // Skip QMCv2 / EKey encrypted streams (`O802*.ogg`, `.mflac`, `.mgg`, or non-empty `ekey`)
    if (/^O802.*\.ogg$|\.mflac$|\.mgg$/i.test(filePart) || (info?.ekey && String(info.ekey).length > 0)) {
      return null;
    }
    const trial = isTrialVkeyItem(info, purl);
    if (trial && !allowTrial) return null;
    const sipList: string[] = Array.isArray(vkeyData?.sip) ? vkeyData.sip : [];
    const base = (
      sipList.find((s) => typeof s === 'string' && s.startsWith('http')) ||
      'https://ws6.stream.qqmusic.qq.com/'
    ).replace(/^http:\/\//i, 'https://');
    const fullUrl =
      /^https?:\/\//i.test(purl)
        ? purl.replace(/^http:\/\//i, 'https://')
        : base.endsWith('/') || purl.startsWith('/')
          ? `${base}${purl.replace(/^\//, '')}`
          : `${base}/${purl}`;
    return {
      url: fullUrl,
      quality: detectQualityFromFilename(filePart, requestedQuality),
      isTrial: trial,
    };
  };

  // Pass A: Mobile Client `ct: "11"` direct UrlGetVkey (accepts auto-downgraded unencrypted qualities!)
  const musicKeys = auth.musicKeys ?? [];
  if (auth.hasSession && uin !== '0' && musicKeys.length > 0) {
    const musicKey = musicKeys[0];
    const tmeLoginType = auth.isWechat || musicKey.startsWith('W_X') ? '1' : '2';
    for (const spec of candidates) {
      try {
        const filename = `${spec.prefix}${mediaMid}${spec.ext}`;
        const appBody = JSON.stringify({
          comm: {
            ct: '11',
            cv: '20090008',
            v: '20090008',
            chid: '10003505',
            tmeAppID: 'qqmusic',
            qq: uin,
            authst: musicKey,
            tmeLoginType,
          },
          req_0: {
            module: 'music.vkey.GetVkey',
            method: 'UrlGetVkey',
            param: {
              guid,
              uin,
              filename: [filename],
              songmid: [songMid],
              songtype: [songType],
              ctx: 0,
            },
          },
        });
        const res = await fetch('https://u.y.qq.com/cgi-bin/musicu.fcg', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'User-Agent': 'QQMusic 20090008(android 14)',
          },
          body: appBody,
        });
        const data: any = await res.json();
        const hit = extractPlayableFromVkeyData(data?.req_0?.data, spec.quality);
        if (hit) {
          logDiag(`Direct ct=11 UrlGetVkey resolved ${filename} -> ${hit.quality}`);
          return hit;
        }
      } catch {}
    }
  }

  // Pass B: Signed Web `musics.fcg?sign=zzc...` (`ct: 24`, explicit `RS01`/`F000`/`M800`/`M500`/`C400` filenames)
  for (const spec of candidates) {
    try {
      const filename = `${spec.prefix}${mediaMid}${spec.ext}`;
      const bodyStr = JSON.stringify({
        req_0: {
          module: 'music.vkey.GetVkey',
          method: 'UrlGetVkey',
          param: {
            guid,
            filename: [filename],
            songmid: [songMid],
            songtype: [songType],
            uin,
            loginflag: 1,
            platform: '20',
            xcdn: 1,
          },
        },
        comm: {
          uin: uin.length < 15 ? Number(uin) || 0 : uin,
          format: 'json',
          ct: 24,
          cv: 4747474,
          platform: 'yqq.json',
          needNewCode: 1,
          g_tk: gtk,
          g_tk_new_20200303: gtk,
        },
      });
      const sign = computeQqZzcSign(bodyStr);
      const res = await fetch(`https://u.y.qq.com/cgi-bin/musics.fcg?_=${Date.now()}&sign=${sign}`, {
        method: 'POST',
        headers: webHeaders,
        body: bodyStr,
      });
      const data: any = await res.json();
      const hit = extractPlayableFromVkeyData(data?.req_0?.data, spec.quality);
      if (hit) {
        logDiag(`Direct zzc-signed UrlGetVkey resolved ${filename} -> ${hit.quality}`);
        return hit;
      }
    } catch {}
  }

  return { url: null };
}

function extractResolvedUri(res: any): string | null {
  const raw = res?.uri ?? res?.url;
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim().replace(/^http:\/\//i, 'https://') : null;
}

async function resolveFromMeisource(
  providerId: string,
  trackId: string,
  quality: AudioQuality,
  sourceRuntime: MeisourceRuntime,
  logDiag: (msg: string) => void,
): Promise<{ url: string | null; resolvedQuality?: AudioQuality; authBlocked?: boolean }> {
  const chain = QQ_QUALITY_CHAIN[quality] ?? QQ_QUALITY_CHAIN.sq_flac;
  let authBlocked = false;

  // 1. For QQ Music with active login, try Mobile Client `appSession` (`ct: "11"`) FIRST so VIP tracks get unencrypted FLAC/MP3 directly!
  if (providerId === 'qqmusic' && typeof sourceRuntime.invokeQqMobileSession === 'function') {
    for (const q of chain) {
      try {
        const res: any = await sourceRuntime.invokeQqMobileSession('playback.resolve', {
          trackId,
          quality: q,
        });
        const resolvedUri = extractResolvedUri(res);
        if (resolvedUri) {
          logDiag(`Meisource mobile appSession resolved ${trackId} [${q}]`);
          return {
            url: resolvedUri,
            resolvedQuality: MEISOURCE_TO_QUALITY[res?.quality || q] ?? quality,
          };
        }
      } catch (err) {
        const msg = String(err);
        logDiag(`Meisource mobile playback.resolve(${trackId}, ${q}): ${msg}`);
        if (msg.includes('AUTH_REQUIRED') || msg.includes('AUTH_EXPIRED')) {
          break;
        }
      }
    }
  }

  // 2. Standard `.meisource` v2 playback.resolve
  for (const q of chain) {
    try {
      const res: any = await sourceRuntime.invoke(providerId, 'playback.resolve', {
        trackId,
        quality: q,
      });
      const resolvedUri = extractResolvedUri(res);
      if (resolvedUri) {
        logDiag(`Meisource web session resolved ${trackId} [${q}]`);
        return {
          url: resolvedUri,
          resolvedQuality: MEISOURCE_TO_QUALITY[res?.quality || q] ?? quality,
        };
      }
    } catch (err) {
      const msg = String(err);
      logDiag(`Meisource web playback.resolve(${trackId}, ${q}): ${msg}`);
      if (msg.includes('AUTH_REQUIRED') || msg.includes('AUTH_EXPIRED') || msg.includes('disabled') || msg.includes('not found')) {
        authBlocked = msg.includes('AUTH_REQUIRED') || msg.includes('AUTH_EXPIRED');
        break;
      }
    }
  }

  // 3. Built-in QQ Music `alternateVersion` fallback
  if (providerId === 'qqmusic' && !authBlocked) {
    try {
      const alt: any =
        (typeof sourceRuntime.invokeQqMobileSession === 'function'
          ? await sourceRuntime
              .invokeQqMobileSession('feature.invoke', {
                feature: 'playback',
                action: 'alternateVersion',
                parameters: { trackId },
              })
              .catch(() => null)
          : null) ??
        (await sourceRuntime
          .invoke('qqmusic', 'feature.invoke', {
            feature: 'playback',
            action: 'alternateVersion',
            parameters: { trackId },
          })
          .catch(() => null));

      const altId = alt?.trackId ?? alt?.id;
      if (altId && String(altId) !== trackId) {
        logDiag(`Found QQ Music alternateVersion ${trackId} -> ${altId}`);
        for (const q of chain) {
          const altRes: any =
            (typeof sourceRuntime.invokeQqMobileSession === 'function'
              ? await sourceRuntime
                  .invokeQqMobileSession('playback.resolve', { trackId: String(altId), quality: q })
                  .catch(() => null)
              : null) ??
            (await sourceRuntime
              .invoke('qqmusic', 'playback.resolve', { trackId: String(altId), quality: q })
              .catch(() => null));
          const altUri = extractResolvedUri(altRes);
          if (altUri) {
            return {
              url: altUri,
              resolvedQuality: MEISOURCE_TO_QUALITY[altRes?.quality || q] ?? quality,
            };
          }
        }
      }
    } catch {}
  }

  return { url: null, authBlocked };
}

export async function resolvePlayableStream(
  track: Track,
  preferredQuality: AudioQuality,
  sourceRuntime: MeisourceRuntime,
  neteaseAdapter: NeteaseAdapter,
  logDiag: (msg: string) => void,
): Promise<ResolvedStreamResult> {
  // 1. Local file playback
  if (track.localPath) {
    if (fs.existsSync(track.localPath)) {
      return {
        url: `qore-local://file/${encodeURIComponent(track.localPath)}`,
        resolvedProvider: 'local',
        resolvedQuality: track.quality ?? 'sq_flac',
      };
    }
    logDiag(`Local audio file missing: ${track.localPath}`);
    return {
      url: null,
      errorReason: '本地音频文件不存在或已被移动',
    };
  }

  const qqAuth =
    typeof sourceRuntime.getPluginAuthMaterial === 'function'
      ? sourceRuntime.getPluginAuthMaterial('qqmusic')
      : { cookie: '', uin: '', hasSession: false };
  const keyword = `${track.title} ${track.artists.map((a) => a.name).join(' ')}`.trim();

  // 2. NetEase primary track (strictly non-trial first!)
  if (track.providerId === 'netease') {
    const directUrl = await neteaseAdapter.resolvePlayUrl(track.id, preferredQuality, false);
    if (directUrl) {
      logDiag(`Resolved full NetEase stream for ${track.title} (${track.id})`);
      return {
        url: directUrl,
        resolvedProvider: 'netease',
        resolvedQuality: preferredQuality,
      };
    }

    // Cross-source full-track fallback to QQ Music (using user's QQ VIP session if logged in!)
    if (keyword) {
      try {
        const searchRes: any = await sourceRuntime.invoke('qqmusic', 'catalog.search', {
          query: keyword,
          type: 'track',
          offset: 0,
          limit: 8,
        });
        const items: any[] = searchRes?.items ?? [];
        const candidates: Track[] = items
          .map((e: any) => e?.track ?? e)
          .filter((t: any) => t?.trackId || t?.id)
          .map((t: any) => ({
            id: String(t.trackId ?? t.id),
            providerId: 'qqmusic',
            title: t.title ?? '',
            artists: (t.artists ?? []).map((a: any) => ({ id: String(a.artistId ?? ''), name: a.name ?? '' })),
            album: { id: String(t.album?.albumId ?? ''), title: t.album?.title ?? '' },
            durationMs: Number(t.durationMs ?? 0),
            coverUrl: t.artworkUrl ?? '',
          }));
        candidates.sort((a, b) => scoreCandidate(track, b) - scoreCandidate(track, a));
        for (const cand of candidates.slice(0, 3)) {
          if (scoreCandidate(track, cand) < 25) break;
          const mei = await resolveFromMeisource('qqmusic', cand.id, preferredQuality, sourceRuntime, logDiag);
          if (mei.url) {
            logDiag(`Cross-source fallback NetEase -> QQ Music VIP succeeded for ${track.title}`);
            return {
              url: mei.url,
              resolvedProvider: 'qqmusic',
              resolvedQuality: mei.resolvedQuality ?? preferredQuality,
              fallbackUsed: true,
            };
          }
          const directQq = await resolveQqDirectVkey(cand.id, preferredQuality, qqAuth, logDiag, false);
          if (directQq.url) {
            logDiag(`Cross-source fallback NetEase -> QQ direct vkey succeeded for ${track.title}`);
            return {
              url: directQq.url,
              resolvedProvider: 'qqmusic',
              resolvedQuality: directQq.quality ?? 'standard_128',
              fallbackUsed: true,
            };
          }
        }
      } catch {}
    }

    logDiag(`Failed to resolve full NetEase stream for ${track.title} (${track.id})`);
    return {
      url: null,
      errorReason: neteaseAdapter.getSession().loggedIn
        ? '该曲目为会员专享或受版权保护，请确认账号 VIP 状态'
        : '该曲目为 VIP 曲目，请在「账号中心」登录 VIP 账号后播放完整版',
    };
  }

  // 3. QQ Music or custom .meisource track (strictly full-track VIP first!)
  const provider = track.providerId || 'qqmusic';
  const mei = await resolveFromMeisource(provider, track.id, preferredQuality, sourceRuntime, logDiag);
  if (mei.url) {
    logDiag(`Resolved ${provider} .meisource full stream for ${track.title} (${track.id}) [${mei.resolvedQuality}]`);
    return {
      url: mei.url,
      resolvedProvider: provider,
      resolvedQuality: mei.resolvedQuality ?? preferredQuality,
    };
  }

  if (provider === 'qqmusic') {
    const directQq = await resolveQqDirectVkey(track.id, preferredQuality, qqAuth, logDiag, false);
    if (directQq.url) {
      logDiag(`Resolved QQ Music direct authenticated/full vkey stream for ${track.title} (${track.id})`);
      return {
        url: directQq.url,
        resolvedProvider: 'qqmusic',
        resolvedQuality: directQq.quality ?? preferredQuality,
      };
    }
  }

  // Cross-source full-track fallback to NetEase (strictly rejecting 30s freeTrialInfo clips!)
  if (keyword) {
    try {
      const candidates = await neteaseAdapter.searchTracks(keyword, 8);
      candidates.sort((a, b) => scoreCandidate(track, b) - scoreCandidate(track, a));
      for (const cand of candidates.slice(0, 4)) {
        if (scoreCandidate(track, cand) < 25) break;
        const url = await neteaseAdapter.resolvePlayUrl(cand.id, preferredQuality, false);
        if (url) {
          logDiag(`Cross-source full-track fallback ${provider} -> NetEase succeeded for ${track.title} -> ${cand.id}`);
          return {
            url,
            resolvedProvider: 'netease',
            resolvedQuality: preferredQuality,
            fallbackUsed: true,
          };
        }
      }
    } catch {}
  }

  logDiag(`Full stream unavailable for ${track.title} (${provider}:${track.id})`);
  return {
    url: null,
    errorReason: mei.authBlocked
      ? '当前音源未登录或登录已过期，请在「账号中心」重新扫码登录以启用 VIP 完整播放'
      : qqAuth.hasSession
        ? `《${track.title}》为付费/会员专享曲目，若你已开通 VIP 请在「账号中心」点击重新登录刷新 VIP 凭证`
        : `《${track.title}》为 VIP 专享曲目，请登录音源 VIP 账号后播放完整版`,
  };
}

export function getAudioMimeType(filePath: string): string {
  const lower = filePath.toLowerCase();
  if (lower.endsWith('.flac')) return 'audio/flac';
  if (lower.endsWith('.m4a') || lower.endsWith('.mp4')) return 'audio/mp4';
  if (lower.endsWith('.aac')) return 'audio/aac';
  if (lower.endsWith('.wav')) return 'audio/wav';
  if (lower.endsWith('.ogg') || lower.endsWith('.oga')) return 'audio/ogg';
  if (lower.endsWith('.opus')) return 'audio/opus';
  return 'audio/mpeg';
}

export { pathToFileURL };
