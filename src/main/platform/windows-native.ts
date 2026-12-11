import { BrowserWindow, globalShortcut, nativeImage } from 'electron'
import type { SystemMediaCommand } from '@shared/types'

/**
 * Generates a crisp 16x16 BGRA bitmap NativeImage for Windows taskbar thumbnail buttons
 * without requiring external .ico files.
 */
function createBitmapIcon(drawPixel: (x: number, y: number) => boolean) {
  const size = 16
  const buf = Buffer.alloc(size * size * 4, 0)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (drawPixel(x, y)) {
        const idx = (y * size + x) * 4
        buf[idx] = 255 // B
        buf[idx + 1] = 255 // G
        buf[idx + 2] = 255 // R
        buf[idx + 3] = 245 // A
      }
    }
  }
  return nativeImage.createFromBitmap(buf, { width: size, height: size })
}

const ICON_PREV = createBitmapIcon((x, y) => {
  if (y < 3 || y > 12) return false
  if (x === 3 || x === 4) return true
  const distFromCenter = Math.abs(y - 7.5)
  return x >= 5 + distFromCenter && x <= 12
})

const ICON_NEXT = createBitmapIcon((x, y) => {
  if (y < 3 || y > 12) return false
  if (x === 11 || x === 12) return true
  const distFromCenter = Math.abs(y - 7.5)
  return x >= 3 && x <= 10 - distFromCenter
})

const ICON_PLAY = createBitmapIcon((x, y) => {
  if (y < 2 || y > 13 || x < 4) return false
  const distFromCenter = Math.abs(y - 7.5)
  return x <= 12 - distFromCenter * 1.2
})

const ICON_PAUSE = createBitmapIcon((x, y) => {
  if (y < 3 || y > 12) return false
  return (x >= 4 && x <= 6) || (x >= 9 && x <= 11)
})

export class WindowsNativeController {
  private isMiniMode = false
  private savedBounds: Electron.Rectangle | null = null

  constructor(
    private readonly getWin: () => BrowserWindow | null,
    private readonly onCommand: (cmd: SystemMediaCommand) => void
  ) {}

  registerGlobalShortcuts(): void {
    const mappings: Array<[string, SystemMediaCommand]> = [
      ['CommandOrControl+Alt+Space', 'toggle-play'],
      ['CommandOrControl+Alt+Left', 'prev'],
      ['CommandOrControl+Alt+Right', 'next'],
      ['CommandOrControl+Alt+L', 'toggle-desktop-lyrics']
    ]

    for (const [accel, cmd] of mappings) {
      try {
        globalShortcut.register(accel, () => this.onCommand(cmd))
      } catch {
        // Ignore shortcut conflict with other running apps
      }
    }
  }

  unregisterGlobalShortcuts(): void {
    globalShortcut.unregisterAll()
  }

  updateThumbarButtons(isPlaying: boolean): void {
    if (process.platform !== 'win32') return
    const win = this.getWin()
    if (!win || win.isDestroyed()) return

    try {
      win.setThumbarButtons([
        {
          tooltip: '上一首',
          icon: ICON_PREV,
          click: () => this.onCommand('prev')
        },
        {
          tooltip: isPlaying ? '暂停' : '播放',
          icon: isPlaying ? ICON_PAUSE : ICON_PLAY,
          click: () => this.onCommand('toggle-play')
        },
        {
          tooltip: '下一首',
          icon: ICON_NEXT,
          click: () => this.onCommand('next')
        }
      ])
    } catch {
      // Ignore if window handle isn't ready yet
    }
  }

  toggleMiniMode(enable?: boolean): boolean {
    const win = this.getWin()
    if (!win || win.isDestroyed()) return this.isMiniMode

    const target = enable ?? !this.isMiniMode
    if (target === this.isMiniMode) return this.isMiniMode

    if (target) {
      if (win.isMaximized()) {
        win.unmaximize()
      }
      this.savedBounds = win.getBounds()
      win.setMinimumSize(340, 148)
      win.setBounds({
        x: this.savedBounds.x + Math.max(0, this.savedBounds.width - 390),
        y: this.savedBounds.y + 30,
        width: 390,
        height: 156
      })
      win.setAlwaysOnTop(true, 'floating')
      this.isMiniMode = true
    } else {
      win.setAlwaysOnTop(false)
      win.setMinimumSize(960, 640)
      if (this.savedBounds) {
        win.setBounds(this.savedBounds)
      } else {
        win.setSize(1280, 820)
        win.center()
      }
      this.isMiniMode = false
    }

    return this.isMiniMode
  }
}
