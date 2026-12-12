import { useEffect } from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import { isAndroidNative } from '@mobile/platform-env'
import { usePlayerStore } from '@renderer/store/player-store'

interface BackHandlerOptions {
  cookieModalOpen: boolean
  onCloseCookieModal: () => void
}

/**
 * Handles Android hardware/gesture back button in strict overlay/navigation priority:
 * 1) CookieModal -> 2) QueueDrawer -> 3) FullscreenLyricsView ->
 * 4) Playlist detail -> previous tab -> 5) Non-discover tab -> discover ->
 * 6) Minimize app to background so music keeps playing.
 */
export function useAndroidBackHandler({
  cookieModalOpen,
  onCloseCookieModal
}: BackHandlerOptions): void {
  useEffect(() => {
    if (!isAndroidNative()) return

    const handlePromise = CapacitorApp.addListener('backButton', () => {
      if (cookieModalOpen) {
        onCloseCookieModal()
        return
      }

      const state = usePlayerStore.getState()
      if (state.isQueueOpen) {
        state.setQueueOpen(false)
        return
      }

      if (state.isFullscreenLyrics) {
        state.setFullscreenLyrics(false)
        return
      }

      if (state.activeTab === 'playlist') {
        state.setActiveTab(state.previousTab || 'discover')
        return
      }

      if (state.activeTab !== 'discover') {
        state.setActiveTab('discover')
        return
      }

      void CapacitorApp.minimizeApp()
    })

    return () => {
      void handlePromise.then((h) => h.remove())
    }
  }, [cookieModalOpen, onCloseCookieModal])
}
