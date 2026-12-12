import { registerPlugin, type PluginListenerHandle } from '@capacitor/core'

export interface NativeInsetsPayload {
  top: number
  right: number
  bottom: number
  left: number
  ime: number
}

export interface SystemInsetsPlugin {
  getInsets(): Promise<NativeInsetsPayload>
  setSystemBarStyle(options: { isLight: boolean }): Promise<void>
  addListener(
    eventName: 'insetsChanged',
    listenerFunc: (insets: NativeInsetsPayload) => void
  ): Promise<PluginListenerHandle>
}

export interface QqLoginPlugin {
  openLogin(): Promise<{ cookie: string | null }>
}

export type NativeMediaAction = 'play' | 'pause' | 'prev' | 'next' | 'seek'

export interface MediaPlaybackMetadata {
  title: string
  artist: string
  album: string
  coverUrl: string
  durationMs: number
}

export interface MediaPlaybackStatePayload {
  isPlaying: boolean
  positionMs: number
  durationMs: number
}

export interface MediaPlaybackPlugin {
  updateMetadata(options: MediaPlaybackMetadata): Promise<void>
  updatePlaybackState(options: MediaPlaybackStatePayload): Promise<void>
  stop(): Promise<void>
  addListener(
    eventName: 'mediaAction',
    listenerFunc: (payload: { action: NativeMediaAction; positionMs?: number }) => void
  ): Promise<PluginListenerHandle>
}

export const SystemInsets = registerPlugin<SystemInsetsPlugin>('SystemInsets', {
  web: async () => ({
    async getInsets() {
      return { top: 0, right: 0, bottom: 0, left: 0, ime: 0 }
    },
    async setSystemBarStyle() {
      // No-op on web
    },
    async addListener() {
      return { remove: async () => {} }
    }
  })
})

export const QqLogin = registerPlugin<QqLoginPlugin>('QqLogin', {
  web: async () => ({
    async openLogin() {
      return { cookie: null }
    }
  })
})

export const MediaPlayback = registerPlugin<MediaPlaybackPlugin>('MediaPlayback', {
  web: async () => ({
    async updateMetadata() {},
    async updatePlaybackState() {},
    async stop() {},
    async addListener() {
      return { remove: async () => {} }
    }
  })
})
