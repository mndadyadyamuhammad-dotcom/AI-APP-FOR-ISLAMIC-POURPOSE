import { Router } from 'express';
import fs from 'node:fs/promises';
import { z } from 'zod';
import { HttpError, parseBody } from '../lib/http.js';
import { store } from '../store/index.js';
import { requireAuth } from '../middleware/auth.js';
import { AiError, streamChat, getAiStatus, normalizeUsage } from '../ai/providers.js';
import { buildSystemPrompt, buildIslamicAddendum, isIslamicTopic } from '../ai/prompts.js';

const router = Router();

router.use(requireAuth);

const attachmentSchema = z.object({
  uploadId: z.string().min(1).max(80),
  name: z.string().max(200).optional(),
});

const chatSchema = z.object({
  message: z.string().max(8000, 'Messages are limited to 8000 characters.').optional(),
  conversationId: z.string().max(80).optional().nullable(),
  language: z.string().max(12).optional(),
  model: z.string().max(80).optional(),
  attachments: z.array(attachmentSchema).max(6).optional(),
  regenerate: z.boolean().optional(),
  editMessageId: z.string().max(80).optional(),
});

function sseSend(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function deriveTitle(text) {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'New conversation';
  const words = clean.split(' ').slice(0, 8).join(' ');
  return (words.length > 70 ? `${words.slice(0, 67)}…` : words).replace(/[.,;:!?]+$/, '');
}

const INLINE_MIME = /^(image\/(png|jpe?g|webp|gif|heic|heif)|application\/pdf)$/i;

/** Turns stored upload records into provider-ready attachment descriptors. */
async function resolveAttachments(userId, refs = []) {
  const resolved = [];
  for (const ref of refs) {
    const upload = await store.getUpload(userId, ref.uploadId);
    if (!upload) continue;
    const attachment = { name: upload.name, mime: upload.mime, kind: upload.kind };
    if (INLINE_MIME.test(upload.mime || '')) {
      try {
        const buffer = await fs.readFile(upload.path);
        attachment.inlineBase64 = buffer.toString('base64');
        attachment.inlineMimeType = upload.mime;
      } catch {
        attachment.text = `(Attached file "${upload.name}" could not be read on the server.)`;
      }
    } else if (upload.text) {
      attachment.text = upload.text;
    }
    if (!attachment.inlineBase64 && !attachment.text) {
      attachment.text = `(Attached file "${upload.name}" has no extractable text.)`;
    }
    resolved.push(attachment);
  }
  return resolved;
}

/** Public shape of an attachment for the client (never includes base64). */
function publicAttachments(attachments = []) {
  return attachments.map((a) => ({ name: a.name, mime: a.mime, kind: a.kind }));
}

function buildProviderMessages(messages) {
  return messages
    .filter((m) => m.role === 'user' || m.role === 'assistant')
    .filter((m) => String(m.content || '').trim() !== '' || (m.attachments || []).length > 0)
    .map((m) => ({
      role: m.role,
      content: String(m.content || ''),
      attachments: Array.isArray(m.attachments) ? m.attachments : [],
    }));
}

router.get('/status', async (req, res) => {
  const prefs = await store.getPrefs(req.user.id);
  res.json({ ai: getAiStatus(), prefs });
});

router.post('/', async (req, res) => {
  const body = parseBody(chatSchema, req.body);
  const prefs = await store.getPrefs(req.user.id);

  if (!body.message?.trim() && !body.regenerate && !body.editMessageId) {
    throw new HttpError(400, 'Please type a message before sending.', 'empty_message');
  }

  /* ------------------------- conversation resolution ------------------------ */

  let conversation = null;
  if (body.conversationId) {
    conversation = await store.getConversation(req.user.id, body.conversationId);
    if (!conversation) throw new HttpError(404, 'Conversation not found.', 'not_found');
  }

  const isNewConversation = !conversation;
  if (!conversation) {
    conversation = await store.createConversation({
      userId: req.user.id,
      title: deriveTitle(body.message),
    });
  }

  const meta = await store.getMeta(req.user.id, conversation.id);
  const project = meta?.projectId ? await store.getProject(req.user.id, meta.projectId) : null;

  /* ------------------------- history manipulation -------------------------- */

  if (body.editMessageId) {
    await store.deleteMessagesFrom(req.user.id, conversation.id, body.editMessageId);
  } else if (body.regenerate) {
    const existing = await store.listMessages(req.user.id, conversation.id);
    const lastUserIndex = [...existing].map((m) => m.role).lastIndexOf('user');
    const tail = lastUserIndex === -1 ? existing : existing.slice(lastUserIndex + 1);
    for (const message of tail) {
      if (message.role === 'assistant') await store.deleteMessage(req.user.id, message.id);
    }
  }

  const attachments = await resolveAttachments(req.user.id, body.attachments || []);

  let userMessage = null;
  if (body.message?.trim() || attachments.length > 0) {
    userMessage = await store.addMessage({
      userId: req.user.id,
      conversationId: conversation.id,
      role: 'user',
      content: String(body.message || '').trim(),
      attachments: attachments.length > 0 ? publicAttachments(attachments) : null,
    });
  }

  const history = await store.listMessages(req.user.id, conversation.id);

  // Only the most recent turns are sent to the provider; older turns keep the
  // conversation readable without paying for the whole transcript every time.
  const recent = history.slice(-24);
  // Attachments are inlined for the newest user turn only, to bound payload size.
  const lastUserId = [...recent].reverse().find((m) => m.role === 'user')?.id;
  const providerMessages = buildProviderMessages(recent).map((message, index) => {
    const original = recent.filter((m) => m.role === 'user' || m.role === 'assistant')[index];
    if (original?.id === lastUserId && attachments.length > 0) {
      return { ...message, attachments };
    }
    return message;
  });

  const language = body.language || prefs.language || 'auto';
  const memory = prefs.memoryEnabled ? await store.listMemories(req.user.id, { projectId: meta?.projectId || null }) : [];

  let systemPrompt = buildSystemPrompt({
    language,
    userName: req.user.name || '',
    prefs: { ...prefs, language },
    memory,
    project,
    hasAttachments: providerMessages.some((m) => (m.attachments || []).length > 0),
  });

  if (isIslamicTopic(`${body.message || ''} ${recent.slice(-2).map((m) => m.content).join(' ')}`)) {
    systemPrompt += `\n\n${buildIslamicAddendum()}`;
  }

  /* ------------------------------ streaming ------------------------------- */

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  const controller = new AbortController();
  let clientGone = false;
  req.on('close', () => {
    clientGone = true;
    controller.abort();
  });

  const status = getAiStatus();
  sseSend(res, 'meta', {
    conversationId: conversation.id,
    title: conversation.title,
    userMessageId: userMessage?.id || null,
    provider: status.provider,
    model: body.model || status.model,
    isNewConversation,
    attachments: publicAttachments(attachments),
  });

  let answer = '';
  let usage = null;
  let failure = null;

  try {
    const result = await streamChat({
      systemPrompt,
      messages: providerMessages,
      signal: controller.signal,
      model: body.model || prefs.defaultModel || undefined,
      onDelta: (text) => {
        answer += text;
        if (!clientGone) sseSend(res, 'delta', { text });
      },
      onUsage: (value) => {
        usage = normalizeUsage(value, status.model);
      },
    });
    if (result?.model) status.model = result.model;
  } catch (error) {
    failure =
      error instanceof AiError
        ? error
        : new AiError('The AI request failed unexpectedly. Please retry.', {
            status: 502,
            code: 'ai_error',
            retryable: true,
            detail: error?.message || '',
          });
  }

  /* ------------------------- persistence + closing ------------------------ */

  const finishedAt = new Date().toISOString();

  if (answer.trim()) {
    await store.addMessage({
      userId: req.user.id,
      conversationId: conversation.id,
      role: 'assistant',
      content: answer,
      model: status.model,
      provider: status.provider,
      tokens: usage,
      error: failure && !clientGone ? failure.code : null,
    });
    await store.updateConversation(req.user.id, conversation.id, { updatedAt: finishedAt });
  } else if (failure && !clientGone) {
    // Keep the failure visible after a refresh so the retry button survives.
    await store.addMessage({
      userId: req.user.id,
      conversationId: conversation.id,
      role: 'assistant',
      content: '',
      model: status.model,
      provider: status.provider,
      error: failure.code,
    });
    await store.updateConversation(req.user.id, conversation.id, { updatedAt: finishedAt });
    await store
      .logEvent({
        level: 'error',
        code: failure.code,
        message: failure.message,
        userId: req.user.id,
        meta: { conversationId: conversation.id, provider: status.provider, model: status.model, detail: failure.detail },
      })
      .catch(() => undefined);
  }

  if (clientGone) {
    res.end();
    return;
  }

  if (failure) {
    sseSend(res, 'error', {
      code: failure.code,
      message: failure.message,
      retryable: Boolean(failure.retryable),
      partial: answer.trim() ? answer : null,
    });
  } else {
    sseSend(res, 'done', {
      conversationId: conversation.id,
      model: status.model,
      provider: status.provider,
      usage,
      chars: answer.length,
    });
  }
  res.end();
});

export default router;
