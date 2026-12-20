/**
 * Pure TypeScript 1:1 Karaoke Lyrics Engine (aligned with Qore Music Android v1.1.0 PR #3):
 * - AMLL TTML (including x-bg harmony & plaintext parentheses fallback)
 * - QQ Music QRC (with literal parentheses preservation fix)
 * - NetEase YRC
 * - Standard LRC + Translation + Romanization
 * - Internal default -300ms calibration (UI displays 0.0s)
 * - 250ms first-word early lift without shifting horizontal sweep
 * - Parallel overlapping active lines anchored to earliest unfinished line
 */

export const INTERNAL_LYRIC_CALIBRATION_MS = -300;
export const FIRST_WORD_EARLY_LIFT_MS = 250;

export interface LyricWord {
  text: string;
  startMs: number;
  endMs: number;
}

export interface LyricLine {
  id: string;
  startMs: number;
  endMs: number;
  text: string;
  words: LyricWord[];
  translation?: string;
  romanization?: string;
  isBackground?: boolean;
  isDuetRight?: boolean;
}

export interface ParsedLyrics {
  format: 'ttml' | 'qrc' | 'yrc' | 'lrc';
  lines: LyricLine[];
  hasTranslation: boolean;
  hasRomanization: boolean;
  hasWordTiming: boolean;
}

export function decodeLyricEntities(raw: string): string {
  if (!raw) return '';
  return raw
    .replace(/&#13;&#10;|&#10;|&#13;/g, '\n')
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_m, dec) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) && cp > 0 ? String.fromCodePoint(cp) : '';
    })
    .replace(/&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&');
}

function parseTimeTagToMs(tag: string): number {
  const m = /^(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?$/.exec(tag.trim());
  if (!m) return 0;
  const min = Number(m[1]);
  const sec = Number(m[2]);
  const fracRaw = m[3] ?? '0';
  const ms = fracRaw.length === 1 ? Number(fracRaw) * 100 : fracRaw.length === 2 ? Number(fracRaw) * 10 : Number(fracRaw);
  return min * 60_000 + sec * 1_000 + ms;
}

function parseTtmlClockToMs(val: string): number {
  const s = val.trim();
  if (/^\d+(?:\.\d+)?s$/.test(s)) return Math.round(parseFloat(s) * 1000);
  const parts = s.split(':');
  if (parts.length === 3) {
    return Math.round((Number(parts[0]) * 3600 + Number(parts[1]) * 60 + parseFloat(parts[2])) * 1000);
  }
  if (parts.length === 2) {
    return Math.round((Number(parts[0]) * 60 + parseFloat(parts[1])) * 1000);
  }
  return Math.round(parseFloat(s) * 1000) || 0;
}

/** Parse QQ Music QRC format without truncating literal parentheses inside lyrics. */
export function parseQrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const rawLines = decodeLyricEntities(raw).split(/\r?\n/);

  for (let idx = 0; idx < rawLines.length; idx++) {
    const line = rawLines[idx].trim();
    const header = /^\[(\d+),(\d+)\](.*)$/.exec(line);
    if (!header) continue;
    const lineStart = Number(header[1]);
    const lineDur = Number(header[2]);
    const body = header[3];

    // Match word chunks followed by (start,dur) while preserving literal parentheses like (feat. X)
    const words: LyricWord[] = [];
    const wordRe = /([\s\S]*?)\((\d+),(\d+)\)/g;
    let m: RegExpExecArray | null;
    while ((m = wordRe.exec(body)) !== null) {
      const text = m[1];
      const ws = Number(m[2]);
      const wd = Number(m[3]);
      if (text.length > 0) {
        words.push({ text, startMs: ws, endMs: ws + Math.max(wd, 1) });
      }
    }

    const fullText = words.length > 0 ? words.map((w) => w.text).join('') : body;
    if (!fullText.trim()) continue;
    lines.push({
      id: `qrc-${idx}`,
      startMs: lineStart,
      endMs: lineStart + Math.max(lineDur, 200),
      text: fullText,
      words,
    });
  }
  return lines;
}

/** Parse NetEase YRC format: `[start,dur](wStart,wDur,0)word...` */
export function parseYrc(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const rawLines = decodeLyricEntities(raw).split(/\r?\n/);
  for (let idx = 0; idx < rawLines.length; idx++) {
    const line = rawLines[idx].trim();
    const header = /^\[(\d+),(\d+)\](.*)$/.exec(line);
    if (!header) continue;
    const lineStart = Number(header[1]);
    const lineDur = Number(header[2]);
    const body = header[3];
    const words: LyricWord[] = [];
    const wordRe = /\((\d+),(\d+),\d+\)([^(]*)/g;
    let m: RegExpExecArray | null;
    while ((m = wordRe.exec(body)) !== null) {
      const ws = Number(m[1]);
      const wd = Number(m[2]);
      const text = m[3];
      if (text.length > 0) {
        words.push({ text, startMs: ws, endMs: ws + Math.max(wd, 1) });
      }
    }
    const fullText = words.map((w) => w.text).join('');
    if (!fullText.trim()) continue;
    lines.push({
      id: `yrc-${idx}`,
      startMs: lineStart,
      endMs: lineStart + Math.max(lineDur, 200),
      text: fullText,
      words,
    });
  }
  return lines;
}

/** Parse AMLL TTML format with x-bg harmony & plaintext parentheses fallback. */
export function parseTtml(raw: string): LyricLine[] {
  const lines: LyricLine[] = [];
  const pRe = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let pMatch: RegExpExecArray | null;
  let idx = 0;

  while ((pMatch = pRe.exec(raw)) !== null) {
    const attrs = pMatch[1];
    const inner = pMatch[2];
    const beginM = /\bbegin="([^"]+)"/i.exec(attrs);
    const endM = /\bend="([^"]+)"/i.exec(attrs);
    if (!beginM) continue;
    const startMs = parseTtmlClockToMs(beginM[1]);
    const endMs = endM ? parseTtmlClockToMs(endM[1]) : startMs + 3500;
    const isDuetRight = /ttm:agent="v2"/i.test(attrs);

    const words: LyricWord[] = [];
    let translation: string | undefined;
    let romanization: string | undefined;

    const spanRe = /<span\b([^>]*)>([\s\S]*?)<\/span>/gi;
    let sMatch: RegExpExecArray | null;
    while ((sMatch = spanRe.exec(inner)) !== null) {
      const sAttrs = sMatch[1];
      const sText = sMatch[2].replace(/<[^>]+>/g, '');
      if (/ttm:role="x-translation"/i.test(sAttrs)) {
        translation = sText.trim();
      } else if (/ttm:role="x-roman"/i.test(sAttrs)) {
        romanization = sText.trim();
      } else if (/ttm:role="x-bg"/i.test(sAttrs)) {
        const bgStart = /\bbegin="([^"]+)"/i.exec(sAttrs);
        const bgEnd = /\bend="([^"]+)"/i.exec(sAttrs);
        const cleanBg = sText.replace(/^\s*[（(]|[)）]\s*$/g, '').trim();
        if (cleanBg) {
          lines.push({
            id: `ttml-bg-${idx++}`,
            startMs: bgStart ? parseTtmlClockToMs(bgStart[1]) : startMs,
            endMs: bgEnd ? parseTtmlClockToMs(bgEnd[1]) : endMs,
            text: cleanBg,
            words: [],
            isBackground: true,
            isDuetRight,
          });
        }
      } else {
        const wb = /\bbegin="([^"]+)"/i.exec(sAttrs);
        const we = /\bend="([^"]+)"/i.exec(sAttrs);
        if (wb && we && sText.length > 0) {
          words.push({
            text: sText,
            startMs: parseTtmlClockToMs(wb[1]),
            endMs: parseTtmlClockToMs(we[1]),
          });
        }
      }
    }

    const text =
      words.length > 0
        ? words.map((w) => w.text).join('')
        : inner.replace(/<[^>]+>/g, '').trim();

    if (text.trim()) {
      lines.push({
        id: `ttml-${idx++}`,
        startMs,
        endMs,
        text,
        words,
        translation,
        romanization,
        isDuetRight,
      });
    }
  }

  lines.sort((a, b) => a.startMs - b.startMs);
  return lines;
}

/** Parse standard LRC with optional translation & romanization merge. */
export function parseLrc(raw: string, translationRaw?: string, romanRaw?: string): LyricLine[] {
  const parseSingle = (src: string): Array<{ timeMs: number; text: string }> => {
    const out: Array<{ timeMs: number; text: string }> = [];
    for (const line of decodeLyricEntities(src).split(/\r?\n/)) {
      const tags = [...line.matchAll(/\[(\d{1,2}:\d{2}(?:[.:]\d{1,3})?)\]/g)];
      if (tags.length === 0) continue;
      const text = line
        .replace(/\[(\d{1,2}:\d{2}(?:[.:]\d{1,3})?)\]/g, '')
        .replace(/^\/\/$/, '')
        .trim();
      if (!text) continue;
      for (const t of tags) {
        out.push({ timeMs: parseTimeTagToMs(t[1]), text });
      }
    }
    return out.sort((a, b) => a.timeMs - b.timeMs);
  };

  const main = parseSingle(raw);
  const trans = translationRaw ? parseSingle(translationRaw) : [];
  const roma = romanRaw ? parseSingle(romanRaw) : [];

  const findNearest = (list: Array<{ timeMs: number; text: string }>, targetMs: number) => {
    let best: string | undefined;
    let bestDiff = 260;
    for (const item of list) {
      const diff = Math.abs(item.timeMs - targetMs);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = item.text;
      }
    }
    return best;
  };

  return main.map((item, i) => {
    const nextTime = main[i + 1]?.timeMs ?? item.timeMs + 4200;
    return {
      id: `lrc-${i}`,
      startMs: item.timeMs,
      endMs: Math.max(nextTime, item.timeMs + 400),
      text: item.text,
      words: [],
      translation: findNearest(trans, item.timeMs),
      romanization: findNearest(roma, item.timeMs),
    };
  });
}

export function parseLyricsAuto(input: {
  ttml?: string;
  qrc?: string;
  yrc?: string;
  lrc?: string;
  tlyric?: string;
  romalrc?: string;
}): ParsedLyrics {
  let format: ParsedLyrics['format'] = 'lrc';
  let lines: LyricLine[] = [];

  if (input.ttml && input.ttml.includes('<tt')) {
    const ttmlLines = parseTtml(input.ttml);
    if (ttmlLines.length > 0) {
      format = 'ttml';
      lines = ttmlLines;
    }
  }
  if (lines.length === 0 && input.yrc && /\[\d+,\d+\]\(\d+,\d+,\d+\)/m.test(input.yrc)) {
    const yrcLines = parseYrc(input.yrc);
    if (yrcLines.length > 0) {
      format = 'yrc';
      lines = yrcLines;
    }
  }
  if (lines.length === 0 && input.qrc && /\[\d+,\d+\].*\(\d+,\d+\)/m.test(decodeLyricEntities(input.qrc))) {
    const qrcLines = parseQrc(input.qrc);
    if (qrcLines.length > 0) {
      format = 'qrc';
      lines = qrcLines;
    }
  }
  if (lines.length === 0 && input.lrc) {
    format = 'lrc';
    lines = parseLrc(input.lrc, input.tlyric, input.romalrc);
  }

  // Merge translation / romanization onto word-timed lines if provided separately
  if (format !== 'lrc' && (input.tlyric || input.romalrc)) {
    const transLines = input.tlyric ? parseLrc(input.tlyric) : [];
    const romaLines = input.romalrc ? parseLrc(input.romalrc) : [];
    for (const line of lines) {
      if (!line.translation && transLines.length > 0) {
        const hit = transLines.find((t) => Math.abs(t.startMs - line.startMs) < 350);
        if (hit) line.translation = hit.text;
      }
      if (!line.romanization && romaLines.length > 0) {
        const hit = romaLines.find((r) => Math.abs(r.startMs - line.startMs) < 350);
        if (hit) line.romanization = hit.text;
      }
    }
  }

  return {
    format,
    lines,
    hasTranslation: lines.some((l) => Boolean(l.translation)),
    hasRomanization: lines.some((l) => Boolean(l.romanization)),
    hasWordTiming: lines.some((l) => l.words.length > 0),
  };
}

/**
 * Computes effective calibrated time (`rawTimeMs + INTERNAL_LYRIC_CALIBRATION_MS + userOffsetMs`),
 * parallel active line indices, and the earliest unfinished active line anchor for viewport scrolling.
 */
export function evaluateLyricTimeline(
  lines: LyricLine[],
  rawTimeMs: number,
  userOffsetMs = 0,
): { effectiveTimeMs: number; activeIndices: number[]; anchorIndex: number } {
  const effectiveTimeMs = rawTimeMs + INTERNAL_LYRIC_CALIBRATION_MS + userOffsetMs;
  const activeIndices: number[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    // Include 250ms early lift window for first word responsiveness
    if (effectiveTimeMs >= line.startMs - FIRST_WORD_EARLY_LIFT_MS && effectiveTimeMs < line.endMs) {
      activeIndices.push(i);
    }
  }

  // Anchor to the earliest unfinished active line (PR #3 parallel line anchoring!)
  let anchorIndex = activeIndices.length > 0 ? activeIndices[0] : -1;
  if (anchorIndex < 0) {
    for (let i = lines.length - 1; i >= 0; i--) {
      if (effectiveTimeMs >= lines[i].startMs) {
        anchorIndex = i;
        break;
      }
    }
  }

  return { effectiveTimeMs, activeIndices, anchorIndex: Math.max(0, anchorIndex) };
}

/**
 * Computes per-word horizontal sweep progress [0..1] AND vertical lift [0..1]
 * with 250ms early lift on the first word without shifting horizontal sweep progress!
 */
export function computeWordMotion(
  word: LyricWord,
  isFirstWord: boolean,
  effectiveTimeMs: number,
): { sweepProgress: number; liftProgress: number } {
  const dur = Math.max(word.endMs - word.startMs, 1);
  // Horizontal sweep is NEVER shifted early
  const sweepProgress = Math.max(0, Math.min(1, (effectiveTimeMs - word.startMs) / dur));

  // Vertical lift starts 250ms early on first word (v1.1.0 PR #3)
  const liftStart = isFirstWord ? word.startMs - FIRST_WORD_EARLY_LIFT_MS : word.startMs;
  const liftRampMs = Math.min(320, dur + (isFirstWord ? FIRST_WORD_EARLY_LIFT_MS : 0));
  let liftProgress = 0;
  if (effectiveTimeMs >= liftStart && effectiveTimeMs <= word.endMs + 220) {
    const rise = Math.max(0, Math.min(1, (effectiveTimeMs - liftStart) / Math.max(liftRampMs, 1)));
    const fall = effectiveTimeMs > word.endMs ? Math.max(0, 1 - (effectiveTimeMs - word.endMs) / 220) : 1;
    liftProgress = Math.sin(rise * Math.PI * 0.5) * fall;
  }

  return { sweepProgress, liftProgress };
}
