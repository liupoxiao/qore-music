import { parseQrc } from '@applemusic-like-lyrics/lyric'
import type { LyricLine } from '@shared/types'
import { attachAuxiliaryLrc } from './lrc-parser'

const QRC_XML_CONTENT_RE = /LyricContent="([\s\S]*?)"/i

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

/**
 * Extracts raw QRC text from QQ Music's `<QrcInfos><Lyric_1 LyricContent="..."/></QrcInfos>` XML wrapper,
 * or returns the input directly if it is already unwrapped QRC text.
 */
export function extractQrcContent(rawQrc: string): string {
  if (!rawQrc) return ''
  const xmlMatch = rawQrc.match(QRC_XML_CONTENT_RE)
  if (xmlMatch?.[1]) {
    return decodeXmlEntities(xmlMatch[1])
  }
  return rawQrc
}

/**
 * Parses QQ Music QRC syllable-level lyrics into AMLL-compatible LyricLine[]
 * using @applemusic-like-lyrics/lyric's official QRC parser (which properly handles
 * literal parentheses like `(Valen Hsu)` inside lyric words), and attaches
 * translation (LRC) and romanization (QRC-XML or LRC).
 */
export function parseQrcToAmll(
  rawQrc: string,
  transText?: string,
  romaText?: string
): LyricLine[] {
  const content = extractQrcContent(rawQrc)
  if (!content) return []

  const parsed = parseQrc(content)
  if (parsed.length === 0) return []

  let lines: LyricLine[] = parsed.map((l) => ({
    startTime: l.startTime,
    endTime: l.endTime,
    words: l.words.map((w) => ({
      word: w.word,
      startTime: w.startTime,
      endTime: w.endTime
    })),
    translatedLyric: l.translatedLyric || '',
    romanLyric: l.romanLyric || '',
    isBG: l.isBG ?? false,
    isDuet: l.isDuet ?? false
  }))

  const extractedRoma = romaText ? extractQrcContent(romaText) : ''
  const isRomaQrc = Boolean(extractedRoma && /^\[\d+,\d+\]/m.test(extractedRoma))

  if (isRomaQrc) {
    const romaParsed = parseQrc(extractedRoma)
    lines = lines.map((line) => {
      let bestRoma: (typeof romaParsed)[number] | null = null
      let bestDiff = 400
      for (const rl of romaParsed) {
        const diff = Math.abs(rl.startTime - line.startTime)
        if (diff <= bestDiff) {
          bestDiff = diff
          bestRoma = rl
        }
      }
      if (!bestRoma) return line
      const joinedRoma = bestRoma.words
        .map((w) => w.word.trim())
        .filter(Boolean)
        .join(' ')
      return {
        ...line,
        romanLyric: joinedRoma
      }
    })
    return attachAuxiliaryLrc(lines, transText, undefined)
  }

  return attachAuxiliaryLrc(lines, transText, romaText)
}
