import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { ChatMessage } from '../lib/types';
import { LogoMark } from './Logo';
import { CheckIcon, CopyIcon } from './Icons';

interface MessageBubbleProps {
  message: ChatMessage;
}

export function MessageBubble({ message }: MessageBubbleProps) {
  const [copied, setCopied] = useState(false);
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

  const time = new Date(message.createdAt).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <article className={`message message--${isUser ? 'user' : 'assistant'}${message.failed ? ' message--failed' : ''}`}>
      <div className="message__avatar" aria-hidden="true">
        {isUser ? <span>You</span> : <LogoMark size={30} />}
      </div>
      <div className="message__content">
        <div className="message__meta">
          <strong>{isUser ? 'You' : 'Abumusa AI'}</strong>
          <span>{time}</span>
        </div>
        <div className="message__body" dir="auto">
          {isUser ? (
            <p className="message__plain">{message.content}</p>
          ) : message.pending && !message.content ? (
            <span className="typing" aria-label="Abumusa AI is thinking">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                a: ({ children, ...props }) => (
                  <a {...props} target="_blank" rel="noreferrer noopener">
                    {children}
                  </a>
                ),
                table: ({ children }) => (
                  <div className="table-wrap">
                    <table>{children}</table>
                  </div>
                ),
              }}
            >
              {message.content}
            </ReactMarkdown>
          )}
          {message.pending && message.content ? <span className="caret" aria-hidden="true" /> : null}
          {message.failed && !message.content ? (
            <p className="message__failed">This answer could not be generated. Please try again.</p>
          ) : null}
        </div>
        {!isUser && message.content ? (
          <div className="message__tools">
            <button type="button" className="chip-button" onClick={() => void copy()}>
              {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
              <span>{copied ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
        ) : null}
      </div>
    </article>
  );
}
