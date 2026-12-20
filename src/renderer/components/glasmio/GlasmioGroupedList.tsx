import React from 'react';
import { SfIcon, SfIconName } from './SfIcons';

export interface GlasmioGroupedListProps {
  header?: string;
  footer?: string;
  children: React.ReactNode;
}

export const GlasmioGroupedList: React.FC<GlasmioGroupedListProps> = ({
  header,
  footer,
  children,
}) => {
  return (
    <section style={{ marginBottom: '22px' }}>
      {header && (
        <div
          style={{
            fontSize: '12.5px',
            fontWeight: 600,
            color: 'var(--text-secondary)',
            padding: '0 16px 7px',
            textTransform: 'uppercase',
          }}
        >
          {header}
        </div>
      )}
      <div
        style={{
          background: 'var(--bg-surface)',
          borderRadius: '18px',
          overflow: 'hidden',
          border: '1px solid var(--divider)',
        }}
      >
        {children}
      </div>
      {footer && (
        <div
          style={{
            fontSize: '12px',
            color: 'var(--text-secondary)',
            padding: '7px 16px 0',
            lineHeight: 1.45,
          }}
        >
          {footer}
        </div>
      )}
    </section>
  );
};

export interface GlasmioListRowProps {
  icon?: SfIconName;
  iconBg?: string;
  coverUrl?: string;
  title: string;
  subtitle?: string;
  value?: string;
  trailing?: React.ReactNode;
  showChevron?: boolean;
  isLast?: boolean;
  onClick?: () => void;
}

export const GlasmioListRow: React.FC<GlasmioListRowProps> = ({
  icon,
  iconBg = 'var(--accent)',
  coverUrl,
  title,
  subtitle,
  value,
  trailing,
  showChevron = false,
  isLast = false,
  onClick,
}) => {
  return (
    <div
      onClick={onClick}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '13px',
        padding: '10px 16px',
        cursor: onClick ? 'pointer' : 'default',
        position: 'relative',
      }}
    >
      {coverUrl ? (
        <div
          style={{
            width: '40px',
            height: '40px',
            borderRadius: '8px',
            background: `url("${coverUrl}") center/cover no-repeat`,
            boxShadow: '0 2px 8px rgba(0,0,0,0.14)',
            flexShrink: 0,
          }}
        />
      ) : (
        icon && (
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              background: iconBg,
              color: '#FFFFFF',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <SfIcon name={icon} size={17} color="#FFFFFF" />
          </div>
        )
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: '15px', fontWeight: 500, color: 'var(--text-primary)' }}>{title}</div>
        {subtitle && (
          <div style={{ fontSize: '12.5px', color: 'var(--text-secondary)', marginTop: '2px' }}>
            {subtitle}
          </div>
        )}
      </div>
      {value && (
        <div style={{ fontSize: '14px', color: 'var(--text-secondary)' }}>{value}</div>
      )}
      {trailing}
      {showChevron && (
        <SfIcon name="chevronRight" size={16} color="var(--text-tertiary)" />
      )}
      {!isLast && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: coverUrl ? '69px' : icon ? '63px' : '16px',
            right: 0,
            bottom: 0,
            height: '1px',
            background: 'var(--divider)',
          }}
        />
      )}
    </div>
  );
};

export interface GlasmioSwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  ariaLabel?: string;
}

export const GlasmioSwitch: React.FC<GlasmioSwitchProps> = ({
  checked,
  onChange,
  ariaLabel,
}) => {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      style={{
        width: '50px',
        height: '30px',
        borderRadius: '999px',
        padding: '2px',
        background: checked ? '#34C759' : 'var(--bg-surface-subtle)',
        transition: 'background 220ms ease',
        display: 'flex',
        alignItems: 'center',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          width: '26px',
          height: '26px',
          borderRadius: '999px',
          background: '#FFFFFF',
          boxShadow: '0 2px 6px rgba(0,0,0,0.22)',
          transform: `translateX(${checked ? '20px' : '0px'})`,
          transition: 'transform 260ms cubic-bezier(0.22, 1.35, 0.36, 1)',
        }}
      />
    </button>
  );
};
