import { describe, expect, it } from 'vitest'
import { buildShuffleOrder } from '../src/core/player/shuffle'

describe('Fisher-Yates non-repeating shuffle deck', () => {
  it('contains every track exactly once with zero duplicates', () => {
    const mids = Array.from({ length: 520 }, (_, i) => `track-${i}`)
    const deck = buildShuffleOrder(mids, { pinFirstMid: 'track-42' })

    expect(deck.length).toBe(520)
    expect(deck[0]).toBe('track-42')
    expect(new Set(deck).size).toBe(520)
  })

  it('avoids repeating the boundary track when starting a new round', () => {
    const mids = ['a', 'b', 'c', 'd', 'e']
    for (let i = 0; i < 40; i++) {
      const nextRound = buildShuffleOrder(mids, { avoidFirstMid: 'e' })
      expect(nextRound[0]).not.toBe('e')
      expect(new Set(nextRound).size).toBe(5)
    }
  })
})
