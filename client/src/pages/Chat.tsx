import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { api, streamChat } from '../lib/api';
import type { ChatMessage, Conversation } from '../lib/types';
import { AppShell } from '../components/AppShell';
import { Sidebar } from '../components/Sidebar';
import { Composer } from '../components/Composer';
import { MessageBubble } from '../components/MessageBubble';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { LogoMark } from '../components/Logo';
import { Spinner } from '../components/Loader';
import {
  AlertIcon,
  BookIcon,
  CodeIcon,
  GlobeIcon,
  GraduationIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  ShieldIcon,
} from '../components/Icons';

const SUGGESTIONS = [
  {
    icon: BookIcon,
    title: "Qur'an with references",
    prompt:
      "Explain Surah Al-Fatihah verse by verse, with the surah name and verse numbers, and note which points are scholarly interpretation.",
  },
  {
    icon: GraduationIcon,
    title: 'Study help, step by step',
    prompt: 'Solve 2x² − 5x − 3 = 0 step by step and explain the reasoning at each stage.',
  },
  {
    icon: CodeIcon,
    title: 'Learn to program',
    prompt: 'Teach me JavaScript closures from beginner level with two short examples and a practice task.',
  },
  {
    icon: SearchIcon,
    title: 'Research a topic',
    prompt: 'Help me research the history of the Timbuktu manuscripts and organise what I should verify.',
  },
  {
    icon: GlobeIcon,
    title: 'Languages',
    prompt: 'Translate "Welcome to Abumusa AI" into Hausa and Arabic, then explain the grammar briefly.',
  },
  {
    icon: ShieldIcon,
    title: 'Everyday questions',
    prompt: 'Give me a practical weekly study timetable for six school subjects with rest breaks.',
  },
];

function MenuIcon({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export default function ChatPage() {
  const { user, config, t, logout } = useApp();
  const navigate = useNavigate();
  const { conversationId } = useParams<{ conversationId?: string }>();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<Conversation | null>(null);
  const [deleting, setDeleting] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const skipLoadRef = useRef<string | null>(null);
  const activeIdRef = useRef<string | undefined>(conversationId);

  const loadConversations = useCallback(async () => {
    try {
      const { conversations: list } = await api.conversations();
      setConversations(list);
    } catch {
      setConversations([]);
    } finally {
      setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    if (!conversationId) {
      activeIdRef.current = undefined;
      setMessages([]);
      setLoadingMessages(false);
      return;
    }

    if (skipLoadRef.current === conversationId) {
      skipLoadRef.current = null;
      activeIdRef.current = conversationId;
      return;
    }

    activeIdRef.current = conversationId;
    let active = true;
    setLoadingMessages(true);
    setError(null);
    api
      .conversation(conversationId)
      .then(({ messages: history }) => {
        if (active) setMessages(history);
      })
      .catch((loadError: unknown) => {
        if (!active) return;
        setError(loadError instanceof Error ? loadError.message : 'Could not open this conversation.');
        setMessages([]);
      })
      .finally(() => {
        if (active) setLoadingMessages(false);
      });

    return () => {
      active = false;
    };
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const startNewChat = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setError(null);
    setDraft('');
    setMessages([]);
    activeIdRef.current = undefined;
    setSidebarOpen(false);
    navigate('/chat');
  }, [navigate]);

  const selectConversation = useCallback(
    (id: string) => {
      if (id === activeIdRef.current) return;
      abortRef.current?.abort();
      abortRef.current = null;
      setBusy(false);
      setError(null);
      navigate(`/chat/${id}`);
    },
    [navigate],
  );

  const renameConversation = useCallback(async (id: string, title: string) => {
    const { conversation } = await api.renameConversation(id, title);
    setConversations((prev) =>
      prev.map((item) => (item.id === id ? { ...item, title: conversation.title } : item)),
    );
  }, []);

  const confirmDelete = useCallback(async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      await api.deleteConversation(pendingDelete.id);
      setConversations((prev) => prev.filter((item) => item.id !== pendingDelete.id));
      if (activeIdRef.current === pendingDelete.id) {
        activeIdRef.current = undefined;
        setMessages([]);
        navigate('/chat');
      }
      setPendingDelete(null);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Could not delete this conversation.');
    } finally {
      setDeleting(false);
    }
  }, [navigate, pendingDelete]);

  const stop = useCallback(() => {
    abortRef.current?.abort();
    abortRef.current = null;
    setBusy(false);
    setMessages((prev) => prev.map((item) => (item.pending ? { ...item, pending: false } : item)));
  }, []);

  const send = useCallback(async () => {
    const text = draft.trim();
    if (!text || busy) return;

    const language = user?.language ?? 'auto';
    const startedAt = new Date().toISOString();
    const tempUserId = `temp-user-${Date.now()}`;
    const assistantId = `temp-assistant-${Date.now()}`;
    const currentId = activeIdRef.current;

    setError(null);
    setDraft('');
    setBusy(true);
    setMessages((prev) => [
      ...prev,
      {
        id: tempUserId,
        conversationId: currentId ?? '',
        role: 'user',
        content: text,
        createdAt: startedAt,
      },
      {
        id: assistantId,
        conversationId: currentId ?? '',
        role: 'assistant',
        content: '',
        createdAt: startedAt,
        pending: true,
      },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    let streamed = '';

    const patchAssistant = (patch: Partial<ChatMessage>) => {
      setMessages((prev) => prev.map((item) => (item.id === assistantId ? { ...item, ...patch } : item)));
    };

    try {
      await streamChat(
        { conversationId: currentId, message: text, language },
        {
          onMeta: (meta) => {
            setMessages((prev) =>
              prev.map((item) =>
                item.id === tempUserId
                  ? { ...item, id: meta.userMessageId, conversationId: meta.conversationId }
                  : item,
              ),
            );
            activeIdRef.current = meta.conversationId;
            skipLoadRef.current = meta.conversationId;
            setConversations((prev) => {
              const existing = prev.find((item) => item.id === meta.conversationId);
              if (existing) {
                return prev.map((item) =>
                  item.id === meta.conversationId
                    ? { ...item, title: meta.title, updatedAt: new Date().toISOString() }
                    : item,
                );
              }
              return [
                {
                  id: meta.conversationId,
                  title: meta.title,
                  createdAt: new Date().toISOString(),
                  updatedAt: new Date().toISOString(),
                },
                ...prev,
              ];
            });
            if (!currentId) navigate(`/chat/${meta.conversationId}`, { replace: true });
          },
          onDelta: (chunk) => {
            streamed += chunk;
            patchAssistant({ content: streamed, pending: true });
          },
          onDone: ({ messageId, content }) => {
            setMessages((prev) =>
              prev.map((item) =>
                item.id === assistantId ? { ...item, id: messageId, content, pending: false } : item,
              ),
            );
            setConversations((prev) =>
              prev.map((item) =>
                item.id === activeIdRef.current ? { ...item, updatedAt: new Date().toISOString() } : item,
              ),
            );
          },
          onError: ({ message }) => {
            setError(message);
            patchAssistant({ content: streamed, pending: false, failed: true });
          },
        },
        controller.signal,
      );
    } catch (streamError) {
      const aborted = streamError instanceof Error && streamError.name === 'AbortError';
      if (!aborted) {
        setError(streamError instanceof Error ? streamError.message : 'The message could not be sent.');
      }
      patchAssistant({ content: streamed, pending: false, failed: !aborted });
    } finally {
      setBusy(false);
      abortRef.current = null;
      setMessages((prev) => prev.map((item) => (item.pending ? { ...item, pending: false } : item)));
    }
  }, [busy, draft, navigate, user?.language]);

  const aiReady = Boolean(config?.ai.configured);
  const activeTitle = conversations.find((item) => item.id === activeIdRef.current)?.title;
  const isEmpty = messages.length === 0 && !loadingMessages;

  return (
    <AppShell
      open={sidebarOpen}
      onClose={() => setSidebarOpen(false)}
      sidebar={
        <Sidebar
          conversations={conversations}
          activeId={activeIdRef.current}
          loading={loadingList}
          user={user!}
          aiReady={aiReady}
          onSelect={selectConversation}
          onNew={startNewChat}
          onRename={renameConversation}
          onDelete={(conversation) => setPendingDelete(conversation)}
          onSettings={() => navigate('/settings')}
          onLogout={() => {
            void logout().then(() => navigate('/'));
          }}
          onNavigate={() => setSidebarOpen(false)}
          labels={{
            newChat: t('nav.newChat'),
            history: t('nav.history'),
            empty: t('sidebar.empty'),
            rename: t('sidebar.rename'),
            delete: t('sidebar.delete'),
            settings: t('nav.settings'),
            signOut: t('nav.signOut'),
            closeMenu: t('nav.closeMenu'),
          }}
        />
      }
    >
      <header className="chat__header">
        <button
          type="button"
          className="icon-button chat__menu"
          onClick={() => setSidebarOpen(true)}
          aria-label={t('nav.openMenu')}
        >
          <MenuIcon />
        </button>
        <div className="chat__heading">
          <span className="chat__title">{activeTitle || t('chat.newConversation')}</span>
          <span className={`chat__state ${aiReady ? 'chat__state--ok' : 'chat__state--warn'}`}>
            <span className={`dot ${aiReady ? 'dot--ok' : 'dot--warn'}`} />
            {aiReady ? `${config?.ai.provider ?? 'AI'} · ${config?.ai.model ?? ''}` : 'AI not configured'}
          </span>
        </div>
        <div className="chat__header-actions">
          <button type="button" className="btn btn--ghost btn--sm" onClick={startNewChat}>
            <PlusIcon size={17} />
            <span>{t('nav.newChat')}</span>
          </button>
          <button
            type="button"
            className="icon-button"
            onClick={() => navigate('/settings')}
            aria-label={t('nav.settings')}
          >
            <SettingsIcon size={19} />
          </button>
        </div>
      </header>

      <div className="chat__scroll">
        <div className="chat__thread">
          {error ? (
            <div className="notice notice--error" role="alert">
              <AlertIcon size={18} />
              <div>
                <strong>Something went wrong</strong>
                <p>{error}</p>
              </div>
            </div>
          ) : null}

          {!aiReady && config ? (
            <div className="notice notice--warn">
              <AlertIcon size={18} />
              <div>
                <strong>The AI service is not connected yet</strong>
                <p>
                  Add <code>{config.ai.requiredKey ?? 'an AI provider key'}</code> to the server
                  environment, then restart. Abumusa AI will not invent answers while the model is
                  unavailable — this notice is shown instead.
                </p>
              </div>
            </div>
          ) : null}

          {config?.storage.mode === 'local' ? (
            <div className="notice notice--info">
              <ShieldIcon size={18} />
              <div>
                <strong>Local storage mode</strong>
                <p>
                  Accounts and conversations are stored on this server. Connect Supabase to enable
                  cloud accounts, row-level security and password recovery by email.
                </p>
              </div>
            </div>
          ) : null}

          {loadingMessages ? (
            <div className="chat__loading">
              <Spinner />
              <span>Opening conversation…</span>
            </div>
          ) : isEmpty ? (
            <section className="empty">
              <div className="empty__badge">
                <LogoMark size={62} />
              </div>
              <h1 className="empty__title">{t('welcome.title')}</h1>
              <p className="empty__tagline">{t('welcome.subtitle')}</p>
              <p className="empty__prompt">{t('welcome.prompt')}</p>
              <div className="suggestions">
                {SUGGESTIONS.map(({ icon: Icon, title, prompt }) => (
                  <button
                    key={title}
                    type="button"
                    className="suggestion"
                    onClick={() => {
                      setDraft(prompt);
                      setError(null);
                    }}
                  >
                    <span className="suggestion__icon">
                      <Icon size={18} />
                    </span>
                    <span className="suggestion__title">{title}</span>
                    <span className="suggestion__text">{prompt}</span>
                  </button>
                ))}
              </div>
            </section>
          ) : (
            messages.map((message) => <MessageBubble key={message.id} message={message} />)
          )}

          {busy && !messages.some((item) => item.pending && item.content) ? (
            <div className="thinking">
              <LogoMark size={30} />
              <span className="thinking__text">{t('chat.thinking')}</span>
              <span className="dots" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            </div>
          ) : null}

          <div ref={bottomRef} />
        </div>
      </div>

      <Composer
        value={draft}
        onChange={setDraft}
        onSubmit={() => void send()}
        onStop={stop}
        busy={busy}
        placeholder={t('composer.placeholder')}
        sendLabel={t('composer.send')}
        stopLabel={t('composer.stop')}
        hint={t('composer.hint')}
      />

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this conversation?"
        description={`“${pendingDelete?.title ?? ''}” and all of its messages will be permanently removed. This cannot be undone.`}
        confirmLabel="Delete conversation"
        busy={deleting}
        destructive
        onConfirm={() => void confirmDelete()}
        onCancel={() => setPendingDelete(null)}
      />
    </AppShell>
  );
}
