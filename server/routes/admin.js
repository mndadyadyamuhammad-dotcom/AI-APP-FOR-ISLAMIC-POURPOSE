import { Router } from 'express';
import { config, getActiveProviderId, providerCatalog, setActiveProviderId } from '../config.js';
import { store, storeMode, storeWarning } from '../store/index.js';
import { getAiStatus, streamChat, AiError } from '../ai/providers.js';
import { probeGeminiFreeTier } from '../ai/diagnostics.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../lib/http.js';

const router = Router();

router.use(requireAuth);

/**
 * Administrator access. The owner is either an address listed in OWNER_EMAILS
 * or, when that list is empty, the first account created on this installation.
 * API keys are never returned by any admin endpoint.
 */
async function isOwner(user) {
  const owners = (config.ownerEmails || []).map((email) => String(email).toLowerCase());
  if (owners.length > 0) return owners.includes(String(user.email || '').toLowerCase());
  const profiles = await store.listProfiles();
  if (!profiles.length) return false;
  const first = [...profiles].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))[0];
  return first.id === user.id;
}

router.use(async (req, res, next) => {
  if (!(await isOwner(req.user))) {
    throw new HttpError(403, 'Administrator access is required for this page.', 'forbidden');
  }
  next();
});

router.get('/overview', async (req, res) => {
  const profiles = await store.listProfiles();
  const counts = { users: profiles.length, conversations: 0, messages: 0 };
  const users = [];

  for (const profile of profiles) {
    const conversations = await store.listConversations(profile.id, { archived: null });
    let messages = 0;
    for (const conversation of conversations) {
      messages += (await store.listMessages(profile.id, conversation.id)).length;
    }
    counts.conversations += conversations.length;
    counts.messages += messages;
    users.push({
      id: profile.id,
      email: profile.email,
      name: profile.name,
      createdAt: profile.createdAt,
      conversations: conversations.length,
      messages,
    });
  }

  const logs = await store.listLogs({ limit: 20 });
  const usage = { promptTokens: 0, outputTokens: 0, totalTokens: 0 };

  for (const profile of profiles) {
    const conversations = await store.listConversations(profile.id, { archived: null });
    for (const conversation of conversations) {
      const messages = await store.listMessages(profile.id, conversation.id);
      for (const message of messages) {
        if (message.tokens) {
          usage.promptTokens += message.tokens.promptTokens || 0;
          usage.outputTokens += message.tokens.outputTokens || 0;
          usage.totalTokens += message.tokens.totalTokens || 0;
        }
      }
    }
  }

  res.json({
    ai: getAiStatus(),
    storage: { mode: storeMode, warning: storeWarning },
    counts,
    usage,
    users,
    logs,
    limits: { maxUploadBytes: config.uploads.maxBytes, aiTimeoutMs: config.ai.timeoutMs },
  });
});

router.get('/logs', async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  res.json({ logs: await store.listLogs({ limit }) });
});

router.delete('/logs', async (req, res) => {
  await store.clearLogs();
  res.json({ ok: true });
});

/** Live provider check so the owner can see the real status, not a guess. */
router.get('/ai/diagnostics', async (req, res) => {
  // Real provider calls: the models list plus a tiny generateContent per candidate
  // model. This is the only reliable way to tell an ineligible project apart from
  // a bad key or a retired model. The API key is never included in the response.
  const report = await probeGeminiFreeTier();
  res.json(report);
});

/**
 * Key-free provider catalog plus the owner's saved choice. This lets the owner
 * switch between Gemini, Groq, OpenRouter and the other supported providers from
 * the interface, without editing environment variables or deleting a key.
 */
router.get('/ai/providers', async (req, res) => {
  res.json({ active: getActiveProviderId(), providers: providerCatalog() });
});

router.post('/ai/provider', async (req, res) => {
  const requested = typeof req.body?.providerId === 'string' ? req.body.providerId : '';
  try {
    const active = await setActiveProviderId(requested);
    await store
      .logEvent({
        level: 'info',
        code: 'ai_provider_selected',
        message: `Active AI provider set to ${active || 'automatic'}.`,
        userId: req.user.id,
        meta: { route: 'admin-provider' },
      })
      .catch(() => undefined);
    res.json({ ok: true, active, providers: providerCatalog() });
  } catch (selectionError) {
    throw new HttpError(
      400,
      selectionError instanceof Error ? selectionError.message : 'The provider could not be changed.',
      'ai_provider_invalid',
    );
  }
});

router.post('/test', async (req, res) => {
  const started = Date.now();
  try {
    let answer = '';
    const result = await streamChat({
      systemPrompt: 'You are a connectivity test. Reply with exactly: OK',
      messages: [{ role: 'user', content: 'Reply with exactly: OK' }],
      onDelta: (text) => {
        answer += text;
      },
    });
    res.json({
      ok: true,
      model: result?.model || getAiStatus().model,
      latencyMs: Date.now() - started,
      sample: answer.slice(0, 120),
    });
  } catch (error) {
    const failure =
      error instanceof AiError
        ? error
        : new AiError('The provider test failed.', { status: 502, code: 'ai_error', retryable: true });
    await store
      .logEvent({ level: 'error', code: failure.code, message: failure.message, userId: req.user.id, meta: { route: 'admin-test' } })
      .catch(() => undefined);
    res.status(failure.status || 502).json({
      ok: false,
      code: failure.code,
      message: failure.message,
      retryable: Boolean(failure.retryable),
      latencyMs: Date.now() - started,
    });
  }
});

export default router;
