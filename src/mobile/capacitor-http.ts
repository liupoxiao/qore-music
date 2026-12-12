import { Capacitor, CapacitorHttp } from '@capacitor/core'
import type { HttpClient, HttpRequestOptions, HttpResponse } from '@core/adapters/platform'

function normalizeHeaders(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {}
  if (!raw || typeof raw !== 'object') return out
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v !== undefined && v !== null) {
      out[k.toLowerCase()] = String(v)
    }
  }
  return out
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const cleaned = b64.replace(/\s+/g, '')
  const binary = atob(cleaned)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

/**
 * Cross-platform HttpClient for Android Capacitor WebView and web preview.
 * Uses native CapacitorHttp in native runtime to bypass CORS and inject custom Referer/Cookie headers.
 */
export class CapacitorHttpClient implements HttpClient {
  async request<T = unknown>(options: HttpRequestOptions): Promise<HttpResponse<T>> {
    const method = options.method ?? 'GET'
    const responseType = options.responseType ?? 'json'
    const timeoutMs = options.timeoutMs ?? 12000

    if (Capacitor.isNativePlatform()) {
      return this.requestNative<T>(options, method, responseType, timeoutMs)
    }
    return this.requestBrowser<T>(options, method, responseType, timeoutMs)
  }

  private async requestNative<T>(
    options: HttpRequestOptions,
    method: 'GET' | 'POST',
    responseType: 'json' | 'text' | 'arraybuffer',
    timeoutMs: number
  ): Promise<HttpResponse<T>> {
    const headers: Record<string, string> = { ...(options.headers ?? {}) }
    if (method === 'POST' && options.body && !headers['Content-Type'] && !headers['content-type']) {
      headers['Content-Type'] = 'application/json'
    }

    const res = await CapacitorHttp.request({
      url: options.url,
      method,
      headers,
      data: options.body,
      connectTimeout: timeoutMs,
      readTimeout: timeoutMs,
      responseType: responseType === 'arraybuffer' ? 'arraybuffer' : responseType
    })

    let data: unknown = res.data
    if (responseType === 'json' && typeof data === 'string') {
      try {
        data = JSON.parse(data)
      } catch {
        // Keep raw string if server did not return valid JSON
      }
    } else if (responseType === 'text' && typeof data !== 'string') {
      data = data === undefined || data === null ? '' : JSON.stringify(data)
    } else if (responseType === 'arraybuffer') {
      if (typeof data === 'string') {
        data = base64ToArrayBuffer(data)
      } else if (!(data instanceof ArrayBuffer)) {
        data = new ArrayBuffer(0)
      }
    }

    return {
      status: res.status,
      ok: res.status >= 200 && res.status < 300,
      headers: normalizeHeaders(res.headers),
      data: data as T
    }
  }

  private async requestBrowser<T>(
    options: HttpRequestOptions,
    method: 'GET' | 'POST',
    responseType: 'json' | 'text' | 'arraybuffer',
    timeoutMs: number
  ): Promise<HttpResponse<T>> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)

    try {
      const headers: Record<string, string> = { ...(options.headers ?? {}) }
      if (method === 'POST' && options.body && !headers['Content-Type'] && !headers['content-type']) {
        headers['Content-Type'] = 'application/json'
      }

      const resp = await fetch(options.url, {
        method,
        headers,
        body: method === 'POST' ? options.body : undefined,
        signal: controller.signal
      })

      const outHeaders: Record<string, string> = {}
      resp.headers.forEach((v, k) => {
        outHeaders[k.toLowerCase()] = v
      })

      let data: unknown
      if (responseType === 'arraybuffer') {
        data = await resp.arrayBuffer()
      } else if (responseType === 'text') {
        data = await resp.text()
      } else {
        const text = await resp.text()
        try {
          data = JSON.parse(text)
        } catch {
          data = text
        }
      }

      return {
        status: resp.status,
        ok: resp.ok,
        headers: outHeaders,
        data: data as T
      }
    } finally {
      clearTimeout(timer)
    }
  }
}
