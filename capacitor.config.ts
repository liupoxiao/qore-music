import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.qoremusic.app',
  appName: 'Qore Music',
  webDir: 'dist-android',
  android: {
    allowMixedContent: true,
    backgroundColor: '#0b0b0f'
  },
  plugins: {
    CapacitorHttp: {
      enabled: true
    },
    SystemBars: {
      insetsHandling: 'disable',
      style: 'DARK'
    }
  }
}

export default config
