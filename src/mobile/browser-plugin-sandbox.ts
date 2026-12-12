import type { HttpClient } from '@core/adapters/platform'
import type {
  AudioQuality,
  FallbackPluginRecord,
  FallbackSourcePlugin,
  Track
} from '@shared/types'

const LX_QUALITY_MAP: Record<AudioQuality, string> = {
  standard: '128k',
  hq: '320k',
  sq: 'flac',
  hr: 'flac24bit'
}

const REVERSE_LX_QUALITY: Record<string, AudioQuality> = {
  '128k': 'standard',
  '320k': 'hq',
  flac: 'sq',
  flac24bit: 'hr'
}

/**
 * Pure-JS RFC 1321 MD5 for browser/WebView fallback plugin execution (no Node crypto dependency).
 */
export function md5Hex(input: string): string {
  const bytes = new TextEncoder().encode(input)
  const len = bytes.length
  const bitLen = len * 8
  const paddedLen = Math.ceil((len + 9) / 64) * 64
  const buf = new Uint8Array(paddedLen)
  buf.set(bytes)
  buf[len] = 0x80

  const view = new DataView(buf.buffer)
  view.setUint32(paddedLen - 8, bitLen >>> 0, true)
  view.setUint32(paddedLen - 4, Math.floor(bitLen / 0x100000000), true)

  const S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
  ]
  const K = new Uint32Array(64)
  for (let i = 0; i < 64; i++) {
    K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0
  }

  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476

  for (let offset = 0; offset < paddedLen; offset += 64) {
    const M = new Uint32Array(16)
    for (let j = 0; j < 16; j++) {
      M[j] = view.getUint32(offset + j * 4, true)
    }

    let A = a0
    let B = b0
    let C = c0
    let D = d0

    for (let i = 0; i < 64; i++) {
      let F = 0
      let g = 0
      if (i < 16) {
        F = (B & C) | (~B & D)
        g = i
      } else if (i < 32) {
        F = (D & B) | (~D & C)
        g = (5 * i + 1) % 16
      } else if (i < 48) {
        F = B ^ C ^ D
        g = (3 * i + 5) % 16
      } else {
        F = C ^ (B | ~D)
        g = (7 * i) % 16
      }
      const temp = D
      D = C
      C = B
      const sum = (A + F + K[i] + M[g]) >>> 0
      const rot = ((sum << S[i]) | (sum >>> (32 - S[i]))) >>> 0
      B = (B + rot) >>> 0
      A = temp
    }

    a0 = (a0 + A) >>> 0
    b0 = (b0 + B) >>> 0
    c0 = (c0 + C) >>> 0
    d0 = (d0 + D) >>> 0
  }

  const out = new Uint8Array(16)
  const outView = new DataView(out.buffer)
  outView.setUint32(0, a0, true)
  outView.setUint32(4, b0, true)
  outView.setUint32(8, c0, true)
  outView.setUint32(12, d0, true)

  return Array.from(out)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/[^0-9a-f]/gi, '')
  const out = new Uint8Array(Math.floor(clean.length / 2))
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16)
  }
  return out
}

class BrowserBufferShim {
  static from(input: string | Uint8Array | ArrayLike<number>, encoding = 'utf8'): Uint8Array {
    if (input instanceof Uint8Array) return input
    if (typeof input !== 'string') return new Uint8Array(input)
    const enc = encoding.toLowerCase()
    if (enc === 'base64') return base64ToBytes(input)
    if (enc === 'hex') return hexToBytes(input)
    return new TextEncoder().encode(input)
  }

  static isBuffer(val: unknown): boolean {
    return val instanceof Uint8Array
  }

  static concat(list: Uint8Array[]): Uint8Array {
    const total = list.reduce((sum, item) => sum + item.length, 0)
    const out = new Uint8Array(total)
    let offset = 0
    for (const item of list) {
      out.set(item, offset)
      offset += item.length
    }
    return out
  }

  static bufToString(buf: Uint8Array | string, format = 'utf8'): string {
    if (typeof buf === 'string') return buf
    const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf)
    const fmt = format.toLowerCase()
    if (fmt === 'base64') return bytesToBase64(bytes)
    if (fmt === 'hex') return bytesToHex(bytes)
    return new TextDecoder().decode(bytes)
  }
}

function parseJsDocMeta(
  code: string,
  fallbackName = '自定义扩展音源'
): {
  name: string
  version: string
  description?: string
  author?: string
} {
  const header = code.slice(0, 2000)
  const pick = (tag: string): string | undefined => {
    const m = header.match(new RegExp(`@${tag}\\s+([^\\r\\n*]+)`, 'i'))
    return m?.[1]?.trim()
  }
  return {
    name: pick('name') || fallbackName,
    version: pick('version') || '1.0.0',
    description: pick('description') || pick('desc'),
    author: pick('author')
  }
}

function formatDurationStr(durationMs: number): string {
  const totalSec = Math.max(0, Math.floor(durationMs / 1000))
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return `${min.toString().padStart(2, '0')}:${sec.toString().padStart(2, '0')}`
}

function withTimeout<T>(promise: Promise<T>, ms: number, msg: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(msg)), ms)
    promise
      .then((v) => {
        clearTimeout(timer)
        resolve(v)
      })
      .catch((e) => {
        clearTimeout(timer)
        reject(e)
      })
  })
}

function buildSafeFetch(http: HttpClient) {
  return async (url: string, init?: RequestInit) => {
    const headers: Record<string, string> = {}
    if (init?.headers) {
      const h = new Headers(init.headers)
      h.forEach((v, k) => {
        headers[k] = v
      })
    }
    const res = await http.request<string>({
      url,
      method: (init?.method?.toUpperCase() as 'GET' | 'POST') || 'GET',
      headers,
      body: typeof init?.body === 'string' ? init.body : undefined,
      responseType: 'text',
      timeoutMs: 6500
    })
    return {
      ok: res.ok,
      status: res.status,
      headers: res.headers,
      text: async () => res.data,
      json: async () => JSON.parse(res.data)
    }
  }
}

/**
 * Browser/WebView compatible compiler for both LX Music (`lx.on`) and Qore (`module.exports.resolveUrl`) scripts.
 */
export async function compileMobileFallbackPlugin(
  scriptCode: string,
  http: HttpClient,
  existingId?: string,
  enabled = true,
  filenameHint?: string
): Promise<{ plugin: FallbackSourcePlugin; record: FallbackPluginRecord }> {
  const trimmed = scriptCode.trim()
  if (!trimmed) {
    throw new Error('音源脚本内容不能为空')
  }

  const isLxScript = /\blx\.on\s*\(|\bEVENT_NAMES\b/.test(trimmed)
  const id = existingId || `plugin_${md5Hex(trimmed).slice(0, 10)}`

  if (isLxScript) {
    return compileMobileLxScript(trimmed, http, id, enabled, filenameHint)
  }
  return compileMobileQoreScript(trimmed, http, id, enabled, filenameHint)
}

async function compileMobileQoreScript(
  code: string,
  http: HttpClient,
  id: string,
  enabled: boolean,
  filenameHint?: string
): Promise<{ plugin: FallbackSourcePlugin; record: FallbackPluginRecord }> {
  const moduleObj: { exports: Record<string, unknown> } = { exports: {} }
  const safeFetch = buildSafeFetch(http)

  const runner = new Function(
    'module',
    'exports',
    'fetch',
    'Buffer',
    'md5',
    'URL',
    'URLSearchParams',
    'TextEncoder',
    'TextDecoder',
    'console',
    code
  )

  runner(
    moduleObj,
    moduleObj.exports,
    safeFetch,
    BrowserBufferShim,
    md5Hex,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    { log: () => {}, warn: () => {}, error: () => {} }
  )

  const exp = moduleObj.exports
  if (typeof exp.resolveUrl !== 'function') {
    throw new Error(
      '未识别到有效的音源接口：需包含 lx.on(...)（洛雪音源）或 module.exports.resolveUrl（Qore 音源）'
    )
  }

  const docMeta = parseJsDocMeta(code, filenameHint?.replace(/\.js$/i, '') || 'Qore 音源')
  const name = String(exp.name || docMeta.name)
  const version = String(exp.version || docMeta.version)
  const description = exp.description ? String(exp.description) : docMeta.description
  const author = exp.author ? String(exp.author) : docMeta.author
  const resolveFn = exp.resolveUrl as (
    track: Track,
    quality: AudioQuality
  ) => Promise<string | null>

  const plugin: FallbackSourcePlugin = {
    id,
    name,
    version,
    description,
    author,
    format: 'qpple',
    supportedQualities: ['standard', 'hq', 'sq', 'hr'],
    enabled,
    resolveUrl: async (track, quality) => {
      const res = await withTimeout(
        Promise.resolve(resolveFn(track, quality)),
        7000,
        '扩展音源请求超时'
      )
      return typeof res === 'string' ? res : null
    }
  }

  const record: FallbackPluginRecord = {
    id,
    name,
    version,
    description,
    author,
    format: 'qpple',
    supportedQualities: plugin.supportedQualities,
    enabled,
    scriptCode: code
  }

  return { plugin, record }
}

async function compileMobileLxScript(
  code: string,
  http: HttpClient,
  id: string,
  enabled: boolean,
  filenameHint?: string
): Promise<{ plugin: FallbackSourcePlugin; record: FallbackPluginRecord }> {
  const meta = parseJsDocMeta(code, filenameHint?.replace(/\.js$/i, '') || 'LX 扩展音源')

  type LxRequestPayload = {
    source: string
    action: string
    info: {
      type: string
      musicInfo: Record<string, unknown>
    }
  }

  let requestHandler: ((payload: LxRequestPayload) => Promise<unknown>) | null = null
  let txQualities: string[] = ['128k', '320k', 'flac', 'flac24bit']

  let initResolve: (() => void) | null = null
  let initReject: ((err: Error) => void) | null = null
  const initPromise = new Promise<void>((res, rej) => {
    initResolve = res
    initReject = rej
  })

  const lxRequest = (
    url: string,
    options:
      | Record<string, unknown>
      | ((err: Error | null, resp: unknown, body: unknown) => void),
    callback?: (err: Error | null, resp: unknown, body: unknown) => void
  ) => {
    const opts = typeof options === 'function' ? {} : options || {}
    const cb = typeof options === 'function' ? options : callback
    let aborted = false

    const method = String(opts.method || 'GET').toUpperCase() as 'GET' | 'POST'
    const headers: Record<string, string> = {}
    if (opts.headers && typeof opts.headers === 'object') {
      for (const [k, v] of Object.entries(opts.headers as Record<string, unknown>)) {
        if (v !== undefined && v !== null) headers[k] = String(v)
      }
    }

    let bodyStr: string | undefined
    if (typeof opts.body === 'string') {
      bodyStr = opts.body
    } else if (opts.body && typeof opts.body === 'object') {
      bodyStr = JSON.stringify(opts.body)
      if (!headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json'
      }
    } else if (opts.form && typeof opts.form === 'object') {
      const params = new URLSearchParams()
      for (const [k, v] of Object.entries(opts.form as Record<string, unknown>)) {
        params.append(k, String(v ?? ''))
      }
      bodyStr = params.toString()
      headers['Content-Type'] = 'application/x-www-form-urlencoded'
    }

    http
      .request<string>({
        url,
        method,
        headers,
        body: bodyStr,
        responseType: 'text',
        timeoutMs: Number(opts.timeout) || 6500
      })
      .then((res) => {
        if (aborted || !cb) return
        let parsedBody: unknown = res.data
        try {
          parsedBody = JSON.parse(res.data)
        } catch {
          // Keep raw string
        }
        cb(
          null,
          {
            statusCode: res.status,
            headers: res.headers,
            body: parsedBody
          },
          parsedBody
        )
      })
      .catch((err) => {
        if (aborted || !cb) return
        cb(err instanceof Error ? err : new Error(String(err)), null, null)
      })

    return () => {
      aborted = true
    }
  }

  const lxApi = {
    EVENT_NAMES: {
      request: 'request',
      inited: 'inited',
      updateAlert: 'updateAlert'
    },
    version: '2.0.0',
    env: 'mobile',
    currentScriptInfo: {
      name: meta.name,
      description: meta.description || '',
      version: meta.version,
      author: meta.author || '',
      rawScript: code
    },
    request: lxRequest,
    on: (eventName: string, handler: (payload: LxRequestPayload) => Promise<unknown>) => {
      if (eventName === 'request' && typeof handler === 'function') {
        requestHandler = handler
      }
    },
    send: (eventName: string, data: Record<string, unknown>) => {
      if (eventName === 'inited') {
        if (data?.status === false) {
          initReject?.(new Error('音源脚本初始化返回 status: false'))
          return Promise.resolve()
        }
        const sources = data?.sources as Record<string, { qualitys?: string[] }> | undefined
        if (sources && !sources.tx) {
          initReject?.(new Error('该音源未声明支持 QQ 音乐 (tx) 曲库解析'))
          return Promise.resolve()
        }
        if (sources?.tx?.qualitys?.length) {
          txQualities = sources.tx.qualitys
        }
        initResolve?.()
      }
      return Promise.resolve()
    },
    utils: {
      buffer: {
        from: (input: string, encoding?: string) => BrowserBufferShim.from(input, encoding),
        bufToString: (buf: Uint8Array, format?: string) =>
          BrowserBufferShim.bufToString(buf, format)
      },
      crypto: {
        md5: (str: string) => md5Hex(str),
        randomBytes: (size: number) => {
          const arr = new Uint8Array(size)
          if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
            crypto.getRandomValues(arr)
          } else {
            for (let i = 0; i < size; i++) arr[i] = Math.floor(Math.random() * 256)
          }
          return arr
        },
        aesEncrypt: () => {
          throw new Error('Mobile sandbox does not support native AES cipher')
        }
      },
      zlib: {
        inflate: () => Promise.reject(new Error('Not used')),
        deflate: () => Promise.reject(new Error('Not used'))
      }
    }
  }

  const sandboxScope: Record<string, unknown> = {
    lx: lxApi,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    Buffer: BrowserBufferShim,
    console: { log: () => {}, warn: () => {}, error: () => {} }
  }
  sandboxScope.globalThis = sandboxScope
  sandboxScope.window = sandboxScope
  sandboxScope.self = sandboxScope

  const runner = new Function(
    'lx',
    'Buffer',
    'URL',
    'URLSearchParams',
    'TextEncoder',
    'TextDecoder',
    'globalThis',
    'window',
    'self',
    'console',
    code
  )

  runner(
    lxApi,
    BrowserBufferShim,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    sandboxScope,
    sandboxScope,
    sandboxScope,
    sandboxScope.console
  )

  await withTimeout(initPromise, 5000, '音源脚本初始化超时（5s 内未触发 inited 事件）')

  if (!requestHandler) {
    throw new Error('音源脚本未注册 lx.on(lx.EVENT_NAMES.request) 处理器')
  }

  const supportedQualities = txQualities
    .map((q) => REVERSE_LX_QUALITY[q])
    .filter((q): q is AudioQuality => Boolean(q))

  const plugin: FallbackSourcePlugin = {
    id,
    name: meta.name,
    version: meta.version,
    description: meta.description,
    author: meta.author,
    format: 'lx',
    supportedQualities: supportedQualities.length > 0 ? supportedQualities : ['standard', 'hq'],
    enabled,
    resolveUrl: async (track, quality) => {
      if (!requestHandler) return null
      const order: AudioQuality[] =
        quality === 'hr'
          ? ['hr', 'sq', 'hq', 'standard']
          : quality === 'sq'
            ? ['sq', 'hq', 'standard']
            : quality === 'hq'
              ? ['hq', 'standard']
              : ['standard']

      for (const q of order) {
        const lxType = LX_QUALITY_MAP[q]
        if (!txQualities.includes(lxType)) continue
        try {
          const url = await withTimeout(
            Promise.resolve(
              requestHandler({
                source: 'tx',
                action: 'musicUrl',
                info: {
                  type: lxType,
                  musicInfo: {
                    songmid: track.mid,
                    strMediaMid: track.mediaMid || track.mid,
                    songId: track.id,
                    name: track.name,
                    singer: track.artists.join('、'),
                    albumName: track.album.name,
                    albumId: track.album.mid,
                    interval: formatDurationStr(track.durationMs)
                  }
                }
              })
            ),
            7000,
            '扩展音源解析超时'
          )
          if (typeof url === 'string' && /^https?:\/\//i.test(url)) {
            return url
          }
        } catch {
          // Try next lower quality
        }
      }
      return null
    }
  }

  const record: FallbackPluginRecord = {
    id,
    name: meta.name,
    version: meta.version,
    description: meta.description,
    author: meta.author,
    format: 'lx',
    supportedQualities: plugin.supportedQualities,
    enabled,
    scriptCode: code
  }

  return { plugin, record }
}
