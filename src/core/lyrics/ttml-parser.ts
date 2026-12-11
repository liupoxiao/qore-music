import type { LyricLine, LyricWord } from '@shared/types'

/**
 * Parses TTML timestamps like "01:23.456", "00:01:23.456", "83.456s", or "83456ms" into milliseconds.
 */
export function parseTtmlTime(raw: string): number {
  const s = raw.trim()
  if (!s) return 0
  if (s.endsWith('ms')) {
    return Math.round(parseFloat(s.slice(0, -2)))
  }
  if (s.endsWith('s') && !s.includes(':')) {
    return Math.round(parseFloat(s.slice(0, -1)) * 1000)
  }
  const parts = s.split(':')
  if (parts.length === 3) {
    const h = parseInt(parts[0], 10) || 0
    const m = parseInt(parts[1], 10) || 0
    const sec = parseFloat(parts[2]) || 0
    return Math.round((h * 3600 + m * 60 + sec) * 1000)
  }
  if (parts.length === 2) {
    const m = parseInt(parts[0], 10) || 0
    const sec = parseFloat(parts[1]) || 0
    return Math.round((m * 60 + sec) * 1000)
  }
  return Math.round((parseFloat(s) || 0) * 1000)
}

function decodeXml(str: string): string {
  return str
    .replace(/&apos;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
}

function getAttr(attrStr: string, name: string): string {
  const re = new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'i')
  const match = attrStr.match(re)
  return match ? decodeXml(match[1]) : ''
}

function stripTags(html: string): string {
  return decodeXml(html.replace(/<[^>]+>/g, '')).trim()
}

/**
 * Parses AMLL TTML (Apple Music Timed Text Markup Language) into AMLL LyricLine[].
 * Supports syllable-level <span> timing, duet alignment (ttm:agent="v2"),
 * background vocals (ttm:role="x-bg"), translations (x-translation), and romanization (x-roman).
 */
export function parseTtmlToAmll(ttml: string): LyricLine[] {
  if (!ttml || !ttml.includes('<p')) return []

  const lines: LyricLine[] = []
  const pRegex = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi
  let pMatch: RegExpExecArray | null

  while ((pMatch = pRegex.exec(ttml)) !== null) {
    const pAttrs = pMatch[1]
    const pInner = pMatch[2]

    const pBegin = getAttr(pAttrs, 'begin')
    const pEnd = getAttr(pAttrs, 'end')
    const agent = getAttr(pAttrs, 'ttm:agent')
    const isDuet = agent !== '' && agent !== 'v1'

    let translatedLyric = ''
    let romanLyric = ''
    const bgLines: LyricLine[] = []

    // Extract translation spans
    let mainBody = pInner.replace(
      /<span\b[^>]*ttm:role="x-translation"[^>]*>([\s\S]*?)<\/span>/gi,
      (_, content: string) => {
        const text = stripTags(content)
        if (text) translatedLyric = translatedLyric ? `${translatedLyric} ${text}` : text
        return ''
      }
    )

    // Extract romanization spans
    mainBody = mainBody.replace(
      /<span\b[^>]*ttm:role="x-roman"[^>]*>([\s\S]*?)<\/span>/gi,
      (_, content: string) => {
        const text = stripTags(content)
        if (text) romanLyric = romanLyric ? `${romanLyric} ${text}` : text
        return ''
      }
    )

    // Extract background vocal spans (supports nested syllable <span> elements)
    const bgExtracted = extractBalancedBgSpans(mainBody)
    mainBody = bgExtracted.rest
    for (const bgSpan of bgExtracted.spans) {
      const bgWords = extractSyllableSpans(bgSpan.inner)
      if (bgWords.length > 0) {
        const bgStart = getAttr(bgSpan.attrs, 'begin')
          ? parseTtmlTime(getAttr(bgSpan.attrs, 'begin'))
          : bgWords[0].startTime
        const bgEnd = getAttr(bgSpan.attrs, 'end')
          ? parseTtmlTime(getAttr(bgSpan.attrs, 'end'))
          : bgWords[bgWords.length - 1].endTime
        bgLines.push({
          words: bgWords,
          translatedLyric: '',
          romanLyric: '',
          startTime: bgStart,
          endTime: bgEnd,
          isBG: true,
          isDuet
        })
      }
    }

    const words = extractSyllableSpans(mainBody)
    const startTime = pBegin
      ? parseTtmlTime(pBegin)
      : words[0]?.startTime ?? 0
    const endTime = pEnd
      ? parseTtmlTime(pEnd)
      : words[words.length - 1]?.endTime ?? startTime + 3000

    if (words.length > 0) {
      lines.push({
        words,
        translatedLyric,
        romanLyric,
        startTime,
        endTime,
        isBG: false,
        isDuet
      })
    } else {
      const fallbackText = stripTags(mainBody)
      if (fallbackText) {
        lines.push({
          words: [{ word: fallbackText, startTime, endTime }],
          translatedLyric,
          romanLyric,
          startTime,
          endTime,
          isBG: false,
          isDuet
        })
      }
    }

    for (const bg of bgLines) {
      lines.push(bg)
    }
  }

  lines.sort((a, b) => a.startTime - b.startTime)
  return lines
}

function extractBalancedBgSpans(input: string): {
  rest: string
  spans: Array<{ attrs: string; inner: string }>
} {
  const spans: Array<{ attrs: string; inner: string }> = []
  let rest = ''
  let cursor = 0
  const openBgRe = /<span\b([^>]*ttm:role="x-bg"[^>]*)>/gi

  while (cursor < input.length) {
    openBgRe.lastIndex = cursor
    const match = openBgRe.exec(input)
    if (!match) {
      rest += input.slice(cursor)
      break
    }

    rest += input.slice(cursor, match.index)
    const innerStart = match.index + match[0].length
    let depth = 1
    let pos = innerStart
    const tagRe = /<\/?span\b[^>]*>/gi
    tagRe.lastIndex = pos

    let endIdx = -1
    let tagMatch: RegExpExecArray | null
    while ((tagMatch = tagRe.exec(input)) !== null) {
      if (tagMatch[0].startsWith('</')) {
        depth--
        if (depth === 0) {
          endIdx = tagMatch.index
          pos = tagMatch.index + tagMatch[0].length
          break
        }
      } else if (!tagMatch[0].endsWith('/>')) {
        depth++
      }
    }

    if (endIdx === -1) {
      rest += input.slice(match.index)
      break
    }

    spans.push({
      attrs: match[1],
      inner: input.slice(innerStart, endIdx)
    })
    cursor = pos
  }

  return { rest, spans }
}

function extractSyllableSpans(fragment: string): LyricWord[] {
  const words: LyricWord[] = []
  const spanRegex = /<span\b([^>]*)>([\s\S]*?)<\/span>(\s*)/gi
  let match: RegExpExecArray | null

  while ((match = spanRegex.exec(fragment)) !== null) {
    const attrs = match[1]
    const begin = getAttr(attrs, 'begin')
    const end = getAttr(attrs, 'end')
    if (!begin && !end) continue

    const text = decodeXml(match[2])
    const trailingSpace = match[3] || ''
    const hasInlineSpace = trailingSpace.includes(' ') && !/[\r\n]/.test(trailingSpace)
    const wordText = text + (hasInlineSpace ? ' ' : '')
    if (!wordText) continue

    const startTime = parseTtmlTime(begin)
    const endTime = end ? parseTtmlTime(end) : startTime + 200
    words.push({
      word: wordText,
      startTime,
      endTime: Math.max(endTime, startTime + 1)
    })
  }

  return words
}
