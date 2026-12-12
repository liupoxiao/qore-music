import type { StorageAdapter } from '@core/adapters/platform'

const KEY_PREFIX = 'qore_m:'
const LYRIC_INDEX_KEY = `${KEY_PREFIX}__lyric_index__`
const MAX_CACHED_LYRICS = 80

/**
 * LocalStorage-backed StorageAdapter with LRU-style eviction for lyric cache keys
 * to prevent Android WebView QuotaExceededError.
 */
export class CapacitorStorageAdapter implements StorageAdapter {
  async get<T = unknown>(key: string): Promise<T | null> {
    try {
      const raw = localStorage.getItem(`${KEY_PREFIX}${key}`)
      if (raw === null) return null
      return JSON.parse(raw) as T
    } catch {
      return null
    }
  }

  async set<T = unknown>(key: string, value: T): Promise<void> {
    const fullKey = `${KEY_PREFIX}${key}`
    const serialized = JSON.stringify(value)

    if (key.startsWith('lyrics:')) {
      this.evictLyricCacheIfNeeded(fullKey)
    }

    try {
      localStorage.setItem(fullKey, serialized)
    } catch {
      // Retry once after purging half of lyric cache when storage quota is tight
      this.purgeOldestLyrics(Math.ceil(MAX_CACHED_LYRICS / 2))
      try {
        localStorage.setItem(fullKey, serialized)
      } catch {
        // Ignore unrecoverable storage quota error
      }
    }
  }

  async delete(key: string): Promise<void> {
    try {
      localStorage.removeItem(`${KEY_PREFIX}${key}`)
      if (key.startsWith('lyrics:')) {
        const list = this.readLyricIndex().filter((k) => k !== `${KEY_PREFIX}${key}`)
        this.writeLyricIndex(list)
      }
    } catch {
      // Ignore
    }
  }

  private readLyricIndex(): string[] {
    try {
      const raw = localStorage.getItem(LYRIC_INDEX_KEY)
      const parsed = raw ? (JSON.parse(raw) as unknown) : []
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []
    } catch {
      return []
    }
  }

  private writeLyricIndex(keys: string[]): void {
    try {
      localStorage.setItem(LYRIC_INDEX_KEY, JSON.stringify(keys))
    } catch {
      // Ignore
    }
  }

  private evictLyricCacheIfNeeded(fullKey: string): void {
    const index = this.readLyricIndex().filter((k) => k !== fullKey)
    index.push(fullKey)
    while (index.length > MAX_CACHED_LYRICS) {
      const oldest = index.shift()
      if (oldest) {
        try {
          localStorage.removeItem(oldest)
        } catch {
          // Ignore
        }
      }
    }
    this.writeLyricIndex(index)
  }

  private purgeOldestLyrics(count: number): void {
    const index = this.readLyricIndex()
    for (let i = 0; i < count && index.length > 0; i++) {
      const oldest = index.shift()
      if (oldest) {
        try {
          localStorage.removeItem(oldest)
        } catch {
          // Ignore
        }
      }
    }
    this.writeLyricIndex(index)
  }
}
