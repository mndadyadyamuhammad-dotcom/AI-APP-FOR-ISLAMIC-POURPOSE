import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function iconProps({ size = 20, ...rest }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': 'true' as const,
    focusable: 'false' as const,
    ...rest,
  };
}

export const MenuIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </svg>
);

export const CloseIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

export const PlusIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M12 5v14M5 12h14" />
  </svg>
);

export const SendIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M4.5 12.5 20 5l-4.5 14.5-3.6-5.4-7.4-1.6Z" />
    <path d="m11.9 14.1 3.4-3.6" />
  </svg>
);

export const StopIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <rect x="6.5" y="6.5" width="11" height="11" rx="2.5" fill="currentColor" stroke="none" />
  </svg>
);

export const ChatIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M20 14.5a3 3 0 0 1-3 3H9l-4 3.5v-14a3 3 0 0 1 3-3h9a3 3 0 0 1 3 3Z" />
    <path d="M8.5 9.5h7M8.5 13h4.5" />
  </svg>
);

export const SettingsIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <circle cx="12" cy="12" r="3.2" />
    <path d="M19.4 14.6a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.9 2.9l-.1-.1a1.7 1.7 0 0 0-2.9 1.2v.3a2 2 0 1 1-4 0v-.2a1.7 1.7 0 0 0-2.9-1.2l-.1.1a2 2 0 1 1-2.9-2.9l.1-.1a1.7 1.7 0 0 0-1.2-2.9H2.7a2 2 0 1 1 0-4h.2a1.7 1.7 0 0 0 1.2-2.9l-.1-.1a2 2 0 1 1 2.9-2.9l.1.1a1.7 1.7 0 0 0 2.9-1.2V2.7a2 2 0 1 1 4 0v.2a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.9 2.9l-.1.1a1.7 1.7 0 0 0 1.2 2.9h.3a2 2 0 1 1 0 4h-.2a1.7 1.7 0 0 0-1.5 1Z" />
  </svg>
);

export const LogoutIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3" />
    <path d="M10 8l-4 4 4 4M6 12h9" />
  </svg>
);

export const TrashIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M4 7h16M9.5 7V5.5A1.5 1.5 0 0 1 11 4h2a1.5 1.5 0 0 1 1.5 1.5V7" />
    <path d="M6.5 7l.8 12.1A2 2 0 0 0 9.3 21h5.4a2 2 0 0 0 2-1.9L17.5 7" />
    <path d="M10.5 11v6M13.5 11v6" />
  </svg>
);

export const PencilIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M4 20h4l10.5-10.5a2.1 2.1 0 0 0-3-3L5 17v3Z" />
    <path d="m13.5 6.5 3 3" />
  </svg>
);

export const SparkleIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M12 3.5l1.8 4.9 4.9 1.8-4.9 1.8L12 16.9l-1.8-4.9L5.3 10.2l4.9-1.8L12 3.5Z" />
    <path d="M18.5 15.5l.9 2.2 2.2.9-2.2.9-.9 2.2-.9-2.2-2.2-.9 2.2-.9.9-2.2Z" />
  </svg>
);

export const BookIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M12 6.5C10.6 5.2 8.6 4.5 6 4.5H4v14h2c2.6 0 4.6.7 6 2 1.4-1.3 3.4-2 6-2h2v-14h-2c-2.6 0-4.6.7-6 2Z" />
    <path d="M12 6.5V20" />
  </svg>
);

export const GraduationIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M2.5 9 12 4.5 21.5 9 12 13.5 2.5 9Z" />
    <path d="M6.5 11v4.6c0 1.6 2.5 2.9 5.5 2.9s5.5-1.3 5.5-2.9V11" />
    <path d="M21.5 9v5" />
  </svg>
);

export const CodeIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M8.5 8 4.5 12l4 4M15.5 8l4 4-4 4M13.5 5.5l-3 13" />
  </svg>
);

export const SearchIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <circle cx="11" cy="11" r="6.5" />
    <path d="m16 16 4.5 4.5" />
  </svg>
);

export const GlobeIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M3.5 12h17M12 3.5c2.4 2.3 3.6 5.2 3.6 8.5s-1.2 6.2-3.6 8.5c-2.4-2.3-3.6-5.2-3.6-8.5S9.6 5.8 12 3.5Z" />
  </svg>
);

export const ShieldIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M12 3.5 19 6v6c0 4.2-2.9 7.4-7 8.5-4.1-1.1-7-4.3-7-8.5V6l7-2.5Z" />
    <path d="m9 12 2.2 2.2L15.5 10" />
  </svg>
);

export const MoonIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" />
  </svg>
);

export const SunIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M2.5 12h2M19.5 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" />
  </svg>
);

export const MonitorIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <rect x="3" y="4.5" width="18" height="12" rx="2" />
    <path d="M9 20h6M12 16.5V20" />
  </svg>
);

export const UserIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <circle cx="12" cy="8.5" r="3.5" />
    <path d="M5 20a7 7 0 0 1 14 0" />
  </svg>
);

export const CheckIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="m5 12.5 4.5 4.5L19 7" />
  </svg>
);

export const ArrowRightIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M4 12h15M13 6l6 6-6 6" />
  </svg>
);

export const CopyIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <rect x="9" y="9" width="11" height="11" rx="2" />
    <path d="M15 6.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1.5" />
  </svg>
);

export const AlertIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M12 4.5 21 19.5H3L12 4.5Z" />
    <path d="M12 10v4M12 17h.01" />
  </svg>
);

export const RefreshIcon = (props: IconProps) => (
  <svg {...iconProps(props)}>
    <path d="M20 12a8 8 0 1 1-2.4-5.7" />
    <path d="M20 4.5V10h-5.5" />
  </svg>
);
