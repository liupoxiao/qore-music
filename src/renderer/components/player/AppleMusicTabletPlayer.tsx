import React, { useMemo, useState } from 'react';
import { ParsedLyrics } from '@core/lyrics/parser';
import { PlayMode, QUALITY_BADGE_SHORT, Track } from '@core/types/media';
import { DynamicFrameRateMode } from '@core/types/theme';
import { SfIcon } from '@renderer/components/glasmio/SfIcons';
import { formatTrackArtists, formatTrackSubtitle } from '@renderer/utils/mediaMap';
import { FluidBackground } from './FluidBackground';
import { KaraokeLyricsView } from './KaraokeLyricsView';

export type TabletDetailMode = 'none' | 'lyrics' | 'queue';

export interface AppleMusicTabletPlayerProps {
  open: boolean;
  track: Track;
  queue: Track[];
  currentIndex: number;
  isPlaying: boolean;
  currentTimeMs: number;
  durationMs: number;
  volume: number;
  playMode: PlayMode;
  liked: boolean;
  parsedLyrics: ParsedLyrics;
  lyricOffsetMs: number;
  lyricFontSize: number;
  lyricFontWeight: number;
  showTranslation: boolean;
  showRomanization: boolean;
  frameRateMode: DynamicFrameRateMode;
  detailMode: TabletDetailMode;
  onChangeDetailMode: (mode: TabletDetailMode) => void;
  onClose: () => void;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeekMs: (ms: number) => void;
  onVolumeChange: (vol: number) => void;
  onCyclePlayMode: () => void;
  onToggleShuffle: () => void;
  onToggleLike: () => void;
  onToggleTranslation: () => void;
  onToggleRomanization: () => void;
  onSelectQueueIndex: (index: number) => void;
  onRemoveQueueIndex: (index: number) => void;
  onOpenComments: () => void;
}

function formatClock(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function paletteFromTrack(track: Track): [string, string, string, string] {
  const hash = [...(track.title + track.id)].reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const palettes: Array<[string, string, string, string]> = [
    ['#D9383A', '#FF7B47', '#3D1528', '#140C1C'],
    ['#4E54C8', '#32ADE6', '#1A1C4B', '#0B0F26'],
    ['#0A84FF', '#28CD41', '#0D2F45', '#09141F'],
    ['#BF5AF2', '#FF375F', '#32143F', '#140B1C'],
    ['#E87A24', '#D63E6C', '#3A191A', '#170D14'],
  ];
  return palettes[hash % palettes.length];
}

/**
 * 1:1 port of `AppleMusicTabletLayout.kt`:
 * - Top centered 58x4px additive-blend grabber
 * - 300ms FastOutSlowIn centered <-> dual-column shift
 * - Right detail pane scale(0.92 -> 1.0) + fade-in (250ms, 50ms delay)
 * - Cover play/pause spring scale (1.0 <-> 0.85) with dynamic shadow
 * - Additive-blend progress bar + quality badge + remaining time
 * - Borderless white transport controls + volume bar + bottom-right action group
 */
export const AppleMusicTabletPlayer: React.FC<AppleMusicTabletPlayerProps> = ({
  open,
  track,
  queue,
  currentIndex,
  isPlaying,
  currentTimeMs,
  durationMs,
  volume,
  playMode,
  liked,
  parsedLyrics,
  lyricOffsetMs,
  lyricFontSize,
  lyricFontWeight,
  showTranslation,
  showRomanization,
  frameRateMode,
  detailMode,
  onChangeDetailMode,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeekMs,
  onVolumeChange,
  onCyclePlayMode,
  onToggleShuffle,
  onToggleLike,
  onToggleTranslation,
  onToggleRomanization,
  onSelectQueueIndex,
  onRemoveQueueIndex,
  onOpenComments,
}) => {
  const [progressHover, setProgressHover] = useState(false);
  const [volHover, setVolHover] = useState(false);

  const palette = useMemo(() => paletteFromTrack(track), [track]);
  const showDetail = detailMode !== 'none';
  const safeDuration = Math.max(durationMs, 1000);
  const progress = Math.max(0, Math.min(1, currentTimeMs / safeDuration));
  const remainingMs = Math.max(0, safeDuration - currentTimeMs);

  const handleProgressClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeekMs(frac * safeDuration);
  };

  const handleVolumeClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onVolumeChange(frac);
  };

  return (
    <div
      data-testid="tablet-fullscreen-player"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 80,
        transform: open ? 'translateY(0%)' : 'translateY(104%)',
        opacity: open ? 1 : 0,
        pointerEvents: open ? 'auto' : 'none',
        transition: 'transform 420ms cubic-bezier(0.22, 1.04, 0.36, 1), opacity 260ms ease',
        overflow: 'hidden',
        color: '#FFFFFF',
      }}
    >
      {/* Dynamic WebGL2 Fluid Background */}
      {open && (
        <FluidBackground
          colors={palette}
          isPlaying={isPlaying}
          frameRateMode={frameRateMode}
        />
      )}

      {/* Top Centered 58x4px Additive-Blend Capsule Grabber */}
      <button
        aria-label="收起全屏播放器"
        onClick={onClose}
        style={{
          position: 'absolute',
          top: '18px',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 20,
          padding: '10px 24px',
        }}
      >
        <div
          style={{
            width: '58px',
            height: '4px',
            borderRadius: '999px',
            background: 'rgba(255,255,255,0.34)',
            mixBlendMode: 'plus-lighter',
          }}
        />
      </button>

      {/* Main Centered <-> Dual-Column Layout */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          padding: '54px 64px 72px',
        }}
      >
        {/* Left Control Column (300ms FastOutSlowIn smooth horizontal centering when detail is hidden) */}
        <div
          style={{
            width: '410px',
            maxWidth: '42vw',
            flexShrink: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            transform: showDetail ? 'translateX(0px)' : 'translateX(calc(50vw - 269px))',
            transition: 'transform 300ms cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        >
          {/* Album Artwork with 1.0 <-> 0.85 Play/Pause Spring Scale & Dynamic Shadow */}
          <div
            style={{
              width: '360px',
              height: '360px',
              maxWidth: '38vw',
              maxHeight: '38vw',
              borderRadius: '16px',
              overflow: 'hidden',
              background: track.coverUrl
                ? `url("${track.coverUrl}") center/cover no-repeat`
                : `linear-gradient(135deg, ${palette[0]}, ${palette[1]})`,
              transform: isPlaying ? 'scale(1)' : 'scale(0.85)',
              boxShadow: isPlaying
                ? '0 28px 64px rgba(0,0,0,0.48), 0 8px 22px rgba(0,0,0,0.28)'
                : '0 14px 32px rgba(0,0,0,0.34)',
              transition: 'transform 420ms cubic-bezier(0.22, 1.32, 0.36, 1), box-shadow 360ms ease',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '26px',
            }}
          >
            {!track.coverUrl && <SfIcon name="musicNote" size={88} color="rgba(255,255,255,0.82)" />}
          </div>

          {/* Title / Artist Row + Heart + More */}
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '18px' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  fontSize: '21px',
                  fontWeight: 700,
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  lineHeight: 1.25,
                }}
              >
                {track.title}
              </div>
              <div
                style={{
                  fontSize: '15.5px',
                  color: 'rgba(255,255,255,0.72)',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  marginTop: '2px',
                }}
              >
                {formatTrackSubtitle(track, ' — ')}
              </div>
            </div>
            <button
              aria-label="喜欢"
              onClick={onToggleLike}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '999px',
                background: 'rgba(255,255,255,0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SfIcon name="heart" size={18} color={liked ? '#FF3B30' : '#FFFFFF'} filled={liked} />
            </button>
            <button
              aria-label="评论与更多"
              onClick={onOpenComments}
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '999px',
                background: 'rgba(255,255,255,0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SfIcon name="ellipsis" size={18} color="#FFFFFF" />
            </button>
          </div>

          {/* Additive-Blend Hover-Thickening Progress Bar + Quality Badge */}
          <div style={{ width: '100%', marginBottom: '22px' }}>
            <div
              onMouseEnter={() => setProgressHover(true)}
              onMouseLeave={() => setProgressHover(false)}
              onClick={handleProgressClick}
              style={{
                width: '100%',
                height: '18px',
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: progressHover ? '10px' : '6px',
                  borderRadius: '999px',
                  background: 'rgba(255,255,255,0.22)',
                  mixBlendMode: 'plus-lighter',
                  overflow: 'hidden',
                  transition: 'height 160ms ease',
                }}
              >
                <div
                  style={{
                    width: `${(progress * 100).toFixed(2)}%`,
                    height: '100%',
                    background: 'rgba(255,255,255,0.88)',
                    borderRadius: '999px',
                  }}
                />
              </div>
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: '11.5px',
                fontWeight: 600,
                color: 'rgba(255,255,255,0.64)',
                marginTop: '4px',
              }}
            >
              <span>{formatClock(currentTimeMs)}</span>
              <span
                style={{
                  fontSize: '10px',
                  padding: '2px 7px',
                  borderRadius: '5px',
                  background: 'rgba(255,255,255,0.16)',
                  color: 'rgba(255,255,255,0.9)',
                  letterSpacing: '0.5px',
                }}
              >
                {QUALITY_BADGE_SHORT[track.quality ?? 'sq_flac']}
              </span>
              <span>-{formatClock(remainingMs)}</span>
            </div>
          </div>

          {/* Borderless White Transport Controls + Left/Right Shuffle & Repeat */}
          <div
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: '22px',
            }}
          >
            <button
              aria-label="随机播放"
              onClick={onToggleShuffle}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '999px',
                background: playMode === 'shuffle' ? 'rgba(255,255,255,0.22)' : 'transparent',
                color: playMode === 'shuffle' ? '#FFFFFF' : 'rgba(255,255,255,0.52)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '13px',
                fontWeight: 700,
              }}
            >
              🔀
            </button>

            <button
              aria-label="上一首"
              onClick={onPrev}
              style={{ width: '52px', height: '52px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <SfIcon name="backward" size={32} color="#FFFFFF" />
            </button>

            <button
              aria-label={isPlaying ? '暂停' : '播放'}
              onClick={onTogglePlay}
              style={{ width: '64px', height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <SfIcon name={isPlaying ? 'pause' : 'play'} size={42} color="#FFFFFF" />
            </button>

            <button
              aria-label="下一首"
              onClick={onNext}
              style={{ width: '52px', height: '52px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <SfIcon name="forward" size={32} color="#FFFFFF" />
            </button>

            <button
              aria-label="循环模式"
              onClick={onCyclePlayMode}
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '999px',
                background: playMode === 'single_loop' ? 'rgba(255,255,255,0.22)' : 'transparent',
                color: playMode === 'single_loop' ? '#FFFFFF' : 'rgba(255,255,255,0.52)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '13px',
                fontWeight: 700,
              }}
            >
              {playMode === 'single_loop' ? '🔂' : '🔁'}
            </button>
          </div>

          {/* Volume Slider */}
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '12px', opacity: 0.6 }}>🔈</span>
            <div
              onMouseEnter={() => setVolHover(true)}
              onMouseLeave={() => setVolHover(false)}
              onClick={handleVolumeClick}
              style={{
                flex: 1,
                height: '16px',
                display: 'flex',
                alignItems: 'center',
                cursor: 'pointer',
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: volHover ? '8px' : '5px',
                  borderRadius: '999px',
                  background: 'rgba(255,255,255,0.22)',
                  mixBlendMode: 'plus-lighter',
                  overflow: 'hidden',
                  transition: 'height 150ms ease',
                }}
              >
                <div
                  style={{
                    width: `${Math.round(volume * 100)}%`,
                    height: '100%',
                    background: 'rgba(255,255,255,0.85)',
                    borderRadius: '999px',
                  }}
                />
              </div>
            </div>
            <span style={{ fontSize: '12px', opacity: 0.6 }}>🔊</span>
          </div>
        </div>

        {/* Right Detail Pane (scale 0.92->1.0 + fade-in 250ms delay 50ms) */}
        <div
          style={{
            flex: 1,
            height: '100%',
            marginLeft: '54px',
            opacity: showDetail ? 1 : 0,
            transform: showDetail ? 'scale(1)' : 'scale(0.92)',
            pointerEvents: showDetail ? 'auto' : 'none',
            transition: showDetail
              ? 'opacity 250ms ease 50ms, transform 250ms cubic-bezier(0.22, 1, 0.36, 1) 50ms'
              : 'opacity 180ms ease, transform 180ms ease',
            overflow: 'hidden',
          }}
        >
          {detailMode === 'lyrics' && (
            <KaraokeLyricsView
              parsed={parsedLyrics}
              currentTimeMs={currentTimeMs}
              userOffsetMs={lyricOffsetMs}
              showTranslation={showTranslation}
              showRomanization={showRomanization}
              fontSizePx={lyricFontSize}
              fontWeight={lyricFontWeight}
              onSeekMs={onSeekMs}
            />
          )}

          {detailMode === 'queue' && (
            <div
              data-testid="tablet-embedded-queue"
              style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                background: 'rgba(255,255,255,0.10)',
                backdropFilter: 'blur(20px) saturate(1.5)',
                WebkitBackdropFilter: 'blur(20px) saturate(1.5)',
                borderRadius: '24px',
                border: '1px solid rgba(255,255,255,0.16)',
                padding: '22px 20px',
                overflow: 'hidden',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '14px' }}>
                <div>
                  <div style={{ fontSize: '18px', fontWeight: 700 }}>待播清单</div>
                  <div style={{ fontSize: '12.5px', color: 'rgba(255,255,255,0.62)', marginTop: '2px' }}>
                    共 {queue.length} 首歌曲
                  </div>
                </div>
                <span
                  style={{
                    fontSize: '11.5px',
                    padding: '4px 10px',
                    borderRadius: '999px',
                    background: 'rgba(255,255,255,0.14)',
                  }}
                >
                  {playMode === 'shuffle' ? '随机播放' : playMode === 'single_loop' ? '单曲循环' : '列表循环'}
                </span>
              </div>

              <div style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {queue.length === 0 && (
                  <div style={{ padding: '40px 16px', textAlign: 'center', color: 'rgba(255,255,255,0.62)', fontSize: '14px' }}>
                    当前播放列表为空
                  </div>
                )}
                {queue.map((item, idx) => {
                  const active = idx === currentIndex;
                  return (
                    <div
                      key={`${item.id}-${idx}`}
                      onClick={() => onSelectQueueIndex(idx)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '12px',
                        padding: '9px 10px',
                        borderRadius: '12px',
                        background: active ? 'rgba(255,255,255,0.18)' : 'transparent',
                        cursor: 'pointer',
                      }}
                    >
                      <div
                        style={{
                          width: '42px',
                          height: '42px',
                          borderRadius: '7px',
                          background: item.coverUrl
                            ? `url("${item.coverUrl}") center/cover no-repeat`
                            : 'linear-gradient(135deg, #FF3B30, #FF9F0A)',
                          flexShrink: 0,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {!item.coverUrl && <SfIcon name="musicNote" size={16} color="rgba(255,255,255,0.85)" />}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '14px',
                            fontWeight: active ? 700 : 500,
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {item.title}
                        </div>
                        <div
                          style={{
                            fontSize: '12px',
                            color: 'rgba(255,255,255,0.62)',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                          }}
                        >
                          {formatTrackArtists(item) || item.album.title || '未知歌手'}
                        </div>
                      </div>
                      <button
                        aria-label="移除"
                        onClick={(e) => {
                          e.stopPropagation();
                          onRemoveQueueIndex(idx);
                        }}
                        style={{
                          width: '28px',
                          height: '28px',
                          borderRadius: '999px',
                          color: 'rgba(255,255,255,0.55)',
                          fontSize: '14px',
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom-Right Additive-Blend Action Group: Translation + Romanization + Lyrics + Queue */}
      <div
        style={{
          position: 'absolute',
          right: '36px',
          bottom: '24px',
          zIndex: 20,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        {parsedLyrics.hasTranslation && (
          <button
            onClick={onToggleTranslation}
            title="翻译开关"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: showTranslation ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.16)',
              color: showTranslation ? '#111111' : '#FFFFFF',
              fontSize: '14px',
              fontWeight: 700,
            }}
          >
            译
          </button>
        )}
        {parsedLyrics.hasRomanization && (
          <button
            onClick={onToggleRomanization}
            title="罗马音开关"
            style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: showRomanization ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.16)',
              color: showRomanization ? '#111111' : '#FFFFFF',
              fontSize: '14px',
              fontWeight: 700,
            }}
          >
            音
          </button>
        )}
        <button
          onClick={() => onChangeDetailMode(detailMode === 'lyrics' ? 'none' : 'lyrics')}
          title="逐字歌词"
          style={{
            height: '38px',
            padding: '0 14px',
            borderRadius: '10px',
            background: detailMode === 'lyrics' ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.16)',
            color: detailMode === 'lyrics' ? '#111111' : '#FFFFFF',
            fontSize: '13.5px',
            fontWeight: 700,
          }}
        >
          词
        </button>
        <button
          onClick={() => onChangeDetailMode(detailMode === 'queue' ? 'none' : 'queue')}
          title="播放列表"
          style={{
            height: '38px',
            padding: '0 14px',
            borderRadius: '10px',
            background: detailMode === 'queue' ? 'rgba(255,255,255,0.88)' : 'rgba(255,255,255,0.16)',
            color: detailMode === 'queue' ? '#111111' : '#FFFFFF',
            fontSize: '13.5px',
            fontWeight: 700,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <SfIcon name="queueList" size={16} color={detailMode === 'queue' ? '#111111' : '#FFFFFF'} />
          <span>播放列表 ({queue.length})</span>
        </button>
      </div>
    </div>
  );
};
