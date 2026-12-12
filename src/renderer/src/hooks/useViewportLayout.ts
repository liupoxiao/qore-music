import { useEffect, useState } from 'react'
import {
  getCurrentNativeInsets,
  subscribeNativeInsets
} from '@mobile/capacitor-bridge'
import type { NativeInsetsPayload } from '@mobile/native-plugins'
import { isAndroidNative, isElectronDesktop } from '@mobile/platform-env'

export type WindowSizeClass = 'compact' | 'medium' | 'expanded'

export interface ViewportClassification {
  width: number
  height: number
  sizeClass: WindowSizeClass
  isTinyWidth: boolean
  isLandscapeShort: boolean
  imeOpen: boolean
}

export interface ViewportLayoutState extends ViewportClassification {
  isDesktopElectron: boolean
  isMobileNative: boolean
  insets: NativeInsetsPayload
}

/**
 * Pure classifier aligned with Android WindowSizeClass breakpoints:
 * - compact: width < 600 (phones, folded cover screens)
 * - medium: 600 <= width < 840 (unfolded foldables, small tablets)
 * - expanded: width >= 840 (large tablets, desktop)
 */
export function classifyViewport(
  width: number,
  height: number,
  imePx = 0
): ViewportClassification {
  const safeW = Math.max(0, width)
  const safeH = Math.max(0, height)
  const sizeClass: WindowSizeClass =
    safeW < 600 ? 'compact' : safeW < 840 ? 'medium' : 'expanded'

  return {
    width: safeW,
    height: safeH,
    sizeClass,
    isTinyWidth: safeW < 360,
    isLandscapeShort: safeH > 0 && safeH < 520 && safeW > safeH,
    imeOpen: imePx > 80
  }
}

export function useViewportLayout(): ViewportLayoutState {
  const [insets, setInsets] = useState<NativeInsetsPayload>(() =>
    getCurrentNativeInsets()
  )
  const [dims, setDims] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 800
  }))

  useEffect(() => {
    const syncDims = () => {
      setDims({
        width: window.innerWidth,
        height: window.innerHeight
      })
    }

    const offInsets = subscribeNativeInsets((next) => {
      setInsets(next)
    })

    window.addEventListener('resize', syncDims)
    window.addEventListener('orientationchange', syncDims)
    window.visualViewport?.addEventListener('resize', syncDims)

    return () => {
      offInsets()
      window.removeEventListener('resize', syncDims)
      window.removeEventListener('orientationchange', syncDims)
      window.visualViewport?.removeEventListener('resize', syncDims)
    }
  }, [])

  const classified = classifyViewport(dims.width, dims.height, insets.ime)

  return {
    ...classified,
    isDesktopElectron: isElectronDesktop(),
    isMobileNative: isAndroidNative(),
    insets
  }
}
