import React, { useEffect, useRef, useState } from 'react'
import { Check, ChevronUp, ChevronDown } from 'lucide-react'
import type { AudioQuality } from '@shared/types'
import { usePlayerStore } from '@renderer/store/player-store'

const QUALITY_ITEMS: Array<{
  value: AudioQuality
  shortLabel: string
  title: string
  spec: string
}> = [
  {
    value: 'hr',
    shortLabel: '臻品 Hi-Res',
    title: '臻品 Hi-Res',
    spec: '24bit 高解析度无损 FLAC'
  },
  {
    value: 'sq',
    shortLabel: 'SQ 无损',
    title: 'SQ 无损音质',
    spec: '16bit / 44.1kHz CD 级 FLAC'
  },
  {
    value: 'hq',
    shortLabel: 'HQ 高品',
    title: 'HQ 高品音质',
    spec: '320kbps 高码率 MP3'
  },
  {
    value: 'standard',
    shortLabel: '标准',
    title: '标准音质',
    spec: '128kbps 省流 MP3 / AAC'
  }
]

interface QualitySelectorProps {
  placement?: 'top' | 'bottom'
  variant?: 'bar' | 'fullscreen'
}

export const QualitySelector: React.FC<QualitySelectorProps> = ({
  placement = 'top',
  variant = 'bar'
}) => {
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  const preferredQuality = usePlayerStore((s) => s.preferredQuality)
  const activeQuality = usePlayerStore((s) => s.activeQuality)
  const currentTrack = usePlayerStore((s) => s.currentTrack)
  const themeMode = usePlayerStore((s) => s.themeMode)
  const setPreferredQuality = usePlayerStore((s) => s.setPreferredQuality)

  const isFullscreen = variant === 'fullscreen'
  const isLightBar = !isFullscreen && themeMode === 'light'

  const displayedQuality =
    currentTrack && activeQuality ? activeQuality : preferredQuality
  const currentItem =
    QUALITY_ITEMS.find((i) => i.value === displayedQuality) ?? QUALITY_ITEMS[2]

  useEffect(() => {
    if (!open) return
    const onPointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false)
      }
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const ChevronIcon = placement === 'top' ? ChevronUp : ChevronDown

  return (
    <div ref={containerRef} className="relative app-no-drag">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={
          isFullscreen
            ? `px-2.5 py-1 rounded-full text-xs font-medium backdrop-blur-md transition-colors flex items-center gap-1 ${
                open
                  ? 'bg-white text-black'
                  : 'bg-white/10 text-white/85 hover:bg-white/20'
              }`
            : 'px-2 py-0.5 rounded-md border text-[11px] font-semibold transition-colors flex items-center gap-1'
        }
        style={
          !isFullscreen
            ? {
                backgroundColor: open ? 'var(--bg-pill)' : 'transparent',
                borderColor: open ? 'var(--border-strong)' : 'var(--border-subtle)',
                color: 'var(--text-primary)'
              }
            : undefined
        }
        title="展开选择音质"
      >
        <span>{currentItem.shortLabel}</span>
        <ChevronIcon
          className={`w-3 h-3 transition-transform duration-150 ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div
          className={`absolute z-50 w-60 max-w-[calc(100vw-24px)] rounded-2xl backdrop-blur-2xl border shadow-2xl p-1.5 space-y-0.5 ${
            placement === 'top'
              ? 'bottom-full mb-2.5 left-1/2 -translate-x-1/2'
              : 'top-full mt-2 right-0'
          } ${
            isFullscreen
              ? 'bg-[#181822]/95 border-white/15 text-white'
              : ''
          }`}
          style={
            !isFullscreen
              ? {
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)'
                }
              : undefined
          }
        >
          <div
            className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider flex items-center justify-between"
            style={{ color: isFullscreen ? 'rgba(255,255,255,0.45)' : 'var(--text-muted)' }}
          >
            <span>音源音质选择</span>
            {currentTrack &&
              activeQuality &&
              activeQuality !== preferredQuality && (
                <span className="text-[#fa2d48] normal-case">已自动匹配可用档</span>
              )}
          </div>

          {QUALITY_ITEMS.map((item) => {
            const isPreferred = preferredQuality === item.value
            const isActualPlaying =
              Boolean(currentTrack) && activeQuality === item.value
            return (
              <button
                key={item.value}
                type="button"
                onClick={() => {
                  setPreferredQuality(item.value)
                  setOpen(false)
                }}
                className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left transition-colors ${
                  isPreferred
                    ? 'bg-[#fa2d48]/15'
                    : isFullscreen
                      ? 'hover:bg-white/[0.07]'
                      : isLightBar
                        ? 'hover:bg-black/[0.05]'
                        : 'hover:bg-white/[0.07]'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold">{item.title}</span>
                    {isActualPlaying && (
                      <span
                        className={`px-1.5 py-0.2 rounded text-[9px] font-semibold ${
                          isLightBar
                            ? 'bg-emerald-500/15 text-emerald-700'
                            : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        当前播放
                      </span>
                    )}
                  </div>
                  <div
                    className="text-[10px] mt-0.5"
                    style={{
                      color: isFullscreen ? 'rgba(255,255,255,0.45)' : 'var(--text-muted)'
                    }}
                  >
                    {item.spec}
                  </div>
                </div>

                <div className="w-4 h-4 flex items-center justify-center shrink-0">
                  {isPreferred && <Check className="w-3.5 h-3.5 text-[#fa2d48]" />}
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
