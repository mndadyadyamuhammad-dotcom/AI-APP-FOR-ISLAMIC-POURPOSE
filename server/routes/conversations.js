import { Router } from 'express';
import { z } from 'zod';
import { HttpError, parseBody } from '../lib/http.js';
import { store } from '../store/index.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const titleSchema = z.string().trim().min(1, 'A title is required.').max(120, 'Titles are limited to 120 characters.');

router.use(requireAuth);

router.get('/', async (req, res) => {
  const conversations = await store.listConversations(req.user.id);
  res.json({ conversations });
});

router.post('/', async (req, res) => {
  const { title } = parseBody(z.object({ title: titleSchema.optional() }), req.body);
  const conversation = await store.createConversation({
    userId: req.user.id,
    title: title || 'New conversation',
  });
  res.status(201).json({ conversation });
});

router.get('/:id/messages', async (req, res) => {
  const conversation = await store.getConversation(req.user.id, req.params.id);
  if (!conversation) throw new HttpError(404, 'Conversation not found.', 'not_found');
  const messages = await store.listMessages(req.user.id, conversation.id);
  res.json({ conversation, messages });
});

router.patch('/:id', async (req, res) => {
  const { title } = parseBody(z.object({ title: titleSchema }), req.body);
  const conversation = await store.updateConversation(req.user.id, req.params.id, {
    title,
    updatedAt: new Date().toISOString(),
  });
  if (!conversation) throw new HttpError(404, 'Conversation not found.', 'not_found');
  res.json({ conversation });
});

router.delete('/:id', async (req, res) => {
  const deleted = await store.deleteConversation(req.user.id, req.params.id);
  if (!deleted) throw new HttpError(404, 'Conversation not found.', 'not_found');
  res.json({ ok: true });
});

export default router;
