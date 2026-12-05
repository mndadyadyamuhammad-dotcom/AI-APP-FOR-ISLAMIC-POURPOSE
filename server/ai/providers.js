import { config, getActiveProvider, getActiveProviderId } from '../config.js';

/**
 * Provider layer for Abumusa AI.
 *
 * Every failure is reported with a machine code plus a human explanation so the
 * interface never has to invent a generic "something went wrong" message. The
 * `retryable` flag tells the client whether a Retry button makes sense.
 */

export class AiError extends Error {
  constructor(message, { status = 502, code = 'ai_error', retryable = false, detail = '' } = {}) {
    super(message);
    this.name = 'AiError';
    this.status = status;
    this.code = code;
    this.retryable = retryable;
    this.detail = detail;
  }
}

const RETRYABLE_CODES = new Set([
  'ai_provider_overloaded',
  'ai_rate_limited',
  'ai_timeout',
  'ai_network',
  'ai_empty_response',
]);

function providerDetail(bodyText) {
  try {
    const parsed = JSON.parse(String(bodyText || ''));
    const message = parsed?.error?.message ?? parsed?.message;
    return typeof message === 'string' ? message.replace(/\s+/g, ' ').trim().slice(0, 400) : '';
  } catch {
    return '';
  }
}

function providerFailure(status, bodyText, label) {
  const snippet = String(bodyText || '').replace(/\s+/g, ' ').slice(0, 300);
  const detail = providerDetail(bodyText);
  const retryable = status === 429 || status >= 500;

  if (status === 401) {
    return new AiError(
      `The ${label} API key was rejected. Check the key saved in the server environment variables.`,
      { status: 401, code: 'ai_auth_failed', detail },
    );
  }

  if (status === 403) {
    // A valid key is still refused when the provider project has no free tier
    // or billing enabled. Say that, instead of blaming the key.
    if (/free tier|billing|paid tier|project-unavailable|quota project/i.test(`${detail} ${snippet}`)) {
      const verifyMatch = `${detail}`.match(/https:\/\/aistudio\.google\.com\/verify[^\s"'<>]*/i);
      const verifyLink = verifyMatch ? verifyMatch[0].replace(/[.,)]+$/, '') : '';
      return new AiError(
        verifyLink
          ? `${label} needs this Google Cloud project verified before it will serve the free tier. This is free and needs no billing: open ${verifyLink} and scan the QR code with an Android phone or an iPhone (iOS 16.4+), then retry.`
          : `${label} refused this request because the Google Cloud project that owns the key cannot use the free tier. The key and network are fine — the project is the problem. The owner can open Administration → Check free-tier eligibility to see Google\'s exact reason and the free remedy.`,
        { status: 402, code: 'ai_billing_required', detail },
      );
    }
    return new AiError(
      `The ${label} key is valid but this request is not permitted. Check the key's API restrictions and that the Generative Language API is enabled.`,
      { status: 403, code: 'ai_auth_failed', detail },
    );
  }

  if (status === 429) {
    return new AiError(
      `${label} is rate limiting this key or the quota is exhausted. Wait a moment and retry.`,
      { status: 429, code: 'ai_rate_limited', retryable: true, detail },
    );
  }

  if (status === 404) {
    return new AiError(
      `The configured model was not found on ${label}. Choose a different model in Customize AI or GEMINI_MODEL.`,
      { status: 404, code: 'ai_model_not_found', detail },
    );
  }

  if (status === 400) {
    return new AiError(
      `${label} rejected the request format. ${detail || 'The prompt or an attachment may be too large or unsupported.'}`,
      { status: 400, code: 'ai_invalid_request', detail },
    );
  }

  if (status >= 500) {
    return new AiError(`${label} is temporarily busy or overloaded. Please retry in a moment.`, {
      status: 503,
      code: 'ai_provider_overloaded',
      retryable: true,
      detail,
    });
  }

  return new AiError(
    `${label} returned an error (${status}). ${detail || snippet || 'No further detail was provided.'}`,
    { status: 502, code: 'ai_provider_error', retryable, detail },
  );
}

/**
 * Google now issues two kinds of credential: classic `AIza…` API keys and newer
 * `AQ.` "auth keys". Classic keys authenticate with the `x-goog-api-key` header;
 * the newer auth keys are OAuth-style and are also accepted as a Bearer token.
 * Return both schemes so a credential-type mismatch can never be mistaken for an
 * invalid key or an ineligible project.
 */
export function geminiAuthHeaders(apiKey) {
  const key = String(apiKey || '');
  const apiKeyHeader = { 'x-goog-api-key': key };
  const bearerHeader = { Authorization: `Bearer ${key}` };
  // Live probing shows `x-goog-api-key` is the scheme Gemini accepts for BOTH
  // classic `AIza...` keys and newer `AQ.` auth keys (Bearer answers 401
  // "Expected OAuth 2 access token"). Always try the header first so a normal
  // message costs exactly one provider request; Bearer stays as a fallback for
  // a credential type that genuinely needs it.
  return [apiKeyHeader, bearerHeader];
}

/**
 * True when trying the other auth scheme could plausibly succeed. A project
 * free-tier/billing flag is not a credential problem, so it is never retried.
 */
function schemeMayDiffer(status, bodyText) {
  if (status === 401) return true;
  if (status !== 403) return false;
  const text = String(bodyText || '');
  if (/free tier|billing|paid tier|project-unavailable/i.test(text)) return false;
  return /unauthenticated|access_token_type|credential|api[_ ]?key/i.test(text);
}

/** POSTs to Gemini, falling back to the other auth scheme when the key type needs it. */
async function geminiPost(provider, url, payload, signal) {
  const variants = geminiAuthHeaders(provider.apiKey);
  let failure = null;

  for (let index = 0; index < variants.length; index += 1) {
    const response = await safeFetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...variants[index] },
      body: payload,
      signal,
    });
    if (response.ok) return response;

    const text = await response.text().catch(() => '');
    failure = { status: response.status, text };
    if (!schemeMayDiffer(response.status, text)) break;
  }

  throw providerFailure(failure.status, failure.text, provider.label);
}

/** Reads a text/event-stream response and yields each `data:` payload. */
async function* readSseData(response) {
  if (!response.body) throw new AiError('The AI provider returned an empty stream.', { code: 'ai_empty_response' });
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, newline).replace(/\r$/, '');
        buffer = buffer.slice(newline + 1);
        if (line.startsWith('data:')) {
          const payload = line.slice(5).trim();
          if (payload) yield payload;
        }
      }
    }
    const rest = buffer.trim();
    if (rest.startsWith('data:')) {
      const payload = rest.slice(5).trim();
      if (payload) yield payload;
    }
  } finally {
    reader.releaseLock?.();
  }
}

/** Wraps fetch so network faults become honest, retryable errors. */
async function safeFetch(url, init) {
  try {
    return await fetch(url, init);
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new AiError(
      'Could not reach the AI provider. The network connection from the server failed — please retry.',
      { status: 502, code: 'ai_network', retryable: true, detail: error?.message || '' },
    );
  }
}

/**
 * Builds Gemini `parts` for one message. Text files are inlined as text;
 * images and PDFs are sent as inline data so the model can actually see them.
 */
function geminiParts(message) {
  const parts = [];
  const textFileNotes = [];

  for (const file of message.attachments || []) {
    if (file.inlineBase64 && file.inlineMimeType) {
      parts.push({ inline_data: { mime_type: file.inlineMimeType, data: file.inlineBase64 } });
    } else if (typeof file.text === 'string' && file.text.trim()) {
      textFileNotes.push(`--- Attached file: ${file.name} ---\n${file.text.slice(0, 20000)}`);
    }
  }

  const body = [message.content, ...textFileNotes].filter(Boolean).join('\n\n');
  if (body.trim()) parts.unshift({ text: body });
  if (parts.length === 0) parts.push({ text: '(empty message)' });
  return parts;
}

function openAiContent(message) {
  const files = message.attachments || [];
  const images = files.filter((f) => f.inlineBase64 && /^image\//.test(f.inlineMimeType || ''));
  const texts = files
    .filter((f) => typeof f.text === 'string' && f.text.trim())
    .map((f) => `--- Attached file: ${f.name} ---\n${f.text.slice(0, 20000)}`);

  if (images.length === 0) {
    return [message.content, ...texts].filter(Boolean).join('\n\n');
  }

  return [
    { type: 'text', text: [message.content, ...texts].filter(Boolean).join('\n\n') },
    ...images.map((f) => ({
      type: 'image_url',
      image_url: { url: `data:${f.inlineMimeType};base64,${f.inlineBase64}` },
    })),
  ];
}

async function streamOpenAiCompatible({ provider, systemPrompt, messages, signal, onDelta }) {
  const headers = {
    'Content-Type': 'application/json',
  };
  // A key-free endpoint (for example Pollinations) must not receive a bearer token.
  if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`;
  if (provider.id === 'openrouter') {
    headers['HTTP-Referer'] = 'https://abumusa.ai';
    headers['X-Title'] = 'Abumusa AI';
  }

  const response = await safeFetch(`${provider.baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: provider.model,
      messages: [
        { role: 'system', content: systemPrompt },
        ...messages.map((m) => ({ role: m.role, content: openAiContent(m) })),
      ],
      stream: true,
      temperature: 0.6,
      max_tokens: 4096,
    }),
    signal,
  });

  if (!response.ok) {
    throw providerFailure(response.status, await response.text().catch(() => ''), provider.label);
  }

  let produced = 0;
  for await (const payload of readSseData(response)) {
    if (payload === '[DONE]') return { produced };
    let parsed;
    try {
      parsed = JSON.parse(payload);
    } catch {
      continue;
    }
    if (parsed?.error) {
      throw new AiError(`${provider.label} reported: ${parsed.error.message || 'unknown error'}`, {
        code: 'ai_provider_error',
        detail: parsed.error.message,
      });
    }
    const text = parsed?.choices?.[0]?.delta?.content;
    if (typeof text === 'string' && text.length > 0) {
      produced += text.length;
      onDelta(text);
    }
  }
  return { produced };
}

/**
 * Model names tried in order when the configured Gemini model is unavailable.
 * Google retires older models for new API accounts, so this tracks the rolling
 * aliases plus recent numbered models.
 */
export const GEMINI_MODEL_FALLBACKS = [
  'gemini-flash-latest',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-flash-lite-latest',
  'gemini-2.5-flash-lite',
];

const GEMINI_IMAGE_MODELS = ['gemini-2.5-flash-image', 'gemini-2.5-flash-image-preview'];

function isModelRetryable(error) {
  return Boolean(error) && (error.code === 'ai_model_not_found' || RETRYABLE_CODES.has(error.code));
}

async function streamGeminiModel({ provider, model, systemPrompt, contents, signal, onDelta, onUsage }) {
  const response = await geminiPost(
    provider,
    `${provider.baseUrl}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.65, maxOutputTokens: 4096 },
    }),
    signal,
  );

  let produced = 0;
  let blockedReason = '';
  let finishReason = '';

  for await (const payload of readSseData(response)) {
    let parsed;
    try {
      parsed = JSON.parse(payload);
    } catch {
      continue;
    }
    if (parsed?.error) {
      throw new AiError(`${provider.label} reported: ${parsed.error.message || 'unknown error'}`, {
        code: 'ai_provider_error',
        detail: parsed.error.message,
      });
    }
    if (parsed?.promptFeedback?.blockReason) blockedReason = parsed.promptFeedback.blockReason;
    if (parsed?.usageMetadata) onUsage?.(parsed.usageMetadata);

    const candidate = parsed?.candidates?.[0];
    if (candidate?.finishReason) finishReason = candidate.finishReason;

    for (const part of candidate?.content?.parts || []) {
      if (typeof part?.text === 'string' && part.text.length > 0) {
        produced += part.text.length;
        onDelta(part.text);
      }
    }
  }

  if (produced === 0) {
    if (blockedReason || finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT') {
      throw new AiError(
        'The provider declined this request under its safety policy. Try rephrasing, or ask about a specific part of the topic.',
        { status: 422, code: 'ai_blocked' },
      );
    }
    if (finishReason === 'RECITATION') {
      throw new AiError(
        'The answer was stopped because it would closely reproduce a source. Ask again in your own words.',
        { status: 422, code: 'ai_recitation' },
      );
    }
    if (finishReason === 'MAX_TOKENS') {
      throw new AiError(
        'The answer hit the model output limit before producing text. Ask for a shorter answer or continue in parts.',
        { status: 422, code: 'ai_invalid_request' },
      );
    }
    throw new AiError('The model returned an empty answer. Please retry.', {
      code: 'ai_empty_response',
      retryable: true,
    });
  }

  return { produced, finishReason };
}

async function streamGemini({ provider, systemPrompt, messages, signal, onDelta, onUsage, model }) {
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: geminiParts(message),
    }));

  const preferred = model || provider.model;
  const models = [preferred, ...GEMINI_MODEL_FALLBACKS.filter((name) => name !== preferred)];
  let lastError = null;
  let capacityError = null;

  for (const candidateModel of models) {
    let streamed = 0;
    try {
      const result = await streamGeminiModel({
        provider,
        model: candidateModel,
        systemPrompt,
        contents,
        signal,
        onUsage,
        onDelta: (text) => {
          streamed += text.length;
          onDelta(text);
        },
      });
      return { ...result, model: candidateModel };
    } catch (error) {
      lastError = error;
      if (error?.code === 'ai_provider_overloaded' && !capacityError) capacityError = error;
      // Never retry after text reached the user, or they would see it twice.
      if (streamed > 0 || !isModelRetryable(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }

  throw (
    capacityError ??
    lastError ?? new AiError('No Gemini model was available for this request.', { code: 'ai_model_not_found' })
  );
}

/**
 * Runs one streaming completion. A server-side deadline guarantees the request
 * cannot hang forever, and client aborts (Stop button) propagate immediately.
 */
export async function streamChat({ systemPrompt, messages, signal, onDelta, onUsage, model }) {
  const provider = getActiveProvider();
  if (!provider) {
    throw new AiError('No AI provider is configured on the server.', {
      status: 503,
      code: 'ai_not_configured',
    });
  }

  const timeoutController = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    timeoutController.abort();
  }, config.ai.timeoutMs);

  const signals = [timeoutController.signal];
  if (signal) signals.push(signal);
  const combined = AbortSignal.any(signals);

  try {
    if (provider.api === 'gemini') {
      return await streamGemini({ provider, systemPrompt, messages, signal: combined, onDelta, onUsage, model });
    }
    const result = await streamOpenAiCompatible({
      provider,
      systemPrompt,
      messages,
      signal: combined,
      onDelta,
    });
    return { ...result, model: provider.model };
  } catch (error) {
    if (timedOut) {
      throw new AiError(
        `The AI provider did not answer within ${Math.round(config.ai.timeoutMs / 1000)} seconds. Please retry.`,
        { status: 504, code: 'ai_timeout', retryable: true },
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Image generation through Gemini's image-capable models. Returns raw base64 so
 * the route can persist it and hand back a real file URL.
 */
export async function generateImage({ prompt, signal }) {
  const provider = getActiveProvider();
  if (!provider) {
    throw new AiError('No AI provider is configured on the server.', {
      status: 503,
      code: 'ai_not_configured',
    });
  }
  if (provider.api !== 'gemini') {
    throw new AiError(
      'Image generation needs a Gemini provider. Configure GOOGLE_API_KEY to enable it.',
      { status: 501, code: 'ai_image_unsupported' },
    );
  }

  let lastError = null;
  for (const model of GEMINI_IMAGE_MODELS) {
    const response = await safeFetch(
      `${provider.baseUrl}/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': provider.apiKey },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig: { responseModalities: ['IMAGE'] },
        }),
        signal,
      },
    );

    if (!response.ok) {
      const body = await response.text().catch(() => '');
      lastError = providerFailure(response.status, body, provider.label);
      if (lastError.code === 'ai_model_not_found') continue;
      throw lastError;
    }

    const data = await response.json().catch(() => null);
    for (const part of data?.candidates?.[0]?.content?.parts || []) {
      const inline = part?.inlineData || part?.inline_data;
      if (inline?.data) {
        return { base64: inline.data, mimeType: inline.mimeType || inline.mime_type || 'image/png', model };
      }
    }
    lastError = new AiError(
      'The image model returned no image. It may have refused the prompt — try rephrasing the description.',
      { status: 422, code: 'ai_image_empty' },
    );
  }

  throw (
    lastError ??
    new AiError('Image generation is not available for this provider account.', {
      status: 501,
      code: 'ai_image_unsupported',
    })
  );
}

export function getAiStatus() {
  const provider = getActiveProvider();
  const selection = getActiveProviderId();
  if (!provider) {
    return {
      configured: false,
      provider: null,
      providerId: null,
      selection,
      model: null,
      requiredKey: config.ai.requiredKeyHint,
      imageGeneration: false,
      hint: 'Add a free provider key such as GROQ_API_KEY or OPENROUTER_API_KEY (or GEMINI_API_KEY) in Settings → Environment variables, then restart the app.',
    };
  }
  return {
    configured: true,
    provider: provider.label,
    providerId: provider.id,
    selection,
    model: provider.model,
    imageGeneration: provider.api === 'gemini',
    models: provider.api === 'gemini' ? [provider.model, ...GEMINI_MODEL_FALLBACKS] : [provider.model],
    hint: null,
  };
}

/** Normalises provider usage metadata into one shape for the usage log. */
export function normalizeUsage(usage, model) {
  if (!usage) return null;
  return {
    model,
    promptTokens: usage.promptTokenCount ?? usage.prompt_tokens ?? 0,
    outputTokens: usage.candidatesTokenCount ?? usage.completion_tokens ?? 0,
    totalTokens: usage.totalTokenCount ?? usage.total_tokens ?? 0,
  };
}
