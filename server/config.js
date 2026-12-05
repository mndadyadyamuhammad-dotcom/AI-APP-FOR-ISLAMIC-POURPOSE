import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const rootDir = path.resolve(here, '..');

function readEnv(name) {
  const value = process.env[name];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : '';
}

/**
 * Supported AI providers. The first one with a configured key is used, so the
 * application can be switched between providers by changing one environment
 * variable. Add a new entry here to support another OpenAI-compatible service.
 */
const providerCandidates = [
  {
    id: 'gemini',
    label: 'Google Gemini',
    keyEnvs: ['GOOGLE_API_KEY', 'GEMINI_API_KEY'],
    modelEnv: 'GEMINI_MODEL',
    defaultModel: 'gemini-flash-latest',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    api: 'gemini',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    keyEnvs: ['OPENAI_API_KEY'],
    modelEnv: 'OPENAI_MODEL',
    defaultModel: 'gpt-4o-mini',
    baseUrl: 'https://api.openai.com/v1',
    api: 'openai',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    keyEnvs: ['OPENROUTER_API_KEY'],
    modelEnv: 'OPENROUTER_MODEL',
    defaultModel: 'openai/gpt-4o-mini',
    baseUrl: 'https://openrouter.ai/api/v1',
    api: 'openai',
  },
  {
    id: 'groq',
    label: 'Groq',
    keyEnvs: ['GROQ_API_KEY'],
    modelEnv: 'GROQ_MODEL',
    defaultModel: 'llama-3.3-70b-versatile',
    baseUrl: 'https://api.groq.com/openai/v1',
    api: 'openai',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    keyEnvs: ['DEEPSEEK_API_KEY'],
    modelEnv: 'DEEPSEEK_MODEL',
    defaultModel: 'deepseek-chat',
    baseUrl: 'https://api.deepseek.com/v1',
    api: 'openai',
  },
  {
    id: 'mistral',
    label: 'Mistral AI',
    keyEnvs: ['MISTRAL_API_KEY'],
    modelEnv: 'MISTRAL_MODEL',
    defaultModel: 'mistral-large-latest',
    baseUrl: 'https://api.mistral.ai/v1',
    api: 'openai',
  },
  {
    // A key-free public endpoint, kept strictly opt-in: resolveAiProvider only
    // returns it when the owner selects it by id, so user messages are never
    // sent to a third party by default.
    id: 'pollinations',
    label: 'Pollinations (free, no key)',
    keyEnvs: [],
    modelEnv: 'POLLINATIONS_MODEL',
    defaultModel: 'openai',
    baseUrl: 'https://text.pollinations.ai/openai',
    api: 'openai',
    keyless: true,
    note: 'Free public endpoint: no API key needed, but it allows about one reply every 45 seconds per IP and messages are processed by a third-party service. Groq or OpenRouter are better for regular use.',
  },
];

function buildCustomProvider() {
  // Any OpenAI-compatible gateway (self-hosted, Azure-style proxy, ...).
  const customKey = readEnv('AI_API_KEY');
  const customBase = readEnv('AI_BASE_URL');
  if (!customKey || !customBase) return null;
  return {
    id: 'custom',
    label: 'Custom OpenAI-compatible endpoint',
    api: 'openai',
    baseUrl: customBase.replace(/\/+$/, ''),
    apiKey: customKey,
    keyEnv: 'AI_API_KEY',
    model: readEnv('AI_MODEL') || 'gpt-4o-mini',
  };
}

function resolveAiProvider(explicitId) {
  // An explicit choice wins over the default order. This lets an operator move to
  // another provider WITHOUT deleting a key that is configured but refused by
  // its vendor (for example a Gemini project flagged as free-tier ineligible).
  // `explicitId` is the owner's saved runtime choice; AI_PROVIDER is the
  // deployment-level default used when no choice has been saved yet.
  const preferred = String(explicitId || readEnv('AI_PROVIDER')).trim().toLowerCase();

  if (preferred === 'custom') return buildCustomProvider();

  const ordered = preferred
    ? [
        ...providerCandidates.filter((c) => c.id === preferred),
        ...providerCandidates.filter((c) => c.id !== preferred),
      ]
    : providerCandidates;

  for (const candidate of ordered) {
    if (candidate.keyless) {
      // Never auto-selected: only an explicit choice (saved selection or
      // AI_PROVIDER) may route traffic to a key-free third-party endpoint.
      if (preferred !== candidate.id) continue;
      return {
        id: candidate.id,
        label: candidate.label,
        api: candidate.api,
        baseUrl: candidate.baseUrl.replace(/\/+$/, ''),
        apiKey: '',
        keyEnv: null,
        keyless: true,
        note: candidate.note || null,
        model: readEnv(candidate.modelEnv) || candidate.defaultModel,
      };
    }
    const keyEnv = candidate.keyEnvs.find((name) => readEnv(name));
    if (!keyEnv) continue;
    return {
      id: candidate.id,
      label: candidate.label,
      api: candidate.api,
      baseUrl: candidate.baseUrl.replace(/\/+$/, ''),
      apiKey: readEnv(keyEnv),
      keyEnv,
      model: readEnv(candidate.modelEnv) || candidate.defaultModel,
    };
  }

  return buildCustomProvider();
}

/* ------------------------- active provider selection ---------------------- */
// The owner can switch providers from the Administration page without editing
// environment variables or redeploying. The choice is persisted next to the
// other runtime data so it survives a restart.
const dataDir = readEnv('DATA_DIR') || path.join(here, 'data');
const activeProviderFile = path.join(dataDir, 'ai-provider.json');

function readPersistedProviderId() {
  try {
    const parsed = JSON.parse(fs.readFileSync(activeProviderFile, 'utf8'));
    return typeof parsed?.providerId === 'string' && parsed.providerId ? parsed.providerId : null;
  } catch {
    return null;
  }
}

let activeProviderId = readPersistedProviderId();

// A committed default (server/ai-default.json) ships with the app so a fresh
// deployment can answer chats without any key. It ranks BELOW an owner choice
// and below the AI_PROVIDER environment variable, so both still win.
const defaultProviderFile = path.join(here, 'ai-default.json');

function readDefaultProviderId() {
  try {
    const parsed = JSON.parse(fs.readFileSync(defaultProviderFile, 'utf8'));
    return typeof parsed?.providerId === 'string' && parsed.providerId ? parsed.providerId : null;
  } catch {
    return null;
  }
}

const defaultProviderId = readDefaultProviderId();

export function getActiveProviderId() {
  return activeProviderId;
}

function allProviderIds() {
  return [...providerCandidates.map((c) => c.id), 'custom'];
}

/**
 * Key-free description of every supported provider so the owner can choose one
 * from the interface. Key VALUES never leave the server; only the name of the
 * environment variable that supplies the key is exposed.
 */
export function providerCatalog() {
  const catalog = providerCandidates.map((candidate) => {
    const keyEnv = candidate.keyEnvs.find((name) => readEnv(name)) || null;
    return {
      id: candidate.id,
      label: candidate.label,
      api: candidate.api,
      keyEnv,
      keyEnvs: candidate.keyEnvs,
      configured: candidate.keyless ? true : Boolean(keyEnv),
      keyless: Boolean(candidate.keyless),
      note: candidate.note || null,
      model: readEnv(candidate.modelEnv) || candidate.defaultModel,
      defaultModel: candidate.defaultModel,
      supportsImages: candidate.api === 'gemini',
    };
  });

  const custom = buildCustomProvider();
  catalog.push({
    id: 'custom',
    label: 'Custom OpenAI-compatible endpoint',
    api: 'openai',
    keyEnv: custom ? 'AI_API_KEY' : null,
    keyEnvs: ['AI_API_KEY', 'AI_BASE_URL'],
    configured: Boolean(custom),
    model: readEnv('AI_MODEL') || 'gpt-4o-mini',
    defaultModel: 'gpt-4o-mini',
    supportsImages: false,
  });

  return catalog;
}

/** The provider the application is currently using, after runtime selection. */
export function getActiveProvider() {
  // Priority: the owner's saved choice, then AI_PROVIDER, then the shipped default.
  const chosen = activeProviderId || (readEnv('AI_PROVIDER') ? null : defaultProviderId);
  return resolveAiProvider(chosen);
}

/** Resolve one named provider regardless of which one is currently active. */
export function providerById(id) {
  const wanted = String(id || '').trim().toLowerCase();
  if (!wanted) return null;
  if (wanted === 'custom') return buildCustomProvider();
  const candidate = providerCandidates.find((c) => c.id === wanted);
  if (!candidate) return null;
  if (candidate.keyless) {
    return {
      id: candidate.id,
      label: candidate.label,
      api: candidate.api,
      baseUrl: candidate.baseUrl.replace(/\/+$/, ''),
      apiKey: '',
      keyEnv: null,
      keyless: true,
      note: candidate.note || null,
      model: readEnv(candidate.modelEnv) || candidate.defaultModel,
    };
  }
  const keyEnv = candidate.keyEnvs.find((name) => readEnv(name));
  if (!keyEnv) return null;
  return {
    id: candidate.id,
    label: candidate.label,
    api: candidate.api,
    baseUrl: candidate.baseUrl.replace(/\/+$/, ''),
    apiKey: readEnv(keyEnv),
    keyEnv,
    model: readEnv(candidate.modelEnv) || candidate.defaultModel,
  };
}

/**
 * Persist the owner's provider choice. An empty value clears the override so the
 * automatic order (AI_PROVIDER, then the first configured key) applies again.
 * A provider without a configured key is rejected so the app cannot be pointed
 * at a provider that will only fail at chat time.
 */
export async function setActiveProviderId(id) {
  const value = String(id || '').trim().toLowerCase();
  if (value && !allProviderIds().includes(value)) {
    throw new Error(`Unknown AI provider "${id}". Choose one of: ${allProviderIds().join(', ')}.`);
  }
  if (value && !providerById(value)) {
    const entry = providerCatalog().find((item) => item.id === value);
    const keyNames = entry?.keyEnvs?.join(' or ') || 'its API key';
    throw new Error(
      `No API key is configured for ${entry?.label || value}. Add ${keyNames} in Settings → Environment variables, then select it.`,
    );
  }

  activeProviderId = value || null;
  await fs.promises.mkdir(dataDir, { recursive: true });
  const tmp = `${activeProviderFile}.tmp`;
  await fs.promises.writeFile(
    tmp,
    JSON.stringify({ providerId: activeProviderId, updatedAt: new Date().toISOString() }, null, 2),
    'utf8',
  );
  await fs.promises.rename(tmp, activeProviderFile);
  return activeProviderId;
}

const supabaseUrl = readEnv('SUPABASE_URL');
const supabaseAnonKey = readEnv('SUPABASE_ANON_KEY');
const supabaseServiceRoleKey = readEnv('SUPABASE_SERVICE_ROLE_KEY');

const supabaseMissing = [];
if (!supabaseUrl) supabaseMissing.push('SUPABASE_URL');
if (!supabaseAnonKey) supabaseMissing.push('SUPABASE_ANON_KEY');
if (!supabaseServiceRoleKey) supabaseMissing.push('SUPABASE_SERVICE_ROLE_KEY');

const sessionSecret = readEnv('SESSION_SECRET');
const generatedSecret = !sessionSecret;

export const config = {
  port: Number(process.env.PORT || 3000),
  nodeEnv: process.env.NODE_ENV || 'development',
  isProduction: (process.env.NODE_ENV || 'development') === 'production',
  rootDir,
  clientDist: path.join(rootDir, 'client', 'dist'),
  dataDir,
  sessionSecret: sessionSecret || crypto.randomBytes(32).toString('hex'),
  sessionSecretGenerated: generatedSecret,
  ai: {
    provider: resolveAiProvider(activeProviderId),
    // A server-side deadline so a stalled provider can never hang a request.
    timeoutMs: Math.max(10_000, Number(readEnv('AI_TIMEOUT_MS') || 120_000)),
    requiredKeyHint:
      'AI_PROVIDER to choose one explicitly (gemini, openai, openrouter, groq, deepseek, mistral), GOOGLE_API_KEY for Google Gemini (or GEMINI_API_KEY, OPENAI_API_KEY, OPENROUTER_API_KEY, GROQ_API_KEY, DEEPSEEK_API_KEY, MISTRAL_API_KEY, or AI_API_KEY with AI_BASE_URL)',
  },
  // Comma-separated list of administrator emails. When empty, the earliest
  // registered account is treated as the owner so a fresh install still has an
  // administrator without extra configuration.
  ownerEmails: readEnv('OWNER_EMAILS')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean),
  uploads: {
    dir: path.join(dataDir, 'uploads'),
    maxBytes: Math.max(1024, Number(readEnv('MAX_UPLOAD_BYTES') || 8 * 1024 * 1024)),
  },
  supabase: {
    url: supabaseUrl,
    anonKey: supabaseAnonKey,
    serviceRoleKey: supabaseServiceRoleKey,
    missing: supabaseMissing,
    enabled: supabaseMissing.length === 0,
  },
};
