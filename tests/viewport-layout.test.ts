import { describe, expect, it } from 'vitest'
import { classifyViewport } from '@renderer/hooks/useViewportLayout'
import { shouldDismissSheet } from '@renderer/utils/sheet-gesture'

describe('classifyViewport', () => {
  it('classifies small & standard phones as compact', () => {
    const tiny = classifyViewport(320, 640, 0)
    expect(tiny.sizeClass).toBe('compact')
    expect(tiny.isTinyWidth).toBe(true)
    expect(tiny.isLandscapeShort).toBe(false)

    const phone = classifyViewport(412, 915, 0)
    expect(phone.sizeClass).toBe('compact')
    expect(phone.isTinyWidth).toBe(false)
    expect(phone.imeOpen).toBe(false)
  })

  it('detects landscape short screens and IME open state', () => {
    const landscapePhone = classifyViewport(844, 390, 0)
    expect(landscapePhone.sizeClass).toBe('expanded')
    expect(landscapePhone.isLandscapeShort).toBe(true)

    const compactIme = classifyViewport(360, 740, 280)
    expect(compactIme.imeOpen).toBe(true)
  })

  it('classifies unfolded foldables and tablets as medium / expanded', () => {
    const foldable = classifyViewport(720, 840, 0)
    expect(foldable.sizeClass).toBe('medium')
    expect(foldable.isLandscapeShort).toBe(false)

    const tablet = classifyViewport(1024, 768, 0)
    expect(tablet.sizeClass).toBe('expanded')
    expect(tablet.isLandscapeShort).toBe(false)
  })
})

describe('shouldDismissSheet', () => {
  it('dismisses when drag distance exceeds threshold', () => {
    expect(shouldDismissSheet(120, 0.1, 800)).toBe(true)
    expect(shouldDismissSheet(80, 0.1, 480)).toBe(true)
  })

  it('dismisses on fast downward flick even with shorter distance', () => {
    expect(shouldDismissSheet(42, 0.6, 800)).toBe(true)
  })

  it('snaps back when drag is too short and slow or upward', () => {
    expect(shouldDismissSheet(30, 0.2, 800)).toBe(false)
    expect(shouldDismissSheet(80, 0.2, 800)).toBe(false)
    expect(shouldDismissSheet(-20, 1.0, 800)).toBe(false)
  })
})
