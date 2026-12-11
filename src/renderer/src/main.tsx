import React from 'react'
import ReactDOM from 'react-dom/client'
import '@applemusic-like-lyrics/core/style.css'
import App from './App'
import { DesktopLyricsOverlay } from './components/DesktopLyricsOverlay'
import './index.css'

const isDesktopLyricsMode =
  new URLSearchParams(window.location.search).get('mode') === 'desktop-lyrics'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    {isDesktopLyricsMode ? <DesktopLyricsOverlay /> : <App />}
  </React.StrictMode>
)
