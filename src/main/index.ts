import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron'
import { copyFileSync, existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'fs'
import { basename, dirname, join } from 'path'
import { NodeHttpClient } from './platform/node-http'
import { JsonFileStorage } from './platform/json-storage'
import { openQqQrLoginWindow } from './platform/qq-login-window'
import { compileFallbackPlugin } from './platform/plugin-sandbox'
import { DesktopLyricsManager } from './platform/desktop-lyrics-window'
import { WindowsNativeController } from './platform/windows-native'
import { QQMusicAdapter } from '@core/qqmusic/adapter'
import { LyricPipeline } from '@core/lyrics/pipeline'
import { FallbackSourceManager } from '@core/fallback/manager'
import type {
  AudioQuality,
  DesktopLyricSyncPayload,
  FallbackPluginRecord,
  PlaylistSummary,
  SystemMediaCommand,
  Track
} from '@shared/types'

const PLUGINS_STORAGE_KEY = 'fallback:plugins:v1'

function resolveInstallDir(): string {
  if (!app.isPackaged) {
    return app.getAppPath()
  }
  // For electron-builder portable builds, process.execPath is inside %TEMP%
  if (process.env.PORTABLE_EXECUTABLE_DIR) {
    return process.env.PORTABLE_EXECUTABLE_DIR
  }
  return dirname(process.execPath)
}

function configureCacheDirectory(): string {
  const candidate = app.isPackaged
    ? join(resolveInstallDir(), 'cache')
    : join(resolveInstallDir(), '.qore-cache')

  try {
    mkdirSync(candidate, { recursive: true })
    const probeFile = join(candidate, '.write-probe')
    writeFileSync(probeFile, 'ok', 'utf-8')
    unlinkSync(probeFile)

    app.setPath('sessionData', candidate)
    app.commandLine.appendSwitch('disk-cache-dir', join(candidate, 'Cache'))
    return candidate
  } catch (err) {
    console.warn(
      `[cache] Install directory is not writable (${candidate}), falling back to userData:`,
      err
    )
    return app.getPath('userData')
  }
}

// Must run before app.whenReady() so Chromium redirects all disk/GPU/session caches
const appCacheDir = configureCacheDirectory()

let mainWindow: BrowserWindow | null = null
let desktopLyrics: DesktopLyricsManager | null = null
let winNative: WindowsNativeController | null = null

function createWindow(): BrowserWindow {
  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'icon.ico')
    : join(__dirname, '../../resources/icon.ico')

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    frame: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#0b0b0f',
    icon: iconPath,
    show: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: false
    }
  })

  win.on('ready-to-show', () => {
    win.show()
    winNative?.updateThumbarButtons(false)
  })

  win.on('closed', () => {
    desktopLyrics?.destroy()
    mainWindow = null
  })

  win.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  win.webContents.on('console-message', (_event, level, message, line, sourceId) => {
    if (level >= 2) {
      console.error(`[renderer] ${message} (${sourceId}:${line})`)
    }
  })

  win.webContents.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL) => {
    console.error(`[did-fail-load] ${errorCode} ${errorDescription} (${validatedURL})`)
  })

  if (process.env['ELECTRON_RENDERER_URL']) {
    void win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    void win.loadFile(join(__dirname, '../renderer/index.html'))
  }

  return win
}

async function setupServices(): Promise<void> {
  const userDataDir = app.getPath('userData')
  const configPath = join(userDataDir, 'qore-config.json')
  const cachePath = join(appCacheDir, 'qore-lyrics-cache.json')

  // Seamlessly migrate existing login session & plugins from legacy Qpple Music userData
  if (!existsSync(configPath)) {
    const appDataRoot = dirname(userDataDir)
    const legacyCandidates = [
      join(userDataDir, 'qpple-config.json'),
      join(appDataRoot, 'qpple-music', 'qpple-config.json'),
      join(appDataRoot, 'Qpple Music', 'qpple-config.json')
    ]
    for (const legacyFile of legacyCandidates) {
      if (existsSync(legacyFile)) {
        try {
          mkdirSync(userDataDir, { recursive: true })
          copyFileSync(legacyFile, configPath)
          break
        } catch {
          // Ignore migration error
        }
      }
    }
  }

  const preloadPath = join(__dirname, '../preload/index.js')
  const http = new NodeHttpClient()
  const configStorage = new JsonFileStorage(configPath)
  const cacheStorage = new JsonFileStorage(cachePath)
  const fallbackManager = new FallbackSourceManager()
  const qqmusic = new QQMusicAdapter(http, configStorage, fallbackManager)
  await qqmusic.init()
  const lyricPipeline = new LyricPipeline(http, cacheStorage, qqmusic)

  desktopLyrics = new DesktopLyricsManager(preloadPath)
  desktopLyrics.setStateListener((state) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktopLyrics:state', state)
    }
  })

  const dispatchMediaCommand = (cmd: SystemMediaCommand) => {
    if (cmd === 'toggle-desktop-lyrics') {
      desktopLyrics?.toggle()
      return
    }
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('system:mediaCommand', cmd)
    }
  }

  winNative = new WindowsNativeController(() => mainWindow, dispatchMediaCommand)
  winNative.registerGlobalShortcuts()

  // Restore saved fallback audio source plugins
  let pluginRecords =
    (await configStorage.get<FallbackPluginRecord[]>(PLUGINS_STORAGE_KEY)) ?? []
  for (const rec of pluginRecords) {
    try {
      const { plugin } = await compileFallbackPlugin(
        rec.scriptCode,
        http,
        rec.id,
        rec.enabled,
        rec.name
      )
      fallbackManager.register(plugin)
    } catch (err) {
      console.error(`[plugin-restore] Failed to compile ${rec.name}:`, err)
    }
  }

  const persistPluginRecord = async (record: FallbackPluginRecord) => {
    const idx = pluginRecords.findIndex((r) => r.id === record.id)
    if (idx >= 0) pluginRecords[idx] = record
    else pluginRecords.push(record)
    await configStorage.set(PLUGINS_STORAGE_KEY, pluginRecords)
  }

  // Window control IPC
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize()
  })
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return
    if (mainWindow.isMaximized()) mainWindow.unmaximize()
    else mainWindow.maximize()
  })
  ipcMain.handle('window:close', () => {
    mainWindow?.close()
  })
  ipcMain.handle('window:isMaximized', () => {
    return mainWindow?.isMaximized() ?? false
  })
  ipcMain.handle('window:toggleMiniMode', (_event, enable?: boolean) => {
    return winNative?.toggleMiniMode(enable) ?? false
  })

  // QQ Music IPC
  ipcMain.handle('qqmusic:search', (_event, keyword: string, limit?: number) => {
    return qqmusic.search(keyword, limit)
  })
  ipcMain.handle('qqmusic:getPlayUrl', (_event, track: Track, quality?: AudioQuality) => {
    return qqmusic.getPlayUrl(track, quality)
  })
  ipcMain.handle('qqmusic:getRecommendPlaylists', () => {
    return qqmusic.getRecommendPlaylists()
  })
  ipcMain.handle('qqmusic:getTopLists', () => {
    return qqmusic.getTopLists()
  })
  ipcMain.handle(
    'qqmusic:getPlaylistDetail',
    (_event, id: string, kind?: PlaylistSummary['kind']) => {
      return qqmusic.getPlaylistDetail(id, kind)
    }
  )
  ipcMain.handle('qqmusic:getUserPlaylists', () => {
    return qqmusic.getUserPlaylists()
  })
  ipcMain.handle('qqmusic:openQrLogin', async () => {
    const cookieStr = await openQqQrLoginWindow(mainWindow)
    if (cookieStr) {
      return qqmusic.setCookie(cookieStr)
    }
    return qqmusic.getAccount()
  })
  ipcMain.handle('qqmusic:setCookie', (_event, cookie: string) => {
    return qqmusic.setCookie(cookie)
  })
  ipcMain.handle('qqmusic:clearCookie', () => {
    return qqmusic.clearCookie()
  })
  ipcMain.handle('qqmusic:getAccount', () => {
    return qqmusic.getAccount()
  })

  // Lyrics IPC
  ipcMain.handle('lyrics:fetch', (_event, track: Track) => {
    return lyricPipeline.fetchLyrics(track)
  })

  // Fallback Source Plugins IPC
  ipcMain.handle('fallback:listPlugins', () => {
    return fallbackManager.listPlugins()
  })
  ipcMain.handle('fallback:importFromFile', async () => {
    if (!mainWindow) return null
    const res = await dialog.showOpenDialog(mainWindow, {
      title: '导入扩展音源脚本 (.js)',
      filters: [{ name: 'JavaScript 音源脚本', extensions: ['js'] }],
      properties: ['openFile']
    })
    if (res.canceled || res.filePaths.length === 0) return null
    const filePath = res.filePaths[0]
    const code = readFileSync(filePath, 'utf-8')
    const { plugin, record } = await compileFallbackPlugin(
      code,
      http,
      undefined,
      true,
      basename(filePath)
    )
    fallbackManager.register(plugin)
    await persistPluginRecord(record)
    const { scriptCode: _sc, ...summary } = record
    return summary
  })
  ipcMain.handle(
    'fallback:importFromCode',
    async (_event, code: string, filenameHint?: string) => {
      const { plugin, record } = await compileFallbackPlugin(
        code,
        http,
        undefined,
        true,
        filenameHint
      )
      fallbackManager.register(plugin)
      await persistPluginRecord(record)
      const { scriptCode: _sc, ...summary } = record
      return summary
    }
  )
  ipcMain.handle('fallback:importFromUrl', async (_event, url: string) => {
    const res = await http.request<string>({
      url: url.trim(),
      method: 'GET',
      responseType: 'text',
      timeoutMs: 10_000
    })
    if (!res.ok || !res.data) {
      throw new Error(`下载音源脚本失败 (HTTP ${res.status})`)
    }
    const hint = url.split('/').pop()?.split('?')[0] || 'remote-source.js'
    const { plugin, record } = await compileFallbackPlugin(
      res.data,
      http,
      undefined,
      true,
      hint
    )
    fallbackManager.register(plugin)
    await persistPluginRecord(record)
    const { scriptCode: _sc, ...summary } = record
    return summary
  })
  ipcMain.handle('fallback:setEnabled', async (_event, id: string, enabled: boolean) => {
    fallbackManager.setEnabled(id, enabled)
    pluginRecords = pluginRecords.map((r) => (r.id === id ? { ...r, enabled } : r))
    await configStorage.set(PLUGINS_STORAGE_KEY, pluginRecords)
    return fallbackManager.listPlugins()
  })
  ipcMain.handle('fallback:remove', async (_event, id: string) => {
    fallbackManager.unregister(id)
    pluginRecords = pluginRecords.filter((r) => r.id !== id)
    await configStorage.set(PLUGINS_STORAGE_KEY, pluginRecords)
    return fallbackManager.listPlugins()
  })

  // Desktop Floating Lyrics IPC
  ipcMain.handle('desktopLyrics:toggle', (_event, enable?: boolean) => {
    return desktopLyrics?.toggle(enable) ?? false
  })
  ipcMain.handle('desktopLyrics:setLocked', (_event, locked: boolean) => {
    return desktopLyrics?.setLocked(locked) ?? false
  })
  ipcMain.handle('desktopLyrics:getState', () => {
    return desktopLyrics?.getState() ?? { open: false, locked: false }
  })
  ipcMain.on('desktopLyrics:sync', (_event, payload: DesktopLyricSyncPayload) => {
    desktopLyrics?.sync(payload)
  })
  ipcMain.on('desktopLyrics:tempIgnoreMouse', (_event, ignore: boolean) => {
    desktopLyrics?.setTempIgnoreMouse(ignore)
  })
  ipcMain.on('desktopLyrics:command', (_event, cmd: SystemMediaCommand) => {
    dispatchMediaCommand(cmd)
  })

  // System Playback State IPC (updates Windows taskbar thumbnail toolbar)
  ipcMain.on('system:updatePlaybackState', (_event, isPlaying: boolean) => {
    winNative?.updateThumbarButtons(isPlaying)
  })
}

app.whenReady().then(async () => {
  await setupServices()
  mainWindow = createWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow()
    }
  })
})

app.on('will-quit', () => {
  winNative?.unregisterGlobalShortcuts()
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
