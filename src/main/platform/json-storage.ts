import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'fs'
import { dirname } from 'path'
import type { StorageAdapter } from '@core/adapters/platform'

export class JsonFileStorage implements StorageAdapter {
  private data: Record<string, unknown> = {}

  constructor(private readonly filePath: string) {
    this.load()
  }

  private load(): void {
    try {
      if (existsSync(this.filePath)) {
        const raw = readFileSync(this.filePath, 'utf-8')
        this.data = JSON.parse(raw)
      }
    } catch {
      this.data = {}
    }
  }

  private persist(): void {
    const dir = dirname(this.filePath)
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true })
    }
    writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8')
  }

  async get<T = unknown>(key: string): Promise<T | null> {
    if (!(key in this.data)) return null
    return this.data[key] as T
  }

  async set<T = unknown>(key: string, value: T): Promise<void> {
    this.data[key] = value
    this.persist()
  }

  async delete(key: string): Promise<void> {
    delete this.data[key]
    this.persist()
  }
}
