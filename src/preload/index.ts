import { contextBridge, ipcRenderer } from 'electron'
import type {
  AudioQuality,
  DesktopLyricSyncPayload,
  PlaylistSummary,
  QppleBridgeAPI,
  SystemMediaCommand,
  Track
} from '@shared/types'

export interface DesktopLyricsExtraAPI {
  onPayload: (cb: (payload: DesktopLyricSyncPayload) => void) => () => void
  setTempIgnoreMouse: (ignore: boolean) => void
  sendCommand: (cmd: SystemMediaCommand) => void
}

const api: QppleBridgeAPI & { desktopLyricsOverlay: DesktopLyricsExtraAPI } = {
  window: {
    minimize: () => ipcRenderer.invoke('window:minimize'),
    maximize: () => ipcRenderer.invoke('window:maximize'),
    close: () => ipcRenderer.invoke('window:close'),
    isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
    toggleMiniMode: (enable?: boolean) =>
      ipcRenderer.invoke('window:toggleMiniMode', enable)
  },
  qqmusic: {
    search: (keyword: string, limit?: number) =>
      ipcRenderer.invoke('qqmusic:search', keyword, limit),
    getPlayUrl: (track: Track, quality?: AudioQuality) =>
      ipcRenderer.invoke('qqmusic:getPlayUrl', track, quality),
    getRecommendPlaylists: () => ipcRenderer.invoke('qqmusic:getRecommendPlaylists'),
    getTopLists: () => ipcRenderer.invoke('qqmusic:getTopLists'),
    getPlaylistDetail: (id: string, kind?: PlaylistSummary['kind']) =>
      ipcRenderer.invoke('qqmusic:getPlaylistDetail', id, kind),
    getUserPlaylists: () => ipcRenderer.invoke('qqmusic:getUserPlaylists'),
    openQrLogin: () => ipcRenderer.invoke('qqmusic:openQrLogin'),
    setCookie: (cookie: string) => ipcRenderer.invoke('qqmusic:setCookie', cookie),
    clearCookie: () => ipcRenderer.invoke('qqmusic:clearCookie'),
    getAccount: () => ipcRenderer.invoke('qqmusic:getAccount')
  },
  lyrics: {
    fetch: (track: Track) => ipcRenderer.invoke('lyrics:fetch', track)
  },
  fallback: {
    listPlugins: () => ipcRenderer.invoke('fallback:listPlugins'),
    importFromFile: () => ipcRenderer.invoke('fallback:importFromFile'),
    importFromCode: (code: string, filenameHint?: string) =>
      ipcRenderer.invoke('fallback:importFromCode', code, filenameHint),
    importFromUrl: (url: string) => ipcRenderer.invoke('fallback:importFromUrl', url),
    setEnabled: (id: string, enabled: boolean) =>
      ipcRenderer.invoke('fallback:setEnabled', id, enabled),
    remove: (id: string) => ipcRenderer.invoke('fallback:remove', id)
  },
  desktopLyrics: {
    toggle: (enable?: boolean) => ipcRenderer.invoke('desktopLyrics:toggle', enable),
    setLocked: (locked: boolean) =>
      ipcRenderer.invoke('desktopLyrics:setLocked', locked),
    getState: () => ipcRenderer.invoke('desktopLyrics:getState'),
    sync: (payload: DesktopLyricSyncPayload) => {
      ipcRenderer.send('desktopLyrics:sync', payload)
    },
    onStateChange: (cb) => {
      const handler = (_e: unknown, state: { open: boolean; locked: boolean }) =>
        cb(state)
      ipcRenderer.on('desktopLyrics:state', handler)
      return () => ipcRenderer.removeListener('desktopLyrics:state', handler)
    }
  },
  desktopLyricsOverlay: {
    onPayload: (cb) => {
      const handler = (_e: unknown, payload: DesktopLyricSyncPayload) => cb(payload)
      ipcRenderer.on('desktopLyrics:payload', handler)
      return () => ipcRenderer.removeListener('desktopLyrics:payload', handler)
    },
    setTempIgnoreMouse: (ignore: boolean) => {
      ipcRenderer.send('desktopLyrics:tempIgnoreMouse', ignore)
    },
    sendCommand: (cmd: SystemMediaCommand) => {
      ipcRenderer.send('desktopLyrics:command', cmd)
    }
  },
  system: {
    updatePlaybackState: (isPlaying: boolean) => {
      ipcRenderer.send('system:updatePlaybackState', isPlaying)
    },
    onMediaCommand: (cb) => {
      const handler = (_e: unknown, cmd: SystemMediaCommand) => cb(cmd)
      ipcRenderer.on('system:mediaCommand', handler)
      return () => ipcRenderer.removeListener('system:mediaCommand', handler)
    }
  }
}

contextBridge.exposeInMainWorld('qppleAPI', api)
