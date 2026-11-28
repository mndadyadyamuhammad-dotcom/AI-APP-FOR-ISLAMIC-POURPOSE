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
}

export type MessageRole = 'user' | 'assistant' | 'system';

export interface ChatMessage {
  id: string;
  conversationId: string;
  role: MessageRole;
  content: string;
  createdAt: string;
  pending?: boolean;
  failed?: boolean;
}

export interface AiStatus {
  configured: boolean;
  provider?: string | null;
  providerId?: string | null;
  model?: string | null;
  requiredKey?: string | null;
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
  provider?: string;
  model?: string;
}
