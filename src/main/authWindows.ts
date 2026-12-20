import { BrowserWindow, Cookie } from 'electron';

export interface WebLoginResult {
  success: boolean;
  provider: 'qqmusic' | 'netease';
  cookie: string;
  uin?: string;
}

function domainPriority(domain: string | undefined, provider: 'qqmusic' | 'netease'): number {
  const d = (domain ?? '').toLowerCase().replace(/^\./, '');
  if (provider === 'qqmusic') {
    if (d === 'y.qq.com' || d.endsWith('.y.qq.com')) return 3;
    if (d === 'u.y.qq.com') return 3;
    if (d === 'qq.com') return 2;
    return 1;
  }
  if (d === 'music.163.com' || d.endsWith('.music.163.com')) return 3;
  if (d === '163.com') return 2;
  return 1;
}

function buildDeduplicatedCookieMap(cookies: Cookie[], provider: 'qqmusic' | 'netease'): Map<string, string> {
  const best = new Map<string, { value: string; prio: number }>();
  for (const c of cookies) {
    const val = (c.value ?? '').trim();
    if (!c.name || !val) continue;
    const prio = domainPriority(c.domain, provider);
    const existing = best.get(c.name);
    if (!existing || prio >= existing.prio) {
      best.set(c.name, { value: val, prio });
    }
  }
  return new Map(Array.from(best.entries()).map(([k, v]) => [k, v.value]));
}

/**
 * Opens an isolated Electron desktop login window for QQ Music or NetEase Cloud Music
 * (supports QQ, WeChat, QR code, and phone/email web login) and automatically extracts
 * deduplicated, domain-prioritized authenticated session cookies.
 */
export function openDesktopWebLogin(
  provider: 'qqmusic' | 'netease',
  parent?: BrowserWindow | null,
): Promise<WebLoginResult> {
  return new Promise((resolve) => {
    const partition = `persist:qore-login-${provider}`;
    const loginWin = new BrowserWindow({
      width: 980,
      height: 700,
      parent: parent ?? undefined,
      modal: false,
      title: provider === 'qqmusic' ? 'QQ 音乐登录（支持 QQ / 微信扫码）' : '网易云音乐登录（支持 QQ / 微信 / 扫码）',
      autoHideMenuBar: true,
      webPreferences: {
        partition,
        nodeIntegration: false,
        contextIsolation: true,
      },
    });

    const targetUrl = provider === 'qqmusic' ? 'https://y.qq.com/' : 'https://music.163.com/';
    let resolved = false;
    let settling = false;

    const collectProviderCookies = async () => {
      const domainFilter = provider === 'qqmusic' ? 'qq.com' : '163.com';
      const cookies = await loginWin.webContents.session.cookies.get({});
      const relevant = cookies.filter((c) => (c.domain ?? '').toLowerCase().includes(domainFilter));
      return buildDeduplicatedCookieMap(relevant, provider);
    };

    const checkCookies = async () => {
      if (resolved || settling || loginWin.isDestroyed()) return;
      try {
        const map = await collectProviderCookies();

        if (provider === 'netease' && map.get('MUSIC_U')) {
          settling = true;
          await new Promise((r) => setTimeout(r, 450));
          if (resolved || loginWin.isDestroyed()) return;
          const finalMap = await collectProviderCookies();
          resolved = true;
          const cookieStr = Array.from(finalMap.entries())
            .map(([k, v]) => `${k}=${v}`)
            .join('; ');
          loginWin.close();
          resolve({ success: true, provider, cookie: cookieStr });
        } else if (
          provider === 'qqmusic' &&
          (map.get('qm_keyst') || map.get('qqmusic_key')) &&
          (map.get('uin') || map.get('wxuin') || map.get('qqmusic_uin') || map.get('p_uin'))
        ) {
          settling = true;
          // Allow y.qq.com final callback cookies (login_type, qqmusic_key, wxuin) to settle
          await new Promise((r) => setTimeout(r, 550));
          if (resolved || loginWin.isDestroyed()) return;
          const finalMap = await collectProviderCookies();
          resolved = true;
          const isWechat =
            finalMap.get('login_type') === '2' ||
            (finalMap.get('qm_keyst') || finalMap.get('qqmusic_key') || '').startsWith('W_X');
          const rawUinCandidate = isWechat
            ? finalMap.get('wxuin') || finalMap.get('qqmusic_uin') || finalMap.get('uin') || ''
            : finalMap.get('qqmusic_uin') || finalMap.get('uin') || finalMap.get('p_uin') || finalMap.get('wxuin') || '';
          const rawUin = rawUinCandidate.replace(/^[oO]0*/, '');
          const cookieStr = Array.from(finalMap.entries())
            .map(([k, v]) => `${k}=${v}`)
            .join('; ');
          loginWin.close();
          resolve({ success: true, provider, cookie: cookieStr, uin: rawUin });
        }
      } catch {
        settling = false;
      }
    };

    const interval = setInterval(checkCookies, 1200);
    loginWin.webContents.on('did-navigate', checkCookies);
    loginWin.webContents.on('did-navigate-in-page', checkCookies);

    loginWin.on('closed', () => {
      clearInterval(interval);
      if (!resolved) {
        resolved = true;
        resolve({ success: false, provider, cookie: '' });
      }
    });

    loginWin.loadURL(targetUrl);
  });
}
