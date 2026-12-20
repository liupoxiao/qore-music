import React from 'react';
import { GlasmioSurface } from './GlasmioSurface';
import { SfIcon, SfIconName } from './SfIcons';

export interface HeaderAction {
  id: string;
  icon: SfIconName;
  label: string;
  onClick: () => void;
}

export interface CollapsibleHeaderProps {
  title: string;
  subtitle?: string;
  scrollProgress: number; // 0 = expanded large title, 1 = collapsed centered top bar
  isDark: boolean;
  onBack?: () => void;
  vipBadge?: string;
  onClickVip?: () => void;
  actions?: HeaderAction[];
}

/**
 * 1:1 port of Glasmio CollapsibleHeader:
 * - Large bold iOS title smoothly collapses into a centered frosted top bar
 * - Top-left circular liquid glass back button (when on a detail page)
 * - Top-right dual-icon merged liquid glass capsule
 */
export const CollapsibleHeader: React.FC<CollapsibleHeaderProps> = ({
  title,
  subtitle,
  scrollProgress,
  isDark,
  onBack,
  vipBadge,
  onClickVip,
  actions = [],
}) => {
  const clamped = Math.max(0, Math.min(1, scrollProgress));
  const collapsedTitleOpacity = Math.max(0, (clamped - 0.55) / 0.45);
  const topBarBgOpacity = Math.min(1, clamped * 1.25);

  return (
    <header
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 30,
        height: '58px',
        padding: '0 24px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        pointerEvents: 'none',
      }}
    >
      {/* Frosted top bar backdrop fading in as scroll progresses */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: 'var(--glass-topbar-tint)',
          backdropFilter: `blur(${16 * topBarBgOpacity}px) saturate(1.8)`,
          WebkitBackdropFilter: `blur(${16 * topBarBgOpacity}px) saturate(1.8)`,
          borderBottom: `1px solid ${topBarBgOpacity > 0.2 ? 'var(--divider)' : 'transparent'}`,
          opacity: topBarBgOpacity,
          transition: 'border-color 180ms ease',
          pointerEvents: 'none',
        }}
      />

      {/* Left: Circular Liquid Glass Back Button (if detail route) */}
      <div style={{ position: 'relative', zIndex: 2, minWidth: '88px', display: 'flex', alignItems: 'center', pointerEvents: 'auto' }}>
        {onBack && (
          <GlasmioSurface
            variant="button"
            isDark={isDark}
            borderRadius={999}
            onClick={onBack}
            style={{ width: '40px', height: '40px', cursor: 'pointer' }}
          >
            <SfIcon name="chevronBack" size={19} style={{ transform: 'translateX(-1px)' }} />
          </GlasmioSurface>
        )}
      </div>

      {/* Center: Collapsed Title */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          textAlign: 'center',
          opacity: collapsedTitleOpacity,
          transform: `translateY(${(1 - collapsedTitleOpacity) * 6}px)`,
          transition: 'opacity 140ms ease, transform 140ms ease',
          pointerEvents: 'none',
        }}
      >
        <div style={{ fontSize: '16px', fontWeight: 700, lineHeight: 1.2 }}>{title}</div>
        {subtitle && (
          <div style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>{subtitle}</div>
        )}
      </div>

      {/* Right: Optional VIP Badge + Dual-Icon Liquid Glass Capsule */}
      <div style={{ position: 'relative', zIndex: 2, minWidth: '88px', display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '8px', pointerEvents: 'auto' }}>
        {vipBadge && (
          <button
            onClick={onClickVip}
            title={`已激活会员权益：${vipBadge}`}
            style={{
              height: '30px',
              padding: '0 10px',
              borderRadius: '999px',
              background: 'linear-gradient(135deg, #28C76F 0%, #11998E 100%)',
              color: '#FFFFFF',
              fontSize: '11.5px',
              fontWeight: 800,
              boxShadow: '0 4px 12px rgba(17, 153, 142, 0.28)',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              whiteSpace: 'nowrap',
            }}
          >
            <span>VIP · {vipBadge}</span>
          </button>
        )}
        {actions.length > 0 && (
          <GlasmioSurface
            variant="button"
            isDark={isDark}
            borderRadius={999}
            style={{
              height: '40px',
              padding: '0 6px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
              {actions.map((act) => (
                <button
                  key={act.id}
                  title={act.label}
                  aria-label={act.label}
                  onClick={act.onClick}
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
                  <SfIcon name={act.icon} size={18} />
                </button>
              ))}
            </div>
          </GlasmioSurface>
        )}
      </div>
    </header>
  );
};
