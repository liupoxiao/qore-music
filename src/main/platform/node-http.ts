import type { HttpClient, HttpRequestOptions, HttpResponse } from '@core/adapters/platform'

export class NodeHttpClient implements HttpClient {
  async request<T = unknown>(options: HttpRequestOptions): Promise<HttpResponse<T>> {
    const controller = new AbortController()
    const timeout = options.timeoutMs ?? 10_000
    const timer = setTimeout(() => controller.abort(), timeout)

    try {
      const res = await fetch(options.url, {
        method: options.method ?? 'GET',
        headers: options.headers,
        body: options.body,
        signal: controller.signal
      })

      const headers: Record<string, string> = {}
      res.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value
      })

      let data: unknown
      if (options.responseType === 'arraybuffer') {
        data = await res.arrayBuffer()
      } else if (options.responseType === 'text') {
        data = await res.text()
      } else {
        const text = await res.text()
        try {
          data = JSON.parse(text)
        } catch {
          data = text
        }
      }

      return {
        status: res.status,
        ok: res.ok,
        headers,
        data: data as T
      }
    } finally {
      clearTimeout(timer)
    }
  }
}
