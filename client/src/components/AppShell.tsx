import type { ReactNode } from 'react';

interface AppShellProps {
  sidebar: ReactNode;
  children: ReactNode;
  open: boolean;
  onClose: () => void;
}

export function AppShell({ sidebar, children, open, onClose }: AppShellProps) {
  return (
    <div className={`shell${open ? ' shell--open' : ''}`}>
      <button
        type="button"
        className="shell__scrim"
        aria-label="Close menu"
        tabIndex={open ? 0 : -1}
        onClick={onClose}
      />
      <aside className="shell__sidebar" id="app-sidebar" aria-hidden={!open ? undefined : false}>
        {sidebar}
      </aside>
      <div className="shell__main">{children}</div>
    </div>
  );
}
