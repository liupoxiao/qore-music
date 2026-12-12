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
  Check,
  MessageSquareQuote
} from 'lucide-react'
import { usePlayerStore } from '@renderer/store/player-store'
import { audioEngine } from '@renderer/engine/audio-engine'
import { QualitySelector } from '@renderer/components/QualitySelector'
import { useViewportLayout } from '@renderer/hooks/useViewportLayout'
import { shouldDismissSheet } from '@renderer/utils/sheet-gesture'

function formatTime(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000))
  const min = Math.floor(totalSec / 60)
  const sec = totalSec % 60
  return `${min}:${sec.toString().padStart(2, '0')}`
}

const SOURCE_LABELS: Record<string, string> = {
  'amll-ttml': 'AMLL TTML',
  'qq-qrc': 'QRC 逐字',
  'qq-lrc': 'LRC 逐行',
  demo: 'AMLL 演示',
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
    desc: '标准高画质流光帧率'
  },
  {
    value: 'balanced',
    short: '30fps',
    title: '节能 30fps',
    desc: '降低 GPU 负载，适合移动设备续航'
  },
  {
    value: 'static',
    short: '静态',
    title: '静态毛玻璃',
    desc: '仅保留封面色彩背景，零动态开销'
  }
]

const FullscreenScrubber: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const currentTimeMs = usePlayerStore((s) => s.currentTimeMs)
  const durationMs = usePlayerStore((s) => s.durationMs)
  const seek = usePlayerStore((s) => s.seek)

  const trackRef = useRef<HTMLDivElement>(null)
  const [dragRatio, setDragRatio] = useState<number | null>(null)

  const calcRatio = (clientX: number): number => {
    const el = trackRef.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    if (rect.width <= 0) return 0
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width))
  }

  const displayRatio =
    dragRatio !== null
      ? dragRatio
      : durationMs > 0
        ? Math.min(1, currentTimeMs / durationMs)
        : 0
  const displayTimeMs =
    dragRatio !== null ? Math.round(dragRatio * durationMs) : currentTimeMs

  return (
    <div className={compact ? 'w-full mt-2' : 'w-full mt-4 sm:mt-5'}>
      <div
        ref={trackRef}
        className="w-full py-2 cursor-pointer touch-none group"
        onPointerDown={(e) => {
          if (!durationMs) return
          e.currentTarget.setPointerCapture(e.pointerId)
          setDragRatio(calcRatio(e.clientX))
        }}
        onPointerMove={(e) => {
          if (dragRatio === null) return
          setDragRatio(calcRatio(e.clientX))
        }}
        onPointerUp={(e) => {
          if (dragRatio === null) return
          const finalRatio = calcRatio(e.clientX)
          setDragRatio(null)
          if (durationMs > 0) {
            seek(Math.round(finalRatio * durationMs))
          }
          try {
            e.currentTarget.releasePointerCapture(e.pointerId)
          } catch {
            // Ignore
          }
        }}
        onPointerCancel={() => setDragRatio(null)}
      >
        <div className="w-full h-1.5 rounded-full bg-white/20 overflow-hidden">
          <div
            className="h-full bg-white/90 group-hover:bg-white rounded-full"
            style={{ width: `${displayRatio * 100}%` }}
          />
        </div>
      </div>
      <div className="flex justify-between text-[11px] font-mono text-white/60">
        <span>{formatTime(displayTimeMs)}</span>
        <span>-{formatTime(Math.max(0, durationMs - displayTimeMs))}</span>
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

  const viewport = useViewportLayout()
  const [isWindowVisible, setIsWindowVisible] = useState(!document.hidden)
  const [fpsMenuOpen, setFpsMenuOpen] = useState(false)
  const [mobileSubView, setMobileSubView] = useState<'cover' | 'lyrics'>('lyrics')
  const [dragOffsetY, setDragOffsetY] = useState(0)
  const [isDraggingSheet, setIsDraggingSheet] = useState(false)
  const [isDismissingSheet, setIsDismissingSheet] = useState(false)
  const fpsMenuRef = useRef<HTMLDivElement>(null)
  const lyricPlayerRef = useRef<LyricPlayerRef>(null)
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dragRef = useRef<{
    active: boolean
    locked: boolean
    pointerId: number
    startX: number
    startY: number
    startTime: number
    isHandle: boolean
  }>({
    active: false,
    locked: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startTime: 0,
    isHandle: false
  })

  useEffect(() => {
    if (!isFullscreenLyrics) {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current)
        dismissTimerRef.current = null
      }
      dragRef.current.active = false
      dragRef.current.locked = false
      setDragOffsetY(0)
      setIsDraggingSheet(false)
      setIsDismissingSheet(false)
    }
    return () => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current)
        dismissTimerRef.current = null
      }
    }
  }, [isFullscreenLyrics])

  useEffect(() => {
    const onVis = () => setIsWindowVisible(!document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (!fpsMenuOpen) return
    const onDown = (e: PointerEvent) => {
      if (fpsMenuRef.current && !fpsMenuRef.current.contains(e.target as Node)) {
        setFpsMenuOpen(false)
      }
    }
    window.addEventListener('pointerdown', onDown)
    return () => window.removeEventListener('pointerdown', onDown)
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
  }, [isFullscreenLyrics, amllLines, isPlaying, isWindowVisible, mobileSubView, viewport.isLandscapeShort, viewport.sizeClass])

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

  const isDesktopStage =
    viewport.width >= 1024 && !viewport.isLandscapeShort
  const isLandscapeStage = viewport.isLandscapeShort
  const isMobilePortraitStage = !isDesktopStage && !isLandscapeStage

  const canDragSheet = !viewport.isDesktopElectron

  const beginSheetDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    isHandle: boolean
  ) => {
    if (!canDragSheet || isDismissingSheet) return
    if (!isHandle) {
      const target = e.target as HTMLElement | null
      if (target?.closest('button, input, select, a, [data-no-sheet-drag]')) {
        return
      }
    } else {
      e.stopPropagation()
    }

    if (dismissTimerRef.current) {
      clearTimeout(dismissTimerRef.current)
      dismissTimerRef.current = null
    }

    dragRef.current = {
      active: true,
      locked: isHandle,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startTime: performance.now(),
      isHandle
    }

    if (isHandle) {
      setIsDraggingSheet(true)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Ignore
      }
    }
  }

  const moveSheetDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current
    if (!state.active || state.pointerId !== e.pointerId) return

    const dx = e.clientX - state.startX
    const dy = e.clientY - state.startY

    if (!state.locked) {
      if (dy > 6 && dy > Math.abs(dx)) {
        state.locked = true
        setIsDraggingSheet(true)
        try {
          e.currentTarget.setPointerCapture(e.pointerId)
        } catch {
          // Ignore
        }
      } else if (Math.abs(dx) > 10 || dy < -6) {
        state.active = false
        return
      } else {
        return
      }
    }

    setDragOffsetY(Math.max(0, dy))
  }

  const endSheetDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    cancelled = false
  ) => {
    const state = dragRef.current
    if (!state.active || state.pointerId !== e.pointerId) return

    const wasLocked = state.locked
    const dy = Math.max(0, e.clientY - state.startY)
    const elapsed = Math.max(1, performance.now() - state.startTime)
    const velocity = dy / elapsed

    state.active = false
    state.locked = false
    setIsDraggingSheet(false)

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore
    }

    if (!wasLocked) return

    if (!cancelled && shouldDismissSheet(dy, velocity, window.innerHeight)) {
      setIsDismissingSheet(true)
      setDragOffsetY(window.innerHeight)
      dismissTimerRef.current = setTimeout(() => {
        dismissTimerRef.current = null
        setFullscreenLyrics(false)
      }, 180)
    } else {
      setDragOffsetY(0)
    }
  }

  const renderLyricsStage = (emptyCompact = false) => (
    <div className="relative min-h-0 h-full w-full overflow-hidden fullscreen-lyrics-mask">
      {isLoadingLyrics ? (
        <div className="w-full h-full flex items-center justify-center text-white/60 text-sm px-4 text-center">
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
            alignPosition={emptyCompact ? 0.42 : 0.38}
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
        <div className="w-full h-full flex flex-col items-center justify-center text-white/50 gap-2 px-4 text-center">
          <p className="text-base font-medium">暂无可用歌词</p>
          <p className="text-xs text-white/35">纯音乐或当前曲目暂未收录歌词</p>
        </div>
      )}
    </div>
  )

  return (
    <div
      className="fixed inset-0 z-40 flex flex-col overflow-hidden bg-[#0a0a0f] text-white"
      style={{
        transform: dragOffsetY > 0 ? `translate3d(0, ${dragOffsetY}px, 0)` : undefined,
        transition: isDraggingSheet
          ? 'none'
          : 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1), border-radius 200ms ease',
        borderTopLeftRadius: dragOffsetY > 4 ? '24px' : undefined,
        borderTopRightRadius: dragOffsetY > 4 ? '24px' : undefined
      }}
    >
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
        <div className="absolute inset-0 bg-gradient-to-b from-black/28 via-black/18 to-black/42" />
      </div>

      {/* Top Overlay Bar (Safe-area aware, supports pull-down to dismiss on mobile/touch) */}
      <div
        className={`app-drag relative z-20 safe-pt-2 safe-px-4 pb-1 shrink-0 ${
          canDragSheet ? 'touch-none' : ''
        }`}
        onPointerDown={(e) => beginSheetDrag(e, false)}
        onPointerMove={moveSheetDrag}
        onPointerUp={(e) => endSheetDrag(e, false)}
        onPointerCancel={(e) => endSheetDrag(e, true)}
      >
        {isMobilePortraitStage && (
          <div
            role="button"
            tabIndex={-1}
            aria-label="下拉收起播放页"
            className="app-no-drag w-full flex justify-center items-center py-2.5 -mt-1 touch-none cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => beginSheetDrag(e, true)}
            onPointerMove={moveSheetDrag}
            onPointerUp={(e) => endSheetDrag(e, false)}
            onPointerCancel={(e) => endSheetDrag(e, true)}
          >
            <div className="w-10 h-1.5 rounded-full bg-white/40" />
          </div>
        )}
        <div className="min-h-[44px] flex items-center justify-between gap-2">
          <button
            onClick={() => setFullscreenLyrics(false)}
            className="app-no-drag w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md flex items-center justify-center text-white/85 transition-colors shrink-0"
            title="收起全屏歌词 (Esc)"
            aria-label="收起全屏歌词"
          >
            <ChevronDown className="w-5 h-5" />
          </button>

          <div
            data-no-sheet-drag="true"
            className="app-no-drag flex items-center gap-1.5 sm:gap-2 min-w-0 flex-wrap justify-end"
          >
            {lyrics?.source && !viewport.isTinyWidth && (
              <span className="px-2.5 py-1 rounded-full bg-white/10 backdrop-blur-md text-[11px] font-medium text-white/75 truncate max-w-[130px]">
                {SOURCE_LABELS[lyrics.source] ?? lyrics.source}
              </span>
            )}

            <QualitySelector placement="bottom" variant="fullscreen" />

            {lyrics?.hasTranslation && (
              <button
                onClick={toggleTranslation}
                className={`px-2.5 py-1 rounded-full text-xs font-medium backdrop-blur-md transition-colors flex items-center gap-1 shrink-0 ${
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
                className={`px-2.5 py-1 rounded-full text-xs font-medium backdrop-blur-md transition-colors shrink-0 ${
                  showRoman
                    ? 'bg-white text-black'
                    : 'bg-white/10 text-white/75 hover:bg-white/20'
                }`}
                title="开关罗马音"
              >
                音
              </button>
            )}

            {!isMobilePortraitStage && (
              <button
                onClick={() => setQueueOpen(!isQueueOpen)}
                className="px-2.5 py-1 rounded-full bg-white/10 hover:bg-white/20 backdrop-blur-md text-xs font-medium text-white/85 transition-colors flex items-center gap-1 shrink-0"
                title="播放队列"
              >
                <ListMusic className="w-3.5 h-3.5" />
                <span>队列</span>
              </button>
            )}

            <div ref={fpsMenuRef} className="relative shrink-0">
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
                <div className="absolute right-0 top-full mt-2 z-50 w-60 max-w-[calc(100vw-24px)] rounded-2xl bg-[#181822]/95 backdrop-blur-2xl border border-white/15 shadow-2xl p-1.5 space-y-0.5">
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
      </div>

      {/* Stage 1: Desktop / Large Tablet Widescreen (1:1 Apple Music Proportions) */}
      {isDesktopStage && (
        <div className="relative z-10 flex-1 w-full max-w-[1580px] mx-auto grid grid-cols-[42%_58%] grid-rows-[minmax(0,1fr)] items-center gap-12 xl:gap-16 safe-px-5 lg:px-16 xl:px-24 safe-pb-4 lg:pb-8 pt-1 min-h-0">
          <div className="flex flex-col items-center justify-center h-full min-h-0">
            <div className="w-[min(43vh,32vw,440px)] min-w-[260px] flex flex-col items-center">
              <div
                className="w-full aspect-square rounded-[22px] overflow-hidden shadow-[0_32px_80px_rgba(0,0,0,0.55)] transition-transform duration-500 ease-out"
                style={{ transform: isPlaying ? 'scale(1)' : 'scale(0.88)' }}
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

              <div className="w-full flex items-center justify-between px-4 mt-3">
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

              <div className="w-full flex items-center gap-3 mt-4 px-1">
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

          {renderLyricsStage(false)}
        </div>
      )}

      {/* Stage 2: Landscape Short Phones (e.g. 844x390 / 667x360 with side cutout) */}
      {isLandscapeStage && (
        <div className="relative z-10 flex-1 w-full grid grid-cols-[38%_62%] grid-rows-[minmax(0,1fr)] items-center gap-4 safe-px-5 safe-pb-2 pt-1 min-h-0">
          <div className="flex flex-col items-center justify-center h-full min-h-0 px-2">
            <div className="w-full max-w-[260px] flex flex-col items-center">
              <div
                className="w-[min(32dvh,22vw,150px)] aspect-square rounded-2xl overflow-hidden shadow-2xl transition-transform duration-500"
                style={{ transform: isPlaying ? 'scale(1)' : 'scale(0.9)' }}
              >
                <img
                  src={currentTrack.album.coverUrl}
                  alt={currentTrack.name}
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="w-full mt-2.5 text-center">
                <h1 className="text-sm font-bold text-white truncate">{currentTrack.name}</h1>
                <p className="text-[11px] text-white/65 truncate mt-0.5">
                  {currentTrack.artists.join(' / ')}
                </p>
              </div>

              <FullscreenScrubber compact />

              <div className="w-full flex items-center justify-center gap-5 mt-1.5">
                <button
                  onClick={() => void playPrev()}
                  className="text-white/85 active:scale-90 transition-transform p-1"
                >
                  <SkipBack className="w-5 h-5 fill-current" />
                </button>
                <button
                  onClick={() => void togglePlay()}
                  className="w-10 h-10 rounded-full bg-white text-black active:scale-95 transition-transform flex items-center justify-center shadow-lg"
                >
                  {isPlaying ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current ml-0.5" />
                  )}
                </button>
                <button
                  onClick={() => void playNext()}
                  className="text-white/85 active:scale-90 transition-transform p-1"
                >
                  <SkipForward className="w-5 h-5 fill-current" />
                </button>
              </div>
            </div>
          </div>

          {renderLyricsStage(true)}
        </div>
      )}

      {/* Stage 3: Mobile & Foldable Portrait (< 1024px) */}
      {isMobilePortraitStage && (
        <div className="relative z-10 flex-1 flex flex-col safe-px-5 safe-pb-3 pt-1 min-h-0">
          {mobileSubView === 'cover' ? (
            <div className="flex-1 flex flex-col justify-between min-h-0 max-w-md w-full mx-auto">
              <div className="flex-1 flex items-center justify-center min-h-0 py-2">
                <button
                  type="button"
                  onClick={() => setMobileSubView('lyrics')}
                  className="w-[min(68vw,34dvh,320px)] aspect-square rounded-[24px] overflow-hidden shadow-[0_28px_70px_rgba(0,0,0,0.55)] transition-transform duration-500 ease-out"
                  style={{ transform: isPlaying ? 'scale(1)' : 'scale(0.88)' }}
                  title="点击切换到全屏逐字歌词"
                >
                  <img
                    src={currentTrack.album.coverUrl}
                    alt={currentTrack.name}
                    className="w-full h-full object-cover"
                  />
                </button>
              </div>

              <div className="shrink-0 space-y-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h1 className="text-xl font-bold text-white truncate tracking-tight">
                      {currentTrack.name}
                    </h1>
                    <p className="text-sm text-white/65 truncate mt-0.5">
                      {currentTrack.artists.join(' / ')}
                      {currentTrack.album.name ? ` — ${currentTrack.album.name}` : ''}
                    </p>
                  </div>
                </div>

                <FullscreenScrubber compact />

                <div className="w-full flex items-center justify-around py-2">
                  <button
                    onClick={() => void playPrev()}
                    className="p-2 text-white/85 active:scale-90 transition-transform"
                  >
                    <SkipBack className="w-7 h-7 fill-current" />
                  </button>

                  <button
                    onClick={() => void togglePlay()}
                    className="w-16 h-16 rounded-full bg-white text-black active:scale-95 transition-transform flex items-center justify-center shadow-2xl"
                  >
                    {isPlaying ? (
                      <Pause className="w-7 h-7 fill-current" />
                    ) : (
                      <Play className="w-7 h-7 fill-current ml-0.5" />
                    )}
                  </button>

                  <button
                    onClick={() => void playNext()}
                    className="p-2 text-white/85 active:scale-90 transition-transform"
                  >
                    <SkipForward className="w-7 h-7 fill-current" />
                  </button>
                </div>

                <div className="flex items-center justify-between pt-1 px-2">
                  <button
                    onClick={cyclePlayMode}
                    className="p-2.5 rounded-full text-white/75 hover:bg-white/10 active:scale-90 transition-all"
                    aria-label="播放模式"
                  >
                    {playMode === 'single' ? (
                      <Repeat1 className="w-5 h-5 text-white" />
                    ) : playMode === 'shuffle' ? (
                      <Shuffle className="w-5 h-5 text-white" />
                    ) : (
                      <Repeat className="w-5 h-5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setMobileSubView('lyrics')}
                    className="px-4 py-2 rounded-full bg-white/15 text-white text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition-transform"
                  >
                    <MessageSquareQuote className="w-4 h-4" />
                    <span>逐字歌词</span>
                  </button>

                  <button
                    onClick={() => setQueueOpen(!isQueueOpen)}
                    className="p-2.5 rounded-full text-white/75 hover:bg-white/10 active:scale-90 transition-all"
                    aria-label="播放队列"
                  >
                    <ListMusic className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="flex-1 flex flex-col min-h-0 max-w-2xl w-full mx-auto">
              {/* Compact Track Header (tap to return to artwork mode) */}
              <div
                onClick={() => setMobileSubView('cover')}
                className="flex items-center gap-3 py-2 px-1 shrink-0 cursor-pointer active:opacity-80"
              >
                <img
                  src={currentTrack.album.coverUrl}
                  alt={currentTrack.name}
                  className="w-11 h-11 rounded-xl object-cover border border-white/15 shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-white truncate">
                    {currentTrack.name}
                  </div>
                  <div className="text-xs text-white/65 truncate">
                    {currentTrack.artists.join(' / ')}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/10 text-[11px] font-medium text-white/80 shrink-0">
                  封面
                </span>
              </div>

              <div className="flex-1 min-h-0">{renderLyricsStage(true)}</div>

              <div className="shrink-0 pt-1">
                <FullscreenScrubber compact />
                <div className="flex items-center justify-between px-1 pt-1">
                  <button
                    onClick={cyclePlayMode}
                    className="p-2 text-white/70 active:scale-90 transition-transform"
                    aria-label="播放模式"
                  >
                    {playMode === 'single' ? (
                      <Repeat1 className="w-5 h-5 text-white" />
                    ) : playMode === 'shuffle' ? (
                      <Shuffle className="w-5 h-5 text-white" />
                    ) : (
                      <Repeat className="w-5 h-5" />
                    )}
                  </button>

                  <div className="flex items-center gap-6">
                    <button
                      onClick={() => void playPrev()}
                      className="p-1.5 text-white/85 active:scale-90 transition-transform"
                    >
                      <SkipBack className="w-6 h-6 fill-current" />
                    </button>
                    <button
                      onClick={() => void togglePlay()}
                      className="w-12 h-12 rounded-full bg-white text-black active:scale-95 transition-transform flex items-center justify-center shadow-xl"
                    >
                      {isPlaying ? (
                        <Pause className="w-5 h-5 fill-current" />
                      ) : (
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      )}
                    </button>
                    <button
                      onClick={() => void playNext()}
                      className="p-1.5 text-white/85 active:scale-90 transition-transform"
                    >
                      <SkipForward className="w-6 h-6 fill-current" />
                    </button>
                  </div>

                  <button
                    onClick={() => setQueueOpen(!isQueueOpen)}
                    className="p-2 text-white/70 active:scale-90 transition-transform"
                    aria-label="播放队列"
                  >
                    <ListMusic className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
