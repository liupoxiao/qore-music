import type { HttpClient, StorageAdapter } from '@core/adapters/platform'
import type { LyricLine, LyricResult, Track } from '@shared/types'
import { parseTtmlToAmll } from './ttml-parser'
import { parseQrcToAmll } from './qrc-parser'
import { parseLrcToAmll } from './lrc-parser'
import { decodeQrcPayload } from './qrc-decrypt'

const AMLL_TTML_MIRRORS = [
  'https://raw.githubusercontent.com/Steve-xmh/amll-ttml-db/main/qq-lyrics',
  'https://cdn.jsdelivr.net/gh/Steve-xmh/amll-ttml-db@main/qq-lyrics'
]

export interface QQLyricFetcher {
  fetchRawLyrics: (track: Track) => Promise<{
    qrc?: string
    lrc?: string
    trans?: string
    roma?: string
  }>
}

function summarizeResult(lines: LyricLine[], source: LyricResult['source']): LyricResult {
  const hasSyllable = lines.some((l) => l.words.length > 1)
  const hasTranslation = lines.some((l) => Boolean(l.translatedLyric))
  const hasRoman = lines.some((l) => Boolean(l.romanLyric))
  return {
    lines,
    source,
    hasSyllable,
    hasTranslation,
    hasRoman
  }
}

/**
 * 3-Tier Apple Music-grade Lyric Pipeline:
 * Cache -> L1: AMLL TTML DB (qq-lyrics) -> L2: QQ Music QRC (3DES + zlib) -> L3: QQ Music LRC
 */
export class LyricPipeline {
  constructor(
    private readonly http: HttpClient,
    private readonly storage: StorageAdapter,
    private readonly qqFetcher: QQLyricFetcher
  ) {}

  async fetchLyrics(track: Track): Promise<LyricResult> {
    const cacheKey = `lyrics:v3:${track.id || track.mid}`
    const cached = await this.storage.get<LyricResult>(cacheKey)
    if (cached && cached.lines.length > 0) {
      return cached
    }

    // L1: Try AMLL TTML DB (exact QQ Music songid match)
    if (track.id && /^\d+$/.test(track.id)) {
      const ttmlLines = await this.fetchAmllTtml(track.id)
      if (ttmlLines.length > 0) {
        const result = summarizeResult(ttmlLines, 'amll-ttml')
        await this.storage.set(cacheKey, result)
        return result
      }
    }

    // L2 & L3: Fetch from QQ Music API
    const raw = await this.qqFetcher.fetchRawLyrics(track)
    const decodedTrans = raw.trans ? (decodeQrcPayload(raw.trans) ?? raw.trans) : undefined
    const decodedRoma = raw.roma ? (decodeQrcPayload(raw.roma) ?? raw.roma) : undefined

    // L2: QRC syllable-level lyrics
    if (raw.qrc) {
      const decodedQrc = decodeQrcPayload(raw.qrc)
      if (decodedQrc) {
        // Sometimes GetPlayLyricInfo returns plain LRC inside `lyric` if the track has no syllable QRC
        const qrcLines = parseQrcToAmll(decodedQrc, decodedTrans, decodedRoma)
        if (qrcLines.length > 0) {
          const result = summarizeResult(qrcLines, 'qq-qrc')
          await this.storage.set(cacheKey, result)
          return result
        }

        const fallbackLrcLines = parseLrcToAmll(decodedQrc, decodedTrans, decodedRoma)
        if (fallbackLrcLines.length > 0) {
          const result = summarizeResult(fallbackLrcLines, 'qq-lrc')
          await this.storage.set(cacheKey, result)
          return result
        }
      }
    }

    // L3: Standard LRC fallback
    if (raw.lrc) {
      const decodedLrc = decodeQrcPayload(raw.lrc) ?? raw.lrc
      const lrcLines = parseLrcToAmll(decodedLrc, decodedTrans, decodedRoma)
      if (lrcLines.length > 0) {
        const result = summarizeResult(lrcLines, 'qq-lrc')
        await this.storage.set(cacheKey, result)
        return result
      }
    }

    return {
      lines: [],
      source: 'none',
      hasSyllable: false,
      hasTranslation: false,
      hasRoman: false
    }
  }

  private async fetchAmllTtml(songId: string): Promise<LyricLine[]> {
    for (const base of AMLL_TTML_MIRRORS) {
      try {
        const res = await this.http.request<string>({
          url: `${base}/${songId}.ttml`,
          method: 'GET',
          responseType: 'text',
          timeoutMs: 3800
        })
        if (res.ok && res.data && res.data.includes('<tt')) {
          const parsed = parseTtmlToAmll(res.data)
          if (parsed.length > 0) return parsed
        }
      } catch {
        // Try next mirror silently
      }
    }
    return []
  }
}
