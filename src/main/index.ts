import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  protocol,
  session,
  shell,
  Tray,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { MeisourceRuntime } from './sourceRuntime';
import { NeteaseAdapter } from './neteaseAdapter';
import { openDesktopWebLogin } from './authWindows';
import { scanLocalDirectories } from './localLibrary';
import { DownloadManager } from './downloadManager';
import { PersistedUserSettings, SettingsStore } from './settingsStore';
import { getAudioMimeType, queryQqVipProfile, resolvePlayableStream } from './streamResolver';
import { decryptQqQrcHex } from './qrcDecrypt';
import type { AudioQuality, Track } from '@core/types/media';

let mainWindow: BrowserWindow | null = null;
let lyricsWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let sourceRuntime: MeisourceRuntime;
let neteaseAdapter: NeteaseAdapter;
let downloadManager: DownloadManager;
let settingsStore: SettingsStore;

const diagnosticLogs: string[] = [];
function logDiag(msg: string) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  diagnosticLogs.push(line);
  if (diagnosticLogs.length > 400) diagnosticLogs.shift();
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'qore-local',
    privileges: {
      standard: true,
      secure: true,
      stream: true,
      supportFetchAPI: true,
      corsEnabled: true,
      bypassCSP: true,
    },
  },
]);

function getResourcesDir(): string {
  return app.isPackaged ? path.join(process.resourcesPath) : path.join(__dirname, '..', 'resources');
}

function broadcastDesktopLyricsState() {
  const locked = settingsStore?.getAll().desktopLyricsLocked ?? false;
  const open = Boolean(lyricsWindow && !lyricsWindow.isDestroyed());
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('desktop-lyrics:state', { open, locked });
  }
}

function createDesktopLyricsWindow(): BrowserWindow {
  const locked = settingsStore?.getAll().desktopLyricsLocked ?? false;
  const win = new BrowserWindow({
    width: 680,
    height: 112,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    hasShadow: false,
    webPreferences: { nodeIntegration: false, contextIsolation: true },
  });

  if (locked) {
    win.setIgnoreMouseEvents(true, { forward: true });
  }

  const html = `<!DOCTYPE html><html><body style="margin:0;background:transparent;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh;font-family:-apple-system,'PingFang SC','Microsoft YaHei UI',sans-serif;-webkit-app-region:drag;user-select:none;text-align:center;padding:8px 18px;">
    <div id="line" style="font-size:24px;font-weight:800;color:#fff;text-shadow:0 2px 10px rgba(0,0,0,0.85),0 0 22px rgba(255,59,48,0.45);line-height:1.25;">Qore Music 桌面悬浮歌词</div>
    <div id="trans" style="font-size:14px;font-weight:600;color:rgba(255,255,255,0.86);text-shadow:0 1px 6px rgba(0,0,0,0.85);margin-top:4px;"></div>
  </body></html>`;
  win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  win.on('closed', () => {
    lyricsWindow = null;
    broadcastDesktopLyricsState();
  });
  return win;
}

function createTray() {
  const iconPath = path.join(getResourcesDir(), process.platform === 'win32' ? 'icon.ico' : 'icon.png');
  if (!fs.existsSync(iconPath)) return;
  try {
    const img = nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 });
    tray = new Tray(img);
    tray.setToolTip('Qore Music');
    tray.setContextMenu(
      Menu.buildFromTemplate([
        { label: '显示 Qore Music', click: () => mainWindow?.show() },
        { type: 'separator' },
        { label: '播放 / 暂停', click: () => mainWindow?.webContents.send('media:key', 'playpause') },
        { label: '下一首', click: () => mainWindow?.webContents.send('media:key', 'next') },
        { label: '上一首', click: () => mainWindow?.webContents.send('media:key', 'prev') },
        { type: 'separator' },
        {
          label: '桌面悬浮歌词',
          click: () => {
            if (lyricsWindow) {
              lyricsWindow.close();
            } else {
              lyricsWindow = createDesktopLyricsWindow();
              broadcastDesktopLyricsState();
            }
          },
        },
        { type: 'separator' },
        { label: '退出 Qore Music', click: () => app.quit() },
      ]),
    );
    tray.on('double-click', () => mainWindow?.show());
  } catch (err) {
    logDiag(`Tray init skipped: ${String(err)}`);
  }
}

function configureMediaStreamHeaders() {
  const urlFilters = {
    urls: [
      '*://*.qq.com/*',
      '*://*.gtimg.cn/*',
      '*://*.gtimg.com/*',
      '*://*.qpic.cn/*',
      '*://*.163.com/*',
      '*://*.126.net/*',
    ],
  };

  session.defaultSession.webRequest.onBeforeSendHeaders(urlFilters, (details, callback) => {
    const headers = { ...details.requestHeaders };
    const lowerUrl = details.url.toLowerCase();
    const rawOrigin = String(headers.Origin ?? headers.origin ?? '');
    const isNullOrFileOrigin = !rawOrigin || rawOrigin === 'null' || rawOrigin.startsWith('file://');

    if (
      lowerUrl.includes('.qq.com') ||
      lowerUrl.includes('.gtimg.') ||
      lowerUrl.includes('.qpic.cn')
    ) {
      headers.Referer = 'https://y.qq.com/';
      if (isNullOrFileOrigin) {
        delete headers.origin;
        headers.Origin = 'https://y.qq.com';
      }
    } else if (lowerUrl.includes('.163.com') || lowerUrl.includes('.126.net')) {
      headers.Referer = 'https://music.163.com/';
      if (isNullOrFileOrigin) {
        delete headers.origin;
        headers.Origin = 'https://music.163.com';
      }
    }
    callback({ requestHeaders: headers });
  });

  session.defaultSession.webRequest.onHeadersReceived(urlFilters, (details, callback) => {
    const responseHeaders: Record<string, string[]> = { ...(details.responseHeaders ?? {}) };
    // Normalize CORS headers so HTMLAudioElement (crossOrigin="anonymous") + Web Audio 10-band EQ never taint or mute
    for (const key of Object.keys(responseHeaders)) {
      const lk = key.toLowerCase();
      if (
        lk === 'access-control-allow-origin' ||
        lk === 'access-control-expose-headers' ||
        lk === 'access-control-allow-methods' ||
        lk === 'access-control-allow-headers'
      ) {
        delete responseHeaders[key];
      }
    }
    responseHeaders['Access-Control-Allow-Origin'] = ['*'];
    responseHeaders['Access-Control-Allow-Methods'] = ['GET, HEAD, POST, OPTIONS'];
    responseHeaders['Access-Control-Allow-Headers'] = ['*'];
    responseHeaders['Access-Control-Expose-Headers'] = ['Content-Length, Content-Range, Accept-Ranges'];
    callback({ responseHeaders });
  });
}

function handleLocalAudioProtocol(req: Request): Response {
  try {
    const urlObj = new URL(req.url);
    const rawFromUrl = req.url.replace(/^qore-local:\/\/file\//i, '').split('?')[0];
    const decodedPath = decodeURIComponent(rawFromUrl || urlObj.pathname.replace(/^\//, ''));
    if (!fs.existsSync(decodedPath)) {
      return new Response('Not Found', { status: 404 });
    }
    const stat = fs.statSync(decodedPath);
    const total = stat.size;
    const mime = getAudioMimeType(decodedPath);
    const rangeHeader = req.headers.get('range') || req.headers.get('Range');

    if (rangeHeader) {
      const m = /bytes=(\d*)-(\d*)/i.exec(rangeHeader);
      if (m) {
        const start = m[1] ? parseInt(m[1], 10) : 0;
        const end = m[2] ? Math.min(total - 1, parseInt(m[2], 10)) : total - 1;
        if (start >= 0 && start < total && start <= end) {
          const chunkLen = end - start + 1;
          const nodeStream = fs.createReadStream(decodedPath, { start, end });
          return new Response(Readable.toWeb(nodeStream) as unknown as ReadableStream, {
            status: 206,
            headers: {
              'Content-Type': mime,
              'Content-Length': String(chunkLen),
              'Content-Range': `bytes ${start}-${end}/${total}`,
              'Accept-Ranges': 'bytes',
              'Access-Control-Allow-Origin': '*',
            },
          });
        }
      }
    }

    const fullStream = fs.createReadStream(decodedPath);
    return new Response(Readable.toWeb(fullStream) as unknown as ReadableStream, {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Content-Length': String(total),
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*',
      },
    });
  } catch (err) {
    logDiag(`qore-local stream error: ${String(err)}`);
    return new Response('Internal Error', { status: 500 });
  }
}

function createWindow(): BrowserWindow {
  const isMac = process.platform === 'darwin';
  const captureMode = process.env.QORE_CAPTURE_MODE === '1';

  const win = new BrowserWindow({
    width: 1320,
    height: 840,
    minWidth: 960,
    minHeight: 640,
    show: false,
    backgroundColor: settingsStore?.getAll().isDark ? '#000000' : '#f2f2f7',
    icon: path.join(getResourcesDir(), process.platform === 'win32' ? 'icon.ico' : 'icon.png'),
    frame: isMac,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    ...(isMac ? { vibrancy: 'under-window', visualEffectState: 'active' } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webSecurity: true,
    },
  });

  if (process.env.VITE_DEV_SERVER_URL) {
    win.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist-renderer', 'index.html'));
  }

  win.once('ready-to-show', () => {
    win.show();
  });

  if (captureMode) {
    win.webContents.once('did-finish-load', async () => {
      const outDir = process.env.QORE_CAPTURE_DIR || path.join(__dirname, '..', 'captures');
      fs.mkdirSync(outDir, { recursive: true });
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const snap = async (name: string) => {
        await wait(550);
        const img = await win.webContents.capturePage();
        fs.writeFileSync(path.join(outDir, name), img.toPNG());
      };

      try {
        await wait(700);
        const suite = process.env.QORE_CAPTURE_SUITE || 'final';
        if (suite === 'final') {
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setTheme('light'); window.__qoreDebug?.setPlayerOpen(false); window.__qoreDebug?.setTab('home'); window.__qoreDebug?.setForcedLens(null); window.__qoreDebug?.setScrollTop(160);`);
          await snap('final_home_light.png');

          await win.webContents.executeJavaScript(`window.__qoreDebug?.setForcedLens({ index: 1.42, velocityX: 0.65 });`);
          await snap('final_home_light_lens.png');

          await win.webContents.executeJavaScript(`window.__qoreDebug?.setTheme('dark'); window.__qoreDebug?.setForcedLens({ index: 0.78, velocityX: 0.8 });`);
          await snap('final_home_dark_lens.png');
          await win.webContents.executeJavaScript(`window.__qoreDebug?.setForcedLens(null);`);

          await win.webContents.executeJavaScript(`window.__qoreDebug?.setPlayerOpen(true, 'none');`);
          await snap('final_player_centered.png');

          await win.webContents.executeJavaScript(`window.__qoreDebug?.setPlayerOpen(true, 'lyrics'); window.__qoreDebug?.setLyricDemoTime(18400);`);
          await snap('final_player_lyrics.png');

          await win.webContents.executeJavaScript(`window.__qoreDebug?.setPlayerOpen(true, 'queue');`);
          await snap('final_player_queue.png');

          await win.webContents.executeJavaScript(`window.__qoreDebug?.setPlayerOpen(false); window.__qoreDebug?.setTheme('light'); window.__qoreDebug?.setTab('find_music');`);
          await snap('final_explore.png');

          await win.webContents.executeJavaScript(`window.__qoreDebug?.setTab('library');`);
          await snap('final_library.png');

          await win.webContents.executeJavaScript(`window.__qoreDebug?.setTab('setting'); window.__qoreDebug?.setSettingsSection('equalizer');`);
          await snap('final_settings_eq.png');

          await win.webContents.executeJavaScript(`window.__qoreDebug?.setSettingsSection('about'); window.__qoreDebug?.setDialogOpen(true);`);
          await snap('final_about_update.png');
        }
      } finally {
        app.quit();
      }
    });
  }

  win.on('maximize', () => win.webContents.send('window:maximized', true));
  win.on('unmaximize', () => win.webContents.send('window:maximized', false));

  return win;
}

function registerIpc() {
  ipcMain.handle('window:minimize', () => mainWindow?.minimize());
  ipcMain.handle('window:toggle-maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    }
    mainWindow.maximize();
    return true;
  });
  ipcMain.handle('window:close', () => mainWindow?.close());
  ipcMain.handle('window:is-maximized', () => mainWindow?.isMaximized() ?? false);
  ipcMain.handle('system:dark-theme', () => nativeTheme.shouldUseDarkColors);
  ipcMain.handle('system:open-external', (_e, url: string) => shell.openExternal(url));
  ipcMain.handle('system:clear-cache', async () => {
    await session.defaultSession.clearCache().catch(() => {});
    logDiag('Cleared session HTTP & image cache');
    return true;
  });
  ipcMain.handle('logs:list', () => [...diagnosticLogs]);

  // Persistent user settings & local library state
  ipcMain.handle('settings:get', () => settingsStore.getAll());
  ipcMain.handle('settings:patch', (_e, patch: Partial<PersistedUserSettings>) => settingsStore.patch(patch));

  ipcMain.handle('dev:capture-page', async (_event, filePath: string) => {
    if (!mainWindow) return false;
    const image = await mainWindow.webContents.capturePage();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, image.toPNG());
    return true;
  });

  // Unified audio stream resolver (.meisource + QQ VIP direct vkey + NetEase + cross-source fallback)
  ipcMain.handle('media:resolve-stream', async (_e, track: Track, quality: AudioQuality) => {
    return resolvePlayableStream(track, quality, sourceRuntime, neteaseAdapter, logDiag);
  });

  // Unified lyrics resolver (supports QQ .meisource text + 3DES QRC decryption, NetEase YRC/LRC, local sidecar .lrc/.ttml, and cross-source fallback)
  ipcMain.handle('media:resolve-lyrics', async (_e, track: Track) => {
    // 1. Local sidecar .ttml / .lrc file next to audio file
    if (track.localPath) {
      const ext = path.extname(track.localPath);
      const base = track.localPath.slice(0, track.localPath.length - ext.length);
      const ttmlPath = `${base}.ttml`;
      const lrcPath = `${base}.lrc`;
      if (fs.existsSync(ttmlPath)) {
        return { ttml: fs.readFileSync(ttmlPath, 'utf8') };
      }
      if (fs.existsSync(lrcPath)) {
        return { lrc: fs.readFileSync(lrcPath, 'utf8') };
      }
    }

    const extractQqLyricPayload = (lyr: any) => {
      if (!lyr || typeof lyr !== 'object') return null;
      const ttml = typeof lyr.ttml === 'string' ? lyr.ttml : '';
      const qrc =
        typeof lyr.qrc === 'string' && lyr.qrc
          ? lyr.qrc
          : typeof lyr.encodedQrc === 'string' && lyr.encodedQrc
            ? decryptQqQrcHex(lyr.encodedQrc) || ''
            : '';
      const lrc = String(lyr.lrc ?? lyr.lyric ?? lyr.text ?? '').trim();
      const tlyric = String(lyr.translation ?? lyr.tlyric ?? '').trim();
      const romalrc =
        typeof lyr.romanization === 'string' && lyr.romanization
          ? lyr.romanization
          : typeof lyr.romalrc === 'string' && lyr.romalrc
            ? lyr.romalrc
            : typeof lyr.encodedRomanization === 'string' && lyr.encodedRomanization
              ? decryptQqQrcHex(lyr.encodedRomanization) || ''
              : '';
      if (!ttml && !qrc && !lrc) return null;
      return { ttml, qrc, lrc, tlyric, romalrc };
    };

    const keyword = `${track.title} ${track.artists.map((a) => a.name).join(' ')}`.trim();

    if (track.providerId === 'netease') {
      const lyr = await neteaseAdapter.getLyrics(track.id).catch(() => null);
      if (lyr && (lyr.yrc?.trim() || lyr.lrc?.trim())) {
        return lyr;
      }
      if (keyword) {
        try {
          const searchRes: any = await sourceRuntime.invoke('qqmusic', 'catalog.search', {
            query: keyword,
            type: 'track',
            offset: 0,
            limit: 5,
          });
          const first = searchRes?.items?.[0]?.track ?? searchRes?.items?.[0];
          const mid = first?.trackId ?? first?.id;
          if (mid) {
            const qqLyr = await sourceRuntime.invoke('qqmusic', 'lyrics.get', { trackId: String(mid) });
            const parsed = extractQqLyricPayload(qqLyr);
            if (parsed) return parsed;
          }
        } catch {}
      }
      return null;
    }

    // Primary QQ Music or custom .meisource lyrics
    if (track.providerId && track.providerId !== 'local') {
      try {
        const rawLyr: any = await sourceRuntime.invoke(track.providerId, 'lyrics.get', { trackId: track.id });
        const parsed = extractQqLyricPayload(rawLyr);
        if (parsed) return parsed;
      } catch {}
    }

    // Cross-source lyric fallback via NetEase
    if (keyword) {
      try {
        const cands = await neteaseAdapter.searchTracks(keyword, 5);
        if (cands[0]) {
          const neLyr = await neteaseAdapter.getLyrics(cands[0].id);
          if (neLyr && (neLyr.yrc?.trim() || neLyr.lrc?.trim())) {
            return neLyr;
          }
        }
      } catch {}
    }

    return null;
  });

  // QQ Music VIP profile & membership detector
  ipcMain.handle('qqmusic:vip-profile', () => queryQqVipProfile(sourceRuntime));

  // .meisource runtime
  ipcMain.handle('sources:list', () => sourceRuntime.listPlugins());
  ipcMain.handle('sources:import', async () => {
    const res = await dialog.showOpenDialog({
      title: '导入 .meisource 音源包',
      filters: [{ name: 'MeiloX Source', extensions: ['meisource', 'zip'] }],
      properties: ['openFile'],
    });
    if (res.canceled || !res.filePaths[0]) return null;
    logDiag(`Imported source: ${res.filePaths[0]}`);
    return sourceRuntime.importMeisource(res.filePaths[0]);
  });
  ipcMain.handle('sources:toggle', (_e, providerId: string, enabled: boolean) =>
    sourceRuntime.setPluginEnabled(providerId, enabled),
  );
  ipcMain.handle('sources:remove', (_e, providerId: string) => sourceRuntime.removePlugin(providerId));
  ipcMain.handle('sources:update-config', (_e, providerId: string, patch: Record<string, string>) =>
    sourceRuntime.updateConfig(providerId, patch),
  );
  ipcMain.handle('sources:invoke', async (_e, providerId: string, op: string, params: Record<string, unknown>) => {
    logDiag(`source.invoke ${providerId}/${op}`);
    return sourceRuntime.invoke(providerId, op, params);
  });

  // Web login windows (QQ Music & NetEase)
  ipcMain.handle('auth:web-login', async (_e, provider: 'qqmusic' | 'netease') => {
    const result = await openDesktopWebLogin(provider, mainWindow);
    if (result.success) {
      if (provider === 'netease') {
        await neteaseAdapter.setCookieAndFetchProfile(result.cookie);
      } else {
        sourceRuntime.updateConfig('qqmusic', {
          cookie: result.cookie,
          ...(result.uin ? { uin: result.uin } : {}),
        });
        await sourceRuntime
          .invoke('qqmusic', 'feature.invoke', {
            feature: 'login',
            action: 'importCookie',
            parameters: { cookie: result.cookie },
          })
          .catch(() => {});
      }
      logDiag(`Desktop web login succeeded for ${provider}`);
    }
    return result;
  });

  // NetEase direct adapter (search, toplists, playlists, user library, liked songs, albums, artists, cloud, stream)
  ipcMain.handle('netease:session', () => neteaseAdapter.ensureSessionProfile());
  ipcMain.handle('netease:set-cookie', async (_e, cookie: string) => {
    await neteaseAdapter.setCookieAndFetchProfile(cookie);
    return true;
  });
  ipcMain.handle('netease:logout', () => {
    neteaseAdapter.logout();
    return true;
  });
  ipcMain.handle('netease:search', (_e, keyword: string) => neteaseAdapter.searchTracks(keyword));
  ipcMain.handle('netease:toplists', () => neteaseAdapter.getToplists());
  ipcMain.handle('netease:playlist', (_e, id: string) => neteaseAdapter.getPlaylistDetail(id));
  ipcMain.handle('netease:user-playlists', () => neteaseAdapter.getUserPlaylists());
  ipcMain.handle('netease:liked-tracks', () => neteaseAdapter.getLikedTracks());
  ipcMain.handle('netease:like-track', (_e, id: string, like: boolean) => neteaseAdapter.likeTrack(id, like));
  ipcMain.handle('netease:saved-albums', () => neteaseAdapter.getSavedAlbums());
  ipcMain.handle('netease:followed-artists', () => neteaseAdapter.getFollowedArtists());
  ipcMain.handle('netease:album-detail', (_e, id: string) => neteaseAdapter.getAlbumDetail(id));
  ipcMain.handle('netease:artist-detail', (_e, id: string) => neteaseAdapter.getArtistDetail(id));
  ipcMain.handle('netease:cloud-tracks', () => neteaseAdapter.getCloudTracks());
  ipcMain.handle('netease:lyrics', (_e, id: string) => neteaseAdapter.getLyrics(id));
  ipcMain.handle('netease:comments', (_e, id: string) => neteaseAdapter.getComments(id));
  ipcMain.handle('netease:play-url', (_e, id: string, quality?: AudioQuality) =>
    neteaseAdapter.resolvePlayUrl(id, quality),
  );

  // Local music library
  ipcMain.handle('local:pick-folder', async () => {
    const res = await dialog.showOpenDialog({
      title: '选择本地音乐目录',
      properties: ['openDirectory'],
    });
    return res.canceled ? null : res.filePaths[0] ?? null;
  });
  ipcMain.handle('local:scan', (_e, dirs: string[]) => {
    const tracks = scanLocalDirectories(dirs);
    logDiag(`Local scan found ${tracks.length} tracks across ${dirs.length} dirs`);
    return tracks;
  });

  // Downloads
  ipcMain.handle('download:list', () => downloadManager.listTasks());
  ipcMain.handle('download:dir', () => downloadManager.getDirectory());
  ipcMain.handle('download:pick-dir', async () => {
    const res = await dialog.showOpenDialog({ title: '选择下载保存目录', properties: ['openDirectory'] });
    if (res.canceled || !res.filePaths[0]) return null;
    downloadManager.setDirectory(res.filePaths[0]);
    return res.filePaths[0];
  });
  ipcMain.handle('download:start', (_e, track: Track, url: string, quality: AudioQuality) =>
    downloadManager.downloadTrack(track, url, quality),
  );
  ipcMain.handle('download:remove', (_e, id: string) => {
    downloadManager.removeTask(id);
    return true;
  });

  // Desktop floating lyrics
  ipcMain.handle('desktop-lyrics:status', () => ({
    open: Boolean(lyricsWindow && !lyricsWindow.isDestroyed()),
    locked: settingsStore.getAll().desktopLyricsLocked,
  }));
  ipcMain.handle('desktop-lyrics:toggle', (_e, open?: boolean) => {
    const shouldOpen = open ?? !lyricsWindow;
    if (shouldOpen && !lyricsWindow) {
      lyricsWindow = createDesktopLyricsWindow();
      broadcastDesktopLyricsState();
      return true;
    }
    if (!shouldOpen && lyricsWindow) {
      lyricsWindow.close();
      lyricsWindow = null;
      broadcastDesktopLyricsState();
      return false;
    }
    return Boolean(lyricsWindow);
  });
  ipcMain.handle('desktop-lyrics:set-lock', (_e, locked: boolean) => {
    settingsStore.patch({ desktopLyricsLocked: locked });
    if (lyricsWindow && !lyricsWindow.isDestroyed()) {
      lyricsWindow.setIgnoreMouseEvents(locked, { forward: true });
    }
    broadcastDesktopLyricsState();
    return locked;
  });
  ipcMain.on('desktop-lyrics:update', (_e, payload: { line: string; translation?: string }) => {
    if (!lyricsWindow || lyricsWindow.isDestroyed()) return;
    lyricsWindow.webContents
      .executeJavaScript(
        `document.getElementById('line').textContent=${JSON.stringify(payload.line || 'Qore Music')};document.getElementById('trans').textContent=${JSON.stringify(payload.translation || '')};`,
      )
      .catch(() => {});
  });
}

app.whenReady().then(() => {
  configureMediaStreamHeaders();
  protocol.handle('qore-local', handleLocalAudioProtocol);

  settingsStore = new SettingsStore();
  sourceRuntime = new MeisourceRuntime(getResourcesDir());
  neteaseAdapter = new NeteaseAdapter();
  downloadManager = new DownloadManager();
  logDiag(`Qore Music Desktop v1.2.0 initialized. Loaded ${sourceRuntime.listPlugins().length} .meisource plugin(s).`);

  registerIpc();
  mainWindow = createWindow();

  if (process.env.QORE_CAPTURE_MODE !== '1') {
    createTray();
    try {
      globalShortcut.register('MediaPlayPause', () => mainWindow?.webContents.send('media:key', 'playpause'));
      globalShortcut.register('MediaNextTrack', () => mainWindow?.webContents.send('media:key', 'next'));
      globalShortcut.register('MediaPreviousTrack', () => mainWindow?.webContents.send('media:key', 'prev'));
    } catch {}
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      mainWindow = createWindow();
    }
  });
});

app.on('will-quit', () => {
  globalShortcut.unregisterAll();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
