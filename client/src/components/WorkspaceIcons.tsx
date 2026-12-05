import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function props({ size = 18, ...rest }: IconProps) {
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

export function MenuIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </svg>
  );
}

export function ChevronLeftIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M15 5l-7 7 7 7" />
    </svg>
  );
}

export function ChevronRightIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M9 5l7 7-7 7" />
    </svg>
  );
}

export function ChevronDownIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M5 9l7 7 7-7" />
    </svg>
  );
}

export function SearchIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.6-3.6" />
    </svg>
  );
}

export function ImageIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <rect x="3" y="4" width="18" height="16" rx="2.5" />
      <circle cx="9" cy="10" r="1.6" />
      <path d="M4 17l4.5-4.5 3.5 3.5 3-3L20 17" />
    </svg>
  );
}

export function LibraryIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M4 5.5A1.5 1.5 0 015.5 4H9v16H5.5A1.5 1.5 0 014 18.5z" />
      <path d="M12 4h3.5A1.5 1.5 0 0117 5.5v13a1.5 1.5 0 01-1.5 1.5H12z" />
      <path d="M19.5 6l1.6 12.2" />
    </svg>
  );
}

export function SlidersIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M4 7h10M18 7h2M4 17h4M12 17h8" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="10" cy="17" r="2" />
    </svg>
  );
}

export function FolderIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M3 7.5A1.5 1.5 0 014.5 6H9l2 2.5h8.5A1.5 1.5 0 0121 10v7.5A1.5 1.5 0 0119.5 19h-15A1.5 1.5 0 013 17.5z" />
    </svg>
  );
}

export function GridIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <rect x="3.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="1.6" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.6" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="1.6" />
    </svg>
  );
}

export function BrainIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M9.5 4a3 3 0 00-3 3 3 3 0 00-1.2 5.7A3 3 0 007 18a3 3 0 004.5 2.6V4.8A2.8 2.8 0 009.5 4z" />
      <path d="M14.5 4a3 3 0 013 3 3 3 0 011.2 5.7A3 3 0 0117 18a3 3 0 01-4.5 2.6V4.8A2.8 2.8 0 0114.5 4z" />
    </svg>
  );
}

export function ShieldCheckIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M12 3l7 3v6c0 4.2-2.9 7.6-7 9-4.1-1.4-7-4.8-7-9V6z" />
      <path d="M9 12l2.2 2.2L15.5 10" />
    </svg>
  );
}

export function PinIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M9 3h6l-1 6 4 3v2H6v-2l4-3z" />
      <path d="M12 14v7" />
    </svg>
  );
}

export function ArchiveIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <rect x="3" y="4" width="18" height="4.5" rx="1.4" />
      <path d="M4.5 8.5V19a1 1 0 001 1h13a1 1 0 001-1V8.5" />
      <path d="M10 12.5h4" />
    </svg>
  );
}

export function DownloadIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M12 4v10" />
      <path d="M8 10.5l4 4 4-4" />
      <path d="M5 19h14" />
    </svg>
  );
}

export function RefreshIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M20 11a8 8 0 10-2.6 6.4" />
      <path d="M20 5v6h-6" />
    </svg>
  );
}

export function EditIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M4 20h4l10-10-4-4L4 16z" />
      <path d="M14 6l4 4" />
    </svg>
  );
}

export function MoreIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <circle cx="5" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function MicIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <rect x="9" y="3" width="6" height="10" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0013 0" />
      <path d="M12 17.5V21" />
    </svg>
  );
}

export function PaperclipIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M20 11.5l-7.7 7.7a4.5 4.5 0 11-6.4-6.4l8-8a3 3 0 114.3 4.3l-8 8a1.5 1.5 0 11-2.1-2.1l7-7" />
    </svg>
  );
}

export function SpeakIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M4 9.5h3l4.5-3.5v12L7 14.5H4z" />
      <path d="M15.5 9a4 4 0 010 6" />
      <path d="M18 6.5a7.5 7.5 0 010 11" />
    </svg>
  );
}

export function BookIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M4 5.5A1.5 1.5 0 015.5 4H11v16H5.5A1.5 1.5 0 014 18.5z" />
      <path d="M20 5.5A1.5 1.5 0 0018.5 4H13v16h5.5A1.5 1.5 0 0020 18.5z" />
    </svg>
  );
}

export function CodeIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M9 8l-4 4 4 4" />
      <path d="M15 8l4 4-4 4" />
    </svg>
  );
}

export function PlusIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function SettingsIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <circle cx="12" cy="12" r="3.1" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .34 1.87l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.09A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.87.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 3 15a1.7 1.7 0 0 0-1.55-1H1a2 2 0 1 1 0-4h.09A1.7 1.7 0 0 0 2.6 8.6a1.7 1.7 0 0 0-.34-1.87l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.7 1.7 0 0 0 7 4.6h.09A1.7 1.7 0 0 0 8.6 3V3a2 2 0 1 1 4 0v.09a1.7 1.7 0 0 0 2.9 1.2 1.7 1.7 0 0 0 1.87-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9v.09a1.7 1.7 0 0 0 1.6 1.51H21a2 2 0 1 1 0 4h-.09a1.7 1.7 0 0 0-1.51 1.4z" />
    </svg>
  );
}

export function SparkleIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M12 3l1.9 4.7L18.6 9.6l-4.7 1.9L12 16.2l-1.9-4.7L5.4 9.6l4.7-1.9z" />
      <path d="M18 15.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />
    </svg>
  );
}

export const SparklesIcon = SparkleIcon;

export function TrashIcon(p: IconProps) {
  return (
    <svg {...props(p)}>
      <path d="M4 7h16M9 7V4.8A.8.8 0 0 1 9.8 4h4.4a.8.8 0 0 1 .8.8V7" />
      <path d="M6.5 7l.8 12.2a1.8 1.8 0 0 0 1.8 1.8h5.8a1.8 1.8 0 0 0 1.8-1.8L17.5 7" />
      <path d="M10.5 11v6M13.5 11v6" />
    </svg>
  );
}
