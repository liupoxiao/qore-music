import { describe, expect, it } from 'vitest'
import { compileFallbackPlugin } from '../src/main/platform/plugin-sandbox'
import type { HttpClient } from '@core/adapters/platform'
import type { Track } from '@shared/types'

const MOCK_TRACK: Track = {
  id: '102065756',
  mid: '0039MnYb0qxYhV',
  mediaMid: '0039MnYb0qxYhV',
  name: '晴天',
  artists: ['周杰伦'],
  album: {
    id: '1',
    mid: '000MkMni19ClKG',
    name: '叶惠美',
    coverUrl: ''
  },
  durationMs: 269000
}

const mockHttp: HttpClient = {
  async request<T>(opts: { url: string }) {
    return {
      status: 200,
      ok: true,
      headers: {},
      data: JSON.stringify({
        playUrl: `https://cdn.example.com/stream?u=${encodeURIComponent(opts.url)}`
      }) as T
    }
  }
}

describe('Fallback Audio Source Plugin Sandbox', () => {
  it('compiles and resolves a Qpple native JS source script in isolated vm', async () => {
    const script = `
      /**
       * @name 测试原生音源
       * @version 1.2.0
       * @author QppleDev
       */
      module.exports = {
        async resolveUrl(track, quality) {
          const r = await fetch('https://api.example.com/qq/' + track.mid + '?q=' + quality);
          const data = await r.json();
          return data.playUrl;
        }
      };
    `
    const { plugin, record } = await compileFallbackPlugin(script, mockHttp)
    expect(record.format).toBe('qpple')
    expect(record.name).toBe('测试原生音源')
    expect(record.version).toBe('1.2.0')

    const url = await plugin.resolveUrl(MOCK_TRACK, 'hq')
    expect(url).toContain('https://cdn.example.com/stream')
    expect(url).toContain('0039MnYb0qxYhV')
  })

  it('compiles and resolves an LX Music (lx.*) custom source script with quality step-down', async () => {
    const lxScript = `
      /*!
       * @name 洛雪兼容测试源
       * @description 支持 tx 128k/320k 解析
       * @version 2.1.3
       * @author Community
       */
      const { EVENT_NAMES, on, send, request, utils } = globalThis.lx;

      on(EVENT_NAMES.request, ({ source, action, info }) => {
        if (source !== 'tx' || action !== 'musicUrl') return Promise.reject(new Error('unsupported'));
        const sign = utils.crypto.md5(info.musicInfo.songmid + ':' + info.type);
        return new Promise((resolve, reject) => {
          request('https://lx.example.com/resolve?mid=' + info.musicInfo.songmid + '&t=' + info.type + '&s=' + sign, { method: 'GET' }, (err, resp, body) => {
            if (err) return reject(err);
            resolve(body.playUrl);
          });
        });
      });

      send(EVENT_NAMES.inited, {
        status: true,
        openDevTools: false,
        sources: {
          tx: {
            name: 'QQ音乐',
            type: 'music',
            actions: ['musicUrl'],
            qualitys: ['128k', '320k']
          }
        }
      });
    `

    const { plugin, record } = await compileFallbackPlugin(lxScript, mockHttp)
    expect(record.format).toBe('lx')
    expect(record.name).toBe('洛雪兼容测试源')
    expect(record.version).toBe('2.1.3')
    expect(record.supportedQualities).toEqual(['standard', 'hq'])

    // Request 'hr' — should automatically step down to '320k' ('hq') supported by this LX script
    const url = await plugin.resolveUrl(MOCK_TRACK, 'hr')
    expect(url).toContain('t%3D320k')
    expect(url).toContain('0039MnYb0qxYhV')
  })
})
