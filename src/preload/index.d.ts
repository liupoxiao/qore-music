import type { QppleBridgeAPI } from '@shared/types'
import type { DesktopLyricsExtraAPI } from './index'

declare global {
  interface Window {
    qppleAPI: QppleBridgeAPI & {
      desktopLyricsOverlay: DesktopLyricsExtraAPI
    }
  }
}

export {}
