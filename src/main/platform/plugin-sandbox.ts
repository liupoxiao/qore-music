import vm from 'vm'
import crypto from 'crypto'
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

function parseJsDocMeta(code: string, fallbackName = '自定义扩展音源'): {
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

/**
 * Compiles a user-supplied JS audio source script inside an isolated Node `vm` context.
 * Supports both:
 *  1) LX Music (`globalThis.lx`) custom source scripts (source = 'tx')
 *  2) Qpple native scripts (`module.exports = { name, version, resolveUrl(track, quality) }`)
 */
export async function compileFallbackPlugin(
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
  const id =
    existingId ||
    `plugin_${crypto.createHash('md5').update(trimmed).digest('hex').slice(0, 10)}`

  if (isLxScript) {
    return compileLxScript(trimmed, http, id, enabled, filenameHint)
  }
  return compileQppleScript(trimmed, http, id, enabled, filenameHint)
}

async function compileQppleScript(
  code: string,
  http: HttpClient,
  id: string,
  enabled: boolean,
  filenameHint?: string
): Promise<{ plugin: FallbackSourcePlugin; record: FallbackPluginRecord }> {
  const moduleObj: { exports: Record<string, unknown> } = { exports: {} }

  const safeFetch = async (url: string, init?: RequestInit) => {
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

  const sandbox = vm.createContext({
    module: moduleObj,
    exports: moduleObj.exports,
    fetch: safeFetch,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    Buffer,
    setTimeout,
    clearTimeout,
    console: { log: () => {}, warn: () => {}, error: () => {} },
    md5: (s: string) => crypto.createHash('md5').update(s).digest('hex')
  })

  const script = new vm.Script(code, { filename: filenameHint || 'qpple-plugin.js' })
  script.runInContext(sandbox, { timeout: 2500 })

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

async function compileLxScript(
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
    options: Record<string, unknown> | ((err: Error | null, resp: unknown, body: unknown) => void),
    callback?: (err: Error | null, resp: unknown, body: unknown) => void
  ) => {
    const opts = typeof options === 'function' ? {} : options || {}
    const cb = typeof options === 'function' ? options : callback
    let aborted = false

    const method = (String(opts.method || 'GET').toUpperCase() as 'GET' | 'POST')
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
          // Keep raw string if not JSON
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
    env: 'desktop',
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
        from: (input: string, encoding?: BufferEncoding) => Buffer.from(input, encoding),
        bufToString: (buf: Buffer, format?: BufferEncoding) =>
          Buffer.from(buf).toString(format || 'utf-8')
      },
      crypto: {
        md5: (str: string) => crypto.createHash('md5').update(str).digest('hex'),
        randomBytes: (size: number) => crypto.randomBytes(size),
        aesEncrypt: (
          buffer: Buffer | string,
          mode: string,
          key: Buffer | string,
          iv?: Buffer | string
        ) => {
          const cipher = crypto.createCipheriv(
            mode,
            Buffer.isBuffer(key) ? key : Buffer.from(key),
            iv ? (Buffer.isBuffer(iv) ? iv : Buffer.from(iv)) : null
          )
          return Buffer.concat([
            cipher.update(Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer)),
            cipher.final()
          ])
        }
      },
      zlib: {
        inflate: (_buf: Buffer) => Promise.reject(new Error('Not used')),
        deflate: (_buf: Buffer) => Promise.reject(new Error('Not used'))
      }
    }
  }

  const contextObj: Record<string, unknown> = {
    lx: lxApi,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    Buffer,
    atob: (b64: string) => Buffer.from(b64, 'base64').toString('binary'),
    btoa: (bin: string) => Buffer.from(bin, 'binary').toString('base64'),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    console: { log: () => {}, warn: () => {}, error: () => {} }
  }
  contextObj.globalThis = contextObj
  contextObj.window = contextObj
  contextObj.self = contextObj

  const sandbox = vm.createContext(contextObj)
  const script = new vm.Script(code, { filename: filenameHint || 'lx-source.js' })
  script.runInContext(sandbox, { timeout: 3000 })

  // Wait up to 5s for asynchronous `lx.send(lx.EVENT_NAMES.inited, ...)`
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
          // Try next lower quality supported by this LX source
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
