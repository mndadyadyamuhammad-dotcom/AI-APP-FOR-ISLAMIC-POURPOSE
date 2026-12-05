import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useWorkspace } from '../context/WorkspaceContext';
import { api, streamChat, type StreamPayload } from '../lib/api';
import type { ChatMessage, Conversation } from '../lib/types';
import { WorkspaceLayout } from '../components/WorkspaceLayout';
import { MessageBubble } from '../components/MessageBubble';
import { Composer, type PendingAttachment } from '../components/Composer';
import { LogoMark } from '../components/Logo';
import { DownloadIcon, PlusIcon, ShieldCheckIcon, SlidersIcon } from '../components/WorkspaceIcons';
import { AlertIcon, Spinner } from '../components/Loader';

const SUGGESTIONS = [
  'Assalamualaikum — who are you?',
  'Build me a weekly study timetable for secondary school science.',
  'Explain photosynthesis step by step for a beginner.',
  'Write and explain a Python function that checks for prime numbers.',
  'Summarise the etiquette of seeking knowledge in Islam with references.',
];

const ASSISTANT_FALLBACK = 'Abumusa AI';

export default function ChatPage() {
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const { config } = useApp();
  const {
    prefs,
    aiStatus,
    refreshConversations,
    upsertConversation,
    patchConversation,
    conversations,
  } = useWorkspace();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversation, setConversation] = useState<Conversation | null>(null);
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [input, setInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<PendingAttachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<ChatMessage | null>(null);
  const [model, setModel] = useState<string>('');

  const abortRef = useRef<AbortController | null>(null);
  const loadedIdRef = useRef<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const assistantName = prefs?.assistantName || ASSISTANT_FALLBACK;
  const models = aiStatus?.models ?? [];
  const aiReady = Boolean(aiStatus?.configured);

  const scrollToBottom = useCallback((smooth = true) => {
    bottomRef.current?.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'end' });
  }, []);

  const loadConversation = useCallback(
    async (id: string, options: { silent?: boolean } = {}) => {
      if (!options.silent) setLoading(true);
      try {
        const data = await api.conversation(id);
        loadedIdRef.current = id;
        setConversation(data.conversation);
        setMessages(data.messages);
        if (data.conversation.model) setModel(data.conversation.model);
        setError(null);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'This conversation could not be loaded.');
        setMessages([]);
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!conversationId) {
      loadedIdRef.current = null;
      setMessages([]);
      setConversation(null);
      return;
    }
    if (loadedIdRef.current === conversationId) return;
    void loadConversation(conversationId);
  }, [conversationId, loadConversation]);

  useEffect(() => {
    const reset = () => {
      abortRef.current?.abort();
      loadedIdRef.current = null;
      setMessages([]);
      setConversation(null);
      setInput('');
      setAttachments([]);
      setEditing(null);
      setError(null);
      setStreaming(false);
      navigate('/chat');
    };
    window.addEventListener('abumusa:new-chat', reset);
    return () => window.removeEventListener('abumusa:new-chat', reset);
  }, [navigate]);

  useEffect(() => {
    scrollToBottom(false);
  }, [messages.length, scrollToBottom]);

  const addFiles = async (files: File[]) => {
    setUploading(true);
    setError(null);
    try {
      for (const file of files.slice(0, 6)) {
        const { upload } = await api.uploadFile(file);
        setAttachments((current) => [
          ...current,
          { uploadId: upload.id, name: upload.name, kind: upload.kind, size: upload.size },
        ]);
      }
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'The file could not be uploaded.');
    } finally {
      setUploading(false);
    }
  };

  const runStream = async (payload: StreamPayload, optimistic: ChatMessage[], assistantPlaceholder: ChatMessage) => {
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    setError(null);
    setMessages((current) => [...current, ...optimistic, assistantPlaceholder]);

    let received = '';

    await streamChat(
      payload,
      {
        onMeta: (meta) => {
          loadedIdRef.current = meta.conversationId;
          if (meta.conversationId !== conversationId) {
            navigate(`/chat/${meta.conversationId}`, { replace: true });
          }
          setMessages((current) =>
            current.map((message) =>
              message.id === 'pending-user'
                ? { ...message, id: meta.userMessageId, conversationId: meta.conversationId }
                : message.id === 'pending-assistant'
                  ? { ...message, conversationId: meta.conversationId, model: meta.model, provider: meta.provider }
                  : message,
            ),
          );
          void refreshConversations();
        },
        onDelta: (text) => {
          received += text;
          setMessages((current) =>
            current.map((message) =>
              message.id === 'pending-assistant' ? { ...message, content: received, pending: true } : message,
            ),
          );
          scrollToBottom();
        },
        onDone: ({ content }) => {
          setMessages((current) =>
            current.map((message) =>
              message.id === 'pending-assistant'
                ? { ...message, content: content || received, pending: false }
                : message,
            ),
          );
          void refreshConversations();
        },
        onError: ({ message, code, retryable }) => {
          setMessages((current) =>
            current.map((item) =>
              item.id === 'pending-assistant'
                ? {
                    ...item,
                    pending: false,
                    failed: true,
                    content: received,
                    error: { code, message, retryable },
                  }
                : item,
            ),
          );
          setError(message);
        },
      },
      controller.signal,
    );

    setStreaming(false);
    abortRef.current = null;

    const activeId = loadedIdRef.current;
    if (activeId) {
      await loadConversation(activeId, { silent: true });
      await refreshConversations();
    }
  };

  const submit = async (options: { regenerate?: boolean } = {}) => {
    if (streaming) return;
    const text = input.trim();
    const isRegenerate = Boolean(options.regenerate);

    if (!isRegenerate && !text && attachments.length === 0) return;
    if (!isRegenerate && !aiReady) {
      setError(
        `The AI provider is not configured on the server yet. Add ${aiStatus?.requiredKey || 'GOOGLE_API_KEY'} in the hosting environment variables, then reload this page.`,
      );
      return;
    }

    const activeId = loadedIdRef.current || conversationId || null;
    const now = new Date().toISOString();

    const userMessage: ChatMessage | null =
      isRegenerate || (!text && attachments.length === 0)
        ? null
        : {
            id: 'pending-user',
            conversationId: activeId || '',
            role: 'user',
            content: text,
            createdAt: now,
            attachments: attachments.map((item) => ({ name: item.name, kind: item.kind, uploadId: item.uploadId })),
          };

    const placeholder: ChatMessage = {
      id: 'pending-assistant',
      conversationId: activeId || '',
      role: 'assistant',
      content: '',
      createdAt: now,
      pending: true,
      model: model || undefined,
    };

    const payload: StreamPayload = {
      conversationId: activeId,
      message: isRegenerate ? undefined : text,
      language: prefs?.language || 'auto',
      model: model || undefined,
      projectId: conversation?.projectId ?? undefined,
      attachments: isRegenerate ? undefined : attachments.map((item) => ({ uploadId: item.uploadId, name: item.name })),
      regenerate: isRegenerate || undefined,
      editMessageId: editing?.id,
    };

    if (!isRegenerate) {
      setInput('');
      setAttachments([]);
      setEditing(null);
    }

    await runStream(payload, userMessage ? [userMessage] : [], placeholder);
  };

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
    setMessages((current) =>
      current.map((message) => (message.id === 'pending-assistant' ? { ...message, pending: false } : message)),
    );
  };

  const regenerate = () => {
    const lastUser = [...messages].reverse().find((message) => message.role === 'user');
    if (!lastUser) return;
    const withoutLastAssistant = messages.filter((message, index) => {
      if (message.role !== 'assistant') return true;
      return index !== messages.length - 1;
    });
    setMessages(withoutLastAssistant);
    void submit({ regenerate: true });
  };

  const editMessage = (message: ChatMessage) => {
    setEditing(message);
    setInput(message.content);
  };

  const deleteMessage = async (message: ChatMessage) => {
    if (!conversationId) return;
    try {
      await api.deleteMessage(conversationId, message.id);
      setMessages((current) => current.filter((item) => item.id !== message.id));
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'The message could not be deleted.');
    }
  };

  const title = conversation?.title || conversations.find((item) => item.id === conversationId)?.title;
  const empty = messages.length === 0;

  return (
    <WorkspaceLayout>
      <div className="chat">
        <header className="chat__head">
          <div className="chat__title">
            <LogoMark size={26} />
            <div>
              <strong>{title || assistantName}</strong>
              <small>
                {aiReady ? `${aiStatus?.provider || 'AI'} · ${model || aiStatus?.model || 'default model'}` : 'AI not configured'}
              </small>
            </div>
          </div>
          <div className="chat__head-actions">
            {models.length > 1 ? (
              <label className="chat__model">
                <span className="sr-only">Model</span>
                <select
                  value={model || aiStatus?.model || ''}
                  onChange={(event) => {
                    const next = event.target.value;
                    setModel(next);
                    if (conversationId) void api.updateConversation(conversationId, { model: next }).catch(() => undefined);
                  }}
                >
                  {models.map((item) => (
                    <option key={item} value={item}>
                      {item}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            {conversationId ? (
              <button
                type="button"
                className="chip-button"
                onClick={() => void api.exportConversation(conversationId, 'md', title || 'conversation')}
              >
                <DownloadIcon size={14} />
                <span>Export</span>
              </button>
            ) : null}
            <button type="button" className="chip-button" onClick={() => window.dispatchEvent(new CustomEvent('abumusa:new-chat'))}>
              <PlusIcon size={14} />
              <span>New chat</span>
            </button>
          </div>
        </header>

        {!aiReady ? (
          <div className="banner banner--warn" role="status">
            <AlertIcon size={18} />
            <div>
              <strong>AI provider not configured</strong>
              <p>
                Add <code>{aiStatus?.requiredKey || 'GOOGLE_API_KEY'}</code> to the app environment variables and restart the
                app. {aiStatus?.hint || 'Chat will work as soon as the key is present.'}
              </p>
            </div>
          </div>
        ) : null}

        <div className="chat__scroll" ref={scrollRef}>
          {loading ? (
            <div className="chat__loading">
              <Spinner />
              <span>Loading conversation…</span>
            </div>
          ) : empty ? (
            <div className="welcome">
              <div className="welcome__badge">
                <LogoMark size={56} />
              </div>
              <h1>
                Welcome to {config?.app.name || 'Abumusa AI'} — Knowledge, Intelligence and Beneficial Innovation.
              </h1>
              <p>
                Ask about study, mathematics, science, programming, research, languages or everyday life. Islamic knowledge
                answers use the Qur’an and authentic Sunnah with references, and uncertainty is always stated clearly.
              </p>
              <div className="welcome__chips">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="welcome__chip"
                    onClick={() => {
                      setInput(suggestion);
                      window.setTimeout(() => document.getElementById('message-input')?.focus(), 0);
                    }}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
              <div className="welcome__links">
                <a href="/customize" className="chip-button">
                  <SlidersIcon size={14} />
                  <span>Customize AI</span>
                </a>
                <a href="/projects" className="chip-button">
                  <ShieldCheckIcon size={14} />
                  <span>Projects</span>
                </a>
              </div>
            </div>
          ) : (
            <div className="chat__messages">
              {messages.map((message) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  assistantName={assistantName}
                  busy={streaming}
                  onRegenerate={regenerate}
                  onRetry={() => void submit({ regenerate: true })}
                  onEdit={editMessage}
                  onDelete={(item) => void deleteMessage(item)}
                />
              ))}
              <div ref={bottomRef} />
            </div>
          )}
        </div>

        {error ? (
          <div className="banner banner--error" role="alert">
            <AlertIcon size={18} />
            <div>
              <strong>The last request did not complete</strong>
              <p>{error}</p>
            </div>
            <button type="button" className="chip-button" onClick={() => void submit({ regenerate: true })}>
              Retry
            </button>
          </div>
        ) : null}

        {editing ? (
          <div className="banner banner--info">
            <div>
              <strong>Editing your message</strong>
              <p>Send again to replace this message and regenerate the answer.</p>
            </div>
            <button
              type="button"
              className="chip-button"
              onClick={() => {
                setEditing(null);
                setInput('');
              }}
            >
              Cancel
            </button>
          </div>
        ) : null}

        <div className="chat__composer">
          <Composer
            value={input}
            onChange={setInput}
            onSubmit={() => void submit()}
            onStop={stop}
            busy={streaming}
            placeholder={`Message ${assistantName}…`}
            sendLabel="Send message"
            stopLabel="Stop generating"
            hint="Enter to send · Shift + Enter for a new line · Attach images or documents"
            attachments={attachments}
            onAddFiles={(files) => void addFiles(files)}
            onRemoveAttachment={(uploadId) =>
              setAttachments((current) => current.filter((item) => item.uploadId !== uploadId))
            }
            uploading={uploading}
          />
        </div>
      </div>
    </WorkspaceLayout>
  );
}
