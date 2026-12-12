import { resolve } from 'path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    // Bundle pure-JS deps (@applemusic-like-lyrics/lyric, pako) directly into out/main/index.js
    // so packaged app.asar needs zero runtime node_modules!
    plugins: [
      externalizeDepsPlugin({
        exclude: ['@applemusic-like-lyrics/lyric', '@applemusic-like-lyrics/ttml', 'pako']
      })
    ],
    resolve: {
      alias: {
        '@core': resolve('src/core'),
        '@shared': resolve('src/shared')
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve('src/shared')
      }
    }
  },
  renderer: {
    server: {
      host: '127.0.0.1',
      port: 5173
    },
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@core': resolve('src/core'),
        '@shared': resolve('src/shared'),
        '@mobile': resolve('src/mobile')
      }
    },
    plugins: [react()]
  }
})
