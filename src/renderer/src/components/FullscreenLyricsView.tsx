import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  BackgroundRender,
  LyricPlayer,
  MeshGradientRenderer,
  type LyricPlayerRef
} from '@applemusic-like-lyrics/react'
import type { LyricLine as AmllLyricLine } from '@applemusic-like-lyrics/core'
import type { PerformanceMode } from '@shared/types'
import {
  ChevronDown,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Sparkles,
  Languages,
  Repeat,
  Repeat1,
  Shuffle,
  ListMusic,
  Check
} from 'lucide-react'
import { usePlayerStore } from '@renderer/store/player-store'
import { audioEngine } from '@renderer/engine/audio-engine'
import { QualitySelector } from '@renderer/components/QualitySelector'

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return `${min}:${sec.toString().padStart(2, '0')}`
}

const SOURCE_LABELS: Record<string, string> = {
  'amll-ttml': 'AMLL TTML 精校逐字',
  'qq-qrc': 'QQ 音乐 QRC 逐字',
  'qq-lrc': 'QQ 音乐 LRC 逐行',
  demo: 'AMLL 1:1 动效演示',
  none: '暂无歌词'
}

const FPS_MENU_ITEMS: Array<{
  value: PerformanceMode
  short: string
  title: string
  desc: string
}> = [
  {
    value: 'unlimited',
    short: '无限制',
    title: '无限制 (原生高刷)',
    desc: '跟随显示器 120Hz/144Hz/240Hz 满帧渲染'
  },
  {
    value: 'high',
    short: '60fps',
    title: '流畅 60fps',
    desc: '标准桌面高画质流光帧率'
  },
  {
    value: 'balanced',
    short: '30fps',
    title: '节能 30fps',
    desc: '降低核显负载，适合轻薄本续航'
  },
  {
    value: 'static',
    short: '静态',
    title: '静态毛玻璃',
    desc: '仅保留封面色彩背景，零动态开销'
  }
]

const FullscreenScrubber: React.FC = () => {
  const currentTimeMs = usePlayerStore((s) => s.currentTimeMs)
  const durationMs = usePlayerStore((s) => s.durationMs)
  const seek = usePlayerStore((s) => s.seek)

  const progress = durationMs > 0 ? Math.min(100, (currentTimeMs / durationMs) * 100) : 0

  return (
    <div className="w-full mt-5">
      <div
        className="w-full h-1.5 rounded-full bg-white/20 cursor-pointer overflow-hidden group"
        onClick={(e) => {
          if (!durationMs) return
          const rect = e.currentTarget.getBoundingClientRect()
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
          seek(Math.round(ratio * durationMs))
        }}
      >
        <div
          className="h-full bg-white/90 group-hover:bg-white rounded-full"
          style={{ width: `${progress}%` }}
        />
      </div>
      <div className="flex justify-between mt-1.5 text-[11px] font-mono text-white/55">
        <span>{formatTime(currentTimeMs)}</span>
        <span>-{formatTime(Math.max(0, durationMs - currentTimeMs))}</span>
      </div>
    </div>
  )
}

export const FullscreenLyricsView: React.FC = () => {
  const currentTrack = usePlayerStore((s) => s.currentTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const volume = usePlayerStore((s) => s.volume)
  const playMode = usePlayerStore((s) => s.playMode)
  const isQueueOpen = usePlayerStore((s) => s.isQueueOpen)
  const lyrics = usePlayerStore((s) => s.lyrics)
  const isLoadingLyrics = usePlayerStore((s) => s.isLoadingLyrics)
  const isFullscreenLyrics = usePlayerStore((s) => s.isFullscreenLyrics)
  const showTranslation = usePlayerStore((s) => s.showTranslation)
  const showRoman = usePlayerStore((s) => s.showRoman)
  const performanceMode = usePlayerStore((s) => s.performanceMode)

  const togglePlay = usePlayerStore((s) => s.togglePlay)
  const seek = usePlayerStore((s) => s.seek)
  const setVolume = usePlayerStore((s) => s.setVolume)
  const playNext = usePlayerStore((s) => s.playNext)
  const playPrev = usePlayerStore((s) => s.playPrev)
  const cyclePlayMode = usePlayerStore((s) => s.cyclePlayMode)
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen)
  const setFullscreenLyrics = usePlayerStore((s) => s.setFullscreenLyrics)
  const toggleTranslation = usePlayerStore((s) => s.toggleTranslation)
  const toggleRoman = usePlayerStore((s) => s.toggleRoman)
  const setPerformanceMode = usePlayerStore((s) => s.setPerformanceMode)

  const [isWindowVisible, setIsWindowVisible] = useState(!document.hidden)
  const [fpsMenuOpen, setFpsMenuOpen] = useState(false)
  const fpsMenuRef = useRef<HTMLDivElement>(null)
  const lyricPlayerRef = useRef<LyricPlayerRef>(null)

  useEffect(() => {
    const onVis = () => setIsWindowVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (!fpsMenuOpen) return
    const onDown = (e: MouseEvent) => {
      if (fpsMenuRef.current && !fpsMenuRef.current.contains(e.target as Node)) {
        setFpsMenuOpen(false)
      }
    }
    window.addEventListener('mousedown', onDown)
    return () => window.removeEventListener('mousedown', onDown)
  }, [fpsMenuOpen])

  useEffect(() => {
    if (!isFullscreenLyrics) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (fpsMenuOpen) {
          setFpsMenuOpen(false)
          return
        }
        setFullscreenLyrics(false)
      }
      if (e.code === 'Space' && (e.target as HTMLElement)?.tagName !== 'INPUT') {
        e.preventDefault()
        void togglePlay()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isFullscreenLyrics, fpsMenuOpen, setFullscreenLyrics, togglePlay])

  const amllLines = useMemo<AmllLyricLine[]>(() => {
    if (!lyrics?.lines?.length) return []
    return lyrics.lines.map((line) => ({
      words: line.words.map((w) => ({
        word: w.word,
        startTime: Math.round(w.startTime),
        endTime: Math.round(w.endTime),
        obsolete: false,
        romanWord: w.romanWord ?? ''
      })),
      translatedLyric: showTranslation ? line.translatedLyric : '',
      romanLyric: showRoman ? line.romanLyric : '',
      startTime: Math.round(line.startTime),
      endTime: Math.round(line.endTime),
      isBG: line.isBG,
      isDuet: line.isDuet
    }))
  }, [lyrics, showTranslation, showRoman])

  useEffect(() => {
    if (!isFullscreenLyrics || amllLines.length === 0) return

    let rafId: number | null = null
    let isFirstSync = true

    const offSeek = audioEngine.onSeek((ms) => {
      lyricPlayerRef.current?.lyricPlayer?.setCurrentTime(Math.round(ms), true)
    })

    const syncTick = () => {
      const player = lyricPlayerRef.current?.lyricPlayer
      if (player) {
        const nowMs = Math.round(audioEngine.getPreciseTimeMs())
        player.setCurrentTime(nowMs, isFirstSync)
        isFirstSync = false
      }
      if (isPlaying && isWindowVisible) {
        rafId = requestAnimationFrame(syncTick)
      }
    }

    rafId = requestAnimationFrame(syncTick)

    return () => {
      offSeek()
      if (rafId !== null) cancelAnimationFrame(rafId)
    }
  }, [isFullscreenLyrics, amllLines, isPlaying, isWindowVisible])

  if (!isFullscreenLyrics || !currentTrack) return null

  const bgFps =
    performanceMode === 'unlimited'
      ? 1000
      : performanceMode === 'high'
        ? 60
        : performanceMode === 'balanced'
          ? 30
          : 1
  const renderScale =
    performanceMode === 'unlimited'
      ? 0.85
      : performanceMode === 'high'
        ? 0.65
        : 0.45
  const shouldAnimateBg =
    isPlaying && isWindowVisible && performanceMode !== 'static'
  const currentFpsItem =
    FPS_MENU_ITEMS.find((i) => i.value === performanceMode) ?? FPS_MENU_ITEMS[1]

  return (
    <div className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#0a0a0f] text-white">
      {/* 1:1 Apple Music Fluid Mesh Background */}
      <div className="absolute inset-0 z-0 pointer-events-none">
        <BackgroundRender
          album={currentTrack.album.coverUrl}
          fps={bgFps}
          playing={shouldAnimateBg}
          flowSpeed={2.2}
          hasLyric={amllLines.length > 0}
          renderScale={renderScale}
          staticMode={performanceMode === 'static' || !isWindowVisible}
          renderer={MeshGradientRenderer}
          style={{ width: '100%', height: '100%' }}
        />
        {/* Balanced scrim keeps glowing white lyrics crisp even over bright album covers */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/28 via-black/18 to-black/42" />
      </div>

      {/* Top Overlay Bar */}
      <div className="app-drag relative z-20 h-14 px-7 flex items-center justify-between shrink-0">
        <button
          onClick={() => setFullscreenLyrics(false)}
          className="app-no-drag w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center text-white/85 transition-colors"
          title="收起全屏歌词 (Esc)"
        >
          <ChevronDown className="w-5 h-5" />
        </button>

        <div className="app-no-drag flex items-center gap-2">
          {lyrics?.source && (
            <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md text-[11px] font-medium text-white/75">
              {SOURCE_LABELS[lyrics.source] ?? lyrics.source}
            </span>
          )}

          <QualitySelector placement="bottom" variant="fullscreen" />

          {lyrics?.hasTranslation && (
            <button
              onClick={toggleTranslation}
              className={`px-2.5 py-1 rounded-full text-xs font-medium backdrop-blur-md transition-colors flex items-center gap-1 ${
                showTranslation
                  ? 'bg-white text-black'
                  : 'bg-white/10 text-white/75 hover:bg-white/20'
              }`}
              title="开关翻译"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>译</span>
            </button>
          )}

          {lyrics?.hasRoman && (
            <button
              onClick={toggleRoman}
              className={`px-2.5 py-1 rounded-full text-xs font-medium backdrop-blur-md transition-colors ${
                showRoman
                  ? 'bg-white text-black'
                  : 'bg-white/10 text-white/75 hover:bg-white/20'
              }`}
              title="开关罗马音"
            >
              音
            </button>
          )}

          <button
            onClick={() => setQueueOpen(!isQueueOpen)}
            className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-xs font-medium text-white/85 transition-colors flex items-center gap-1"
            title="播放队列"
          >
            <ListMusic className="w-3.5 h-3.5" />
            <span>队列</span>
          </button>

          <div ref={fpsMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setFpsMenuOpen((v) => !v)}
              className={`px-2.5 py-1 rounded-full backdrop-blur-md text-xs font-medium transition-colors flex items-center gap-1 ${
                fpsMenuOpen
                  ? 'bg-white text-black'
                  : 'bg-white/10 hover:bg-white/20 text-white/85'
              }`}
              title="展开选择流光帧率档位"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{currentFpsItem.short}</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform duration-150 ${
                  fpsMenuOpen ? 'rotate-180' : ''
                }`}
              />
            </button>

            {fpsMenuOpen && (
              <div className="absolute right-0 top-full mt-2 z-50 w-60 rounded-2xl bg-[#181822]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 space-y-0.5">
                <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-white/40">
                  流光背景帧率档位
                </div>
                {FPS_MENU_ITEMS.map((item) => {
                  const active = performanceMode === item.value
                  return (
                    <button
                      key={item.value}
                      type="button"
                      onClick={() => {
                        setPerformanceMode(item.value)
                        setFpsMenuOpen(false)
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                        active
                          ? 'bg-[#fa2d48]/20 text-white'
                          : 'hover:bg-white/[0.07] text-white/80'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold">{item.title}</div>
                        <div className="text-[10px] text-white/45 mt-0.5">
                          {item.desc}
                        </div>
                      </div>
                      <div className="w-4 h-4 flex items-center justify-center shrink-0">
                        {active && <Check className="w-3.5 h-3.5 text-[#ff546b]" />}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Centered Balanced Widescreen Stage (Apple Music macOS / iPadOS Proportions) */}
      <div className="relative z-10 flex-1 w-full max-w-[1580px] mx-auto grid grid-cols-1 lg:grid-cols-[42%_58%] lg:grid-rows-[minmax(0,1fr)] items-center gap-8 lg:gap-12 xl:gap-16 px-8 lg:px-16 xl:px-24 pb-8 pt-1 min-h-0">
        {/* Left Column: Centered Fluid-Scaled Artwork & Controls */}
        <div className="flex flex-col items-center justify-center h-full min-h-0">
          <div className="w-[min(43vh,32vw,440px)] min-w-[270px] flex flex-col items-center">
            <div
              className="w-full aspect-square rounded-[22px] overflow-hidden shadow-[0_32px_80px_rgba(0,0,0,0.55)] transition-transform duration-500 ease-out"
              style={{
                transform: isPlaying ? 'scale(1)' : 'scale(0.88)'
              }}
            >
              <img
                src={currentTrack.album.coverUrl}
                alt={currentTrack.name}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="w-full mt-7">
              <h1 className="text-xl xl:text-2xl font-bold text-white truncate tracking-tight">
                {currentTrack.name}
              </h1>
              <p className="text-sm xl:text-[15px] text-white/65 truncate mt-1">
                {currentTrack.artists.join(' / ')}
                {currentTrack.album.name ? ` — ${currentTrack.album.name}` : ''}
              </p>
            </div>

            <FullscreenScrubber />

            {/* Playback Controls */}
            <div className="w-full flex items-center justify-between px-4 mt-4">
              <button
                onClick={cyclePlayMode}
                className="text-white/65 hover:text-white transition-colors p-2"
                title="切换播放模式"
              >
                {playMode === 'single' ? (
                  <Repeat1 className="w-5 h-5 text-white" />
                ) : playMode === 'shuffle' ? (
                  <Shuffle className="w-5 h-5 text-white" />
                ) : (
                  <Repeat className="w-5 h-5" />
                )}
              </button>

              <div className="flex items-center gap-7">
                <button
                  onClick={() => void playPrev()}
                  className="text-white/85 hover:text-white active:scale-90 transition-all"
                >
                  <SkipBack className="w-6 h-6 fill-current" />
                </button>

                <button
                  onClick={() => void togglePlay()}
                  className="w-14 h-14 rounded-full bg-white/95 hover:bg-white text-black active:scale-95 transition-all flex items-center justify-center shadow-xl"
                >
                  {isPlaying ? (
                    <Pause className="w-6 h-6 fill-current" />
                  ) : (
                    <Play className="w-6 h-6 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  onClick={() => void playNext()}
                  className="text-white/85 hover:text-white active:scale-90 transition-all"
                >
                  <SkipForward className="w-6 h-6 fill-current" />
                </button>
              </div>

              <div className="w-9" />
            </div>

            {/* Volume */}
            <div className="w-full flex items-center gap-3 mt-5 px-1">
              <Volume2 className="w-4 h-4 text-white/60 shrink-0" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={volume}
                onChange={(e) => setVolume(parseFloat(e.target.value))}
                className="w-full accent-white h-1 bg-white/25 rounded-lg cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Right Column: 1:1 Apple Music-like Lyrics Engine with Soft Edge Dissolve */}
        <div className="relative min-h-0 h-full w-full overflow-hidden fullscreen-lyrics-mask">
          {isLoadingLyrics ? (
            <div className="w-full h-full flex items-center justify-center text-white/60 text-sm">
              正在匹配 AMLL TTML / QQ 逐字歌词...
            </div>
          ) : amllLines.length > 0 ? (
            <div className="absolute inset-0">
              <LyricPlayer
                ref={lyricPlayerRef}
                className="qpple-amll-lyrics w-full h-full"
                style={{ width: '100%', height: '100%' }}
                lyricLines={amllLines}
                playing={isPlaying}
                alignAnchor="center"
                alignPosition={0.38}
                enableSpring={true}
                enableBlur={performanceMode !== 'static'}
                enableScale={true}
                wordFadeWidth={0.5}
                onLyricLineClick={(evt) => {
                  const targetLine = evt.line.getLine()
                  if (targetLine) {
                    seek(targetLine.startTime)
                  }
                }}
              />
            </div>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center text-white/50 gap-2">
              <p className="text-base font-medium">暂无可用歌词</p>
              <p className="text-xs text-white/35">纯音乐或当前曲目暂未收录歌词</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
