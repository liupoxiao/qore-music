import React from 'react';
import { GlasmioSurface } from './GlasmioSurface';
import { SfIcon } from './SfIcons';

export interface FloatingMiniPlayerProps {
  title: string;
  artist: string;
  coverUrl?: string;
  coverGradient: string;
  isPlaying: boolean;
  isLoading?: boolean;
  isDark: boolean;
  queueCount: number;
  queueOpen: boolean;
  onPrev: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onToggleQueue: () => void;
  onOpenPlayer: () => void;
}

/**
 * 1:1 port of MiniPlayer.kt (Floating liquid glass capsule above the bottom navigation bar)
 * enhanced with desktop transport & direct Playback Queue (播放列表) drawer toggle.
 */
export const FloatingMiniPlayer: React.FC<FloatingMiniPlayerProps> = ({
  title,
  artist,
  coverUrl,
  coverGradient,
  isPlaying,
  isLoading = false,
  isDark,
  queueCount,
  queueOpen,
  onPrev,
  onTogglePlay,
  onNext,
  onToggleQueue,
  onOpenPlayer,
}) => {
  return (
    <GlasmioSurface
      variant="miniPlayer"
      isDark={isDark}
      borderRadius={999}
      data-testid="floating-mini-player"
      onClick={onOpenPlayer}
      style={{
        width: 'min(488px, calc(100vw - 48px))',
        height: '54px',
        cursor: 'pointer',
        pointerEvents: 'auto',
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          padding: '0 12px 0 9px',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
        }}
      >
        {/* Artwork thumbnail */}
        <div
          style={{
            width: '36px',
            height: '36px',
            borderRadius: '8px',
            background: coverUrl ? `url("${coverUrl}") center/cover no-repeat` : coverGradient,
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.22)',
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {!coverUrl && <SfIcon name="musicNote" size={16} color="rgba(255,255,255,0.9)" />}
        </div>

        {/* Title & Artist */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: '13.5px',
              fontWeight: 600,
              color: 'var(--text-primary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              lineHeight: 1.25,
            }}
          >
            {title}
          </div>
          <div
            style={{
              fontSize: '11.5px',
              color: 'var(--text-secondary)',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              lineHeight: 1.2,
            }}
          >
            {isLoading ? '正在解析音频流…' : artist}
          </div>
        </div>

        {/* Controls: Prev + Play/Pause + Next + Playback Queue (播放列表) */}
        <div
          style={{ display: 'flex', alignItems: 'center', gap: '2px' }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            aria-label="上一首"
            title="上一首"
            onClick={onPrev}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '999px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-primary)',
            }}
          >
            <SfIcon name="backward" size={16} />
          </button>
          <button
            aria-label={isPlaying ? '暂停' : '播放'}
            title={isPlaying ? '暂停' : '播放'}
            onClick={onTogglePlay}
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '999px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-primary)',
            }}
          >
            <SfIcon name={isPlaying ? 'pause' : 'play'} size={19} />
          </button>
          <button
            aria-label="下一首"
            title="下一首"
            onClick={onNext}
            style={{
              width: '32px',
              height: '32px',
              borderRadius: '999px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: 'var(--text-primary)',
            }}
          >
            <SfIcon name="forward" size={17} />
          </button>
          <button
            aria-label="播放列表"
            title={`播放列表 (${queueCount} 首)`}
            data-testid="mini-player-queue-btn"
            onClick={onToggleQueue}
            style={{
              height: '32px',
              padding: '0 9px',
              borderRadius: '999px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              background: queueOpen ? 'var(--accent)' : 'var(--bg-surface-subtle)',
              color: queueOpen ? '#FFFFFF' : 'var(--text-primary)',
              fontSize: '11.5px',
              fontWeight: 700,
              marginLeft: '3px',
              transition: 'background 180ms ease, color 180ms ease',
            }}
          >
            <SfIcon name="queueList" size={15} color={queueOpen ? '#FFFFFF' : 'var(--text-primary)'} />
            <span>{queueCount}</span>
          </button>
        </div>
      </div>
    </GlasmioSurface>
  );
};
