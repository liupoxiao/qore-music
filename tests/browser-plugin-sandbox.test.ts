import { describe, expect, it } from 'vitest'
import type { HttpClient, HttpRequestOptions, HttpResponse } from '@core/adapters/platform'
import type { Track } from '@shared/types'
import { compileMobileFallbackPlugin, md5Hex } from '@mobile/browser-plugin-sandbox'

const mockHttp: HttpClient = {
  async request<T = unknown>(options: HttpRequestOptions): Promise<HttpResponse<T>> {
    return {
      status: 200,
      ok: true,
      headers: {},
      data: JSON.stringify({ url: `https://cdn.example.com/audio.mp3?u=${encodeURIComponent(options.url)}` }) as T
    }
  }
}

const sampleTrack: Track = {
  id: '102065756',
  mid: '0039MnYb0qxYhV',
  name: '晴天',
  artists: ['周杰伦'],
  album: { id: '8220', mid: '000MkMNI19ClKG', name: '叶惠美', coverUrl: '' },
  durationMs: 269000
}

describe('browser-plugin-sandbox', () => {
  it('computes standard RFC 1321 MD5 digest', () => {
    expect(md5Hex('abc')).toBe('900150983cd24fb0d6963f7d28e17f72')
    expect(md5Hex('')).toBe('d41d8cd98f00b204e9800998ecf8427e')
  })

  it('compiles and resolves Qore native fallback script without Node vm', async () => {
    const code = `
      module.exports = {
        name: 'MobileQoreSource',
        version: '1.2.0',
        async resolveUrl(track, quality) {
          const hash = md5(track.mid + ':' + quality);
          return 'https://stream.example.com/' + hash + '.mp3';
        }
      };
    `
    const { plugin, record } = await compileMobileFallbackPlugin(code, mockHttp)
    expect(plugin.name).toBe('MobileQoreSource')
    expect(record.format).toBe('qpple')
    const url = await plugin.resolveUrl(sampleTrack, 'hq')
    expect(url).toBe(`https://stream.example.com/${md5Hex('0039MnYb0qxYhV:hq')}.mp3`)
  })

  it('compiles and resolves LX Music custom source script without Node vm', async () => {
    const lxCode = `
      /**
       * @name MobileLXSource
       * @version 2.1.0
       * @author Test
       */
      lx.on(lx.EVENT_NAMES.request, async ({ source, action, info }) => {
        if (source === 'tx' && action === 'musicUrl') {
          return 'https://lx.example.com/' + info.musicInfo.songmid + '/' + info.type + '.flac';
        }
        return null;
      });
      lx.send(lx.EVENT_NAMES.inited, {
        status: true,
        sources: {
          tx: { type: 'music', actions: ['musicUrl'], qualitys: ['128k', '320k', 'flac'] }
        }
      });
    `
    const { plugin, record } = await compileMobileFallbackPlugin(lxCode, mockHttp)
    expect(plugin.name).toBe('MobileLXSource')
    expect(record.format).toBe('lx')
    const url = await plugin.resolveUrl(sampleTrack, 'sq')
    expect(url).toBe('https://lx.example.com/0039MnYb0qxYhV/flac.flac')
  })
})
