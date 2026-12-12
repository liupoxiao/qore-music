import React from 'react'
import ReactDOM from 'react-dom/client'
import '@applemusic-like-lyrics/core/style.css'
import { installMobileBridgeIfNeeded } from '@mobile/capacitor-bridge'
import App from './App'
import { DesktopLyricsOverlay } from './components/DesktopLyricsOverlay'
import './index.css'

installMobileBridgeIfNeeded()

const isDesktopLyricsMode =
  new URLSearchParams(window.location.search).get('mode') === 'desktop-lyrics'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {isDesktopLyricsMode ? <DesktopLyricsOverlay /> : <App />}
  </React.StrictMode>
)
