import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { parseBody } from '../lib/http.js';
import { store } from '../store/index.js';
import { requireAuth } from '../middleware/auth.js';
import { getAiStatus, streamChat } from '../ai/providers.js';
import { buildIslamicAddendum, buildSystemPrompt, isIslamicTopic } from '../ai/prompts.js';

const router = Router();

const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 20,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'rate_limited',
    message: 'You are sending messages quickly. Please wait a moment and try again.',
  },
});

const chatSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, 'Write a message first.')
    .max(8000, 'Messages are limited to 8000 characters.'),
  conversationId: z.string().uuid('Unknown conversation.').optional().nullable(),
  language: z.enum(['auto', 'en', 'ha', 'ar', 'fr', 'sw', 'ur', 'id', 'tr']).optional().default('auto'),
});

const MAX_CONTEXT_MESSAGES = 24;

function deriveTitle(message) {
  const firstLine = message.replace(/\s+/g, ' ').trim();
  if (firstLine.length <= 60) return firstLine || 'New conversation';
  return `${firstLine.slice(0, 57).trimEnd()}…`;
}

function sseSend(res, event, data) {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

router.post('/', chatLimiter, requireAuth, async (req, res) => {
  const { message, conversationId, language } = parseBody(chatSchema, req.body);

  const status = getAiStatus();
  if (!status.configured) {
    return res.status(503).json({
      error: 'ai_not_configured',
      message:
        'Abumusa AI is not connected to an AI provider yet. Add an AI provider API key in the server environment variables, then restart the app. No simulated answers are shown.',
      requiredKey: status.requiredKey,
    });
  }

  let conversation = null;
  if (conversationId) {
    conversation = await store.getConversation(req.user.id, conversationId);
    if (!conversation) {
      return res.status(404).json({ error: 'not_found', message: 'Conversation not found.' });
    }
  }
  if (!conversation) {
    conversation = await store.createConversation({
      userId: req.user.id,
      title: deriveTitle(message),
    });
  }

  const userMessage = await store.addMessage({
    userId: req.user.id,
    conversationId: conversation.id,
    role: 'user',
    content: message,
  });

  const history = await store.listMessages(req.user.id, conversation.id);
  const contextMessages = history
    .slice(-MAX_CONTEXT_MESSAGES)
    .map((item) => ({ role: item.role, content: item.content }));

  const promptLanguage = language || req.user.language || 'auto';
  const systemPrompt = [
    buildSystemPrompt({ language: promptLanguage, userName: req.user.name }),
    isIslamicTopic(message) ? buildIslamicAddendum() : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });

  sseSend(res, 'meta', {
    conversationId: conversation.id,
    title: conversation.title,
    userMessageId: userMessage.id,
    provider: status.provider,
    model: status.model,
  });

  const abortController = new AbortController();
  let clientGone = false;
  req.on('close', () => {
    clientGone = true;
    abortController.abort();
  });

  let answer = '';
  try {
    await streamChat({
      systemPrompt,
      messages: contextMessages,
      signal: abortController.signal,
      onDelta: (text) => {
        answer += text;
        if (!clientGone) sseSend(res, 'delta', { text });
      },
    });
  } catch (error) {
    if (!clientGone && !answer) {
      sseSend(res, 'error', {
        message:
          error?.code === 'ai_not_configured'
            ? 'No AI provider is configured on the server.'
            : error?.message || 'The AI provider could not complete this request.',
        code: error?.code || 'ai_error',
      });
    } else if (!clientGone) {
      sseSend(res, 'error', {
        message: 'The response stopped early. The partial answer above was saved.',
        code: error?.code || 'ai_interrupted',
      });
    }
  }

  if (answer.trim().length > 0) {
    const assistantMessage = await store.addMessage({
      userId: req.user.id,
      conversationId: conversation.id,
      role: 'assistant',
      content: answer,
    });
    await store.updateConversation(req.user.id, conversation.id, {
      updatedAt: new Date().toISOString(),
    });
    if (!clientGone) sseSend(res, 'done', { messageId: assistantMessage.id, content: answer });
  }

  if (!clientGone) res.end();
});

export default router;
