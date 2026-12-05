import { useState } from 'react';
import type { ChatMessage } from '../lib/types';
import { Markdown } from './Markdown';
import { LogoMark } from './Logo';
import { CheckIcon, CopyIcon, TrashIcon } from './Icons';
import { EditIcon, RefreshIcon, SpeakIcon } from './WorkspaceIcons';

interface MessageBubbleProps {
  message: ChatMessage;
  assistantName: string;
  busy?: boolean;
  onRegenerate?: () => void;
  onRetry?: () => void;
  onEdit?: (message: ChatMessage) => void;
  onDelete?: (message: ChatMessage) => void;
}

function describeError(code?: string): string {
  switch (code) {
    case 'ai_not_configured':
      return 'The AI provider is not configured on the server yet.';
    case 'ai_auth':
      return 'The AI provider rejected the API key.';
    case 'ai_billing_required':
      return 'Google needs this project verified before it will serve the free tier. Verifying is free: scan the QR code with a phone, then retry.';
    case 'ai_quota':
      return 'The AI provider quota is exhausted. Try again later.';
    case 'ai_rate_limited':
      return 'Too many requests were sent to the AI provider.';
    case 'ai_model_not_found':
      return 'The selected model is not available for this account.';
    case 'ai_timeout':
      return 'The AI provider took too long to answer.';
    case 'ai_network':
      return 'The server could not reach the AI provider.';
    case 'stream_interrupted':
      return 'The answer was interrupted before it finished.';
    default:
      return 'The answer could not be generated.';
  }
}

/**
 * Persisted failures store only the error code, while live stream failures carry a full
 * error object. Resolve both shapes so a reloaded conversation keeps the actionable text
 * instead of falling back to the generic message.
 */
function errorText(error?: { code?: string; message?: string } | string | null): string {
  if (!error) return describeError(undefined);
  if (typeof error === 'string') return describeError(error);
  return error.message || describeError(error.code);
}

export function MessageBubble({
  message,
  assistantName,
  busy = false,
  onRegenerate,
  onRetry,
  onEdit,
  onDelete,
}: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const isUser = message.role === 'user';

  const copy = async () => {
    if (!message.content) return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  const speak = () => {
    if (typeof window.speechSynthesis === 'undefined') return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(message.content.replace(/[`*#_>]/g, ''));
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    window.speechSynthesis.speak(utterance);
    setSpeaking(true);
  };

  const time = new Date(message.createdAt).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });

  const failed = Boolean(message.error) || Boolean(message.failed);
  const empty = !message.content.trim();

  return (
    <article className={`message message--${isUser ? 'user' : 'assistant'}${failed ? ' message--failed' : ''}`}>
      <div className="message__avatar" aria-hidden="true">
        {isUser ? <span>You</span> : <LogoMark size={30} />}
      </div>
      <div className="message__content">
        <div className="message__meta">
          <strong>{isUser ? 'You' : assistantName}</strong>
          <span>{time}</span>
          {!isUser && message.model ? <span className="message__model">{message.model}</span> : null}
        </div>

        {message.attachments && message.attachments.length > 0 ? (
          <ul className="message__attachments">
            {message.attachments.map((attachment, index) => (
              <li key={`${attachment.name}-${index}`}>
                <span className="chip">{attachment.name}</span>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="message__body" dir="auto">
          {isUser ? (
            <p className="message__plain">{message.content}</p>
          ) : message.pending && empty ? (
            <span className="typing" aria-label={`${assistantName} is thinking`}>
              <i />
              <i />
              <i />
            </span>
          ) : empty && failed ? (
            <p className="message__failed">
              {errorText(message.error)}
            </p>
          ) : (
            <Markdown>{message.content}</Markdown>
          )}
          {message.pending && !empty ? <span className="caret" aria-hidden="true" /> : null}
          {failed && !empty ? (
            <p className="message__failed">
              {errorText(message.error)}
            </p>
          ) : null}
        </div>

        <div className="message__tools">
          {message.content ? (
            <button type="button" className="chip-button" onClick={() => void copy()}>
              {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          ) : null}
          {isUser ? (
            <>
              {onEdit ? (
                <button type="button" className="chip-button" onClick={() => onEdit(message)}>
                  <EditIcon size={14} />
                  <span>Edit</span>
                </button>
              ) : null}
              {onDelete ? (
                <button type="button" className="chip-button" onClick={() => onDelete(message)}>
                  <TrashIcon size={14} />
                  <span>Delete</span>
                </button>
              ) : null}
            </>
          ) : (
            <>
              {failed && onRetry ? (
                <button type="button" className="chip-button chip-button--primary" onClick={onRetry}>
                  <RefreshIcon size={14} />
                  <span>Retry</span>
                </button>
              ) : null}
              {onRegenerate && !busy && !failed ? (
                <button type="button" className="chip-button" onClick={onRegenerate}>
                  <RefreshIcon size={14} />
                  <span>Regenerate</span>
                </button>
              ) : null}
              {message.content ? (
                <button type="button" className="chip-button" onClick={speak} aria-pressed={speaking}>
                  <SpeakIcon size={14} />
                  <span>{speaking ? 'Stop' : 'Listen'}</span>
                </button>
              ) : null}
            </>
          )}
        </div>
      </div>
    </article>
  );
}
