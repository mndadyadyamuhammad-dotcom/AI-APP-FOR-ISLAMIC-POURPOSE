import { config } from '../config.js';

export class AiError extends Error {
  constructor(message, { status = 502, code = 'ai_error' } = {}) {
    super(message);
    this.name = 'AiError';
    this.status = status;
    this.code = code;
  }
}

function providerFailure(status, bodyText, label) {
  const snippet = String(bodyText || '').replace(/\s+/g, ' ').slice(0, 240);
  if (status === 401 || status === 403) {
    return new AiError(
      `The ${label} API key was rejected. Check the key configured for this deployment.`,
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

async function streamGemini({ provider, systemPrompt, messages, signal, onDelta }) {
  const contents = messages
    .filter((message) => message.role !== 'system')
    .map((message) => ({
      role: message.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: message.content }],
    }));

  const url = `${provider.baseUrl}/models/${encodeURIComponent(provider.model)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(provider.apiKey)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents,
      generationConfig: { temperature: 0.6, maxOutputTokens: 2048 },
    }),
    signal,
  });

  if (!response.ok) {
    throw providerFailure(response.status, await response.text().catch(() => ''), provider.label);
  }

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
    const parts = parsed?.candidates?.[0]?.content?.parts;
    if (Array.isArray(parts)) {
      for (const part of parts) {
        if (typeof part?.text === 'string' && part.text.length > 0) onDelta(part.text);
      }
    }
  }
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
