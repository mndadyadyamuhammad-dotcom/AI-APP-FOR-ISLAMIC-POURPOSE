import { config } from '../config.js';
import { GEMINI_MODEL_FALLBACKS } from './providers.js';

/**
 * Gemini free-tier eligibility diagnostics.
 *
 * Google grants the Gemini API free tier per *project*, not per key. A key whose
 * project was imported into Google Cloud (or created outside AI Studio) can be
 * perfectly valid and still be refused with 403 "free tier is not available for
 * this project". This module separates those cases with real provider calls so
 * the administrator is told which one applies instead of guessing:
 *
 *   no_key                 - nothing configured
 *   key_invalid            - the key itself is rejected (401 / API_KEY_INVALID)
 *   free_tier_unavailable  - key valid, project not eligible for the free tier
 *   model_unavailable      - key + project fine, but every candidate model is gone
 *   free_tier_ok           - a real generateContent call produced text
 *
 * Only a `free_tier_ok` result with non-empty sample text means the app can
 * actually answer. Everything else returns the exact free (no-billing) remedy.
 */

const PROBE_TIMEOUT_MS = 20_000;

const FREE_TIER_REMEDY = [
  'Open https://aistudio.google.com/apikey and sign in with your Google account.',
  'Click "Create API key", then choose "Create API key in new project" (a new AI Studio project is eligible for the free tier; imported Google Cloud projects often are not).',
  'Copy the new key (it starts with AIza…) and save it in Settings → Environment variables as GOOGLE_API_KEY.',
  'Redeploy the app, then press "Check free-tier eligibility" again here.',
];

const VERIFICATION_REMEDY = [
  'If AI Studio shows your account or project as unverified, complete the verification prompt it displays (usually a phone number or payment-profile check). Verification does not itself charge for API use.',
  'Projects created in a region where the Gemini API free tier is not offered cannot use the free tier. Check https://ai.google.dev/gemini-api/docs/available-regions.',
];

function withTimeout(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

async function callGemini(provider, path, body) {
  const request = withTimeout(PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(`${provider.baseUrl}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        // Header auth keeps the key out of URLs and access logs.
        'x-goog-api-key': provider.apiKey,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: request.signal,
    });
    const text = await response.text().catch(() => '');
    return { ok: response.ok, status: response.status, text };
  } catch (error) {
    const aborted = error?.name === 'AbortError';
    return {
      ok: false,
      status: 0,
      text: '',
      networkError: aborted
        ? `The request to ${provider.label} timed out after ${PROBE_TIMEOUT_MS / 1000}s.`
        : `Could not reach ${provider.label}: ${error?.message || 'network error'}`,
    };
  } finally {
    request.clear();
  }
}

function parseJson(text) {
  try {
    return JSON.parse(String(text || ''));
  } catch {
    return null;
  }
}

function errorMessageOf(parsed, text) {
  const message = parsed?.error?.message;
  if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 400);
  return String(text || '').replace(/\s+/g, ' ').trim().slice(0, 400);
}

function looksLikeFreeTierProblem(detail) {
  return /free tier|billing|paid tier|quota project|project-unavailable|not available for this project/i.test(
    String(detail || ''),
  );
}

function looksLikeBadKey(detail) {
  return /api[_ ]key[_ ]invalid|api key not valid|invalid api key|api key expired|unauthenticated/i.test(
    String(detail || ''),
  );
}

/** Extracts readable text from a generateContent response. */
function textOf(parsed) {
  const parts = parsed?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return '';
  return parts
    .map((part) => (typeof part?.text === 'string' ? part.text : ''))
    .join('')
    .trim();
}

/**
 * Probes the configured Gemini key and reports real, per-model availability.
 * Never returns the API key itself.
 */
export async function probeGeminiFreeTier() {
  const provider = config.ai.provider;
  const startedAt = Date.now();

  if (!provider || provider.api !== 'gemini') {
    return {
      verdict: 'no_key',
      provider: provider ? provider.label : null,
      providerId: provider ? provider.id : null,
      configured: Boolean(provider),
      summary: provider
        ? 'The configured provider is not Google Gemini, so Gemini free-tier checks do not apply.'
        : 'No AI provider key is saved on the server yet.',
      remedy: [
        'Open https://aistudio.google.com/apikey, create a free API key, and save it as GOOGLE_API_KEY in Settings → Environment variables.',
      ],
      models: [],
      checkedAt: new Date().toISOString(),
      latencyMs: Date.now() - startedAt,
    };
  }

  const candidates = [...new Set([provider.model, ...GEMINI_MODEL_FALLBACKS].filter(Boolean))];

  /* 1. Which models does this key's project actually expose? */
  const listResponse = await callGemini(provider, '/models', null);
  const listParsed = parseJson(listResponse.text);
  const listedModels = Array.isArray(listParsed?.models)
    ? listParsed.models
        .map((model) => String(model?.name || '').replace(/^models\//, ''))
        .filter(Boolean)
    : [];
  const listDetail = errorMessageOf(listParsed, listResponse.text);

  /* 2. Does a real generateContent call produce text? This is the only proof. */
  const models = [];
  let workingSample = '';
  let workingModel = '';
  let sawFreeTierProblem = false;
  let sawBadKey = false;
  let lastDetail = listDetail;

  for (const model of candidates) {
    const response = await callGemini(provider, `/models/${encodeURIComponent(model)}:generateContent`, {
      contents: [{ role: 'user', parts: [{ text: 'Reply with exactly: OK' }] }],
      generationConfig: { temperature: 0, maxOutputTokens: 16 },
    });

    const parsed = parseJson(response.text);
    const detail = errorMessageOf(parsed, response.text);
    const sample = textOf(parsed);

    const entry = {
      model,
      listed: listedModels.length === 0 ? null : listedModels.includes(model),
      status: response.status,
      ok: Boolean(response.ok && sample),
      sample: sample.slice(0, 120),
      detail: response.ok && sample ? '' : detail,
    };
    models.push(entry);

    if (entry.ok && !workingSample) {
      workingSample = sample;
      workingModel = model;
    }
    if (!response.ok) {
      if (looksLikeFreeTierProblem(detail)) sawFreeTierProblem = true;
      if (looksLikeBadKey(detail)) sawBadKey = true;
      if (detail) lastDetail = detail;
    }

    // A single confirmed answer is enough; stop spending provider quota.
    if (workingSample) break;
  }

  const base = {
    provider: provider.label,
    providerId: provider.id,
    configured: true,
    keyEnv: provider.keyEnv,
    requestedModel: provider.model,
    modelsEndpoint: {
      ok: listResponse.ok,
      status: listResponse.status,
      modelCount: listedModels.length,
      sample: listedModels.slice(0, 12),
      detail: listResponse.ok ? '' : listDetail,
    },
    models,
    workingModel: workingModel || null,
    sample: workingSample,
    checkedAt: new Date().toISOString(),
    latencyMs: Date.now() - startedAt,
  };

  if (workingSample) {
    return {
      ...base,
      verdict: 'free_tier_ok',
      summary: `A real request succeeded on ${workingModel}. The app can generate answers.`,
      remedy: [],
    };
  }

  if (sawBadKey) {
    return {
      ...base,
      verdict: 'key_invalid',
      summary: 'Google rejected the API key itself, so no project can be billed or free-tier checked.',
      detail: lastDetail,
      remedy: [
        'Open https://aistudio.google.com/apikey and confirm the key still exists (keys can be deleted or restricted).',
        'Create a new key and save it as GOOGLE_API_KEY in Settings → Environment variables, then redeploy.',
      ],
    };
  }

  if (sawFreeTierProblem) {
    return {
      ...base,
      verdict: 'free_tier_unavailable',
      summary:
        'The key is accepted, but the Google Cloud project that owns it is not eligible for the Gemini free tier. Billing is not required — a new AI Studio project fixes this.',
      detail: lastDetail,
      remedy: FREE_TIER_REMEDY,
      verificationNotes: VERIFICATION_REMEDY,
    };
  }

  if (models.every((entry) => entry.status === 404)) {
    return {
      ...base,
      verdict: 'model_unavailable',
      summary: 'The project is reachable, but every candidate model is unavailable to this key.',
      detail: lastDetail,
      remedy: [
        'Open https://aistudio.google.com/apikey, create a key in a new project, and save it as GOOGLE_API_KEY.',
        'Alternatively set GEMINI_MODEL in Settings → Environment variables to a model listed in the models endpoint above.',
      ],
    };
  }

  return {
    ...base,
    verdict: 'unknown',
    summary: 'The provider was reachable but no model produced text. See the per-model detail below.',
    detail: lastDetail,
    remedy: [
      'Retry in a moment: 429/5xx responses are temporary rate limits or provider load.',
      'If it persists, create a fresh key in a new AI Studio project and save it as GOOGLE_API_KEY.',
    ],
  };
}
