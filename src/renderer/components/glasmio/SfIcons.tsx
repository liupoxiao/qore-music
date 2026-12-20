import React from 'react';

export type SfIconName =
  | 'house'
  | 'safari'
  | 'library'
  | 'settings'
  | 'search'
  | 'play'
  | 'pause'
  | 'forward'
  | 'backward'
  | 'chevronBack'
  | 'chevronRight'
  | 'bell'
  | 'person'
  | 'sun'
  | 'moon'
  | 'heart'
  | 'ellipsis'
  | 'sparkles'
  | 'musicNote'
  | 'download'
  | 'cloud'
  | 'clock'
  | 'folder'
  | 'info'
  | 'queueList';

interface SfIconProps {
  name: SfIconName;
  size?: number;
  color?: string;
  filled?: boolean;
  style?: React.CSSProperties;
}

export const SfIcon: React.FC<SfIconProps> = ({
  name,
  size = 20,
  color = 'currentColor',
  filled = true,
  style,
}) => {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    style: { display: 'block', flexShrink: 0, ...style },
  };

  switch (name) {
    case 'house':
      return (
        <svg {...common}>
          <path
            d="M3.5 10.6L12 3.5l8.5 7.1v8.7a1.7 1.7 0 0 1-1.7 1.7h-4.3v-5.6a1.5 1.5 0 0 0-1.5-1.5h-2a1.5 1.5 0 0 0-1.5 1.5V21H5.2a1.7 1.7 0 0 1-1.7-1.7v-8.7z"
            fill={filled ? color : 'none'}
            stroke={color}
            strokeWidth={filled ? 1.2 : 1.9}
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'safari':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="9.2" stroke={color} strokeWidth="1.9" fill={filled ? color : 'none'} fillOpacity={filled ? 0.16 : 0} />
          <path
            d="M15.8 8.2l-2.3 5.3-5.3 2.3 2.3-5.3 5.3-2.3z"
            fill={color}
          />
        </svg>
      );
    case 'library':
      return (
        <svg {...common}>
          <rect x="4" y="6.5" width="16" height="14" rx="3" fill={filled ? color : 'none'} fillOpacity={filled ? 0.16 : 0} stroke={color} strokeWidth="1.8" />
          <path d="M6.8 3.6h10.4" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
          <path d="M10.5 16.2V10.5l5-1v5.2" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="9.4" cy="16.4" r="1.4" fill={color} />
          <circle cx="14.4" cy="15.2" r="1.4" fill={color} />
        </svg>
      );
    case 'settings':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="3.1" stroke={color} strokeWidth="1.9" />
          <path
            d="M19.4 13.5a7.5 7.5 0 0 0 0-3l2-1.5-2-3.4-2.3.8a7.4 7.4 0 0 0-2.6-1.5L14 2.5h-4l-.5 2.4a7.4 7.4 0 0 0-2.6 1.5l-2.3-.8-2 3.4 2 1.5a7.5 7.5 0 0 0 0 3l-2 1.5 2 3.4 2.3-.8a7.4 7.4 0 0 0 2.6 1.5l.5 2.4h4l.5-2.4a7.4 7.4 0 0 0 2.6-1.5l2.3.8 2-3.4-2-1.5z"
            stroke={color}
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'search':
      return (
        <svg {...common}>
          <circle cx="10.8" cy="10.8" r="6.8" stroke={color} strokeWidth="2.15" />
          <path d="M16 16l4.4 4.4" stroke={color} strokeWidth="2.15" strokeLinecap="round" />
        </svg>
      );
    case 'play':
      return (
        <svg {...common}>
          <path d="M7.2 5.4c0-1 1.1-1.6 1.9-1.1l10.2 6.6c.8.5.8 1.7 0 2.2L9.1 19.7c-.8.5-1.9-.1-1.9-1.1V5.4z" fill={color} />
        </svg>
      );
    case 'pause':
      return (
        <svg {...common}>
          <rect x="6.5" y="4.8" width="4" height="14.4" rx="1.4" fill={color} />
          <rect x="13.5" y="4.8" width="4" height="14.4" rx="1.4" fill={color} />
        </svg>
      );
    case 'forward':
      return (
        <svg {...common}>
          <path d="M4.5 6.8c0-.8.9-1.3 1.6-.9l6.2 4.3v-3.4c0-.8.9-1.3 1.6-.9l6.7 4.7c.6.4.6 1.3 0 1.8l-6.7 4.7c-.7.4-1.6-.1-1.6-.9v-3.4l-6.2 4.3c-.7.4-1.6-.1-1.6-.9V6.8z" fill={color} />
        </svg>
      );
    case 'backward':
      return (
        <svg {...common}>
          <path d="M19.5 6.8c0-.8-.9-1.3-1.6-.9l-6.2 4.3v-3.4c0-.8-.9-1.3-1.6-.9l-6.7 4.7c-.6.4-.6 1.3 0 1.8l6.7 4.7c.7.4 1.6-.1 1.6-.9v-3.4l6.2 4.3c.7.4 1.6-.1 1.6-.9V6.8z" fill={color} />
        </svg>
      );
    case 'chevronBack':
      return (
        <svg {...common}>
          <path d="M14.8 5.2L8 12l6.8 6.8" stroke={color} strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'chevronRight':
      return (
        <svg {...common}>
          <path d="M9.5 6.2L15.3 12l-5.8 5.8" stroke={color} strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'bell':
      return (
        <svg {...common}>
          <path d="M18 15.5V10a6 6 0 0 0-12 0v5.5L4.4 17.5h15.2L18 15.5z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M9.8 19.5a2.3 2.3 0 0 0 4.4 0" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'person':
      return (
        <svg {...common}>
          <circle cx="12" cy="8.4" r="3.6" stroke={color} strokeWidth="1.85" />
          <path d="M5.2 19.4c1.3-3.1 4-4.6 6.8-4.6s5.5 1.5 6.8 4.6" stroke={color} strokeWidth="1.85" strokeLinecap="round" />
        </svg>
      );
    case 'sun':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="4.2" fill={color} />
          <path d="M12 2.8v2.2M12 19v2.2M4.8 4.8l1.6 1.6M17.6 17.6l1.6 1.6M2.8 12h2.2M19 12h2.2M4.8 19.2l1.6-1.6M17.6 6.4l1.6-1.6" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
        </svg>
      );
    case 'moon':
      return (
        <svg {...common}>
          <path d="M19.8 14.7A7.8 7.8 0 0 1 9.3 4.2a8.2 8.2 0 1 0 10.5 10.5z" fill={color} />
        </svg>
      );
    case 'heart':
      return (
        <svg {...common}>
          <path d="M12 20.2s-7.4-4.7-7.4-10A4.4 4.4 0 0 1 12 6.8a4.4 4.4 0 0 1 7.4 3.4c0 5.3-7.4 10-7.4 10z" fill={filled ? color : 'none'} stroke={color} strokeWidth="1.8" />
        </svg>
      );
    case 'ellipsis':
      return (
        <svg {...common}>
          <circle cx="5.5" cy="12" r="1.7" fill={color} />
          <circle cx="12" cy="12" r="1.7" fill={color} />
          <circle cx="18.5" cy="12" r="1.7" fill={color} />
        </svg>
      );
    case 'sparkles':
      return (
        <svg {...common}>
          <path d="M12 3l1.9 5.6L19.5 10.5l-5.6 1.9L12 18l-1.9-5.6-5.6-1.9 5.6-1.9L12 3z" fill={color} />
        </svg>
      );
    case 'musicNote':
      return (
        <svg {...common}>
          <path d="M10 17.5V6.2l9-1.7v11" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="7.8" cy="17.8" r="2.3" fill={color} />
          <circle cx="16.8" cy="15.8" r="2.3" fill={color} />
        </svg>
      );
    case 'download':
      return (
        <svg {...common}>
          <path d="M12 4.2v11.2m0 0l-4-4m4 4l4-4M5.2 19.2h13.6" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'cloud':
      return (
        <svg {...common}>
          <path d="M7.2 18.2h10.2a4 4 0 0 0 .7-7.9A5.5 5.5 0 0 0 7.4 8.7 4.2 4.2 0 0 0 7.2 18.2z" stroke={color} strokeWidth="1.85" strokeLinejoin="round" />
        </svg>
      );
    case 'clock':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.6" stroke={color} strokeWidth="1.85" />
          <path d="M12 7.4V12l3.2 2" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case 'folder':
      return (
        <svg {...common}>
          <path d="M3.8 7.5A2 2 0 0 1 5.8 5.5h4l1.8 2h6.6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5.8a2 2 0 0 1-2-2v-10z" stroke={color} strokeWidth="1.85" strokeLinejoin="round" />
        </svg>
      );
    case 'info':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.6" stroke={color} strokeWidth="1.85" />
          <path d="M12 11v5.2" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
          <circle cx="12" cy="7.8" r="1.1" fill={color} />
        </svg>
      );
    case 'queueList':
      return (
        <svg {...common}>
          <path d="M4 6.5h11M4 12h11M4 17.5h7.5" stroke={color} strokeWidth="2" strokeLinecap="round" />
          <path d="M17.5 14.2v5.3m0-5.3l3 1.4" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="16.4" cy="19.4" r="1.5" fill={color} />
        </svg>
      );
  }
};
