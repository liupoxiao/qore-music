import React, { useState } from 'react'
import {
  FolderOpen,
  Link2,
  Code2,
  Trash2,
  Plug,
  Sparkles,
  Keyboard,
  Captions,
  Loader2,
  Sun,
  Moon,
  Smartphone
} from 'lucide-react'
import type { AudioQuality, PerformanceMode, ThemeMode } from '@shared/types'
import { usePlayerStore } from '@renderer/store/player-store'
import { useViewportLayout } from '@renderer/hooks/useViewportLayout'

const QUALITY_OPTIONS: Array<{ value: AudioQuality; label: string }> = [
  { value: 'standard', label: '标准 128k' },
  { value: 'hq', label: 'HQ 高品 320k' },
  { value: 'sq', label: 'SQ 无损 FLAC' },
  { value: 'hr', label: '臻品 Hi-Res' }
]

const PERF_OPTIONS: Array<{ value: PerformanceMode; label: string }> = [
  { value: 'unlimited', label: '无限制 (原生高刷)' },
  { value: 'high', label: '流畅 60fps' },
  { value: 'balanced', label: '节能 30fps' },
  { value: 'static', label: '静态毛玻璃' }
]

const THEME_OPTIONS: Array<{
  value: ThemeMode
  label: string
  icon: typeof Sun
}> = [
  { value: 'dark', label: '深色模式 (Apple Dark)', icon: Moon },
  { value: 'light', label: '浅色模式 (Apple Light)', icon: Sun }
]

export const SettingsView: React.FC = () => {
  const plugins = usePlayerStore((s) => s.plugins)
  const importPluginFromFile = usePlayerStore((s) => s.importPluginFromFile)
  const importPluginFromUrl = usePlayerStore((s) => s.importPluginFromUrl)
  const importPluginFromCode = usePlayerStore((s) => s.importPluginFromCode)
  const togglePluginEnabled = usePlayerStore((s) => s.togglePluginEnabled)
  const removePlugin = usePlayerStore((s) => s.removePlugin)
  const preferredQuality = usePlayerStore((s) => s.preferredQuality)
  const setPreferredQuality = usePlayerStore((s) => s.setPreferredQuality)
  const performanceMode = usePlayerStore((s) => s.performanceMode)
  const setPerformanceMode = usePlayerStore((s) => s.setPerformanceMode)
  const themeMode = usePlayerStore((s) => s.themeMode)
  const setThemeMode = usePlayerStore((s) => s.setThemeMode)
  const desktopLyricsOpen = usePlayerStore((s) => s.desktopLyricsOpen)
  const desktopLyricsLocked = usePlayerStore((s) => s.desktopLyricsLocked)
  const toggleDesktopLyrics = usePlayerStore((s) => s.toggleDesktopLyrics)
  const setDesktopLyricsLocked = usePlayerStore((s) => s.setDesktopLyricsLocked)
  const viewport = useViewportLayout()

  const [urlInput, setUrlInput] = useState('')
  const [codeInput, setCodeInput] = useState('')
  const [showCodeEditor, setShowCodeEditor] = useState(false)
  const [isImporting, setIsImporting] = useState(false)

  const handleImportUrl = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!urlInput.trim()) return
    setIsImporting(true)
    try {
      const ok = await importPluginFromUrl(urlInput.trim())
      if (ok) setUrlInput('')
    } finally {
      setIsImporting(false)
    }
  }

  const handleImportCode = async () => {
    if (!codeInput.trim()) return
    setIsImporting(true)
    try {
      const ok = await importPluginFromCode(codeInput.trim())
      if (ok) {
        setCodeInput('')
        setShowCodeEditor(false)
      }
    } finally {
      setIsImporting(false)
    }
  }

  return (
    <div className="max-w-4xl space-y-5 sm:space-y-6 pb-8">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">扩展音源与系统设置</h1>
        <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
          {viewport.isDesktopElectron
            ? '管理外观深浅色主题、自定义兜底音源插件、高刷流光性能档位与 Windows 原生集成'
            : '管理外观深浅色主题、自定义兜底音源插件、流光性能档位与全机型安全区适配'}
        </p>
      </div>

      {/* Appearance Theme Switcher */}
      <section
        className="rounded-2xl border p-4 sm:p-6 space-y-4"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="flex items-center gap-2">
          <Sun className="w-4 h-4 text-[#fa2d48]" />
          <h2 className="text-sm font-semibold">界面外观主题</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {THEME_OPTIONS.map((opt) => {
            const Icon = opt.icon
            const active = themeMode === opt.value
            return (
              <button
                key={opt.value}
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect()
                  setThemeMode(opt.value, {
                    x: e.clientX || rect.left + rect.width / 2,
                    y: e.clientY || rect.top + rect.height / 2
                  })
                }}
                className={`py-2.5 px-4 rounded-xl text-xs font-semibold border transition-all flex items-center justify-center gap-2 ${
                  active
                    ? 'bg-[#fa2d48]/15 border-[#fa2d48]/50 text-[#fa2d48]'
                    : 'hover:opacity-90'
                }`}
                style={
                  !active
                    ? {
                        backgroundColor: 'var(--bg-card-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)'
                      }
                    : undefined
                }
              >
                <Icon className="w-4 h-4" />
                <span>{opt.label}</span>
              </button>
            )
          })}
        </div>
      </section>

      {/* Pluggable Fallback Audio Source Plugins */}
      <section
        className="rounded-2xl border p-4 sm:p-6 space-y-5"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2">
              <Plug className="w-4 h-4 text-[#fa2d48] shrink-0" />
              <h2 className="text-sm font-semibold">
                自定义扩展音源（无版权 / 试听曲目自动兜底）
              </h2>
            </div>
            <p
              className="text-xs leading-relaxed"
              style={{ color: 'var(--text-muted)' }}
            >
              同时兼容{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                洛雪音乐（LX Music）自定义音源 `.js` 脚本
              </strong>{' '}
              与 Qore 原生脚本。当 QQ 音乐官方返回无版权或 30 秒试听时，将按列表顺序在隔离沙箱中自动请求扩展音源。
            </p>
          </div>

          <button
            onClick={() => void importPluginFromFile()}
            className="px-4 py-2 rounded-xl bg-[#fa2d48] hover:bg-[#ff3b58] text-xs font-semibold text-white transition-colors flex items-center justify-center gap-1.5 shrink-0 shadow-md self-start"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>导入本地 .js 脚本</span>
          </button>
        </div>

        <form onSubmit={handleImportUrl} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Link2
              className="w-3.5 h-3.5 absolute left-3.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="输入远程音源 .js 脚本链接一键导入 (https://...)"
              className="w-full h-9 pl-9 pr-3 rounded-xl border focus:border-[#fa2d48]/60 focus:outline-none text-xs"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="submit"
              disabled={isImporting || !urlInput.trim()}
              className="flex-1 sm:flex-none h-9 px-4 rounded-xl disabled:opacity-40 text-xs font-medium transition-opacity hover:opacity-85 flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: 'var(--bg-pill)',
                color: 'var(--text-primary)'
              }}
            >
              {isImporting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'URL 导入'}
            </button>
            <button
              type="button"
              onClick={() => setShowCodeEditor((v) => !v)}
              className="flex-1 sm:flex-none h-9 px-3 rounded-xl text-xs transition-opacity hover:opacity-85 flex items-center justify-center gap-1.5"
              style={{
                backgroundColor: 'var(--bg-pill)',
                color: 'var(--text-secondary)'
              }}
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>粘贴代码</span>
            </button>
          </div>
        </form>

        {showCodeEditor && (
          <div className="space-y-2.5 pt-1">
            <textarea
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              rows={5}
              placeholder="粘贴 LX 音源脚本代码，或 Qore 脚本：module.exports = { name: '示例音源', version: '1.0.0', async resolveUrl(track, quality) { return null } }"
              className="w-full rounded-xl border focus:border-[#fa2d48]/60 focus:outline-none p-3 text-xs font-mono resize-y"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)'
              }}
            />
            <div className="flex justify-end">
              <button
                onClick={handleImportCode}
                disabled={isImporting || !codeInput.trim()}
                className="px-4 py-1.5 rounded-xl bg-[#fa2d48] text-white hover:bg-[#ff3b58] disabled:opacity-40 text-xs font-semibold transition-colors"
              >
                编译并添加音源
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2 pt-1">
          {plugins.length === 0 ? (
            <div
              className="py-6 rounded-xl border border-dashed text-center text-xs"
              style={{
                borderColor: 'var(--border-strong)',
                color: 'var(--text-muted)'
              }}
            >
              暂未导入扩展音源插件（目前仅使用 QQ 音乐官方曲库直连）
            </div>
          ) : (
            plugins.map((p) => (
              <div
                key={p.id}
                className="flex items-center justify-between gap-4 p-3.5 rounded-xl border"
                style={{
                  backgroundColor: 'var(--bg-card-subtle)',
                  borderColor: 'var(--border-subtle)'
                }}
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold truncate">{p.name}</span>
                    <span
                      className="px-1.5 py-0.5 rounded text-[10px] font-mono"
                      style={{
                        backgroundColor: 'var(--bg-pill)',
                        color: 'var(--text-secondary)'
                      }}
                    >
                      v{p.version}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#fa2d48]/15 text-[10px] font-semibold text-[#fa2d48]">
                      {p.format === 'lx' ? 'LX 洛雪协议' : 'Qore 原生'}
                    </span>
                  </div>
                  {(p.description || p.author) && (
                    <div
                      className="text-[11px] truncate"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {p.author ? `作者: ${p.author} · ` : ''}
                      {p.description || ''}
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2.5 shrink-0">
                  <button
                    onClick={() => void togglePluginEnabled(p.id, !p.enabled)}
                    className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                      p.enabled
                        ? 'bg-emerald-500/20 text-emerald-600 dark:text-emerald-300 border border-emerald-500/30'
                        : ''
                    }`}
                    style={
                      !p.enabled
                        ? {
                            backgroundColor: 'var(--bg-pill)',
                            color: 'var(--text-muted)'
                          }
                        : undefined
                    }
                  >
                    {p.enabled ? '已启用' : '已停用'}
                  </button>
                  <button
                    onClick={() => void removePlugin(p.id)}
                    className="p-1.5 rounded-lg hover:text-[#fa2d48] hover:bg-[#fa2d48]/10 transition-colors"
                    style={{ color: 'var(--text-muted)' }}
                    title="移除该音源"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Audio Quality & Fluid Graphics Performance */}
      <section
        className="rounded-2xl border p-4 sm:p-6 space-y-5"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-subtle)'
        }}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#fa2d48]" />
          <h2 className="text-sm font-semibold">音质与 Apple Music 动效性能</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="space-y-2">
            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              默认偏好音质
            </label>
            <div className="grid grid-cols-2 gap-2">
              {QUALITY_OPTIONS.map((opt) => {
                const active = preferredQuality === opt.value
                return (
                  <button
                    key={opt.value}
                    onClick={() => setPreferredQuality(opt.value)}
                    className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#fa2d48]/15 border-[#fa2d48]/50 text-[#fa2d48]'
                        : 'hover:opacity-90'
                    }`}
                    style={
                      !active
                        ? {
                            backgroundColor: 'var(--bg-card-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)'
                          }
                        : undefined
                    }
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="space-y-2">
            <label
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              全屏歌词流体背景渲染档位
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PERF_OPTIONS.map((opt) => {
                const active = performanceMode === opt.value
                return (
                  <button
                    key={opt.value}
                    onClick={() => setPerformanceMode(opt.value)}
                    className={`py-2 px-2.5 rounded-xl text-xs font-semibold border transition-colors ${
                      active
                        ? 'bg-[#fa2d48]/15 border-[#fa2d48]/50 text-[#fa2d48]'
                        : 'hover:opacity-90'
                    }`}
                    style={
                      !active
                        ? {
                            backgroundColor: 'var(--bg-card-subtle)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)'
                          }
                        : undefined
                    }
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Platform Integration Info */}
      {viewport.isDesktopElectron ? (
        <section
          className="rounded-2xl border p-4 sm:p-6 space-y-4"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)'
          }}
        >
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <Captions className="w-4 h-4 text-sky-500" />
              <h2 className="text-sm font-semibold">悬浮桌面歌词与 Windows 集成</h2>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => void toggleDesktopLyrics()}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                  desktopLyricsOpen
                    ? 'bg-[#fa2d48] text-white'
                    : 'hover:opacity-85'
                }`}
                style={
                  !desktopLyricsOpen
                    ? {
                        backgroundColor: 'var(--bg-pill)',
                        color: 'var(--text-primary)'
                      }
                    : undefined
                }
              >
                {desktopLyricsOpen ? '关闭桌面歌词' : '开启桌面歌词'}
              </button>

              {desktopLyricsOpen && (
                <button
                  onClick={() => void setDesktopLyricsLocked(!desktopLyricsLocked)}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium transition-opacity hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--bg-pill)',
                    color: 'var(--text-primary)'
                  }}
                >
                  {desktopLyricsLocked ? '解锁位置' : '锁定鼠标穿透'}
                </button>
              )}
            </div>
          </div>

          <div
            className="rounded-xl border p-4 space-y-2 text-xs"
            style={{
              backgroundColor: 'var(--bg-card-subtle)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)'
            }}
          >
            <div
              className="flex items-center gap-1.5 font-semibold mb-1"
              style={{ color: 'var(--text-primary)' }}
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span>已启用 Windows 原生控制与全局热键：</span>
            </div>
            <p>• 系统媒体中心（SMTC）：支持键盘多媒体键、蓝牙耳机切歌、Windows 音量浮窗与任务栏缩略图控制按钮</p>
            <p>
              • 全局播放 / 暂停：
              <kbd
                className="px-1.5 py-0.5 rounded font-mono ml-1"
                style={{ backgroundColor: 'var(--bg-pill)', color: 'var(--text-primary)' }}
              >
                Ctrl + Alt + Space
              </kbd>
            </p>
            <p>
              • 全局上一首 / 下一首：
              <kbd
                className="px-1.5 py-0.5 rounded font-mono ml-1"
                style={{ backgroundColor: 'var(--bg-pill)', color: 'var(--text-primary)' }}
              >
                Ctrl + Alt + ← / →
              </kbd>
            </p>
            <p>
              • 全局开关桌面悬浮歌词：
              <kbd
                className="px-1.5 py-0.5 rounded font-mono ml-1"
                style={{ backgroundColor: 'var(--bg-pill)', color: 'var(--text-primary)' }}
              >
                Ctrl + Alt + L
              </kbd>
            </p>
          </div>
        </section>
      ) : (
        <section
          className="rounded-2xl border p-4 sm:p-6 space-y-4"
          style={{
            backgroundColor: 'var(--bg-card)',
            borderColor: 'var(--border-subtle)'
          }}
        >
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-emerald-500" />
            <h2 className="text-sm font-semibold">安卓全机型适配与后台播放状态</h2>
          </div>

          <div
            className="rounded-xl border p-4 space-y-2 text-xs"
            style={{
              backgroundColor: 'var(--bg-card-subtle)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)'
            }}
          >
            <p>
              • 当前视口形态：
              <strong className="ml-1" style={{ color: 'var(--text-primary)' }}>
                {viewport.sizeClass.toUpperCase()} ({viewport.width} × {viewport.height} dp
                {viewport.isLandscapeShort ? ' · 横屏紧凑' : ''})
              </strong>
            </p>
            <p>
              • 系统安全区避让（Top / Right / Bottom / Left）：
              <span className="font-mono ml-1" style={{ color: 'var(--text-primary)' }}>
                {viewport.insets.top} / {viewport.insets.right} / {viewport.insets.bottom} /{' '}
                {viewport.insets.left} dp
              </span>
            </p>
            <p>
              • 后台媒体服务：已集成 Android Foreground Service + MediaSession，支持熄屏保活、通知栏封面/进度与蓝牙耳机切歌。
            </p>
          </div>
        </section>
      )}
    </div>
  )
}
