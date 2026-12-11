import type { LyricLine } from '@shared/types'

const TIME_TAG_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g

function parseTimeTag(minStr: string, secStr: string, msStr?: string): number {
  const minutes = parseInt(minStr, 10)
  const seconds = parseInt(secStr, 10)
  let ms = 0
  if (msStr) {
    if (msStr.length === 1) ms = parseInt(msStr, 10) * 100
    else if (msStr.length === 2) ms = parseInt(msStr, 10) * 10
    else ms = parseInt(msStr.slice(0, 3), 10)
  }
  return minutes * 60_000 + seconds * 1_000 + ms
}

export interface RawTimedLine {
  startTime: number
  text: string
}

/**
 * Parses standard LRC text into sorted timestamped lines.
 */
export function parseRawLrc(lrcText: string): RawTimedLine[] {
  if (!lrcText) return []
  const entries: RawTimedLine[] = []
  const rawLines = lrcText.replace(/\r\n/g, '\n').split('\n')

  for (const raw of rawLines) {
    const line = raw.trim()
    if (!line) continue

    const timestamps: number[] = []
    let match: RegExpExecArray | null
    TIME_TAG_RE.lastIndex = 0
    while ((match = TIME_TAG_RE.exec(line)) !== null) {
      timestamps.push(parseTimeTag(match[1], match[2], match[3]))
    }

    if (timestamps.length === 0) continue

    const text = line.replace(TIME_TAG_RE, '').trim()
    if (!text || text === '//') continue

    for (const startTime of timestamps) {
      entries.push({ startTime, text })
    }
  }

  entries.sort((a, b) => a.startTime - b.startTime)
  return entries
}

/**
 * Merges optional translation and romanization LRC tracks into existing AMLL LyricLine[].
 */
export function attachAuxiliaryLrc(
  lines: LyricLine[],
  transLrc?: string,
  romaLrc?: string
): LyricLine[] {
  const transEntries = transLrc ? parseRawLrc(transLrc) : []
  const romaEntries = romaLrc ? parseRawLrc(romaLrc) : []

  if (transEntries.length === 0 && romaEntries.length === 0) {
    return lines
  }

  const findClosest = (entries: RawTimedLine[], targetMs: number): string => {
    let bestText = ''
    let bestDiff = 350 // 350ms tolerance window
    for (const entry of entries) {
      const diff = Math.abs(entry.startTime - targetMs)
      if (diff <= bestDiff) {
        bestDiff = diff
        bestText = entry.text
      }
    }
    return bestText
  }

  return lines.map((line) => ({
    ...line,
    translatedLyric: line.translatedLyric || findClosest(transEntries, line.startTime),
    romanLyric: line.romanLyric || findClosest(romaEntries, line.startTime)
  }))
}

/**
 * Converts standard LRC text into AMLL-compatible LyricLine[].
 */
export function parseLrcToAmll(
  lrcText: string,
  transLrc?: string,
  romaLrc?: string
): LyricLine[] {
  const rawEntries = parseRawLrc(lrcText)
  if (rawEntries.length === 0) return []

  const lines: LyricLine[] = rawEntries.map((entry, idx) => {
    const nextStart = rawEntries[idx + 1]?.startTime ?? entry.startTime + 5000
    const endTime = Math.max(entry.startTime + 400, nextStart)
    return {
      startTime: entry.startTime,
      endTime,
      words: [
        {
          word: entry.text,
          startTime: entry.startTime,
          endTime
        }
      ],
      translatedLyric: '',
      romanLyric: '',
      isBG: false,
      isDuet: false
    }
  })

  return attachAuxiliaryLrc(lines, transLrc, romaLrc)
}
