import React from 'react';
import {
  AudioQuality,
  EQUALIZER_BANDS_HZ,
  EQUALIZER_PRESETS,
  QUALITY_LABELS,
  SourcePluginInfo,
} from '@core/types/media';
import { DynamicFrameRateMode } from '@core/types/theme';
import { EqualizerConfig } from '@renderer/audio/AudioEngine';
import {
  GlasmioGroupedList,
  GlasmioListRow,
  GlasmioSwitch,
} from '@renderer/components/glasmio/GlasmioGroupedList';

export type SettingsSection =
  | 'overview'
  | 'general'
  | 'appearance'
  | 'sources'
  | 'playback'
  | 'equalizer'
  | 'lyrics'
  | 'storage'
  | 'logs'
  | 'about';

export interface SettingsPageProps {
  section: SettingsSection;
  onChangeSection: (sec: SettingsSection) => void;
  isDark: boolean;
  onToggleDark: (dark: boolean) => void;
  frameRateMode: DynamicFrameRateMode;
  onChangeFrameRateMode: (mode: DynamicFrameRateMode) => void;
  defaultQuality: AudioQuality;
  onChangeDefaultQuality: (q: AudioQuality) => void;
  crossfadeSec: number;
  onChangeCrossfadeSec: (sec: number) => void;
  eqConfig: EqualizerConfig;
  onChangeEqConfig: (cfg: EqualizerConfig) => void;
  lyricFontSize: number;
  onChangeLyricFontSize: (px: number) => void;
  lyricOffsetMs: number;
  onChangeLyricOffsetMs: (ms: number) => void;
  desktopLyricsOpen: boolean;
  desktopLyricsLocked: boolean;
  onToggleDesktopLyrics: (open: boolean) => void;
  onToggleDesktopLyricsLock: (locked: boolean) => void;
  betaUpdates: boolean;
  onToggleBetaUpdates: (v: boolean) => void;
  sources: SourcePluginInfo[];
  onImportSource: () => void;
  onToggleSource: (providerId: string, enabled: boolean) => void;
  onOpenWebLogin: (provider: 'qqmusic' | 'netease') => void;
  downloadDir: string;
  onPickDownloadDir: () => void;
  onClearCache?: () => void;
  cacheClearedText?: string;
  accountInfo?: {
    qqLoggedIn: boolean;
    qqNickname?: string;
    qqIsVip?: boolean;
    qqVipLabel?: string;
    neteaseLoggedIn: boolean;
    neteaseNickname?: string;
    neteaseIsVip?: boolean;
    neteaseVipLabel?: string;
  };
  logs: string[];
  onCheckUpdate: () => void;
}

const SECTION_TABS: Array<{ id: SettingsSection; label: string }> = [
  { id: 'overview', label: '总览' },
  { id: 'general', label: '通用与性能' },
  { id: 'appearance', label: '外观' },
  { id: 'sources', label: '音源与账号' },
  { id: 'equalizer', label: '10 段均衡器' },
  { id: 'lyrics', label: '歌词与桌面词' },
  { id: 'storage', label: '下载与存储' },
  { id: 'logs', label: '诊断日志' },
  { id: 'about', label: '关于' },
];

const FRAME_RATE_OPTIONS: Array<{ id: DynamicFrameRateMode; label: string; desc: string }> = [
  { id: 'power_save_30', label: '节能 (30fps)', desc: '降低流体背景 GPU 功耗' },
  { id: 'standard_60', label: '标准 (60fps)', desc: '推荐默认帧率，流畅且均衡' },
  { id: 'high_unlimited', label: '高性能 (无限制)', desc: '跟随显示器 120/144/240Hz 刷新率' },
  { id: 'static', label: '静态背景', desc: '仅首帧渲染，零动画开销' },
];

const OPEN_SOURCE_CREDITS = [
  { name: 'MeiloX', desc: 'Android 端音乐播放器参考架构与交互基础' },
  { name: 'MeiloX-QQMusic-Source', desc: '内置 .meisource QQ 音乐音源插件协议实现' },
  { name: 'Mei / MeloX', desc: '媒体库、播放服务与导航结构源头项目' },
  { name: 'Glasmio (0.1.6)', desc: '连续圆角 SDF 场、四分之一圆折射、光谱色散与角度菲涅尔高光' },
  { name: 'amll-ttml-db', desc: 'Apple Music 风格逐字 TTML 歌词规范与数据源' },
  { name: 'accompanist-lyrics-ui', desc: '逐字卡拉 OK 歌词动效与和声排版参考' },
];

export const SettingsPage: React.FC<SettingsPageProps> = ({
  section,
  onChangeSection,
  isDark,
  onToggleDark,
  frameRateMode,
  onChangeFrameRateMode,
  defaultQuality,
  onChangeDefaultQuality,
  crossfadeSec,
  onChangeCrossfadeSec,
  eqConfig,
  onChangeEqConfig,
  lyricFontSize,
  onChangeLyricFontSize,
  lyricOffsetMs,
  onChangeLyricOffsetMs,
  desktopLyricsOpen,
  desktopLyricsLocked,
  onToggleDesktopLyrics,
  onToggleDesktopLyricsLock,
  betaUpdates,
  onToggleBetaUpdates,
  sources,
  onImportSource,
  onToggleSource,
  onOpenWebLogin,
  downloadDir,
  onPickDownloadDir,
  onClearCache,
  cacheClearedText,
  accountInfo,
  logs,
  onCheckUpdate,
}) => {
  return (
    <div style={{ padding: '4px 24px 168px', maxWidth: '880px' }}>
      <h1 style={{ margin: '0 0 16px', fontSize: '34px', fontWeight: 800 }}>设置</h1>

      {/* Horizontal Settings Section Pills */}
      <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '10px', marginBottom: '18px' }}>
        {SECTION_TABS.map((t) => {
          const active = section === t.id;
          return (
            <button
              key={t.id}
              onClick={() => onChangeSection(t.id)}
              style={{
                padding: '7px 14px',
                borderRadius: '999px',
                fontSize: '13px',
                fontWeight: 600,
                flexShrink: 0,
                background: active ? 'var(--accent)' : 'var(--bg-surface)',
                color: active ? '#FFFFFF' : 'var(--text-primary)',
                border: `1px solid ${active ? 'var(--accent)' : 'var(--divider)'}`,
              }}
            >
              {t.label}
            </button>
          );
        })}
      </div>

      {/* OVERVIEW */}
      {section === 'overview' && (
        <>
          <GlasmioGroupedList header="核心设置">
            <GlasmioListRow icon="settings" iconBg="#8E8E93" title="通用与性能" subtitle="动态效果帧率、窗口与启动行为" value={FRAME_RATE_OPTIONS.find((f) => f.id === frameRateMode)?.label} showChevron onClick={() => onChangeSection('general')} />
            <GlasmioListRow icon={isDark ? 'moon' : 'sun'} iconBg="#5856D6" title="外观与液态玻璃" subtitle="浅色 / 深色模式、Glasmio 光学材质" value={isDark ? '深色' : '浅色'} showChevron onClick={() => onChangeSection('appearance')} />
            <GlasmioListRow icon="safari" iconBg="#34C759" title="音源管理与账号登录" subtitle=".meisource 插件运行时、QQ 音乐 / 网易云登录" value={`${sources.length} 个音源`} showChevron onClick={() => onChangeSection('sources')} />
            <GlasmioListRow icon="musicNote" iconBg="#FF3B30" title="播放音质与 10 段均衡器" subtitle="Web Audio 实时 10 段 EQ、淡入淡出、默认音质" value={eqConfig.enabled ? 'EQ 已开启' : QUALITY_LABELS[defaultQuality]} showChevron onClick={() => onChangeSection('equalizer')} />
            <GlasmioListRow icon="sparkles" iconBg="#FF9500" title="逐字歌词与桌面悬浮词" subtitle="歌词偏移微调、字号缩放、鼠标穿透锁定" showChevron onClick={() => onChangeSection('lyrics')} />
            <GlasmioListRow icon="download" iconBg="#007AFF" title="下载目录与存储管理" showChevron onClick={() => onChangeSection('storage')} />
            <GlasmioListRow icon="info" iconBg="#AF52DE" title="关于 Qore Music" value="v1.2.0" showChevron isLast onClick={() => onChangeSection('about')} />
          </GlasmioGroupedList>
        </>
      )}

      {/* GENERAL & PERFORMANCE FRAME RATE */}
      {section === 'general' && (
        <GlasmioGroupedList
          header="性能 → 动态效果帧率"
          footer="控制全屏播放器 WebGL2 流体网格背景（FluidBackground）的目标帧率；窗口最小化或隐藏时自动暂停渲染。"
        >
          {FRAME_RATE_OPTIONS.map((opt, idx) => (
            <GlasmioListRow
              key={opt.id}
              title={opt.label}
              subtitle={opt.desc}
              value={frameRateMode === opt.id ? '✓ 当前' : ''}
              isLast={idx === FRAME_RATE_OPTIONS.length - 1}
              onClick={() => onChangeFrameRateMode(opt.id)}
            />
          ))}
        </GlasmioGroupedList>
      )}

      {/* APPEARANCE */}
      {section === 'appearance' && (
        <GlasmioGroupedList header="主题与材质">
          <GlasmioListRow
            icon={isDark ? 'moon' : 'sun'}
            iconBg="#5856D6"
            title="深色模式"
            subtitle="纯黑深色外观 (#000000) / iOS 浅灰外观 (#F2F2F7)"
            trailing={<GlasmioSwitch checked={isDark} onChange={onToggleDark} ariaLabel="深色模式" />}
            isLast
          />
        </GlasmioGroupedList>
      )}

      {/* SOURCES & ACCOUNT */}
      {section === 'sources' && (
        <>
          <GlasmioGroupedList header="已安装 .meisource 音源插件">
            {sources.map((src, idx) => (
              <GlasmioListRow
                key={src.id}
                icon="safari"
                iconBg="#34C759"
                title={`${src.name} (v${src.version})`}
                subtitle={src.description || `Provider: ${src.providerId}`}
                trailing={
                  <GlasmioSwitch
                    checked={src.enabled}
                    onChange={(v) => onToggleSource(src.providerId, v)}
                    ariaLabel={src.name}
                  />
                }
                isLast={idx === sources.length - 1}
              />
            ))}
          </GlasmioGroupedList>

          <GlasmioGroupedList header="导入与账号登录">
            <GlasmioListRow
              icon="folder"
              iconBg="#007AFF"
              title="导入新的 .meisource 音源包"
              subtitle="从本地文件系统选择 .meisource 扩展包"
              showChevron
              onClick={onImportSource}
            />
            <GlasmioListRow
              icon="person"
              iconBg="#34C759"
              title="QQ 音乐桌面网页登录"
              subtitle="弹出独立登录窗口，支持 QQ / 微信扫码自动提取 Cookie 与绿钻/超级会员权限"
              value={
                accountInfo?.qqLoggedIn
                  ? `${accountInfo.qqNickname || '已登录'}${accountInfo.qqVipLabel ? ` · ${accountInfo.qqVipLabel}` : ''}`
                  : '未登录'
              }
              showChevron
              onClick={() => onOpenWebLogin('qqmusic')}
            />
            <GlasmioListRow
              icon="person"
              iconBg="#FF3B30"
              title="网易云音乐桌面网页登录"
              subtitle="支持 QQ / 微信 / 手机号 / 二维码登录，自动提取 MUSIC_U 与黑胶 VIP 权限"
              value={
                accountInfo?.neteaseLoggedIn
                  ? `${accountInfo.neteaseNickname || '已登录'}${accountInfo.neteaseVipLabel ? ` · ${accountInfo.neteaseVipLabel}` : ''}`
                  : '未登录'
              }
              showChevron
              isLast
              onClick={() => onOpenWebLogin('netease')}
            />
          </GlasmioGroupedList>
        </>
      )}

      {/* PLAYBACK & 10-BAND REAL-TIME EQUALIZER */}
      {section === 'equalizer' && (
        <>
          <GlasmioGroupedList header="播放与音质偏好">
            <GlasmioListRow
              icon="musicNote"
              iconBg="#FF3B30"
              title="默认在线播放音质"
              trailing={
                <div style={{ display: 'flex', gap: '6px' }}>
                  {(['standard_128', 'hq_320', 'sq_flac', 'hires'] as AudioQuality[]).map((q) => (
                    <button
                      key={q}
                      onClick={() => onChangeDefaultQuality(q)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: '999px',
                        fontSize: '12px',
                        fontWeight: 600,
                        background: defaultQuality === q ? 'var(--accent)' : 'var(--bg-surface-subtle)',
                        color: defaultQuality === q ? '#FFFFFF' : 'var(--text-primary)',
                      }}
                    >
                      {QUALITY_LABELS[q]}
                    </button>
                  ))}
                </div>
              }
            />
            <GlasmioListRow
              icon="sparkles"
              iconBg="#5856D6"
              title="切歌淡入淡出 (Crossfade / AutoMix)"
              value={`${crossfadeSec} 秒`}
              trailing={
                <input
                  type="range"
                  min={0}
                  max={10}
                  step={1}
                  value={crossfadeSec}
                  onChange={(e) => onChangeCrossfadeSec(Number(e.target.value))}
                  style={{ width: '130px', accentColor: 'var(--accent)' }}
                />
              }
              isLast
            />
          </GlasmioGroupedList>

          <GlasmioGroupedList header="10 段 Web Audio 实时均衡器 (31Hz – 16kHz)">
            <GlasmioListRow
              icon="musicNote"
              iconBg="#0A84FF"
              title="启用实时均衡器"
              subtitle="通过 Web Audio API BiquadFilterNode 实时处理"
              trailing={
                <GlasmioSwitch
                  checked={eqConfig.enabled}
                  onChange={(enabled) => onChangeEqConfig({ ...eqConfig, enabled })}
                  ariaLabel="启用均衡器"
                />
              }
            />
            <div style={{ padding: '16px 18px 20px' }}>
              {/* Presets */}
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '18px' }}>
                {EQUALIZER_PRESETS.map((preset) => {
                  const isActivePreset =
                    preset.id === 'flat'
                      ? !eqConfig.enabled && eqConfig.gains.every((g) => g === 0)
                      : eqConfig.enabled &&
                        preset.gains.every((g, idx) => Math.abs((eqConfig.gains[idx] ?? 0) - g) < 0.01);
                  return (
                    <button
                      key={preset.id}
                      onClick={() =>
                        onChangeEqConfig({
                          ...eqConfig,
                          enabled: preset.id !== 'flat',
                          gains: [...preset.gains],
                        })
                      }
                      style={{
                        padding: '5px 12px',
                        borderRadius: '999px',
                        fontSize: '12px',
                        fontWeight: 600,
                        background: isActivePreset ? 'var(--accent)' : 'var(--bg-surface-subtle)',
                        color: isActivePreset ? '#FFFFFF' : 'var(--text-primary)',
                      }}
                    >
                      {preset.name}
                    </button>
                  );
                })}
              </div>

              {/* 10 Vertical Band Sliders */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(10, 1fr)',
                  gap: '8px',
                  alignItems: 'center',
                  textAlign: 'center',
                  padding: '10px 4px',
                }}
              >
                {EQUALIZER_BANDS_HZ.map((hz, i) => {
                  const val = eqConfig.gains[i] ?? 0;
                  return (
                    <div key={hz} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <span style={{ fontSize: '11px', fontWeight: 700, color: val !== 0 ? 'var(--accent)' : 'var(--text-secondary)' }}>
                        {val > 0 ? `+${val}` : val}dB
                      </span>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={val}
                        onChange={(e) => {
                          const next = [...eqConfig.gains];
                          next[i] = Number(e.target.value);
                          onChangeEqConfig({ ...eqConfig, enabled: true, gains: next });
                        }}
                        style={{
                          writingMode: 'vertical-lr',
                          direction: 'rtl',
                          height: '120px',
                          accentColor: 'var(--accent)',
                          cursor: 'pointer',
                        }}
                      />
                      <span style={{ fontSize: '11px', color: 'var(--text-secondary)', fontWeight: 600 }}>
                        {hz >= 1000 ? `${hz / 1000}k` : hz}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </GlasmioGroupedList>
        </>
      )}

      {/* LYRICS & DESKTOP FLOATING LYRICS */}
      {section === 'lyrics' && (
        <>
          <GlasmioGroupedList header="逐字歌词校准">
            <GlasmioListRow
              title="歌词时间偏移微调"
              value={`${(lyricOffsetMs / 1000).toFixed(1)}s`}
              trailing={
                <input
                  type="range"
                  min={-2000}
                  max={2000}
                  step={100}
                  value={lyricOffsetMs}
                  onChange={(e) => onChangeLyricOffsetMs(Number(e.target.value))}
                  style={{ width: '160px', accentColor: 'var(--accent)' }}
                />
              }
            />
            <GlasmioListRow
              title="歌词主字号（和声自动联动缩放）"
              value={`${lyricFontSize}px`}
              trailing={
                <input
                  type="range"
                  min={22}
                  max={40}
                  step={2}
                  value={lyricFontSize}
                  onChange={(e) => onChangeLyricFontSize(Number(e.target.value))}
                  style={{ width: '160px', accentColor: 'var(--accent)' }}
                />
              }
              isLast
            />
          </GlasmioGroupedList>

          <GlasmioGroupedList header="桌面端专属能力">
            <GlasmioListRow
              icon="sparkles"
              iconBg="#FF3B30"
              title="桌面悬浮歌词窗口"
              subtitle="始终置顶的透明悬浮歌词栏"
              trailing={<GlasmioSwitch checked={desktopLyricsOpen} onChange={onToggleDesktopLyrics} ariaLabel="桌面悬浮歌词" />}
            />
            <GlasmioListRow
              icon="settings"
              iconBg="#5856D6"
              title="锁定桌面歌词（鼠标穿透）"
              subtitle="开启后点击歌词区域将直接穿透到下层应用"
              trailing={<GlasmioSwitch checked={desktopLyricsLocked} onChange={onToggleDesktopLyricsLock} ariaLabel="鼠标穿透锁定" />}
              isLast
            />
          </GlasmioGroupedList>
        </>
      )}

      {/* STORAGE & DOWNLOADS */}
      {section === 'storage' && (
        <GlasmioGroupedList header="下载与存储管理">
          <GlasmioListRow
            icon="download"
            iconBg="#007AFF"
            title="音频下载保存目录"
            subtitle={downloadDir || '默认音乐目录 / Qore Music Downloads'}
            trailing={
              <button
                onClick={onPickDownloadDir}
                style={{
                  padding: '6px 12px',
                  borderRadius: '999px',
                  background: 'var(--bg-surface-subtle)',
                  fontSize: '12.5px',
                  fontWeight: 600,
                }}
              >
                更改目录
              </button>
            }
          />
          <GlasmioListRow
            icon="folder"
            iconBg="#FF9500"
            title="清理图片与光学贴图缓存"
            subtitle="释放临时缓存空间（不影响已下载歌曲与账号设置）"
            value={cacheClearedText || '点击清理'}
            showChevron
            onClick={onClearCache}
            isLast
          />
        </GlasmioGroupedList>
      )}

      {/* DIAGNOSTIC LOGS */}
      {section === 'logs' && (
        <GlasmioGroupedList header={`诊断日志 (${logs.length} 条)`}>
          <div
            style={{
              padding: '14px 16px',
              fontFamily: 'Consolas, Menlo, monospace',
              fontSize: '12px',
              lineHeight: 1.55,
              maxHeight: '340px',
              overflowY: 'auto',
              color: 'var(--text-secondary)',
              whiteSpace: 'pre-wrap',
            }}
          >
            {logs.length > 0 ? logs.join('\n') : '暂无诊断日志'}
          </div>
        </GlasmioGroupedList>
      )}

      {/* ABOUT & OPEN-SOURCE CREDITS */}
      {section === 'about' && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: '18px', marginBottom: '22px' }}>
            <div
              style={{
                width: '68px',
                height: '68px',
                borderRadius: '18px',
                background: 'linear-gradient(135deg, #FF3B30, #FF6B4A)',
                boxShadow: '0 10px 26px rgba(255,59,48,0.32)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#FFFFFF',
                fontSize: '28px',
                fontWeight: 800,
              }}
            >
              Q
            </div>
            <div>
              <div style={{ fontSize: '24px', fontWeight: 800 }}>Qore Music Desktop</div>
              <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)', marginTop: '3px' }}>
                版本 v1.2.0 · 以 Qore Music Android 为唯一蓝本 1:1 重构
              </div>
            </div>
          </div>

          <GlasmioGroupedList header="更新与反馈">
            <GlasmioListRow
              icon="sparkles"
              iconBg="#007AFF"
              title="检查更新"
              value="v1.2.0"
              showChevron
              onClick={onCheckUpdate}
            />
            <GlasmioListRow
              icon="settings"
              iconBg="#5856D6"
              title="检查 beta 版更新"
              trailing={<GlasmioSwitch checked={betaUpdates} onChange={onToggleBetaUpdates} ariaLabel="检查 beta 版更新" />}
            />
            <GlasmioListRow
              icon="info"
              iconBg="#1C1C1E"
              title="GitHub 仓库"
              value="liupoxiao/qore-music"
              showChevron
              onClick={() => window.qoreDesktop?.openExternal('https://github.com/liupoxiao/qore-music')}
            />
            <GlasmioListRow
              icon="clock"
              iconBg="#FF9500"
              title="诊断日志"
              showChevron
              isLast
              onClick={() => onChangeSection('logs')}
            />
          </GlasmioGroupedList>

          <GlasmioGroupedList header="开源致谢">
            {OPEN_SOURCE_CREDITS.map((item, idx) => (
              <GlasmioListRow
                key={item.name}
                title={item.name}
                subtitle={item.desc}
                isLast={idx === OPEN_SOURCE_CREDITS.length - 1}
              />
            ))}
          </GlasmioGroupedList>
        </>
      )}
    </div>
  );
};
