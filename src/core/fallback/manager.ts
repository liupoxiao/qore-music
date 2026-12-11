import type {
  AudioQuality,
  FallbackPluginSummary,
  FallbackSourcePlugin,
  Track
} from '@shared/types'

/**
 * Pluggable Fallback Audio Source Manager.
 * When a QQ Music track is unavailable or trial-only, registered external plugins
 * are queried in priority order. No third-party endpoints are bundled in core.
 */
export class FallbackSourceManager {
  private plugins: FallbackSourcePlugin[] = []

  register(plugin: FallbackSourcePlugin): void {
    const idx = this.plugins.findIndex((p) => p.id === plugin.id)
    if (idx >= 0) {
      this.plugins[idx] = plugin
    } else {
      this.plugins.push(plugin)
    }
  }

  setEnabled(pluginId: string, enabled: boolean): void {
    const target = this.plugins.find((p) => p.id === pluginId)
    if (target) {
      target.enabled = enabled
    }
  }

  unregister(pluginId: string): void {
    this.plugins = this.plugins.filter((p) => p.id !== pluginId)
  }

  listPlugins(): FallbackPluginSummary[] {
    return this.plugins.map((p) => ({
      id: p.id,
      name: p.name,
      version: p.version,
      description: p.description,
      author: p.author,
      format: p.format ?? 'qpple',
      supportedQualities: p.supportedQualities,
      enabled: p.enabled
    }))
  }

  async resolve(
    track: Track,
    quality: AudioQuality
  ): Promise<{ url: string; sourceName: string } | null> {
    for (const plugin of this.plugins) {
      if (!plugin.enabled) continue
      try {
        const url = await plugin.resolveUrl(track, quality)
        if (url && /^https?:\/\//i.test(url)) {
          return { url, sourceName: plugin.name }
        }
      } catch {
        // Continue to next enabled fallback plugin
      }
    }
    return null
  }
}
