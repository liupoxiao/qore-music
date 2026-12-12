import { Capacitor } from '@capacitor/core'

export type RuntimePlatform = 'electron' | 'android' | 'web'

export function isElectronDesktop(): boolean {
  if (typeof window === 'undefined') return false
  const win = window as Window & {
    __QPPLE_ELECTRON__?: boolean
    __QPPLE_MOBILE_BRIDGE__?: boolean
  }
  if (win.__QPPLE_MOBILE_BRIDGE__) return false
  if (win.__QPPLE_ELECTRON__) return true
  if (typeof navigator !== 'undefined' && /\bElectron\b/i.test(navigator.userAgent)) {
    return true
  }
  return Boolean(window.qppleAPI && !Capacitor.isNativePlatform())
}

export function isCapacitorNative(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export function isAndroidNative(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  } catch {
    return false
  }
}

export function getRuntimePlatform(): RuntimePlatform {
  if (isElectronDesktop()) return 'electron'
  if (isAndroidNative()) return 'android'
  return 'web'
}
