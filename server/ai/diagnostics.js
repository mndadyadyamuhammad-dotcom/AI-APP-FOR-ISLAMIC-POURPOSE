import crypto from 'node:crypto';
import { config, providerById } from '../config.js';
import { GEMINI_MODEL_FALLBACKS, geminiAuthHeaders } from './providers.js';

/**
 * A non-reversible fingerprint of the configured key, so an administrator can
 * confirm WHICH key the running container actually loaded (for example after
 * replacing the value in Settings) without ever exposing the secret. Only the
 * public prefix, the length and a truncated SHA-256 are reported.
 */
function keyFingerprint(key) {
  const value = String(key || '');
  if (!value) return { configured: false };
  return {
    configured: true,
    prefix: value.slice(0, 3),
    length: value.length,
    sha256_8: crypto.createHash('sha256').update(value).digest('hex').slice(0, 8),
    authKeyFormat: value.startsWith('AQ.'),
  };
}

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

const PROJECT_INELIGIBLE_REMEDY = [
  'Do NOT enable billing. This is not a payment problem you can fix by paying, and you asked to stay on the free tier — leave the project as it is.',
  'This 403 is a flag on the Google Cloud project itself, not a bad key: the same key still lists models, but every generateContent call is refused. Creating another key inside the SAME project will hit the same flag.',
  'Free step 1: open https://aistudio.google.com/apikey and read the status badge next to the project. "Verification needed" means the free mobile QR check applies. "Unavailable" or "Restricted" means the project is flagged and a new key in it cannot help.',
  'Free step 2 (flagged project): create a separate project with "Create API key" → "Create API key in new project". Google decides free-tier eligibility per Google Cloud project, so a new project is judged independently.',
  'Free step 3 (if the new project is flagged too): request a free-tier eligibility review in Google\'s Gemini API forum at https://discuss.ai.google.dev — this is a review request, not a payment, and it is the path Google support asks flagged projects to use.',
  'Save the resulting key as GEMINI_API_KEY (or GOOGLE_API_KEY) in Settings → Environment variables, redeploy, then press "Check free-tier eligibility" here to confirm real text comes back before chatting.',
];

const FREE_TIER_REMEDY = [
  'Open https://aistudio.google.com/projects and find the project that owns this key (an unverified project shows "Verification needed").',
  'Click "Verify project" (or open the verification link in the provider detail above), then click "Verify device".',
  'Scan the QR code with an Android phone or an iPhone running iOS 16.4+. No app install, phone number or payment is required, and desktop or emulator devices cannot complete this step.',
  'Wait for the "Project verified" confirmation, then press "Check free-tier eligibility" again. The same key starts working — no new key and no billing.',
];

const VERIFICATION_REMEDY = [
  'This is a free mobile QR check, not a payment. Google documents it at https://ai.google.dev/gemini-api/docs/verification.',
  'Creating another API key inside the same unverified project does NOT bypass it: Google applies verification at the Google Cloud project level.',
  'If the scan is refused ("couldn\'t verify this project with your device"), try another eligible phone or retry later — each device can verify a limited number of projects.',
];

/** Pulls the per-project verification link Google returns inside its 403 body. */
function verificationLinkOf(detail) {
  const match = String(detail || '').match(/https:\/\/aistudio\.google\.com\/verify[^\s"'<>]*/i);
  return match ? match[0].replace(/[.,)]+$/, '') : '';
}

/** Extracts the project number from "Project 123… must be verified". */
function projectNumberOf(detail) {
  const match = String(detail || '').match(/Project\s+(\d{6,})\s+must be verified/i);
  return match ? match[1] : '';
}

function withTimeout(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  return { signal: controller.signal, clear: () => clearTimeout(timer) };
}

async function callGemini(provider, path, body, authHeaders) {
  const request = withTimeout(PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(`${provider.baseUrl}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        'Content-Type': 'application/json',
        // Header auth keeps the key out of URLs and access logs.
        ...(authHeaders || { 'x-goog-api-key': provider.apiKey }),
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
  return /free tier|billing|paid tier|quota project|project-unavailable|not available for this project|FREE_TIER_VERIFICATION_REQUIRED/i.test(
    String(detail || ''),
  );
}

/**
 * Google documents two different 403 causes with two different remedies:
 *  - FREE_TIER_VERIFICATION_REQUIRED -> free mobile QR check, same key works.
 *  - "free tier is not available for this project" -> the PROJECT itself is not
 *    eligible; another key in the same project cannot fix it, and Google's only
 *    stated remedy for that project is the paid tier.
 * Conflating them would tell the user to scan a QR code that cannot help.
 */
function freeTierReason(detail) {
  const text = String(detail || '');
  if (/FREE_TIER_VERIFICATION_REQUIRED|must be verified/i.test(text)) return 'verification_required';
  if (/not available for this project|not eligible|no free tier/i.test(text)) return 'project_ineligible';
  return 'unknown';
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
  // The Gemini free-tier probe is always about Gemini specifically, so it keeps
  // working even when the owner has switched the active provider to Groq or
  // OpenRouter.
  const provider = providerById('gemini');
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
        'Open https://aistudio.google.com/apikey, create a free API key, and save it as GEMINI_API_KEY (or GOOGLE_API_KEY) in Settings → Environment variables.',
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

  /* 3. Does the credential TYPE matter? Google now issues `AQ.` auth keys as
   * well as classic `AIza...` keys. Probe both header schemes so a credential
   * mismatch is reported as such instead of being blamed on the project. */
  const authSchemeProbe = [];
  if (!workingModel) {
    const probeModel = candidates[0];
    for (const [schemeName, headers] of [
      ['x-goog-api-key', { 'x-goog-api-key': provider.apiKey }],
      ['authorization-bearer', { Authorization: `Bearer ${provider.apiKey}` }],
    ]) {
      const attempt = await callGemini(
        provider,
        `/models/${encodeURIComponent(probeModel)}:generateContent`,
        { contents: [{ role: 'user', parts: [{ text: 'Reply with the single word: ready' }] }] },
        headers,
      );
      const parsed = parseJson(attempt.text);
      authSchemeProbe.push({
        scheme: schemeName,
        ok: attempt.ok,
        status: attempt.status,
        text: attempt.ok
          ? textOf(parsed).slice(0, 80)
          : errorMessageOf(parsed, attempt.text).slice(0, 240),
      });
      if (attempt.ok) break;
    }
  }

  const base = {
    provider: provider.label,
    providerId: provider.id,
    configured: true,
    keyEnv: provider.keyEnv,
    keyFingerprint: keyFingerprint(provider.apiKey),
    authSchemeProbe,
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
        'Create a new key and save it as GEMINI_API_KEY (or GOOGLE_API_KEY) in Settings → Environment variables, then redeploy.',
      ],
    };
  }

  if (sawFreeTierProblem) {
    const verificationLink = verificationLinkOf(lastDetail);
    const projectNumber = projectNumberOf(lastDetail);
    const reason = freeTierReason(lastDetail);
    const needsVerification = reason === 'verification_required' || Boolean(verificationLink);
    return {
      ...base,
      verdict: 'free_tier_unavailable',
      reason,
      summary: needsVerification
        ? 'The key is valid, but this Google Cloud project must be verified before Google will serve the free tier. A free mobile QR check fixes it — no billing needed.'
        : 'The key is valid, but Google does not offer the Gemini free tier to this particular Google Cloud project. A new key inside the same project cannot fix that; the free path is a different Google Cloud project.',
      detail: lastDetail,
      verificationLink,
      projectNumber,
      remedy: needsVerification ? FREE_TIER_REMEDY : PROJECT_INELIGIBLE_REMEDY,
      verificationNotes: needsVerification ? VERIFICATION_REMEDY : [],
    };
  }

  if (models.every((entry) => entry.status === 404)) {
    return {
      ...base,
      verdict: 'model_unavailable',
      summary: 'The project is reachable, but every candidate model is unavailable to this key.',
      detail: lastDetail,
      remedy: [
        'Verify the project with a phone: open https://aistudio.google.com/projects, choose the project, click "Verify project", and scan the QR code. This is free and needs no payment.',
        'If the model itself is retired for new accounts, set GEMINI_MODEL in Settings → Environment variables to a model listed by the models endpoint above.',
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
      'If it persists, check the project verification state at https://aistudio.google.com/projects — an unverified free-tier project must be verified by scanning a QR code with a phone.',
    ],
  };
}
