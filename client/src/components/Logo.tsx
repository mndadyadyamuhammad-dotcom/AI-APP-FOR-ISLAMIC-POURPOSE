interface LogoProps {
  size?: number;
  withText?: boolean;
  tone?: 'default' | 'light';
}

/** Eight-pointed star mark: blue field, gold geometry, central dot. */
export function LogoMark({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <rect width="64" height="64" rx="15" fill="#0f3d8c" />
      <rect x="0" y="0" width="64" height="32" rx="15" fill="#1552b3" opacity="0.55" />
      <g fill="none" stroke="#e8bd4b" strokeWidth="2.6" strokeLinejoin="round">
        <rect x="19" y="19" width="26" height="26" rx="3" />
        <rect x="19" y="19" width="26" height="26" rx="3" transform="rotate(45 32 32)" />
      </g>
      <circle cx="32" cy="32" r="3.6" fill="#f8e2a4" />
    </svg>
  );
}

export function Logo({ size = 38, withText = true, tone = 'default' }: LogoProps) {
  return (
    <span className={`logo logo--${tone}`}>
      <LogoMark size={size} />
      {withText ? (
        <span className="logo__text">
          Abumusa<span className="logo__ai">AI</span>
        </span>
      ) : null}
    </span>
  );
}
