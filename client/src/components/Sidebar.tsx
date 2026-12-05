import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { api } from '../lib/api';
import type { Conversation } from '../lib/types';
import { Logo, LogoMark } from './Logo';
import {
  ArchiveIcon,
  BrainIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FolderIcon,
  GridIcon,
  ImageIcon,
  LibraryIcon,
  MoreIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SlidersIcon,
  SparkleIcon,
} from './WorkspaceIcons';
import { CheckIcon, CloseIcon, LogoutIcon, PencilIcon, TrashIcon } from './Icons';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  onNavigate: () => void;
}

const NAV = [
  { to: '/images', label: 'AI Image Generation', icon: ImageIcon },
  { to: '/library', label: 'Library', icon: LibraryIcon },
  { to: '/customize', label: 'Customize AI', icon: SlidersIcon },
  { to: '/projects', label: 'Projects', icon: FolderIcon },
  { to: '/tools', label: 'Tools & Integrations', icon: GridIcon },
  { to: '/memory', label: 'Memory', icon: BrainIcon },
];

function groupOf(iso: string): 'today' | 'week' | 'earlier' {
  const date = new Date(iso);
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return 'today';
  const days = (now.getTime() - date.getTime()) / 86_400_000;
  return days <= 7 ? 'week' : 'earlier';
}

export function Sidebar({ collapsed, onToggleCollapse, onNavigate }: SidebarProps) {
  const { user, logout } = useApp();
  const { conversations, archived, folders, loading, patchConversation, removeConversation, refreshAll } =
    useWorkspace();
  const navigate = useNavigate();
  const location = useLocation();

  const [query, setQuery] = useState('');
  const [menuId, setMenuId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId) editRef.current?.focus();
  }, [editingId]);

  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuId]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return conversations;
    return conversations.filter(
      (item) =>
        item.title.toLowerCase().includes(term) ||
        String(item.lastMessage || '').toLowerCase().includes(term),
    );
  }, [conversations, query]);

  const pinned = filtered.filter((item) => item.pinned);
  const rest = filtered.filter((item) => !item.pinned);
  const today = rest.filter((item) => groupOf(item.updatedAt) === 'today');
  const week = rest.filter((item) => groupOf(item.updatedAt) === 'week');
  const earlier = rest.filter((item) => groupOf(item.updatedAt) === 'earlier');

  const newChat = () => {
    onNavigate();
    window.dispatchEvent(new CustomEvent('abumusa:new-chat'));
    if (location.pathname !== '/chat') navigate('/chat');
  };

  const open = (id: string) => {
    onNavigate();
    navigate(`/chat/${id}`);
  };

  const beginRename = (conversation: Conversation) => {
    setError(null);
    setMenuId(null);
    setEditingId(conversation.id);
    setEditingValue(conversation.title);
  };

  const commitRename = async (id: string) => {
    const title = editingValue.trim();
    if (!title) {
      setEditingId(null);
      return;
    }
    try {
      await api.renameConversation(id, title);
      patchConversation(id, { title });
      setEditingId(null);
    } catch (renameError) {
      setError(renameError instanceof Error ? renameError.message : 'Could not rename this chat.');
    }
  };

  const togglePin = async (conversation: Conversation) => {
    setMenuId(null);
    const pinnedNext = !conversation.pinned;
    patchConversation(conversation.id, { pinned: pinnedNext });
    try {
      await api.updateConversation(conversation.id, { pinned: pinnedNext });
    } catch {
      patchConversation(conversation.id, { pinned: !pinnedNext });
      setError('Could not update this chat.');
    }
  };

  const setArchivedState = async (conversation: Conversation, next: boolean) => {
    setMenuId(null);
    try {
      await api.updateConversation(conversation.id, { archived: next });
      removeConversation(conversation.id);
      await refreshAll();
      if (next) setError(null);
    } catch {
      setError('Could not archive this chat.');
    }
  };

  const moveToFolder = async (conversation: Conversation, folderId: string | null) => {
    setMenuId(null);
    try {
      await api.updateConversation(conversation.id, { folderId });
      patchConversation(conversation.id, { folderId });
    } catch {
      setError('Could not move this chat.');
    }
  };

  const remove = async (conversation: Conversation) => {
    setMenuId(null);
    if (!window.confirm(`Delete “${conversation.title}”? This cannot be undone.`)) return;
    try {
      await api.deleteConversation(conversation.id);
      removeConversation(conversation.id);
      if (location.pathname === `/chat/${conversation.id}`) navigate('/chat');
    } catch {
      setError('Could not delete this chat.');
    }
  };

  const signOut = async () => {
    await logout();
    navigate('/');
  };

  const renderItem = (conversation: Conversation, isArchived = false) => {
    const active = location.pathname === `/chat/${conversation.id}`;
    if (editingId === conversation.id) {
      return (
        <li key={conversation.id} className="chat-item chat-item--editing">
          <input
            ref={editRef}
            className="chat-item__input"
            value={editingValue}
            maxLength={120}
            aria-label="Conversation title"
            onChange={(event) => setEditingValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void commitRename(conversation.id);
              if (event.key === 'Escape') setEditingId(null);
            }}
          />
          <button type="button" className="chat-item__icon" aria-label="Save title" onClick={() => void commitRename(conversation.id)}>
            <CheckIcon size={15} />
          </button>
          <button type="button" className="chat-item__icon" aria-label="Cancel rename" onClick={() => setEditingId(null)}>
            <CloseIcon size={15} />
          </button>
        </li>
      );
    }

    return (
      <li key={conversation.id} className={`chat-item${active ? ' chat-item--active' : ''}`}>
        <button type="button" className="chat-item__open" onClick={() => open(conversation.id)} title={conversation.title}>
          {conversation.pinned ? <PinIcon size={14} /> : <SparkleIcon size={14} />}
          <span>{conversation.title}</span>
        </button>
        <button
          type="button"
          className="chat-item__icon chat-item__more"
          aria-label={`Actions for ${conversation.title}`}
          aria-expanded={menuId === conversation.id}
          onClick={(event) => {
            event.stopPropagation();
            setMenuId(menuId === conversation.id ? null : conversation.id);
          }}
        >
          <MoreIcon size={16} />
        </button>
        {menuId === conversation.id ? (
          <div className="chat-menu" role="menu" onClick={(event) => event.stopPropagation()}>
            {isArchived ? (
              <button type="button" role="menuitem" onClick={() => void setArchivedState(conversation, false)}>
                <ArchiveIcon size={15} />
                <span>Unarchive</span>
              </button>
            ) : (
              <>
                <button type="button" role="menuitem" onClick={() => beginRename(conversation)}>
                  <PencilIcon size={15} />
                  <span>Rename</span>
                </button>
                <button type="button" role="menuitem" onClick={() => void togglePin(conversation)}>
                  <PinIcon size={15} />
                  <span>{conversation.pinned ? 'Unpin' : 'Pin to top'}</span>
                </button>
                <button type="button" role="menuitem" onClick={() => void setArchivedState(conversation, true)}>
                  <ArchiveIcon size={15} />
                  <span>Archive</span>
                </button>
                {folders.length > 0 ? (
                  <div className="chat-menu__group">
                    <p>Move to folder</p>
                    {folders.map((folder) => (
                      <button
                        key={folder.id}
                        type="button"
                        role="menuitem"
                        onClick={() => void moveToFolder(conversation, folder.id)}
                      >
                        <FolderIcon size={15} />
                        <span>{folder.name}</span>
                      </button>
                    ))}
                    <button type="button" role="menuitem" onClick={() => void moveToFolder(conversation, null)}>
                      <FolderIcon size={15} />
                      <span>No folder</span>
                    </button>
                  </div>
                ) : null}
              </>
            )}
            <button type="button" role="menuitem" className="chat-menu__danger" onClick={() => void remove(conversation)}>
              <TrashIcon size={15} />
              <span>Delete</span>
            </button>
          </div>
        ) : null}
      </li>
    );
  };

  return (
    <div className="sidebar" id="workspace-nav">
      <div className="sidebar__head">
        {collapsed ? <LogoMark size={30} /> : <Logo size={30} tone="light" />}
        <button
          type="button"
          className="sidebar__collapse"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <ChevronRightIcon size={17} /> : <ChevronLeftIcon size={17} />}
        </button>
      </div>

      <button type="button" className="sidebar__new" onClick={newChat} title="New chat">
        <PlusIcon size={17} />
        {collapsed ? null : <span>New chat</span>}
      </button>

      {collapsed ? null : (
        <label className="sidebar__search">
          <SearchIcon size={15} />
          <input
            type="search"
            value={query}
            placeholder="Search chats"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      )}

      <nav className="sidebar__nav" aria-label="Workspace">
        {NAV.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <Link
              key={item.to}
              to={item.to}
              className={`sidebar__link${active ? ' sidebar__link--active' : ''}`}
              title={item.label}
              onClick={onNavigate}
            >
              <Icon size={17} />
              {collapsed ? null : <span>{item.label}</span>}
            </Link>
          );
        })}
      </nav>

      <div className="sidebar__scroll">
        {error ? <p className="sidebar__error">{error}</p> : null}
        {loading ? (
          <div className="sidebar__skeletons" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        ) : filtered.length === 0 ? (
          <p className="sidebar__empty">{query ? 'No chats match your search.' : 'No conversations yet. Start a new chat.'}</p>
        ) : (
          <>
            {pinned.length > 0 ? (
              <section className="sidebar__group">
                {collapsed ? null : <h3>Pinned</h3>}
                <ul>{pinned.map((item) => renderItem(item))}</ul>
              </section>
            ) : null}
            {today.length > 0 ? (
              <section className="sidebar__group">
                {collapsed ? null : <h3>Today</h3>}
                <ul>{today.map((item) => renderItem(item))}</ul>
              </section>
            ) : null}
            {week.length > 0 ? (
              <section className="sidebar__group">
                {collapsed ? null : <h3>Previous 7 days</h3>}
                <ul>{week.map((item) => renderItem(item))}</ul>
              </section>
            ) : null}
            {earlier.length > 0 ? (
              <section className="sidebar__group">
                {collapsed ? null : <h3>Earlier</h3>}
                <ul>{earlier.map((item) => renderItem(item))}</ul>
              </section>
            ) : null}
          </>
        )}

        {archived.length > 0 ? (
          <section className="sidebar__group sidebar__group--archived">
            <button
              type="button"
              className="sidebar__archived-toggle"
              onClick={() => setShowArchived((value) => !value)}
              aria-expanded={showArchived}
            >
              <ArchiveIcon size={14} />
              {collapsed ? null : <span>Archived ({archived.length})</span>}
            </button>
            {showArchived ? <ul>{archived.map((item) => renderItem(item, true))}</ul> : null}
          </section>
        ) : null}
      </div>

      <div className="sidebar__footer">
        <Link to="/settings" className="sidebar__link" title="Settings" onClick={onNavigate}>
          <SettingsIcon size={17} />
          {collapsed ? null : <span>Settings</span>}
        </Link>
        <Link to="/admin" className="sidebar__link" title="Administration" onClick={onNavigate}>
          <ShieldCheckIcon size={17} />
          {collapsed ? null : <span>Administration</span>}
        </Link>
        <div className="sidebar__user">
          <span className="avatar" aria-hidden="true">
            {(user?.name || user?.email || 'A').slice(0, 1).toUpperCase()}
          </span>
          {collapsed ? null : (
            <span className="sidebar__identity">
              <strong>{user?.name || 'Abumusa member'}</strong>
              <small>{user?.email}</small>
            </span>
          )}
          <button type="button" className="chat-item__icon" onClick={() => void signOut()} aria-label="Sign out" title="Sign out">
            <LogoutIcon size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
