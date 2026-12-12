import { describe, expect, it } from 'vitest'
import type { HttpClient, HttpRequestOptions, HttpResponse, StorageAdapter } from '@core/adapters/platform'
import { QQMusicAdapter } from '@core/qqmusic/adapter'
import type { Track } from '@shared/types'

class MemoryStorage implements StorageAdapter {
  private map = new Map<string, unknown>()
  async get<T>(key: string): Promise<T | null> {
    return (this.map.get(key) as T | undefined) ?? null
  }
  async set<T>(key: string, value: T): Promise<void> {
    this.map.set(key, value)
  }
  async delete(key: string): Promise<void> {
    this.map.delete(key)
  }
}

const sampleTrack: Track = {
  id: '102065756',
  mid: '0039MnYb0qxYhV',
  mediaMid: '0039MnYb0qxYhV',
  name: '晴天',
  artists: ['周杰伦'],
  album: { id: '8220', mid: '000MkMNI19ClKG', name: '叶惠美', coverUrl: '' },
  durationMs: 269000,
  source: 'qqmusic'
}

function makeM4aHeader(): ArrayBuffer {
  const bytes = new Uint8Array([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20])
  return bytes.buffer
}

describe('QQMusicAdapter.getPlayUrl', () => {
  it('falls back from failed https sip to original http sip', async () => {
    const http: HttpClient = {
      async request<T = unknown>(options: HttpRequestOptions): Promise<HttpResponse<T>> {
        if (options.url.includes('musicu.fcg')) {
          const body = JSON.parse(options.body ?? '{}')
          if (body.songinfo) {
            return {
              status: 200,
              ok: true,
              headers: {},
              data: {
                songinfo: {
                  data: {
                    track_info: {
                      file: { media_mid: '0039MnYb0qxYhV', size_128mp3: 3000000 }
                    }
                  }
                }
              } as T
            }
          }
          return {
            status: 200,
            ok: true,
            headers: {},
            data: {
              req_0: {
                data: {
                  sip: ['http://dl.stream.qqmusic.qq.com/'],
                  midurlinfo: [{ purl: 'C4000039MnYb0qxYhV.m4a?vkey=abc' }]
                }
              }
            } as T
          }
        }
        if (options.url.startsWith('https://')) {
          throw new Error('TLS handshake failed')
        }
        if (options.url.startsWith('http://dl.stream.qqmusic.qq.com/')) {
          return {
            status: 206,
            ok: true,
            headers: {},
            data: makeM4aHeader() as T
          }
        }
        return { status: 404, ok: false, headers: {}, data: new ArrayBuffer(0) as T }
      }
    }

    const adapter = new QQMusicAdapter(http, new MemoryStorage())
    const res = await adapter.getPlayUrl(sampleTrack, 'standard')
    expect(res.url).toBe('http://dl.stream.qqmusic.qq.com/C4000039MnYb0qxYhV.m4a?vkey=abc')
    expect(res.source).toBe('qqmusic')
  })

  it('follows cross-scheme 302 redirect during stream verification', async () => {
    const http: HttpClient = {
      async request<T = unknown>(options: HttpRequestOptions): Promise<HttpResponse<T>> {
        if (options.url.includes('musicu.fcg')) {
          const body = JSON.parse(options.body ?? '{}')
          if (body.songinfo) {
            return {
              status: 200,
              ok: true,
              headers: {},
              data: {
                songinfo: {
                  data: {
                    track_info: {
                      file: { media_mid: '0039MnYb0qxYhV', size_128mp3: 3000000 }
                    }
                  }
                }
              } as T
            }
          }
          return {
            status: 200,
            ok: true,
            headers: {},
            data: {
              req_0: {
                data: {
                  sip: ['https://isure.stream.qqmusic.qq.com/'],
                  midurlinfo: [{ purl: 'C4000039MnYb0qxYhV.m4a?vkey=redir' }]
                }
              }
            } as T
          }
        }
        if (options.url.startsWith('https://isure.stream.qqmusic.qq.com/')) {
          return {
            status: 302,
            ok: false,
            headers: { location: 'http://edge-cdn.qq.com/C4000039MnYb0qxYhV.m4a?vkey=redir' },
            data: new ArrayBuffer(0) as T
          }
        }
        if (options.url === 'http://edge-cdn.qq.com/C4000039MnYb0qxYhV.m4a?vkey=redir') {
          return {
            status: 206,
            ok: true,
            headers: {},
            data: makeM4aHeader() as T
          }
        }
        return { status: 404, ok: false, headers: {}, data: new ArrayBuffer(0) as T }
      }
    }

    const adapter = new QQMusicAdapter(http, new MemoryStorage())
    const res = await adapter.getPlayUrl(sampleTrack, 'standard')
    expect(res.url).toBe('http://edge-cdn.qq.com/C4000039MnYb0qxYhV.m4a?vkey=redir')
  })

  it('returns unverified fallback URL when Range probes fail but purl exists', async () => {
    const http: HttpClient = {
      async request<T = unknown>(options: HttpRequestOptions): Promise<HttpResponse<T>> {
        if (options.url.includes('musicu.fcg')) {
          const body = JSON.parse(options.body ?? '{}')
          if (body.songinfo) {
            return {
              status: 200,
              ok: true,
              headers: {},
              data: {
                songinfo: {
                  data: {
                    track_info: {
                      file: { media_mid: '0039MnYb0qxYhV', size_128mp3: 3000000 }
                    }
                  }
                }
              } as T
            }
          }
          return {
            status: 200,
            ok: true,
            headers: {},
            data: {
              req_0: {
                data: {
                  sip: ['https://isure.stream.qqmusic.qq.com/'],
                  midurlinfo: [{ purl: 'C4000039MnYb0qxYhV.m4a?vkey=fallback' }]
                }
              }
            } as T
          }
        }
        throw new Error('Range probe blocked')
      }
    }

    const adapter = new QQMusicAdapter(http, new MemoryStorage())
    const res = await adapter.getPlayUrl(sampleTrack, 'standard')
    expect(res.url).toBe('https://isure.stream.qqmusic.qq.com/C4000039MnYb0qxYhV.m4a?vkey=fallback')
    expect(res.quality).toBe('standard')
  })
})
