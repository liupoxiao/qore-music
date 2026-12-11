import { BrowserWindow, screen } from 'electron'
import { join } from 'path'
import type { DesktopLyricSyncPayload } from '@shared/types'

export class DesktopLyricsManager {
  private win: BrowserWindow | null = null
  private locked = false
  private lastPayload: DesktopLyricSyncPayload | null = null
  private onStateChanged?: (state: { open: boolean; locked: boolean }) => void

  constructor(private readonly preloadPath: string) {}

  setStateListener(cb: (state: { open: boolean; locked: boolean }) => void): void {
    this.onStateChanged = cb
  }

  getState(): { open: boolean; locked: boolean } {
    return {
      open: Boolean(this.win && !this.win.isDestroyed()),
      locked: this.locked
    }
  }

  private emitState(): void {
    this.onStateChanged?.(this.getState())
  }

  toggle(enable?: boolean): boolean {
    const isOpen = Boolean(this.win && !this.win.isDestroyed())
    const target = enable ?? !isOpen

    if (!target) {
      if (this.win && !this.win.isDestroyed()) {
        this.win.close()
      }
      this.win = null
      this.emitState()
      return false
    }

    if (isOpen && this.win) {
      this.win.showInactive()
      this.emitState()
      return true
    }

    const primary = screen.getPrimaryDisplay()
    const { width: sw, height: sh } = primary.workAreaSize
    const w = 860
    const h = 148
    const x = Math.round((sw - w) / 2)
    const y = Math.max(40, sh - h - 28)

    const win = new BrowserWindow({
      width: w,
      height: h,
      x,
      y,
      minWidth: 420,
      minHeight: 100,
      frame: false,
      transparent: true,
      backgroundColor: '#00000000',
      alwaysOnTop: true,
      skipTaskbar: true,
      resizable: true,
      hasShadow: false,
      show: false,
      webPreferences: {
        preload: this.preloadPath,
        sandbox: false,
        contextIsolation: true,
        nodeIntegration: false
      }
    })

    win.setAlwaysOnTop(true, 'screen-saver')

    win.once('ready-to-show', () => {
      if (win.isDestroyed()) return
      win.showInactive()
      this.applyMouseLock()
      if (this.lastPayload) {
        win.webContents.send('desktopLyrics:payload', this.lastPayload)
      }
      win.webContents.send('desktopLyrics:state', this.getState())
    })

    win.on('closed', () => {
      this.win = null
      this.emitState()
    })

    if (process.env['ELECTRON_RENDERER_URL']) {
      void win.loadURL(`${process.env['ELECTRON_RENDERER_URL']}?mode=desktop-lyrics`)
    } else {
      void win.loadFile(join(__dirname, '../renderer/index.html'), {
        query: { mode: 'desktop-lyrics' }
      })
    }

    this.win = win
    this.emitState()
    return true
  }

  setLocked(locked: boolean): boolean {
    this.locked = locked
    this.applyMouseLock()
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('desktopLyrics:state', this.getState())
    }
    this.emitState()
    return this.locked
  }

  setTempIgnoreMouse(ignore: boolean): void {
    if (!this.win || this.win.isDestroyed() || !this.locked) return
    if (ignore) {
      this.win.setIgnoreMouseEvents(true, { forward: true })
    } else {
      this.win.setIgnoreMouseEvents(false)
    }
  }

  private applyMouseLock(): void {
    if (!this.win || this.win.isDestroyed()) return
    if (this.locked) {
      this.win.setIgnoreMouseEvents(true, { forward: true })
    } else {
      this.win.setIgnoreMouseEvents(false)
    }
  }

  sync(payload: DesktopLyricSyncPayload): void {
    this.lastPayload = payload
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('desktopLyrics:payload', payload)
    }
  }

  destroy(): void {
    if (this.win && !this.win.isDestroyed()) {
      this.win.destroy()
    }
    this.win = null
  }
}
