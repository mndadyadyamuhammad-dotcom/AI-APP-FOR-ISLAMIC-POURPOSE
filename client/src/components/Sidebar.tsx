import { useEffect, useRef, useState } from 'react';
import type { Conversation, User } from '../lib/types';
import { Logo } from './Logo';
import {
  CheckIcon,
  CloseIcon,
  LogoutIcon,
  PencilIcon,
  PlusIcon,
  SettingsIcon,
  SparkleIcon,
  TrashIcon,
} from './Icons';

interface SidebarProps {
  conversations: Conversation[];
  activeId?: string;
  loading: boolean;
  user: User;
  aiReady: boolean;
  onSelect: (id: string) => void;
  onNew: () => void;
  onRename: (id: string, title: string) => Promise<void>;
  onDelete: (conversation: Conversation) => void;
  onSettings: () => void;
  onLogout: () => void;
  onNavigate: () => void;
  labels: {
    newChat: string;
    history: string;
    empty: string;
    rename: string;
    delete: string;
    settings: string;
    signOut: string;
    closeMenu: string;
  };
}

function groupLabel(iso: string): 'today' | 'earlier' {
  const date = new Date(iso);
  const now = new Date();
  return date.toDateString() === now.toDateString() ? 'today' : 'earlier';
}

export function Sidebar({
  conversations,
  activeId,
  loading,
  user,
  aiReady,
  onSelect,
  onNew,
  onRename,
  onDelete,
  onSettings,
  onLogout,
  onNavigate,
  labels,
}: SidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editingId) inputRef.current?.focus();
  }, [editingId]);

  const beginRename = (conversation: Conversation) => {
    setError(null);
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
      await onRename(id, title);
      setEditingId(null);
    } catch (renameError) {
      setError(renameError instanceof Error ? renameError.message : 'Could not rename this conversation.');
    }
  };

  const today = conversations.filter((item) => groupLabel(item.updatedAt) === 'today');
  const earlier = conversations.filter((item) => groupLabel(item.updatedAt) === 'earlier');

  const renderItem = (conversation: Conversation) => {
    const isEditing = editingId === conversation.id;
    return (
      <li key={conversation.id}>
        {isEditing ? (
          <div className="conversation conversation--editing">
            <input
              ref={inputRef}
              className="conversation__input"
              value={editingValue}
              maxLength={120}
              onChange={(event) => setEditingValue(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void commitRename(conversation.id);
                if (event.key === 'Escape') setEditingId(null);
              }}
              aria-label="Conversation title"
            />
            <button
              type="button"
              className="icon-button icon-button--light"
              onClick={() => void commitRename(conversation.id)}
              aria-label="Save title"
            >
              <CheckIcon size={16} />
            </button>
            <button
              type="button"
              className="icon-button icon-button--light"
              onClick={() => setEditingId(null)}
              aria-label="Cancel rename"
            >
              <CloseIcon size={16} />
            </button>
          </div>
        ) : (
          <div className={`conversation${activeId === conversation.id ? ' conversation--active' : ''}`}>
            <button
              type="button"
              className="conversation__open"
              onClick={() => {
                onSelect(conversation.id);
                onNavigate();
              }}
              title={conversation.title}
            >
              <SparkleIcon size={15} />
              <span>{conversation.title}</span>
            </button>
            <div className="conversation__actions">
              <button
                type="button"
                className="icon-button icon-button--light"
                onClick={() => beginRename(conversation)}
                aria-label={`${labels.rename}: ${conversation.title}`}
              >
                <PencilIcon size={15} />
              </button>
              <button
                type="button"
                className="icon-button icon-button--light"
                onClick={() => onDelete(conversation)}
                aria-label={`${labels.delete}: ${conversation.title}`}
              >
                <TrashIcon size={15} />
              </button>
            </div>
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="sidebar">
      <div className="sidebar__top">
        <div className="sidebar__brand">
          <Logo size={34} tone="light" />
          <button
            type="button"
            className="icon-button icon-button--light sidebar__close"
            onClick={onNavigate}
            aria-label={labels.closeMenu}
          >
            <CloseIcon size={18} />
          </button>
        </div>
        <button type="button" className="btn btn--gold sidebar__new" onClick={onNew}>
          <PlusIcon size={18} />
          <span>{labels.newChat}</span>
        </button>
      </div>

      <div className="sidebar__scroll">
        <p className="sidebar__label">{labels.history}</p>
        {error ? <p className="sidebar__error">{error}</p> : null}
        {loading ? (
          <div className="sidebar__skeletons" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
        ) : conversations.length === 0 ? (
          <p className="sidebar__empty">{labels.empty}</p>
        ) : (
          <>
            {today.length > 0 ? (
              <section className="sidebar__group">
                <h3>Today</h3>
                <ul>{today.map(renderItem)}</ul>
              </section>
            ) : null}
            {earlier.length > 0 ? (
              <section className="sidebar__group">
                <h3>Earlier</h3>
                <ul>{earlier.map(renderItem)}</ul>
              </section>
            ) : null}
          </>
        )}
      </div>

      <div className="sidebar__footer">
        <div className="sidebar__status">
          <span className={`dot ${aiReady ? 'dot--ok' : 'dot--warn'}`} />
          <span>{aiReady ? 'AI connected' : 'AI not configured'}</span>
        </div>
        <div className="sidebar__user">
          <span className="avatar" aria-hidden="true">
            {(user.name || user.email).slice(0, 1).toUpperCase()}
          </span>
          <span className="sidebar__identity">
            <strong>{user.name || 'Abumusa member'}</strong>
            <small>{user.email}</small>
          </span>
          <button
            type="button"
            className="icon-button icon-button--light"
            onClick={onSettings}
            aria-label={labels.settings}
            title={labels.settings}
          >
            <SettingsIcon size={17} />
          </button>
          <button
            type="button"
            className="icon-button icon-button--light"
            onClick={onLogout}
            aria-label={labels.signOut}
            title={labels.signOut}
          >
            <LogoutIcon size={17} />
          </button>
        </div>
      </div>
    </div>
  );
}
