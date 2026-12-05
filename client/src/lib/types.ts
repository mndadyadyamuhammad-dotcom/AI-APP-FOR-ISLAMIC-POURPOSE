export type LanguageCode = 'auto' | 'en' | 'ha' | 'ar' | 'fr' | 'sw' | 'ur' | 'id' | 'tr';
export type ThemeMode = 'light' | 'dark' | 'system';
export type UiLanguage = 'en' | 'ha' | 'ar';

export interface User {
  id: string;
  email: string;
  name: string;
  language: LanguageCode;
  theme: ThemeMode;
  createdAt?: string;
}

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  pinned?: boolean;
  archived?: boolean;
  folderId?: string | null;
  projectId?: string | null;
  model?: string | null;
  messageCount?: number;
  lastMessage?: string | null;
}

export type MessageRole = 'user' | 'assistant' | 'system';

export interface MessageAttachment {
  name: string;
  mime?: string;
  kind?: 'image' | 'pdf' | 'text' | 'other' | string;
  uploadId?: string;
  url?: string;
}

export interface TokenUsage {
  model?: string;
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  pending?: boolean;
  failed?: boolean;
  error?: { code?: string; message?: string; retryable?: boolean } | null;
  tokens?: TokenUsage | null;
  provider?: string | null;
  model?: string | null;
  attachments?: MessageAttachment[];
}

export interface AiStatus {
  configured: boolean;
  provider?: string | null;
  providerId?: string | null;
  model?: string | null;
  models?: string[];
  imageGeneration?: boolean;
  requiredKey?: string | null;
  hint?: string | null;
}

export interface AppConfig {
  app: { name: string; tagline: string };
  ai: AiStatus;
  storage: {
    mode: 'supabase' | 'local';
    warning: string | null;
    supabaseMissing: string[];
  };
}

export interface StreamMeta {
  conversationId: string;
  title: string;
  userMessageId: string;
  assistantMessageId?: string;
  provider?: string;
  model?: string;
}

/* ------------------------------- workspace ------------------------------- */

export type ResponseStyle = 'friendly' | 'professional' | 'concise' | 'detailed' | 'academic' | 'programming' | 'research';
export type ResponseLength = 'brief' | 'balanced' | 'thorough';
export type ExplanationLevel = 'simple' | 'standard' | 'expert';
export type AssistantMode = 'general' | 'tutor' | 'programmer' | 'researcher' | 'islamic';

export interface Prefs {
  assistantName: string;
  language: LanguageCode;
  style: ResponseStyle;
  length: ResponseLength;
  explanation: ExplanationLevel;
  mode: AssistantMode;
  customInstructions: string;
  memoryEnabled: boolean;
  speakReplies: boolean;
  defaultModel: string | null;
}

export interface PresetOption {
  id: string;
  label: string;
  description: string;
}

export interface PrefsResponse {
  prefs: Prefs;
  options: {
    styles: PresetOption[];
    lengths: PresetOption[];
    explanations: PresetOption[];
    modes: PresetOption[];
  };
}

export interface Folder {
  id: string;
  name: string;
  createdAt: string;
}

export interface ProjectFile {
  id: string;
  name: string;
  mime?: string;
  size?: number;
  text?: string;
  createdAt: string;
}

export interface Project {
  id: string;
  name: string;
  instructions: string;
  files: ProjectFile[];
  createdAt: string;
  updatedAt: string;
}

export interface MemoryItem {
  id: string;
  text: string;
  projectId?: string | null;
  source?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface UploadRecord {
  id: string;
  name: string;
  mime: string;
  size: number;
  kind: 'image' | 'pdf' | 'text' | 'other';
  hasText?: boolean;
  url: string;
  createdAt: string;
}

export interface GeneratedImage {
  id: string;
  prompt: string;
  model?: string;
  url: string;
  createdAt: string;
}

export interface FreeTierReport {
  verdict:
    | 'no_key'
    | 'key_invalid'
    | 'free_tier_unavailable'
    | 'model_unavailable'
    | 'free_tier_ok'
    | 'unknown';
  summary: string;
  detail?: string;
  reason?: 'verification_required' | 'project_ineligible' | 'unknown';
  verificationLink?: string;
  projectNumber?: string;
  provider?: string | null;
  providerId?: string | null;
  configured: boolean;
  keyEnv?: string;
  requestedModel?: string;
  workingModel?: string | null;
  sample?: string;
  remedy: string[];
  verificationNotes?: string[];
  modelsEndpoint?: { ok: boolean; status: number; modelCount: number; sample: string[]; detail: string };
  models: Array<{
    model: string;
    listed: boolean | null;
    status: number;
    ok: boolean;
    sample: string;
    detail: string;
  }>;
  checkedAt: string;
  latencyMs: number;
}

export interface AiProviderOption {
  id: string;
  label: string;
  api: string;
  keyEnv: string | null;
  keyEnvs: string[];
  configured: boolean;
  model: string;
  defaultModel: string;
  supportsImages: boolean;
  keyless?: boolean;
  note?: string | null;
}

export interface AiProviderCatalog {
  active: string | null;
  providers: AiProviderOption[];
}

export interface AdminOverview {
  ai: AiStatus;
  storage: { mode: string; warning: string | null };
  counts: { users: number; conversations: number; messages: number };
  usage: { promptTokens: number; outputTokens: number; totalTokens: number };
  users: Array<{ id: string; email: string; name: string; createdAt?: string; conversations: number; messages: number }>;
  logs: Array<{ id: string; level: string; code: string; message: string; createdAt: string; meta?: unknown }>;
  limits: { maxUploadBytes: number; aiTimeoutMs: number };
}
