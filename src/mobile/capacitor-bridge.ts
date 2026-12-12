import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core'
import { QQMusicAdapter } from '@core/qqmusic/adapter'
import { LyricPipeline } from '@core/lyrics/pipeline'
import { FallbackSourceManager } from '@core/fallback/manager'
import type {
  FallbackPluginRecord,
  FallbackPluginSummary,
  SystemMediaCommand
} from '@shared/types'
import { CapacitorHttpClient } from './capacitor-http'
import { CapacitorStorageAdapter } from './capacitor-storage'
import { compileMobileFallbackPlugin } from './browser-plugin-sandbox'
import {
  MediaPlayback,
  QqLogin,
  SystemInsets,
  type NativeInsetsPayload
} from './native-plugins'
import { isAndroidNative, isElectronDesktop } from './platform-env'

const PLUGINS_STORAGE_KEY = 'fallback:plugins'

const currentInsets: NativeInsetsPayload = {
  top: 0,
  right: 0,
  bottom: 0,
  left: 0,
  ime: 0
}

const insetsListeners = new Set<(insets: NativeInsetsPayload) => void>()

export function getCurrentNativeInsets(): NativeInsetsPayload {
  return { ...currentInsets }
}

export function subscribeNativeInsets(
  cb: (insets: NativeInsetsPayload) => void
): () => void {
  insetsListeners.add(cb)
  return () => insetsListeners.delete(cb)
}

export function applyNativeInsetsToDom(next: Partial<NativeInsetsPayload>): void {
  if (typeof document === 'undefined') return
  if (typeof next.top === 'number') currentInsets.top = Math.max(0, next.top)
  if (typeof next.right === 'number') currentInsets.right = Math.max(0, next.right)
  if (typeof next.bottom === 'number') currentInsets.bottom = Math.max(0, next.bottom)
  if (typeof next.left === 'number') currentInsets.left = Math.max(0, next.left)
  if (typeof next.ime === 'number') currentInsets.ime = Math.max(0, next.ime)

  const root = document.documentElement
  root.style.setProperty('--native-inset-top', `${currentInsets.top}px`)
  root.style.setProperty('--native-inset-right', `${currentInsets.right}px`)
  root.style.setProperty('--native-inset-bottom', `${currentInsets.bottom}px`)
  root.style.setProperty('--native-inset-left', `${currentInsets.left}px`)
  root.style.setProperty('--native-inset-ime', `${currentInsets.ime}px`)

  const snapshot = getCurrentNativeInsets()
  insetsListeners.forEach((fn) => fn(snapshot))
}

function attachVisualViewportImeListener(): void {
  if (typeof window === 'undefined' || !window.visualViewport) return
  const vv = window.visualViewport
  const updateIme = () => {
    // Only use visualViewport as IME fallback when native WindowInsets did not already report IME
    const diff = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop))
    const reportedIme = diff > 90 ? diff : 0
    if (reportedIme !== currentInsets.ime && !isAndroidNative()) {
      applyNativeInsetsToDom({ ime: reportedIme })
    }
  }
  vv.addEventListener('resize', updateIme)
  vv.addEventListener('scroll', updateIme)
}

export async function syncSystemBarAppearance(isLight: boolean): Promise<void> {
  if (typeof document !== 'undefined') {
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) {
      meta.setAttribute('content', isLight ? '#f5f5f7' : '#0b0b0f')
    }
  }
  if (!isAndroidNative()) return
  try {
    await SystemInsets.setSystemBarStyle({ isLight })
  } catch {
    // Fallback to Capacitor built-in SystemBars
    try {
      await SystemBars.setStyle({
        style: isLight ? SystemBarsStyle.Light : SystemBarsStyle.Dark
      })
    } catch {
      // Ignore
    }
  }
}

function pickLocalJsFile(): Promise<{ code: string; filename: string } | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.js,text/javascript,application/javascript,text/plain'
    input.style.display = 'none'

    let settled = false
    const finish = (val: { code: string; filename: string } | null) => {
      if (settled) return
      settled = true
      input.remove()
      resolve(val)
    }

    input.addEventListener('change', async () => {
      const file = input.files?.[0]
      if (!file) {
        finish(null)
        return
      }
      try {
        const code = await file.text()
        finish({ code, filename: file.name })
      } catch {
        finish(null)
      }
    })

    window.addEventListener(
      'focus',
      () => {
        setTimeout(() => {
          if (!input.files?.length) finish(null)
        }, 450)
      },
      { once: true }
    )

    document.body.appendChild(input)
    input.click()
  })
}

let bridgeInstalled = false

function applyPreviewSimulatedInsetsIfRequested(): void {
  if (typeof window === 'undefined') return
  const raw = new URLSearchParams(window.location.search).get('simInsets')
  if (!raw) return
  const nums = raw.split(',').map((v) => Math.max(0, Number(v.trim()) || 0))
  applyNativeInsetsToDom({
    top: nums[0] ?? 0,
    right: nums[1] ?? 0,
    bottom: nums[2] ?? 0,
    left: nums[3] ?? 0,
    ime: nums[4] ?? 0
  })
}

/**
 * Installs a complete `window.qppleAPI` implementation backed by CapacitorHttp + LocalStorage
 * + Browser/WebView JS plugin sandbox when running outside Electron (Android / Web preview).
 */
export function installMobileBridgeIfNeeded(): void {
  if (typeof window === 'undefined' || bridgeInstalled) return

  const isElectronUa =
    typeof navigator !== 'undefined' && /\bElectron\b/i.test(navigator.userAgent)

  if (window.qppleAPI && !Capacitor.isNativePlatform() && isElectronUa) {
    ;(window as Window & { __QPPLE_ELECTRON__?: boolean }).__QPPLE_ELECTRON__ = true
    bridgeInstalled = true
    return
  }

  if (isElectronDesktop()) {
    bridgeInstalled = true
    return
  }

  bridgeInstalled = true
  ;(window as Window & { __QPPLE_MOBILE_BRIDGE__?: boolean }).__QPPLE_MOBILE_BRIDGE__ = true

  const http = new CapacitorHttpClient()
  const storage = new CapacitorStorageAdapter()
  const fallbackManager = new FallbackSourceManager()
  const qqAdapter = new QQMusicAdapter(http, storage, fallbackManager)
  const lyricPipeline = new LyricPipeline(http, storage, qqAdapter)

  let pluginRecords: FallbackPluginRecord[] = []
  let adapterReadyPromise: Promise<void> | null = null

  const ensureReady = async () => {
    if (!adapterReadyPromise) {
      adapterReadyPromise = (async () => {
        await qqAdapter.init()
        const saved = await storage.get<FallbackPluginRecord[]>(PLUGINS_STORAGE_KEY)
        if (Array.isArray(saved)) {
          pluginRecords = []
          for (const rec of saved) {
            try {
              const { plugin, record } = await compileMobileFallbackPlugin(
                rec.scriptCode,
                http,
                rec.id,
                rec.enabled,
                `${rec.name}.js`
              )
              fallbackManager.register(plugin)
              pluginRecords.push(record)
            } catch {
              // Skip invalid cached script
            }
          }
        }
      })()
    }
    await adapterReadyPromise
  }

  const persistPlugins = async (): Promise<FallbackPluginSummary[]> => {
    await storage.set(PLUGINS_STORAGE_KEY, pluginRecords)
    return fallbackManager.listPlugins()
  }

  const mediaCommandListeners = new Set<(cmd: SystemMediaCommand) => void>()

  const emitMediaCommand = (cmd: SystemMediaCommand) => {
    mediaCommandListeners.forEach((cb) => cb(cmd))
  }

  // Listen to native SystemInsets + MediaPlayback events when running on Android
  if (isAndroidNative()) {
    void SystemInsets.getInsets()
      .then((insets) => applyNativeInsetsToDom(insets))
      .catch(() => {})

    void SystemInsets.addListener('insetsChanged', (insets) => {
      applyNativeInsetsToDom(insets)
    }).catch(() => {})

    void MediaPlayback.addListener('mediaAction', ({ action, positionMs }) => {
      if (action === 'play') {
        emitMediaCommand('play')
      } else if (action === 'pause') {
        emitMediaCommand('pause')
      } else if (action === 'prev') {
        emitMediaCommand('prev')
      } else if (action === 'next') {
        emitMediaCommand('next')
      } else if (action === 'seek' && typeof positionMs === 'number') {
        window.dispatchEvent(new CustomEvent('qore:native-seek', { detail: { positionMs } }))
      }
    }).catch(() => {})
  }

  attachVisualViewportImeListener()
  applyPreviewSimulatedInsetsIfRequested()

  const api: Window['qppleAPI'] = {
    window: {
      minimize: async () => {},
      maximize: async () => {},
      close: async () => {},
      isMaximized: async () => false,
      toggleMiniMode: async () => false
    },
    qqmusic: {
      search: async (keyword, limit) => {
        await ensureReady()
        return qqAdapter.search(keyword, limit)
      },
      getPlayUrl: async (track, quality) => {
        await ensureReady()
        return qqAdapter.getPlayUrl(track, quality)
      },
      getRecommendPlaylists: async () => {
        await ensureReady()
        return qqAdapter.getRecommendPlaylists()
      },
      getTopLists: async () => {
        await ensureReady()
        return qqAdapter.getTopLists()
      },
      getPlaylistDetail: async (id, kind) => {
        await ensureReady()
        return qqAdapter.getPlaylistDetail(id, kind)
      },
      getUserPlaylists: async () => {
        await ensureReady()
        return qqAdapter.getUserPlaylists()
      },
      openQrLogin: async () => {
        await ensureReady()
        if (!isAndroidNative()) {
          throw new Error('Web 预览不支持内置扫码窗，请使用下方手动粘贴 Cookie 登录')
        }
        const { cookie } = await QqLogin.openLogin()
        if (!cookie) {
          return qqAdapter.getAccount()
        }
        return qqAdapter.setCookie(cookie)
      },
      setCookie: async (cookie) => {
        await ensureReady()
        return qqAdapter.setCookie(cookie)
      },
      clearCookie: async () => {
        await ensureReady()
        return qqAdapter.clearCookie()
      },
      getAccount: async () => {
        await ensureReady()
        return qqAdapter.getAccount()
      }
    },
    lyrics: {
      fetch: async (track) => {
        await ensureReady()
        return lyricPipeline.fetchLyrics(track)
      }
    },
    fallback: {
      listPlugins: async () => {
        await ensureReady()
        return fallbackManager.listPlugins()
      },
      importFromFile: async () => {
        await ensureReady()
        const picked = await pickLocalJsFile()
        if (!picked) return null
        const { plugin, record } = await compileMobileFallbackPlugin(
          picked.code,
          http,
          undefined,
          true,
          picked.filename
        )
        fallbackManager.register(plugin)
        pluginRecords = [...pluginRecords.filter((r) => r.id !== record.id), record]
        await persistPlugins()
        const summary = fallbackManager.listPlugins().find((p) => p.id === record.id)
        return summary ?? null
      },
      importFromCode: async (code, filenameHint) => {
        await ensureReady()
        const { plugin, record } = await compileMobileFallbackPlugin(
          code,
          http,
          undefined,
          true,
          filenameHint
        )
        fallbackManager.register(plugin)
        pluginRecords = [...pluginRecords.filter((r) => r.id !== record.id), record]
        await persistPlugins()
        return fallbackManager.listPlugins().find((p) => p.id === record.id)!
      },
      importFromUrl: async (url) => {
        await ensureReady()
        const trimmed = url.trim()
        if (!/^https?:\/\//i.test(trimmed)) {
          throw new Error('仅支持 http:// 或 https:// 音源脚本链接')
        }
        const res = await http.request<string>({
          url: trimmed,
          method: 'GET',
          responseType: 'text',
          timeoutMs: 10000
        })
        if (!res.ok || !res.data) {
          throw new Error(`下载音源脚本失败 (HTTP ${res.status})`)
        }
        const filename = trimmed.split('/').pop()?.split('?')[0] || 'remote-source.js'
        const { plugin, record } = await compileMobileFallbackPlugin(
          res.data,
          http,
          undefined,
          true,
          filename
        )
        fallbackManager.register(plugin)
        pluginRecords = [...pluginRecords.filter((r) => r.id !== record.id), record]
        await persistPlugins()
        return fallbackManager.listPlugins().find((p) => p.id === record.id)!
      },
      setEnabled: async (id, enabled) => {
        await ensureReady()
        fallbackManager.setEnabled(id, enabled)
        pluginRecords = pluginRecords.map((r) => (r.id === id ? { ...r, enabled } : r))
        return persistPlugins()
      },
      remove: async (id) => {
        await ensureReady()
        fallbackManager.unregister(id)
        pluginRecords = pluginRecords.filter((r) => r.id !== id)
        return persistPlugins()
      }
    },
    desktopLyrics: {
      toggle: async () => false,
      setLocked: async () => false,
      getState: async () => ({ open: false, locked: false }),
      sync: () => {},
      onStateChange: () => () => {}
    },
    system: {
      updatePlaybackState: () => {},
      onMediaCommand: (cb) => {
        mediaCommandListeners.add(cb)
        return () => mediaCommandListeners.delete(cb)
      }
    },
    desktopLyricsOverlay: {
      onPayload: () => () => {},
      setTempIgnoreMouse: () => {},
      sendCommand: () => {}
    }
  }

  window.qppleAPI = api
}
