/**
 * Cross-platform adapter interfaces.
 * Keeping src/core completely decoupled from Electron/Node APIs so that
 * Windows, macOS, Linux, and future Android shells can all inject their own implementations.
 */

export interface HttpRequestOptions {
  url: string
  method?: 'GET' | 'POST'
  headers?: Record<string, string>
  body?: string
  responseType?: 'json' | 'text' | 'arraybuffer'
  timeoutMs?: number
}

export interface HttpResponse<T = unknown> {
  status: number
  ok: boolean
  headers: Record<string, string>
  data: T
}

export interface HttpClient {
  request<T = unknown>(options: HttpRequestOptions): Promise<HttpResponse<T>>
}

export interface StorageAdapter {
  get<T = unknown>(key: string): Promise<T | null>
  set<T = unknown>(key: string, value: T): Promise<void>
  delete(key: string): Promise<void>
}
