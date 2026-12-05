import { useEffect, useRef, useState } from 'react';
import { CloseIcon, SendIcon, StopIcon } from './Icons';
import { MicIcon, PaperclipIcon } from './WorkspaceIcons';

export interface PendingAttachment {
  uploadId: string;
  name: string;
  kind: string;
  size: number;
}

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
  attachments: PendingAttachment[];
  onAddFiles: (files: File[]) => void;
  onRemoveAttachment: (uploadId: string) => void;
  uploading?: boolean;
}

const MAX_LENGTH = 8000;

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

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
  attachments,
  onAddFiles,
  onRemoveAttachment,
  uploading = false,
}: ComposerProps) {
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [listening, setListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: unknown }).webkitSpeechRecognition,
    );

  useEffect(() => {
    const node = textareaRef.current;
    if (!node) return;
    node.style.height = 'auto';
    node.style.height = `${Math.min(node.scrollHeight, 220)}px`;
  }, [value]);

  useEffect(
    () => () => {
      recognitionRef.current?.stop();
    },
    [],
  );

  const canSend = value.trim().length > 0 && !busy && !disabled;

  const toggleVoice = () => {
    if (!speechSupported) {
      setVoiceError('This browser does not support speech recognition. Chrome or Edge on Android works best.');
      return;
    }
    setVoiceError(null);

    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const scope = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Recognition = scope.SpeechRecognition || scope.webkitSpeechRecognition;
    if (!Recognition) return;

    const recognition = new Recognition();
    recognition.lang = document.documentElement.lang || 'en-US';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      let transcript = '';
      for (let index = 0; index < event.results.length; index += 1) {
        transcript += event.results[index][0].transcript;
      }
      if (transcript.trim()) {
        onChange(`${value ? `${value} ` : ''}${transcript.trim()}`);
      }
    };
    recognition.onerror = () => {
      setVoiceError('Voice input could not start. Check the microphone permission.');
      setListening(false);
    };
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    try {
      recognition.start();
      setListening(true);
    } catch {
      setVoiceError('Voice input could not start. Check the microphone permission.');
      setListening(false);
    }
  };

  return (
    <div className="composer">
      {attachments.length > 0 || uploading ? (
        <ul className="composer__attachments">
          {attachments.map((attachment) => (
            <li key={attachment.uploadId} className="chip chip--removable">
              <span>{attachment.name}</span>
              <button
                type="button"
                onClick={() => onRemoveAttachment(attachment.uploadId)}
                aria-label={`Remove ${attachment.name}`}
              >
                <CloseIcon size={12} />
              </button>
            </li>
          ))}
          {uploading ? <li className="chip chip--muted">Uploading…</li> : null}
        </ul>
      ) : null}

      <form
        className="composer__box"
        onSubmit={(event) => {
          event.preventDefault();
          if (canSend) onSubmit();
        }}
      >
        <input
          ref={fileRef}
          type="file"
          multiple
          className="sr-only"
          accept="image/*,.pdf,.txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.py,.java,.c,.cpp,.cs,.go,.rs,.rb,.php,.html,.css,.sql,.yml,.yaml"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length > 0) onAddFiles(files);
            event.target.value = '';
          }}
        />
        <button
          type="button"
          className="composer__tool"
          onClick={() => fileRef.current?.click()}
          aria-label="Attach an image or document"
          title="Attach an image or document"
          disabled={disabled}
        >
          <PaperclipIcon size={18} />
        </button>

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

        <button
          type="button"
          className={`composer__tool${listening ? ' composer__tool--active' : ''}`}
          onClick={toggleVoice}
          aria-label={listening ? 'Stop voice input' : 'Start voice input'}
          title={listening ? 'Stop voice input' : 'Start voice input'}
          aria-pressed={listening}
          disabled={disabled}
        >
          <MicIcon size={18} />
        </button>

        {busy ? (
          <button
            type="button"
            className="composer__send composer__send--stop"
            onClick={onStop}
            aria-label={stopLabel}
            title={stopLabel}
          >
            <StopIcon size={18} />
          </button>
        ) : (
          <button type="submit" className="composer__send" disabled={!canSend} aria-label={sendLabel} title={sendLabel}>
            <SendIcon size={19} />
          </button>
        )}
      </form>

      <p className="composer__hint">
        <span>{voiceError || (listening ? 'Listening… speak now.' : hint)}</span>
        <span className="composer__count">{value.length > 0 ? `${value.length} / ${MAX_LENGTH}` : ''}</span>
      </p>
    </div>
  );
}
