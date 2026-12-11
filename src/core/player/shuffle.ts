/**
 * Fisher-Yates non-repeating deck shuffle for playlist random playback.
 * Guarantees every track in the queue is played exactly once per round
 * before reshuffling, and avoids repeating the boundary track across rounds.
 */
export interface ShuffleOptions {
  /** Keep this track at index 0 (e.g. currently playing track) so it won't repeat this round. */
  pinFirstMid?: string
  /** Ensure index 0 is not this track (e.g. last track of the previous round). */
  avoidFirstMid?: string
}

export function buildShuffleOrder(
  mids: string[],
  options?: ShuffleOptions
): string[] {
  const unique = Array.from(new Set(mids))
  if (unique.length <= 1) return unique

  const pin = options?.pinFirstMid
  const hasPin = Boolean(pin && unique.includes(pin))
  const pool = hasPin ? unique.filter((m) => m !== pin) : [...unique]

  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const tmp = pool[i]
    pool[i] = pool[j]
    pool[j] = tmp
  }

  if (hasPin && pin) {
    return [pin, ...pool]
  }

  if (options?.avoidFirstMid && pool[0] === options.avoidFirstMid && pool.length > 1) {
    const swapIdx = 1 + Math.floor(Math.random() * (pool.length - 1))
    const tmp = pool[0]
    pool[0] = pool[swapIdx]
    pool[swapIdx] = tmp
  }

  return pool
}
