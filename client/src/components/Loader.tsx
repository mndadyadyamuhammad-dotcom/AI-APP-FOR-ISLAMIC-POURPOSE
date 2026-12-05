export function Spinner({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <span
      className={`spinner ${className}`.trim()}
      style={{ width: size, height: size }}
      role="status"
      aria-label="Loading"
    />
  );
}

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="page-loader">
      <Spinner size={30} />
      <p>{label}</p>
    </div>
  );
}

export function InlineLoader({ label }: { label: string }) {
  return (
    <span className="inline-loader">
      <Spinner size={16} />
      <span>{label}</span>
    </span>
  );
}

export { AlertIcon } from './Icons';
