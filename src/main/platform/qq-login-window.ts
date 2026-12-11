import { BrowserWindow, session } from 'electron'

const LOGIN_PARTITION = 'persist:qqmusic-auth'

/**
 * Opens an embedded y.qq.com login window that automatically triggers the official
 * QQ / WeChat QR login modal, captures authenticated cookies upon scan completion,
 * and auto-closes.
 */
export async function openQqQrLoginWindow(
  parentWindow: BrowserWindow | null
): Promise<string | null> {
  const ses = session.fromPartition(LOGIN_PARTITION)
  await ses.clearStorageData({ storages: ['cookies'] })

  return new Promise<string | null>((resolve) => {
    let resolved = false

    const loginWin = new BrowserWindow({
      width: 960,
      height: 680,
      parent: parentWindow ?? undefined,
      modal: false,
      autoHideMenuBar: true,
      title: '扫码登录 QQ 音乐（支持 QQ / 微信扫码，登录成功后自动同步并关闭）',
      backgroundColor: '#ffffff',
      webPreferences: {
        session: ses,
        nodeIntegration: false,
        contextIsolation: true
      }
    })

    const finish = (cookieStr: string | null) => {
      if (resolved) return
      resolved = true
      clearInterval(pollTimer)
      if (!loginWin.isDestroyed()) {
        loginWin.close()
      }
      resolve(cookieStr)
    }

    const checkAuthCookies = async () => {
      if (resolved || loginWin.isDestroyed()) return
      try {
        const allCookies = await ses.cookies.get({})
        const qqCookies = allCookies.filter(
          (c) => Boolean(c.domain?.endsWith('qq.com')) && Boolean(c.value)
        )
        const hasKey = qqCookies.some(
          (c) =>
            (c.name === 'qm_keyst' || c.name === 'qqmusic_key') &&
            c.value.length > 10
        )
        const hasUin = qqCookies.some(
          (c) =>
            (c.name === 'uin' ||
              c.name === 'wxuin' ||
              c.name === 'p_uin' ||
              c.name === 'euin') &&
            c.value !== '0'
        )

        if (hasKey && hasUin) {
          // Deduplicate cookie names preferring y.qq.com / .y.qq.com over broader .qq.com
          const map = new Map<string, string>()
          for (const c of qqCookies) {
            if (!map.has(c.name) || c.domain?.includes('y.qq.com')) {
              map.set(c.name, c.value)
            }
          }
          const serialized = Array.from(map.entries())
            .map(([k, v]) => `${k}=${v}`)
            .join('; ')
          finish(serialized)
        }
      } catch {
        // Ignore transient cookie read error
      }
    }

    const pollTimer = setInterval(() => {
      void checkAuthCookies()
    }, 1000)

    ses.cookies.on('changed', () => {
      void checkAuthCookies()
    })

    loginWin.webContents.on('did-finish-load', () => {
      // Automatically click the top-right "登录" link on y.qq.com so QR modal pops right up
      loginWin.webContents
        .executeJavaScript(
          `
          setTimeout(() => {
            const btn = document.querySelector('.top_login__link, .mod_top_login a');
            if (btn && typeof btn.click === 'function') btn.click();
          }, 600);
        `
        )
        .catch(() => {})
    })

    loginWin.on('closed', () => {
      finish(null)
    })

    void loginWin.loadURL('https://y.qq.com/')
  })
}
