import { config } from '../config.js';

export class AiError extends Error {
  constructor(message, { status = 502, code = 'ai_error' } = {}) {
    super(message);
    this.name = 'AiError';
    this.status = status;
    this.code = code;
  }
}

/** Pulls the provider's own human-readable message out of a JSON error body. */
function providerDetail(bodyText) {
  try {
    const parsed = JSON.parse(String(bodyText || ''));
    const message = parsed?.error?.message ?? parsed?.message;
    return typeof message === 'string' ? message.replace(/\s+/g, ' ').trim().slice(0, 300) : '';
  } catch {
    return '';
  }
}

function providerFailure(status, bodyText, label) {
  const snippet = String(bodyText || '').replace(/\s+/g, ' ').slice(0, 240);
  const detail = providerDetail(bodyText);

  if (status === 401) {
    return new AiError(
      `The ${label} API key was rejected. Check the key configured for this deployment.`,
      { code: 'ai_auth_failed' },
    );
  }

  if (status === 403) {
    // A valid key is still refused when the provider project has no free-tier
    // access or billing enabled. Report that accurately instead of blaming the key.
    if (/free tier|billing|paid tier|project-unavailable/i.test(`${detail} ${snippet}`)) {
      return new AiError(
        `${label} accepts this key, but the API project has no free-tier access. Enable billing for the project that owns the key, or use a key from a project that includes the free tier.${detail ? ` Provider message: ${detail}` : ''}`,
        { status: 402, code: 'ai_billing_required' },
      );
    }
    return new AiError(
      `The ${label} key is valid but this request is not permitted for it. Check the key's API restrictions.${detail ? ` Provider message: ${detail}` : ''}`,
      { code: 'ai_auth_failed' },
    );
  }
  if (status === 429) {
    return new AiError(
      `${label} is rate limiting this key or the free quota is exhausted. Please try again shortly.`,
      { status: 429, code: 'ai_rate_limited' },
    );
  }
  if (status === 404) {
    return new AiError(
      `The configured model was not found on ${label}. Check the model name in your environment settings.`,
      { code: 'ai_model_not_found' },
    );
  }
  if (status === 500 || status === 502 || status === 503 || status === 504) {
    // Capacity and gateway hiccups are temporary, so they get a plain-language
    // message and the caller may retry another model.
    return new AiError(
      `${label} is temporarily busy or overloaded. Please try again in a moment.`,
      { status: 503, code: 'ai_provider_overloaded' },
    );
  }
  return new AiError(
    `${label} returned an error (${status}). ${snippet || 'No further detail was provided.'}`,
    { code: 'ai_provider_error' },
  );
}

/** Reads a text/event-stream response and yields each `data:` payload. */
async function* readSseData(response) {
  if (!response.body) throw new AiError('The AI provider returned an empty stream.');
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

async function streamOpenAiCompatible({ provider, messages, signal, onDelta }) {
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${provider.apiKey}`,
  };
  if (provider.id === 'openrouter') {
    headers['HTTP-Referer'] = 'https://abumusa.ai';
    headers['X-Title'] = 'Abumusa AI';
  }

  const response = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: provider.model,
      messages,
      stream: true,
      temperature: 0.6,
      max_tokens: 2048,
    }),
    signal,
  });

  if (!response.ok) {
    throw providerFailure(response.status, await response.text().catch(() => ''), provider.label);
  }

  for await (const payload of readSseData(response)) {
    if (payload === '[DONE]') return;
    let parsed;
    try {
      parsed = JSON.parse(payload);
    } catch {
      continue;
    }
    if (parsed?.error) {
      throw new AiError(`${provider.label} reported: ${parsed.error.message || 'unknown error'}`, {
        code: 'ai_provider_error',
      });
    }
    const text = parsed?.choices?.[0]?.delta?.content;
    if (typeof text === 'string' && text.length > 0) onDelta(text);
  }
}

/**
 * Model names tried in order when the configured Gemini model is unavailable.
 * Google retires older models for new API accounts ("no longer available to
 * new users"), so this tracks the rolling aliases plus recent numbered models.
 */
const GEMINI_MODEL_FALLBACKS = [
  'gemini-flash-latest',
  'gemini-3.8-flash',
  'gemini-3.5-flash',
  'gemini-flash-lite-latest',
  'gemini-2.5-flash-lite',
];

/**
 * A different model name is worth trying when the configured one is missing or
 * when the provider is momentarily overloaded on that model. Auth, billing and
 * safety failures are never retried.
 */
function isModelRetryable(error) {
  if (!error) return false;
  return (
    error.code === 'ai_model_not_found' ||
    error.code === 'ai_provider_overloaded' ||
    error.code === 'ai_rate_limited'
  );
}

/** One Gemini streaming attempt against a specific model name. */
async function streamGeminiModel({ provider, model, systemPrompt, contents, signal, onDelta }) {
  const response = await fetch(
    `${provider.baseUrl}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Header auth keeps the API key out of URLs, access logs and proxies.
        'x-goog-api-key': provider.apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents,
        generationConfig: { temperature: 0.6, maxOutputTokens: 3072 },
      }),
      signal,
    },
  );

  if (!response.ok) {
    throw providerFailure(response.status, await response.text().catch(() => ''), provider.label);
  }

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
      });
    }
    if (parsed?.promptFeedback?.blockReason) blockedReason = parsed.promptFeedback.blockReason;

    const candidate = parsed?.candidates?.[0];
    if (candidate?.finishReason) finishReason = candidate.finishReason;

    const parts = candidate?.content?.parts;
    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (typeof part?.text === 'string' && part.text.length > 0) {
          produced += part.text.length;
          onDelta(part.text);
        }
      }
    }
  }

  if (produced === 0) {
    if (blockedReason || finishReason === 'SAFETY' || finishReason === 'PROHIBITED_CONTENT') {
      throw new AiError(
        'Gemini declined this request under its safety policy. Try rephrasing the question, or ask about a specific part of the topic.',
        { status: 422, code: 'ai_blocked' },
      );
    }
    if (finishReason === 'RECITATION') {
      throw new AiError(
        'Gemini stopped the answer because it would closely reproduce a source. Please ask again in your own words.',
        { status: 422, code: 'ai_recitation' },
      );
    }
    throw new AiError('Gemini returned an empty answer. Please try again or rephrase your question.', {
      code: 'ai_empty_response',
    });
  }
}

async function streamGemini({ provider, systemPrompt, messages, signal, onDelta }) {
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));

  const models = [provider.model, ...GEMINI_MODEL_FALLBACKS.filter((name) => name !== provider.model)];
  let lastError = null;
  // A retired model name (404) says nothing about service health, so an
  // overload reported by another model is the more useful final error.
  let capacityError = null;

  for (const model of models) {
    let streamed = 0;
    try {
      return await streamGeminiModel({
        provider,
        model,
        systemPrompt,
        contents,
        signal,
        onDelta: (text) => {
          streamed += text.length;
          onDelta(text);
        },
      });
    } catch (error) {
      lastError = error;
      if (error?.code === 'ai_provider_overloaded' && !capacityError) capacityError = error;
      // Never retry after text reached the user, or they would see the answer
      // twice. Otherwise fall through to the next model name.
      if (streamed > 0 || !isModelRetryable(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }

  throw capacityError ?? lastError ?? new AiError('No Gemini model was available for this request.', {
    code: 'ai_model_not_found',
  });
}

/**
 * Streams a chat completion from the configured provider.
 * The provider layer is intentionally modular: add an entry in config.js and a
 * branch here to support another API shape.
 */
export async function streamChat({ systemPrompt, messages, signal, onDelta }) {
  const provider = config.ai.provider;
  if (!provider) {
    throw new AiError('No AI provider is configured on the server.', {
      status: 503,
      code: 'ai_not_configured',
    });
  }

  const timeoutSignal = AbortSignal.timeout(120_000);
  const combined = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

  if (provider.api === 'gemini') {
    return streamGemini({ provider, systemPrompt, messages, signal: combined, onDelta });
  }
  return streamOpenAiCompatible({
    provider,
    messages: [{ role: 'system', content: systemPrompt }, ...messages],
    signal: combined,
    onDelta,
  });
}

export function getAiStatus() {
  const provider = config.ai.provider;
  if (!provider) {
    return {
      configured: false,
      provider: null,
      providerId: null,
      model: null,
      requiredKey: config.ai.requiredKeyHint,
    };
  }
  return {
    configured: true,
    provider: provider.label,
    providerId: provider.id,
    model: provider.model,
  };
}
