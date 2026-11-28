import { useEffect, useRef } from 'react';
import { SendIcon, StopIcon } from './Icons';

interface ComposerProps {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onStop: () => void;
  busy: boolean;
  disabled?: boolean;
  placeholder: string;
  sendLabel: string;
  stopLabel: string;
  hint: string;
}

const MAX_LENGTH = 8000;

export function Composer({
  value,
  onChange,
  onSubmit,
  onStop,
  busy,
  disabled = false,
  placeholder,
  sendLabel,
  stopLabel,
  hint,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 200)}px`;
  }, [value]);

  const canSend = value.trim().length > 0 && !busy && !disabled;

  return (
    <div className="composer">
      <form
        className="composer__box"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSend) onSubmit();
        }}
      >
        <label className="sr-only" htmlFor="message-input">
          Message Abumusa AI
        </label>
        <textarea
          id="message-input"
          ref={textareaRef}
          className="composer__input"
          value={value}
          rows={1}
          maxLength={MAX_LENGTH}
          placeholder={placeholder}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              if (canSend) onSubmit();
            }
          }}
        />
        {busy ? (
          <button type="button" className="composer__send composer__send--stop" onClick={onStop} aria-label={stopLabel} title={stopLabel}>
            <StopIcon size={18} />
          </button>
        ) : (
          <button
            type="submit"
            className="composer__send"
            disabled={!canSend}
            aria-label={sendLabel}
            title={sendLabel}
          >
            <SendIcon size={19} />
          </button>
        )}
      </form>
      <p className="composer__hint">
        <span>{hint}</span>
        <span className="composer__count">
          {value.length > 0 ? `${value.length} / ${MAX_LENGTH}` : ''}
        </span>
      </p>
    </div>
  );
}
