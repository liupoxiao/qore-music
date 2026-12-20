import React from 'react';
import { PlayMode, Track } from '@core/types/media';
import { SfIcon } from '@renderer/components/glasmio/SfIcons';
import { formatTrackSubtitle } from '@renderer/utils/mediaMap';

export interface PlaybackQueuePopoverProps {
  open: boolean;
  isDark: boolean;
  tracks: Track[];
  currentIndex: number;
  isPlaying: boolean;
  playMode: PlayMode;
  isTrackLiked: (track: Track) => boolean;
  onClose: () => void;
  onSelectIndex: (index: number) => void;
  onRemoveIndex: (index: number) => void;
  onClearQueue: () => void;
  onCyclePlayMode: () => void;
  onToggleLikeTrack: (track: Track) => void;
}

const MODE_LABELS: Record<PlayMode, string> = {
  list_loop: '🔁 列表循环',
  single_loop: '🔂 单曲循环',
  shuffle: '🔀 随机播放',
};

export const PlaybackQueuePopover: React.FC<PlaybackQueuePopoverProps> = ({
  open,
  isDark,
  tracks,
  currentIndex,
  isPlaying,
  playMode,
  isTrackLiked,
  onClose,
  onSelectIndex,
  onRemoveIndex,
  onClearQueue,
  onCyclePlayMode,
  onToggleLikeTrack,
}) => {
  if (!open) return null;

  return (
    <>
      {/* Click-outside backdrop */}
      <div
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 48,
          background: 'transparent',
        }}
      />

      <div
        data-testid="playback-queue-popover"
        style={{
          position: 'fixed',
          left: '50%',
          transform: 'translateX(-50%)',
          bottom: '154px',
          width: 'min(488px, calc(100vw - 36px))',
          maxHeight: 'min(480px, calc(100vh - 210px))',
          zIndex: 55,
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '22px',
          background: isDark ? 'rgba(28, 28, 32, 0.88)' : 'rgba(255, 255, 255, 0.90)',
          backdropFilter: 'blur(24px) saturate(1.7)',
          WebkitBackdropFilter: 'blur(24px) saturate(1.7)',
          border: '1px solid var(--divider)',
          boxShadow: isDark
            ? '0 22px 54px rgba(0,0,0,0.65), 0 4px 16px rgba(0,0,0,0.4)'
            : '0 18px 46px rgba(0,0,0,0.16), 0 2px 10px rgba(0,0,0,0.06)',
          overflow: 'hidden',
          pointerEvents: 'auto',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '14px 16px 12px',
            borderBottom: '1px solid var(--divider)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <div>
            <div style={{ fontSize: '16px', fontWeight: 800 }}>播放列表</div>
            <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '1px' }}>
              当前队列共 {tracks.length} 首曲目
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <button
              onClick={onCyclePlayMode}
              style={{
                padding: '5px 10px',
                borderRadius: '999px',
                background: 'var(--bg-surface-subtle)',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              {MODE_LABELS[playMode]}
            </button>
            {tracks.length > 0 && (
              <button
                onClick={onClearQueue}
                style={{
                  padding: '5px 10px',
                  borderRadius: '999px',
                  background: 'var(--bg-surface-subtle)',
                  color: 'var(--text-secondary)',
                  fontSize: '12px',
                  fontWeight: 600,
                }}
              >
                清空
              </button>
            )}
            <button
              aria-label="关闭播放列表"
              onClick={onClose}
              style={{
                width: '28px',
                height: '28px',
                borderRadius: '999px',
                background: 'var(--bg-surface-subtle)',
                fontSize: '13px',
                fontWeight: 700,
              }}
            >
              ✕
            </button>
          </div>
        </div>

        {/* Queue list */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '8px 10px 10px' }}>
          {tracks.length === 0 ? (
            <div
              style={{
                padding: '36px 16px',
                textAlign: 'center',
                color: 'var(--text-secondary)',
                fontSize: '13.5px',
              }}
            >
              播放列表为空，点击首页、发现、搜索或媒体库中的任意歌曲即可加入播放队列
            </div>
          ) : (
            tracks.map((item, idx) => {
              const active = idx === currentIndex;
              const liked = isTrackLiked(item);
              return (
                <div
                  key={`${item.providerId}-${item.id}-${idx}`}
                  onClick={() => onSelectIndex(idx)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    padding: '8px 10px',
                    borderRadius: '12px',
                    background: active ? 'var(--accent-soft)' : 'transparent',
                    cursor: 'pointer',
                    marginBottom: '2px',
                  }}
                >
                  <div
                    style={{
                      width: '38px',
                      height: '38px',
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
                    {!item.coverUrl && <SfIcon name="musicNote" size={15} color="rgba(255,255,255,0.9)" />}
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        fontSize: '13.5px',
                        fontWeight: active ? 700 : 500,
                        color: active ? 'var(--accent)' : 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {active && isPlaying ? '▶ ' : ''}
                      {item.title}
                    </div>
                    <div
                      style={{
                        fontSize: '11.5px',
                        color: 'var(--text-secondary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {formatTrackSubtitle(item)}
                    </div>
                  </div>

                  <button
                    aria-label={liked ? '取消喜欢' : '喜欢'}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleLikeTrack(item);
                    }}
                    style={{
                      width: '28px',
                      height: '28px',
                      borderRadius: '999px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <SfIcon
                      name="heart"
                      size={15}
                      color={liked ? '#FF2D55' : 'var(--text-tertiary)'}
                      filled={liked}
                    />
                  </button>

                  <button
                    aria-label="从播放列表移除"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemoveIndex(idx);
                    }}
                    style={{
                      width: '26px',
                      height: '26px',
                      borderRadius: '999px',
                      color: 'var(--text-secondary)',
                      fontSize: '12.5px',
                    }}
                  >
                    ✕
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </>
  );
};
