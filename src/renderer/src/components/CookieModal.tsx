import React, { useState } from 'react'
import { X, QrCode, KeyRound, Trash2, ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import { usePlayerStore } from '@renderer/store/player-store'
import { isAndroidNative } from '@mobile/platform-env'

interface CookieModalProps {
  open: boolean
  onClose: () => void
}

export const CookieModal: React.FC<CookieModalProps> = ({ open, onClose }) => {
  const [cookieInput, setCookieInput] = useState('')
  const [showManual, setShowManual] = useState(false)
  const account = usePlayerStore((s) => s.account)
  const isLoggingIn = usePlayerStore((s) => s.isLoggingIn)
  const themeMode = usePlayerStore((s) => s.themeMode)
  const openQrLogin = usePlayerStore((s) => s.openQrLogin)
  const setCookie = usePlayerStore((s) => s.setCookie)
  const clearCookie = usePlayerStore((s) => s.clearCookie)

  const isLight = themeMode === 'light'
  const isAndroid = isAndroidNative()

  if (!open) return null

  const handleQrLogin = async () => {
    const ok = await openQrLogin()
    if (ok) {
      onClose()
    }
  }

  const handleSave = async () => {
    if (!cookieInput.trim()) return
    await setCookie(cookieInput.trim())
    setCookieInput('')
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-md safe-px-4 safe-pt-3 safe-pb-3">
      <div
        className="w-full max-w-lg max-h-[calc(100dvh-var(--qore-sat)-var(--qore-sab)-24px)] rounded-2xl border shadow-2xl overflow-y-auto transition-colors"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          color: 'var(--text-primary)'
        }}
      >
        <div
          className="sticky top-0 z-10 flex items-center justify-between px-5 py-3.5 border-b backdrop-blur-xl"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)'
          }}
        >
          <div className="flex items-center gap-2.5">
            <QrCode className="w-4 h-4 text-[#fa2d48]" />
            <h2 className="text-sm font-semibold">连接 QQ 音乐账号</h2>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center hover:opacity-80 transition-opacity"
            style={{
              backgroundColor: 'var(--bg-pill)',
              color: 'var(--text-secondary)'
            }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {account.loggedIn && (
            <div className="flex items-center justify-between p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <div className="flex items-center gap-3">
                {account.avatarUrl ? (
                  <img
                    src={account.avatarUrl}
                    alt={account.nickname}
                    className="w-10 h-10 rounded-full object-cover border"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                ) : (
                  <div className="w-10 h-10 rounded-full bg-emerald-500/20 flex items-center justify-center text-sm font-bold text-emerald-500">
                    QQ
                  </div>
                )}
                <div>
                  <div className="text-xs font-semibold">{account.nickname}</div>
                  <div
                    className={`text-[11px] mt-0.5 ${
                      isLight ? 'text-emerald-700' : 'text-emerald-300/80'
                    }`}
                  >
                    已同步歌单与会员音质权益
                  </div>
                </div>
              </div>

              <button
                onClick={async () => {
                  await clearCookie()
                  onClose()
                }}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#fa2d48] hover:bg-[#fa2d48]/10 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                退出登录
              </button>
            </div>
          )}

          <div
            className="rounded-xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-subtle)'
            }}
          >
            <div
              className="text-xs leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              {isAndroid ? (
                <>
                  点击下方按钮将打开{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>
                    内置 QQ 音乐授权登录页
                  </strong>
                  ，支持手机 QQ 一键授权或扫码登录，成功后会自动捕获凭证并同步「我喜欢」与歌单。
                </>
              ) : (
                <>
                  点击下方按钮将弹出官方登录窗口，支持{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>手机 QQ 或微信扫码</strong>
                  。扫码成功后窗口会自动关闭并同步你的「我喜欢」与歌单。
                </>
              )}
            </div>
            <button
              onClick={handleQrLogin}
              disabled={isLoggingIn}
              className="w-full h-10 rounded-xl bg-gradient-to-r from-[#fa2d48] to-[#ec4899] hover:brightness-110 disabled:opacity-50 text-xs font-semibold text-white transition-all flex items-center justify-center gap-2 shadow-lg shadow-pink-500/20"
            >
              {isLoggingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>等待登录授权完成...</span>
                </>
              ) : (
                <>
                  <QrCode className="w-4 h-4" />
                  <span>
                    {isAndroid ? '打开内置 QQ 音乐登录页（推荐）' : '一键扫码登录 QQ 音乐（推荐）'}
                  </span>
                </>
              )}
            </button>
          </div>

          <div
            className="border-t pt-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <button
              onClick={() => setShowManual((v) => !v)}
              className="w-full flex items-center justify-between text-xs hover:opacity-100 opacity-75 transition-opacity py-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span className="flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5" />
                备选方式：手动粘贴浏览器 Cookie
              </span>
              {showManual ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>

            {showManual && (
              <div className="mt-3 space-y-3">
                <textarea
                  value={cookieInput}
                  onChange={(e) => setCookieInput(e.target.value)}
                  placeholder="粘贴 y.qq.com 请求头中包含 uin=...; qm_keyst=... 的完整 Cookie"
                  rows={3}
                  className="w-full rounded-xl border focus:border-[#fa2d48]/70 focus:outline-none px-3.5 py-2.5 text-xs resize-none font-mono"
                  style={{
                    backgroundColor: 'var(--bg-input)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)'
                  }}
                />
                <div className="flex justify-end">
                  <button
                    onClick={handleSave}
                    disabled={!cookieInput.trim()}
                    className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#fa2d48] hover:bg-[#ff3b58] disabled:opacity-40 text-white transition-colors"
                  >
                    保存 Cookie
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
