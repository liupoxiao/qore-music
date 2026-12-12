import React, { useEffect, useRef, useState } from 'react'
import { X, Trash2, Play, Music2 } from 'lucide-react'
import { usePlayerStore } from '@renderer/store/player-store'
import { useViewportLayout } from '@renderer/hooks/useViewportLayout'
import { shouldDismissSheet } from '@renderer/utils/sheet-gesture'

export const QueueDrawer: React.FC = () => {
  const isQueueOpen = usePlayerStore((s) => s.isQueueOpen)
  const setQueueOpen = usePlayerStore((s) => s.setQueueOpen)
  const queue = usePlayerStore((s) => s.queue)
  const currentMid = usePlayerStore((s) => s.currentTrack?.mid)
  const playTrack = usePlayerStore((s) => s.playTrack)
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue)
  const clearQueue = usePlayerStore((s) => s.clearQueue)
  const { sizeClass } = useViewportLayout()

  const isBottomSheet = sizeClass === 'compact'
  const [dragOffsetY, setDragOffsetY] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [isDismissing, setIsDismissing] = useState(false)
  const dismissTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dragRef = useRef<{
    active: boolean
    locked: boolean
    pointerId: number
    startX: number
    startY: number
    startTime: number
  }>({
    active: false,
    locked: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    startTime: 0
  })

  useEffect(() => {
    if (!isQueueOpen) {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current)
        dismissTimerRef.current = null
      }
      dragRef.current.active = false
      dragRef.current.locked = false
      setDragOffsetY(0)
      setIsDragging(false)
      setIsDismissing(false)
    }
    return () => {
      if (dismissTimerRef.current) {
        clearTimeout(dismissTimerRef.current)
        dismissTimerRef.current = null
      }
    }
  }, [isQueueOpen])

  if (!isQueueOpen) return null

  const beginDrag = (e: React.PointerEvent<HTMLDivElement>, isHandle: boolean) => {
    if (!isBottomSheet || isDismissing) return
    if (!isHandle) {
      const target = e.target as HTMLElement | null
      if (target?.closest('button, input, a, [data-no-sheet-drag]')) {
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
      startTime: performance.now()
    }

    if (isHandle) {
      setIsDragging(true)
      try {
        e.currentTarget.setPointerCapture(e.pointerId)
      } catch {
        // Ignore
      }
    }
  }

  const moveDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current
    if (!state.active || state.pointerId !== e.pointerId) return

    const dx = e.clientX - state.startX
    const dy = e.clientY - state.startY

    if (!state.locked) {
      if (dy > 6 && dy > Math.abs(dx)) {
        state.locked = true
        setIsDragging(true)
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

  const endDrag = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const state = dragRef.current
    if (!state.active || state.pointerId !== e.pointerId) return

    const wasLocked = state.locked
    const dy = Math.max(0, e.clientY - state.startY)
    const elapsed = Math.max(1, performance.now() - state.startTime)
    const velocity = dy / elapsed

    state.active = false
    state.locked = false
    setIsDragging(false)

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId)
      }
    } catch {
      // Ignore
    }

    if (!wasLocked) return

    if (!cancelled && shouldDismissSheet(dy, velocity, window.innerHeight)) {
      setIsDismissing(true)
      setDragOffsetY(window.innerHeight)
      dismissTimerRef.current = setTimeout(() => {
        dismissTimerRef.current = null
        setQueueOpen(false)
      }, 180)
    } else {
      setDragOffsetY(0)
    }
  }

  return (
    <div
      className={`fixed inset-0 z-50 flex bg-black/40 backdrop-blur-xs ${
        isBottomSheet ? 'flex-col justify-end' : 'justify-end'
      }`}
    >
      <div className="flex-1" onClick={() => setQueueOpen(false)} />
      <aside
        className={
          isBottomSheet
            ? 'w-full max-h-[80dvh] rounded-t-3xl border-t shadow-2xl flex flex-col transition-colors safe-pb-3 safe-px-0'
            : 'w-[min(384px,86vw)] h-full backdrop-blur-2xl border-l shadow-2xl flex flex-col transition-colors safe-pt-0 safe-pb-0 safe-pr'
        }
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
          ...(isBottomSheet
            ? {
                transform: dragOffsetY > 0 ? `translate3d(0, ${dragOffsetY}px, 0)` : undefined,
                transition: isDragging
                  ? 'none'
                  : 'transform 220ms cubic-bezier(0.22, 1, 0.36, 1)'
              }
            : {})
        }}
      >
        {isBottomSheet && (
          <div
            role="button"
            tabIndex={-1}
            aria-label="下拉关闭播放队列"
            className="w-full py-3 flex justify-center items-center shrink-0 touch-none cursor-grab active:cursor-grabbing"
            onPointerDown={(e) => beginDrag(e, true)}
            onPointerMove={moveDrag}
            onPointerUp={(e) => endDrag(e, false)}
            onPointerCancel={(e) => endDrag(e, true)}
          >
            <div className="w-10 h-1.5 rounded-full bg-black/20 dark:bg-white/25" />
          </div>
        )}

        <div
          className={`h-14 px-5 flex items-center justify-between border-b shrink-0 ${
            isBottomSheet ? 'touch-none' : ''
          }`}
          style={{ borderColor: 'var(--border-subtle)' }}
          onPointerDown={isBottomSheet ? (e) => beginDrag(e, false) : undefined}
          onPointerMove={isBottomSheet ? moveDrag : undefined}
          onPointerUp={isBottomSheet ? (e) => endDrag(e, false) : undefined}
          onPointerCancel={isBottomSheet ? (e) => endDrag(e, true) : undefined}
        >
          <div>
            <h3 className="text-sm font-semibold">播放队列</h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              共 {queue.length} 首歌曲
            </p>
          </div>

          <div data-no-sheet-drag="true" className="flex items-center gap-2">
            {queue.length > 0 && (
              <button
                onClick={clearQueue}
                className="px-2.5 py-1.5 rounded-lg text-xs hover:text-[#fa2d48] hover:bg-[#fa2d48]/10 transition-colors flex items-center gap-1"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                清空
              </button>
            )}
            <button
              onClick={() => setQueueOpen(false)}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:opacity-80 transition-opacity"
              style={{
                backgroundColor: 'var(--bg-pill)',
                color: 'var(--text-secondary)'
              }}
              aria-label="关闭播放队列"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1 min-h-0">
          {queue.length === 0 ? (
            <div
              className="py-16 flex flex-col items-center justify-center text-xs gap-2"
              style={{ color: 'var(--text-muted)' }}
            >
              <Music2 className="w-7 h-7 opacity-40" />
              <span>播放队列为空</span>
            </div>
          ) : (
            queue.map((track) => {
              const active = currentMid === track.mid
              return (
                <div
                  key={track.mid}
                  className={`group flex items-center gap-3 p-2.5 rounded-xl transition-colors ${
                    active ? 'bg-[#fa2d48]/15' : 'hover:bg-black/5 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <button
                    onClick={() => void playTrack(track)}
                    className="relative w-10 h-10 rounded-lg overflow-hidden shrink-0"
                    style={{ backgroundColor: 'var(--bg-pill)' }}
                  >
                    {track.album.coverUrl ? (
                      <img
                        src={track.album.coverUrl}
                        alt={track.name}
                        className="w-full h-full object-cover"
                      />
                    ) : null}
                    <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                      <Play className="w-3.5 h-3.5 fill-white text-white" />
                    </div>
                  </button>

                  <div
                    onClick={() => void playTrack(track)}
                    className="flex-1 min-w-0 cursor-pointer"
                  >
                    <div
                      className={`text-xs font-medium truncate ${
                        active ? 'text-[#fa2d48]' : ''
                      }`}
                    >
                      {track.name}
                    </div>
                    <div
                      className="text-[11px] truncate mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {track.artists.join(' / ')}
                    </div>
                  </div>

                  <button
                    onClick={() => removeFromQueue(track.mid)}
                    className="opacity-75 sm:opacity-0 sm:group-hover:opacity-100 p-2 rounded-lg transition-all hover:bg-black/10 dark:hover:bg-white/10 shrink-0"
                    style={{ color: 'var(--text-muted)' }}
                    title="从队列移除"
                    aria-label="从队列移除"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )
            })
          )}
        </div>
      </aside>
    </div>
  )
}
