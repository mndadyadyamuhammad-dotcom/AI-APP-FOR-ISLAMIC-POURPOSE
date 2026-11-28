import type { AppConfig, ChatMessage, Conversation, LanguageCode, StreamMeta, ThemeMode, User } from './types';

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...((options.headers as Record<string, string> | undefined) ?? {}),
  };
  if (options.body) headers['Content-Type'] = 'application/json';

  const response = await fetch(path, { credentials: 'same-origin', ...options, headers });
  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const payload = data as { message?: string; error?: string } | null;
    throw new ApiError(
      payload?.message || `Request failed (${response.status}).`,
      response.status,
      payload?.error,
    );
  }

  return data as T;
}

function json(method: string, body: unknown): RequestInit {
  return { method, body: JSON.stringify(body) };
}

export const api = {
  config: () => request<AppConfig>('/api/config'),

  me: () => request<{ user: User }>('/api/auth/me'),
  login: (email: string, password: string) =>
    request<{ user: User }>('/api/auth/login', json('POST', { email, password })),
  register: (name: string, email: string, password: string) =>
    request<{ user: User }>('/api/auth/register', json('POST', { name, email, password })),
  logout: () => request<{ ok: true }>('/api/auth/logout', { method: 'POST' }),
  forgotPassword: (email: string) =>
    request<{ ok: boolean; message: string }>('/api/auth/forgot-password', json('POST', { email })),
  resetPassword: (accessToken: string, password: string) =>
    request<{ ok: boolean; message: string }>(
      '/api/auth/reset-password',
      json('POST', { accessToken, password }),
    ),

  conversations: () => request<{ conversations: Conversation[] }>('/api/conversations'),
  conversation: (id: string) =>
    request<{ conversation: Conversation; messages: ChatMessage[] }>(
      `/api/conversations/${encodeURIComponent(id)}/messages`,
    ),
  renameConversation: (id: string, title: string) =>
    request<{ conversation: Conversation }>(
      `/api/conversations/${encodeURIComponent(id)}`,
      json('PATCH', { title }),
    ),
  deleteConversation: (id: string) =>
    request<{ ok: true }>(`/api/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  updateProfile: (patch: { name?: string; language?: LanguageCode; theme?: ThemeMode }) =>
    request<{ user: User }>('/api/account', json('PATCH', patch)),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean; message: string }>(
      '/api/account/password',
      json('POST', { currentPassword, newPassword }),
    ),
  deleteAllConversations: () =>
    request<{ ok: boolean; deleted: number }>('/api/account/conversations', { method: 'DELETE' }),
  deleteAccount: (password: string) =>
    request<{ ok: true }>('/api/account', json('DELETE', { password })),
};

export interface StreamHandlers {
  onMeta?: (meta: StreamMeta) => void;
  onDelta?: (text: string) => void;
  onDone?: (payload: { messageId: string; content: string }) => void;
  onError?: (payload: { message: string; code?: string }) => void;
}

/**
 * Streams one assistant answer from POST /api/chat using server-sent events.
 * The server keeps the provider key; the browser never sees it.
 */
export async function streamChat(
  payload: { conversationId?: string; message: string; language: LanguageCode },
  handlers: StreamHandlers,
  signal?: AbortSignal,
): Promise<void> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream' },
    body: JSON.stringify(payload),
    signal,
  });

  if (!response.ok || !response.body) {
    let message = `The request failed (${response.status}).`;
    let code: string | undefined;
    try {
      const data = (await response.json()) as { message?: string; error?: string };
      message = data.message || message;
      code = data.error;
    } catch {
      /* non-JSON error body */
    }
    handlers.onError?.({ message, code });
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finished = false;

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    let boundary = buffer.indexOf('\n\n');
    while (boundary !== -1) {
      const chunk = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);

      let event = 'message';
      const dataLines: string[] = [];
      for (const line of chunk.split('\n')) {
        if (line.startsWith('event:')) event = line.slice(6).trim();
        else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim());
      }

      if (dataLines.length > 0) {
        let data: Record<string, unknown> | null = null;
        try {
          data = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
        } catch {
          data = null;
        }

        if (data) {
          if (event === 'meta') handlers.onMeta?.(data as unknown as StreamMeta);
          else if (event === 'delta') handlers.onDelta?.(String(data.text ?? ''));
          else if (event === 'done') {
            finished = true;
            handlers.onDone?.(data as unknown as { messageId: string; content: string });
          } else if (event === 'error') {
            handlers.onError?.({
              message: String(data.message ?? 'The AI provider could not complete this request.'),
              code: typeof data.code === 'string' ? data.code : undefined,
            });
          }
        }
      }

      boundary = buffer.indexOf('\n\n');
    }
  }

  if (!finished) {
    handlers.onError?.({
      message: 'The response ended before it was complete. Please try again.',
      code: 'stream_interrupted',
    });
  }
}
