import React, { useEffect, useState } from 'react'
import {
  Lock,
  Unlock,
  X,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Minus,
  Plus
} from 'lucide-react'
import type { DesktopLyricSyncPayload, LyricWord } from '@shared/types'

function renderWordFill(word: LyricWord, currentTimeMs: number, idx: number) {
  const dur = Math.max(1, word.endTime - word.startTime)
  const rawPct = ((currentTimeMs - word.startTime) / dur) * 100
  const pct = Math.max(0, Math.min(100, rawPct))

  return (
    <span
      key={`${idx}-${word.startTime}`}
      className="inline-block whitespace-pre transition-transform duration-150"
      style={{
        transform: pct > 0 && pct < 100 ? 'translateY(-1.5px)' : 'translateY(0)',
        backgroundImage:
          pct >= 100
            ? 'linear-gradient(90deg, #ffffff 0%, #ffd6e0 100%)'
            : pct <= 0
              ? 'linear-gradient(90deg, rgba(255,255,255,0.45) 0%, rgba(255,255,255,0.45) 100%)'
              : `linear-gradient(90deg, #ffffff 0%, #ff7a95 ${pct}%, rgba(255,255,255,0.45) ${Math.min(100, pct + 4)}%)`,
        WebkitBackgroundClip: 'text',
        backgroundClip: 'text',
        color: 'transparent',
        filter: 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.85))'
      }}
    >
      {word.word}
    </span>
  )
}

export const DesktopLyricsOverlay: React.FC = () => {
  const [payload, setPayload] = useState<DesktopLyricSyncPayload | null>(null)
  const [locked, setLocked] = useState(false)
  const [fontSize, setFontSize] = useState(() => {
    const saved = Number(localStorage.getItem('qpple:desktop_lyric_fontsize'))
    return Number.isFinite(saved) && saved >= 20 && saved <= 46 ? saved : 30
  })

  const updateFontSize = (delta: number) => {
    setFontSize((s) => {
      const next = Math.max(20, Math.min(46, s + delta))
      localStorage.setItem('qpple:desktop_lyric_fontsize', String(next))
      return next
    })
  }
  const [hovered, setHovered] = useState(false)

  useEffect(() => {
    document.documentElement.classList.add('desktop-lyrics-transparent')
    document.body.classList.add('desktop-lyrics-transparent')

    void window.qppleAPI?.desktopLyrics.getState().then((s) => setLocked(s.locked))
    const offState = window.qppleAPI?.desktopLyrics.onStateChange((s) =>
      setLocked(s.locked)
    )
    const offPayload = window.qppleAPI?.desktopLyricsOverlay.onPayload((p) =>
      setPayload(p)
    )

    return () => {
      offState?.()
      offPayload?.()
    }
  }, [])

  const currentLine = payload?.currentLine
  const subText =
    (payload?.showTranslation && currentLine?.translatedLyric) ||
    payload?.nextLine?.words.map((w) => w.word).join('') ||
    ''

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`w-screen h-screen flex flex-col items-center justify-center px-5 py-2 select-none transition-colors duration-200 rounded-2xl ${
        !locked && hovered
          ? 'bg-black/50 backdrop-blur-md border border-white/15'
          : 'bg-transparent'
      } ${locked ? '' : 'app-drag'}`}
    >
      {/* Unlock Pill when Locked */}
      {locked ? (
        <div
          onMouseEnter={() =>
            window.qppleAPI?.desktopLyricsOverlay.setTempIgnoreMouse(false)
          }
          onMouseLeave={() =>
            window.qppleAPI?.desktopLyricsOverlay.setTempIgnoreMouse(true)
          }
          className="app-no-drag fixed top-2 right-3 z-30 opacity-25 hover:opacity-100 transition-opacity"
        >
          <button
            onClick={() => void window.qppleAPI?.desktopLyrics.setLocked(false)}
            className="px-2.5 py-1 rounded-full bg-black/75 border border-white/20 text-[11px] text-white flex items-center gap-1 shadow-lg cursor-pointer"
            title="解锁桌面歌词"
          >
            <Lock className="w-3 h-3 text-[#ff546b]" />
            <span>解锁</span>
          </button>
        </div>
      ) : (
        /* Hover Control Bar when Unlocked */
        <div
          className={`app-no-drag flex items-center gap-2 mb-1.5 px-3 py-1 rounded-full bg-black/70 border border-white/15 transition-opacity duration-150 ${
            hovered ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          <button
            onClick={() => window.qppleAPI?.desktopLyricsOverlay.sendCommand('prev')}
            className="p-1 text-white/75 hover:text-white"
            title="上一首"
          >
            <SkipBack className="w-3.5 h-3.5 fill-current" />
          </button>
          <button
            onClick={() =>
              window.qppleAPI?.desktopLyricsOverlay.sendCommand('toggle-play')
            }
            className="p-1 text-white hover:text-[#ff546b]"
            title={payload?.isPlaying ? '暂停' : '播放'}
          >
            {payload?.isPlaying ? (
              <Pause className="w-3.5 h-3.5 fill-current" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
          </button>
          <button
            onClick={() => window.qppleAPI?.desktopLyricsOverlay.sendCommand('next')}
            className="p-1 text-white/75 hover:text-white"
            title="下一首"
          >
            <SkipForward className="w-3.5 h-3.5 fill-current" />
          </button>

          <div className="w-px h-3.5 bg-white/15 mx-0.5" />

          <button
            onClick={() => updateFontSize(-2)}
            className="p-1 text-white/75 hover:text-white"
            title="减小字号"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => updateFontSize(2)}
            className="p-1 text-white/75 hover:text-white"
            title="增大字号"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>

          <div className="w-px h-3.5 bg-white/15 mx-0.5" />

          <button
            onClick={() => void window.qppleAPI?.desktopLyrics.setLocked(true)}
            className="px-2 py-0.5 rounded-full text-[11px] text-white/85 hover:bg-white/15 flex items-center gap-1"
            title="锁定并开启鼠标穿透"
          >
            <Unlock className="w-3 h-3" />
            <span>锁定穿透</span>
          </button>

          <button
            onClick={() => void window.qppleAPI?.desktopLyrics.toggle(false)}
            className="p-1 text-white/65 hover:text-[#ff546b]"
            title="关闭桌面歌词 (Ctrl+Alt+L)"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Syllable Lyric Line */}
      <div
        className="font-bold tracking-tight text-center truncate max-w-full leading-tight"
        style={{ fontSize: `${fontSize}px` }}
      >
        {currentLine && currentLine.words.length > 0 ? (
          currentLine.words.map((w, idx) =>
            renderWordFill(w, payload?.currentTimeMs ?? 0, idx)
          )
        ) : (
          <span
            className="text-white/90"
            style={{ filter: 'drop-shadow(0 2px 6px rgba(0, 0, 0, 0.85))' }}
          >
            {payload?.trackName
              ? `${payload.trackName} — ${payload.artists}`
              : 'Qore Music · 桌面逐字歌词'}
          </span>
        )}
      </div>

      {/* Translation / Next Line */}
      {subText && (
        <div
          className="mt-1 font-medium text-white/75 truncate max-w-full text-center"
          style={{
            fontSize: `${Math.max(14, Math.round(fontSize * 0.56))}px`,
            textShadow: '0 1px 5px rgba(0,0,0,0.9)'
          }}
        >
          {subText}
        </div>
      )}
    </div>
  )
}
