import { describe, expect, it } from 'vitest'
import { encryptQrcHex } from '@applemusic-like-lyrics/lyric'
import { parseLrcToAmll } from '@core/lyrics/lrc-parser'
import { parseQrcToAmll } from '@core/lyrics/qrc-parser'
import { decodeQrcPayload } from '@core/lyrics/qrc-decrypt'
import { parseTtmlTime, parseTtmlToAmll } from '@core/lyrics/ttml-parser'

describe('LRC Parser', () => {
  it('parses timestamps and attaches translation & romanization', () => {
    const lrc = '[00:01.50]Hello world\n[00:05.00]Second line'
    const trans = '[00:01.55]你好世界\n[00:05.02]第二行'
    const roma = '[00:01.50]he lo world'

    const lines = parseLrcToAmll(lrc, trans, roma)
    expect(lines).toHaveLength(2)
    expect(lines[0].startTime).toBe(1500)
    expect(lines[0].words[0].word).toBe('Hello world')
    expect(lines[0].translatedLyric).toBe('你好世界')
    expect(lines[0].romanLyric).toBe('he lo world')
    expect(lines[1].startTime).toBe(5000)
    expect(lines[1].translatedLyric).toBe('第二行')
  })
})

describe('QRC Syllable Parser', () => {
  it('extracts XML QRC content and parses per-word timings', () => {
    const rawQrc = `<?xml version="1.0" encoding="utf-8"?>
<QrcInfos>
  <Lyric_1 LyricType="1" LyricContent="[1000,2500]晴(1000,500)天(1500,800)的(2300,400)风(2700,800)"/>
</QrcInfos>`
    const trans = '[00:01.00]Wind of a sunny day'

    const lines = parseQrcToAmll(rawQrc, trans)
    expect(lines).toHaveLength(1)
    expect(lines[0].startTime).toBe(1000)
    expect(lines[0].endTime).toBe(3500)
    expect(lines[0].words).toHaveLength(4)
    expect(lines[0].words[0]).toEqual({ word: '晴', startTime: 1000, endTime: 1500 })
    expect(lines[0].words[3]).toEqual({ word: '风', startTime: 2700, endTime: 3500 })
    expect(lines[0].translatedLyric).toBe('Wind of a sunny day')
  })

  it('decrypts Tencent 3DES-ECB + zlib encrypted hex QRC and merges QRC-XML romanization', () => {
    const plainXml = `<?xml version="1.0" encoding="utf-8"?>
<QrcInfos><LyricInfo LyricCount="1"><Lyric_1 LyricType="1" LyricContent="[2000,1800]夢(2000,900)ならば(2900,900)"/></LyricInfo></QrcInfos>`
    const romaXml = `<?xml version="1.0" encoding="utf-8"?>
<QrcInfos><LyricInfo LyricCount="1"><Lyric_1 LyricType="1" LyricContent="[2000,1800]yume(2000,900)naraba(2900,900)"/></LyricInfo></QrcInfos>`
    const transLrc = '[00:02.00]如果是梦的话'

    const encryptedHex = encryptQrcHex(plainXml)
    const encryptedRomaHex = encryptQrcHex(romaXml)

    const decodedQrc = decodeQrcPayload(encryptedHex)
    const decodedRoma = decodeQrcPayload(encryptedRomaHex)
    expect(decodedQrc).toContain('夢(2000,900)')
    expect(decodedRoma).toContain('yume(2000,900)')

    const lines = parseQrcToAmll(decodedQrc!, transLrc, decodedRoma!)
    expect(lines).toHaveLength(1)
    expect(lines[0].words).toHaveLength(2)
    expect(lines[0].translatedLyric).toBe('如果是梦的话')
    expect(lines[0].romanLyric).toBe('yume naraba')
  })
})

describe('AMLL TTML Parser', () => {
  it('parses TTML timestamp formats accurately', () => {
    expect(parseTtmlTime('01:02.345')).toBe(62345)
    expect(parseTtmlTime('00:00:12.500')).toBe(12500)
    expect(parseTtmlTime('8.25s')).toBe(8250)
    expect(parseTtmlTime('1500ms')).toBe(1500)
  })

  it('parses syllable spans, duet agent, background vocals, and translations', () => {
    const ttml = `
<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata">
  <body>
    <div>
      <p begin="00:02.000" end="00:06.000" ttm:agent="v2">
        <span begin="00:02.000" end="00:03.200">Night</span> <span begin="00:03.200" end="00:05.000">sky</span>
        <span ttm:role="x-bg" begin="00:04.500" end="00:05.800"><span begin="00:04.500" end="00:05.800">(shining)</span></span>
        <span ttm:role="x-translation">夜空</span>
        <span ttm:role="x-roman">ye kong</span>
      </p>
    </div>
  </body>
</tt>`

    const lines = parseTtmlToAmll(ttml)
    expect(lines).toHaveLength(2)

    const main = lines.find((l) => !l.isBG)!
    expect(main.isDuet).toBe(true)
    expect(main.words).toHaveLength(2)
    expect(main.words[0]).toEqual({ word: 'Night ', startTime: 2000, endTime: 3200 })
    expect(main.words[1]).toEqual({ word: 'sky', startTime: 3200, endTime: 5000 })
    expect(main.translatedLyric).toBe('夜空')
    expect(main.romanLyric).toBe('ye kong')

    const bg = lines.find((l) => l.isBG)!
    expect(bg.isBG).toBe(true)
    expect(bg.words[0].word).toBe('(shining)')
  })
})
