import { useEffect, useState, type ReactNode } from 'react';
import { WorkspaceProvider } from '../context/WorkspaceContext';
import { Sidebar } from './Sidebar';
import { MenuIcon } from './WorkspaceIcons';

const COLLAPSE_KEY = 'abumusa.sidebarCollapsed';

/**
 * ChatGPT-style workspace frame: a collapsible sidebar (drawer on phones) and
 * the page content area. Every signed-in page renders inside this layout.
 */
export function WorkspaceLayout({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleCollapse = () => {
    setCollapsed((previous) => {
      localStorage.setItem(COLLAPSE_KEY, previous ? '0' : '1');
      return !previous;
    });
  };

  return (
    <WorkspaceProvider>
      <div className={`ws${collapsed ? ' ws--collapsed' : ''}${mobileOpen ? ' ws--open' : ''}`}>
        <button
          type="button"
          className="ws__scrim"
          aria-label="Close navigation"
          tabIndex={mobileOpen ? 0 : -1}
          onClick={() => setMobileOpen(false)}
        />
        <aside className="ws__sidebar">
          <Sidebar
            collapsed={collapsed}
            onToggleCollapse={toggleCollapse}
            onNavigate={() => setMobileOpen(false)}
          />
        </aside>
        <div className="ws__main">
          <button
            type="button"
            className="ws__menu"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation"
            aria-controls="workspace-nav"
          >
            <MenuIcon size={20} />
          </button>
          {children}
        </div>
      </div>
    </WorkspaceProvider>
  );
}
