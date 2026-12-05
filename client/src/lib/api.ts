import type {
  AdminOverview,
  AiProviderCatalog,
  AiProviderOption,
  AppConfig,
  ChatMessage,
  Conversation,
  Folder,
  FreeTierReport,
  GeneratedImage,
  LanguageCode,
  MemoryItem,
  Prefs,
  PrefsResponse,
  Project,
  StreamMeta,
  ThemeMode,
  UploadRecord,
  User,
} from './types';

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

async function download(path: string, filename: string) {
  const response = await fetch(path, { credentials: 'same-origin' });
  if (!response.ok) throw new ApiError('The export could not be prepared.', response.status);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export interface ConversationPatch {
  title?: string;
  pinned?: boolean;
  archived?: boolean;
  folderId?: string | null;
  projectId?: string | null;
  model?: string | null;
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

  conversations: (params: { archived?: boolean; projectId?: string } = {}) => {
    const query = new URLSearchParams();
    if (params.archived !== undefined) query.set('archived', String(params.archived));
    if (params.projectId) query.set('projectId', params.projectId);
    const suffix = query.toString() ? `?${query.toString()}` : '';
    return request<{ conversations: Conversation[] }>(`/api/conversations${suffix}`);
  },
  searchConversations: (q: string) =>
    request<{ conversations: Conversation[] }>(`/api/conversations/search?q=${encodeURIComponent(q)}`),
  conversation: (id: string) =>
    request<{ conversation: Conversation; messages: ChatMessage[] }>(
      `/api/conversations/${encodeURIComponent(id)}`,
    ),
  createConversation: (body: { title?: string; projectId?: string | null } = {}) =>
    request<{ conversation: Conversation }>('/api/conversations', json('POST', body)),
  renameConversation: (id: string, title: string) =>
    request<{ conversation: Conversation }>(
      `/api/conversations/${encodeURIComponent(id)}`,
      json('PATCH', { title }),
    ),
  updateConversation: (id: string, patch: ConversationPatch) =>
    request<{ conversation: Conversation }>(
      `/api/conversations/${encodeURIComponent(id)}`,
      json('PATCH', patch),
    ),
  deleteConversation: (id: string) =>
    request<{ ok: true }>(`/api/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  deleteMessage: (conversationId: string, messageId: string) =>
    request<{ ok: true }>(
      `/api/conversations/${encodeURIComponent(conversationId)}/messages/${encodeURIComponent(messageId)}`,
      { method: 'DELETE' },
    ),
  exportConversation: (id: string, format: 'md' | 'json', title: string) =>
    download(
      `/api/conversations/${encodeURIComponent(id)}/export?format=${format}`,
      `${title.replace(/[^\w\- ]+/g, '').slice(0, 60) || 'conversation'}.${format === 'md' ? 'md' : 'json'}`,
    ),

  updateProfile: (patch: { name?: string; language?: LanguageCode; theme?: ThemeMode }) =>
    request<{ user: User }>('/api/account', json('PATCH', patch)),
  changePassword: (currentPassword: string, newPassword: string) =>
    request<{ ok: boolean; message: string }>(
      '/api/account/password',
      json('POST', { currentPassword, newPassword }),
    ),
  deleteAllConversations: () =>
    request<{ ok: boolean; deleted: number }>('/api/account/conversations', { method: 'DELETE' }),
  deleteAccount: (password: string) => request<{ ok: true }>('/api/account', json('DELETE', { password })),

  /* ------------------------------ workspace ------------------------------ */
  prefs: () => request<PrefsResponse>('/api/workspace/prefs'),
  savePrefs: (patch: Partial<Prefs>) => request<{ prefs: Prefs }>('/api/workspace/prefs', json('PATCH', patch)),

  folders: () => request<{ folders: Folder[] }>('/api/workspace/folders'),
  createFolder: (name: string) => request<{ folder: Folder }>('/api/workspace/folders', json('POST', { name })),
  renameFolder: (id: string, name: string) =>
    request<{ folder: Folder }>(`/api/workspace/folders/${encodeURIComponent(id)}`, json('PATCH', { name })),
  deleteFolder: (id: string) =>
    request<{ ok: true }>(`/api/workspace/folders/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  projects: () => request<{ projects: Project[] }>('/api/workspace/projects'),
  project: (id: string) =>
    request<{ project: Project; conversations: Conversation[] }>(
      `/api/workspace/projects/${encodeURIComponent(id)}`,
    ),
  createProject: (body: { name: string; instructions?: string }) =>
    request<{ project: Project }>('/api/workspace/projects', json('POST', body)),
  updateProject: (id: string, body: { name?: string; instructions?: string }) =>
    request<{ project: Project }>(`/api/workspace/projects/${encodeURIComponent(id)}`, json('PATCH', body)),
  deleteProject: (id: string) =>
    request<{ ok: true }>(`/api/workspace/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  addProjectFile: (id: string, uploadId: string) =>
    request<{ project: Project }>(
      `/api/workspace/projects/${encodeURIComponent(id)}/files`,
      json('POST', { uploadId }),
    ),

  memories: (projectId?: string) =>
    request<{ memories: MemoryItem[] }>(
      `/api/workspace/memories${projectId ? `?projectId=${encodeURIComponent(projectId)}` : ''}`,
    ),
  createMemory: (text: string, projectId?: string | null) =>
    request<{ memory: MemoryItem }>('/api/workspace/memories', json('POST', { text, projectId: projectId ?? null })),
  updateMemory: (id: string, text: string) =>
    request<{ memory: MemoryItem }>(`/api/workspace/memories/${encodeURIComponent(id)}`, json('PATCH', { text })),
  deleteMemory: (id: string) =>
    request<{ ok: true }>(`/api/workspace/memories/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  clearMemories: () => request<{ ok: true }>('/api/workspace/memories', { method: 'DELETE' }),

  library: () =>
    request<{ uploads: UploadRecord[]; images: GeneratedImage[] }>('/api/workspace/library'),

  /* ------------------------------- uploads ------------------------------- */
  uploadFile: async (file: File) => {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('The file could not be read.'));
      reader.readAsDataURL(file);
    });
    const dataBase64 = dataUrl.includes(',') ? dataUrl.slice(dataUrl.indexOf(',') + 1) : dataUrl;
    return request<{ upload: UploadRecord }>(
      '/api/uploads',
      json('POST', { name: file.name, mime: file.type || 'application/octet-stream', dataBase64 }),
    );
  },
  deleteUpload: (id: string) => request<{ ok: true }>(`/api/uploads/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /* -------------------------------- images ------------------------------- */
  images: () => request<{ images: GeneratedImage[]; available: boolean }>('/api/images'),
  generateImage: (prompt: string) => request<{ image: GeneratedImage }>('/api/images', json('POST', { prompt })),
  deleteImage: (id: string) => request<{ ok: true }>(`/api/images/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  /* -------------------------------- admin -------------------------------- */
  adminOverview: () => request<AdminOverview>('/api/admin/overview'),
  adminLogs: (limit = 50) => request<{ logs: AdminOverview['logs'] }>(`/api/admin/logs?limit=${limit}`),
  adminClearLogs: () => request<{ ok: true }>('/api/admin/logs', { method: 'DELETE' }),
  adminTest: () =>
    request<{ ok: boolean; model?: string; latencyMs: number; sample?: string; code?: string; message?: string }>(
      '/api/admin/test',
      { method: 'POST' },
    ),
  adminAiDiagnostics: () => request<FreeTierReport>('/api/admin/ai/diagnostics'),
  adminAiProviders: () => request<AiProviderCatalog>('/api/admin/ai/providers'),
  adminSetProvider: (providerId: string) =>
    request<{ ok: true; active: string | null; providers: AiProviderOption[] }>('/api/admin/ai/provider', {
      method: 'POST',
      body: JSON.stringify({ providerId }),
    }),
};

export interface StreamHandlers {
  onMeta?: (meta: StreamMeta) => void;
  onDelta?: (text: string) => void;
  onDone?: (payload: { messageId: string; content: string }) => void;
  onError?: (payload: { message: string; code?: string; retryable?: boolean }) => void;
}

export interface StreamPayload {
  conversationId?: string | null;
  message?: string;
  language?: LanguageCode;
  model?: string;
  projectId?: string | null;
  attachments?: Array<{ uploadId: string; name?: string }>;
  regenerate?: boolean;
  editMessageId?: string;
}

/**
 * Streams one assistant answer from POST /api/chat using server-sent events.
 * The provider key stays on the server; the browser never receives it.
 */
export async function streamChat(
  payload: StreamPayload,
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
    let retryable: boolean | undefined;
    try {
      const data = (await response.json()) as { message?: string; error?: string; retryable?: boolean };
      message = data.message || message;
      code = data.error;
      retryable = data.retryable;
    } catch {
      /* non-JSON error body */
    }
    handlers.onError?.({ message, code, retryable });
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
              retryable: typeof data.retryable === 'boolean' ? data.retryable : undefined,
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
      retryable: true,
    });
  }
}
