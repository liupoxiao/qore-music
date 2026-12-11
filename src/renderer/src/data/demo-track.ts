import type { LyricResult, Track } from '@shared/types'

/**
 * Rich vibrant gradient SVG data URL used as album artwork for the AMLL showcase demo
 * so BackgroundRender produces authentic Apple Music fluid mesh colors immediately.
 */
const DEMO_COVER_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800">
    <defs>
      <radialGradient id="g1" cx="25%" cy="25%" r="70%">
        <stop offset="0%" stop-color="#ff3b6b"/>
        <stop offset="55%" stop-color="#7c3aed"/>
        <stop offset="100%" stop-color="#0f172a"/>
      </radialGradient>
      <radialGradient id="g2" cx="80%" cy="75%" r="60%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.9"/>
        <stop offset="60%" stop-color="#ec4899" stop-opacity="0.45"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="800" height="800" fill="url(#g1)"/>
    <rect width="800" height="800" fill="url(#g2)"/>
    <circle cx="400" cy="400" r="190" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="6"/>
    <circle cx="400" cy="400" r="110" fill="rgba(255,255,255,0.12)"/>
    <text x="400" y="425" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="84" font-weight="800" letter-spacing="6">QORE</text>
  </svg>`
)}`

export const DEMO_TRACK: Track = {
  id: 'demo-amll-001',
  mid: 'demo-amll-001',
  name: 'AMLL 逐字动效演示 · Midnight Fluid',
  artists: ['Qore Music Showcase'],
  album: {
    id: 'demo-album',
    mid: 'demo-album',
    name: 'Apple Music-like Lyrics Engine',
    coverUrl: DEMO_COVER_SVG
  },
  durationMs: 36000,
  source: 'demo'
}

export const DEMO_LYRICS: LyricResult = {
  source: 'demo',
  hasSyllable: true,
  hasTranslation: true,
  hasRoman: true,
  lines: [
    {
      startTime: 800,
      endTime: 5600,
      words: [
        { word: '欢迎来到 ', startTime: 800, endTime: 2100 },
        { word: 'Qore ', startTime: 2100, endTime: 3400 },
        { word: 'Music ', startTime: 3400, endTime: 4600 },
        { word: '的', startTime: 4600, endTime: 5000 },
        { word: '世界', startTime: 5000, endTime: 5600 }
      ],
      translatedLyric: 'Welcome to the world of Qore Music',
      romanLyric: 'Huān yíng lái dào Qore Music de shì jiè',
      isBG: false,
      isDuet: false
    },
    {
      startTime: 6000,
      endTime: 11800,
      words: [
        { word: 'QQ ', startTime: 6000, endTime: 7000 },
        { word: '音乐', startTime: 7000, endTime: 8200 },
        { word: '海量', startTime: 8200, endTime: 9200 },
        { word: '曲库', startTime: 9200, endTime: 10200 },
        { word: '与', startTime: 10200, endTime: 10700 },
        { word: '音质', startTime: 10700, endTime: 11800 }
      ],
      translatedLyric: 'Powered by QQ Music library & lossless audio',
      romanLyric: 'QQ yīn yuè hǎi liàng qǔ kù yǔ yīn zhì',
      isBG: false,
      isDuet: false
    },
    {
      startTime: 12200,
      endTime: 18400,
      words: [
        { word: '1:1 ', startTime: 12200, endTime: 13500 },
        { word: '还原 ', startTime: 13500, endTime: 14700 },
        { word: 'Apple ', startTime: 14700, endTime: 15800 },
        { word: 'Music ', startTime: 15800, endTime: 16900 },
        { word: '逐字', startTime: 16900, endTime: 17600 },
        { word: '辉光', startTime: 17600, endTime: 18400 }
      ],
      translatedLyric: '1:1 Apple Music syllable glow & spring physics',
      romanLyric: 'Huán yuán Apple Music zhú zì huī guāng',
      isBG: false,
      isDuet: true
    },
    {
      startTime: 16500,
      endTime: 18600,
      words: [
        { word: '(Fluid ', startTime: 16500, endTime: 17500 },
        { word: 'Motion)', startTime: 17500, endTime: 18600 }
      ],
      translatedLyric: '',
      romanLyric: '',
      isBG: true,
      isDuet: true
    },
    {
      startTime: 19000,
      endTime: 25200,
      words: [
        { word: '弹簧', startTime: 19000, endTime: 20200 },
        { word: '物理', startTime: 20200, endTime: 21400 },
        { word: '滚动 ', startTime: 21400, endTime: 22600 },
        { word: '与', startTime: 22600, endTime: 23200 },
        { word: '景深', startTime: 23200, endTime: 24200 },
        { word: '模糊', startTime: 24200, endTime: 25200 }
      ],
      translatedLyric: 'Spring-physics scrolling with depth-of-field blur',
      romanLyric: 'Tán huáng wù lǐ gǔn dòng yǔ jǐng shēn mó hú',
      isBG: false,
      isDuet: false
    },
    {
      startTime: 25800,
      endTime: 34200,
      words: [
        { word: '点击', startTime: 25800, endTime: 27000 },
        { word: '任意', startTime: 27000, endTime: 28200 },
        { word: '一行', startTime: 28200, endTime: 29400 },
        { word: '歌词，', startTime: 29400, endTime: 30800 },
        { word: '即刻', startTime: 30800, endTime: 32200 },
        { word: '跳转', startTime: 32200, endTime: 33200 },
        { word: '进度', startTime: 33200, endTime: 34200 }
      ],
      translatedLyric: 'Click any lyric line to seek seamlessly',
      romanLyric: 'Diǎn jī rèn yì yī háng gē cí, jí kè tiào zhuǎn jìn dù',
      isBG: false,
      isDuet: false
    }
  ]
}
