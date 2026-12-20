import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AudioQuality, HistoryEntry, PlayMode, PlaylistSummary, Track } from '@core/types/media';
import type { DynamicFrameRateMode } from '@core/types/theme';

export interface PersistedEqualizerConfig {
  enabled: boolean;
  preampDb: number;
  gains: number[];
}

export interface PersistedUserSettings {
  isDark: boolean;
  settingsSection: string;
  frameRateMode: DynamicFrameRateMode;
  defaultQuality: AudioQuality;
  crossfadeSec: number;
  eqConfig: PersistedEqualizerConfig;
  lyricFontSize: number;
  lyricOffsetMs: number;
  showTranslation: boolean;
  showRomanization: boolean;
  desktopLyricsLocked: boolean;
  betaUpdates: boolean;
  activeSource: string;
  volume: number;
  playMode: PlayMode;
  localFolders: string[];
  localLikedTracks: Track[];
  localPlaylists: PlaylistSummary[];
  localPlaylistTracks: Record<string, Track[]>;
  queueTracks: Track[];
  queueIndex: number;
  history: HistoryEntry[];
  searchHistory: string[];
}

export const DEFAULT_USER_SETTINGS: PersistedUserSettings = {
  isDark: false,
  settingsSection: 'overview',
  frameRateMode: 'standard_60',
  defaultQuality: 'sq_flac',
  crossfadeSec: 2,
  eqConfig: {
    enabled: true,
    preampDb: 0,
    gains: [-1, 1.5, 3, 2.5, 1, -0.5, -1, 1, 2, 2.5],
  },
  lyricFontSize: 30,
  lyricOffsetMs: 0,
  showTranslation: true,
  showRomanization: false,
  desktopLyricsLocked: false,
  betaUpdates: false,
  activeSource: 'qqmusic',
  volume: 0.82,
  playMode: 'list_loop',
  localFolders: [],
  localLikedTracks: [],
  localPlaylists: [],
  localPlaylistTracks: {},
  queueTracks: [],
  queueIndex: 0,
  history: [],
  searchHistory: ['晴天', '修炼爱情', '方大同'],
};

export class SettingsStore {
  private filePath: string;
  private data: PersistedUserSettings;

  constructor(userDataDir?: string) {
    let base = userDataDir;
    if (!base) {
      try {
        // eslint-disable-next-line @typescript-eslint/no-require-imports
        const electron = require('electron');
        base = electron?.app?.getPath?.('userData');
      } catch {}
    }
    const resolvedBase = base || path.join(os.tmpdir(), 'qore-music-desktop-settings');
    fs.mkdirSync(resolvedBase, { recursive: true });
    this.filePath = path.join(resolvedBase, 'user-settings.json');
    this.data = this.loadFromDisk();
  }

  private loadFromDisk(): PersistedUserSettings {
    if (!fs.existsSync(this.filePath)) {
      return { ...DEFAULT_USER_SETTINGS };
    }
    try {
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8'));
      return {
        ...DEFAULT_USER_SETTINGS,
        ...(raw && typeof raw === 'object' ? raw : {}),
        eqConfig: {
          ...DEFAULT_USER_SETTINGS.eqConfig,
          ...(raw?.eqConfig && typeof raw.eqConfig === 'object' ? raw.eqConfig : {}),
          gains: Array.isArray(raw?.eqConfig?.gains) && raw.eqConfig.gains.length === 10
            ? raw.eqConfig.gains.map((n: unknown) => Number(n) || 0)
            : [...DEFAULT_USER_SETTINGS.eqConfig.gains],
        },
      };
    } catch {
      return { ...DEFAULT_USER_SETTINGS };
    }
  }

  getAll(): PersistedUserSettings {
    return this.data;
  }

  patch(partial: Partial<PersistedUserSettings>): PersistedUserSettings {
    this.data = {
      ...this.data,
      ...partial,
      ...(partial.eqConfig
        ? {
            eqConfig: {
              ...this.data.eqConfig,
              ...partial.eqConfig,
              gains:
                Array.isArray(partial.eqConfig.gains) && partial.eqConfig.gains.length === 10
                  ? partial.eqConfig.gains.map((n) => Number(n) || 0)
                  : this.data.eqConfig.gains,
            },
          }
        : {}),
    };
    this.persist();
    return this.data;
  }

  private persist(): void {
    try {
      const tmp = `${this.filePath}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
      fs.renameSync(tmp, this.filePath);
    } catch {
      try {
        fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
      } catch {}
    }
  }
}
