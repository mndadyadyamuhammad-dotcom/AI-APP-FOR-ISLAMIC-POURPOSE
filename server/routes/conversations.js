import { Router } from 'express';
import { z } from 'zod';
import { HttpError, parseBody } from '../lib/http.js';
import { store } from '../store/index.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

router.use(requireAuth);

const titleSchema = z.string().trim().min(1, 'A title is required.').max(120, 'Titles are limited to 120 characters.');

router.get('/', async (req, res) => {
  const conversations = await store.listConversations(req.user.id, {
    archived: req.query.archived === 'true',
    search: typeof req.query.q === 'string' ? req.query.q : '',
    projectId: typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : null,
    folderId: typeof req.query.folderId === 'string' && req.query.folderId ? req.query.folderId : null,
    pinnedOnly: req.query.pinned === 'true',
  });
  res.json({ conversations });
});

/** Message-body search for the sidebar search box. */
router.get('/search', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q : '';
  const results = await store.searchMessages(req.user.id, query);
  res.json({ results });
});

router.post('/', async (req, res) => {
  const body = parseBody(
    z.object({
      title: titleSchema.optional(),
      projectId: z.string().max(80).optional().nullable(),
      folderId: z.string().max(80).optional().nullable(),
    }),
    req.body,
  );
  const conversation = await store.createConversation({
    userId: req.user.id,
    title: body.title || 'New conversation',
  });
  if (body.projectId || body.folderId) {
    await store.setMeta(req.user.id, conversation.id, {
      projectId: body.projectId || null,
      folderId: body.folderId || null,
    });
  }
  res.status(201).json({ conversation });
});

router.get('/:id', async (req, res) => {
  const conversation = await store.getConversation(req.user.id, req.params.id);
  if (!conversation) throw new HttpError(404, 'Conversation not found.', 'not_found');
  const messages = await store.listMessages(req.user.id, conversation.id);
  res.json({ conversation, messages });
});

router.get('/:id/messages', async (req, res) => {
  const conversation = await store.getConversation(req.user.id, req.params.id);
  if (!conversation) throw new HttpError(404, 'Conversation not found.', 'not_found');
  const messages = await store.listMessages(req.user.id, conversation.id);
  res.json({ messages });
});

router.patch('/:id', async (req, res) => {
  const patch = parseBody(
    z.object({
      title: titleSchema.optional(),
      pinned: z.boolean().optional(),
      archived: z.boolean().optional(),
      folderId: z.string().max(80).nullable().optional(),
      projectId: z.string().max(80).nullable().optional(),
      model: z.string().max(80).nullable().optional(),
    }),
    req.body,
  );

  const conversation = await store.getConversation(req.user.id, req.params.id);
  if (!conversation) throw new HttpError(404, 'Conversation not found.', 'not_found');

  if (patch.title !== undefined) {
    await store.updateConversation(req.user.id, req.params.id, { title: patch.title });
  }

  const metaPatch = {};
  for (const key of ['pinned', 'archived', 'folderId', 'projectId', 'model']) {
    if (patch[key] !== undefined) metaPatch[key] = patch[key];
  }
  if (Object.keys(metaPatch).length > 0) {
    await store.setMeta(req.user.id, req.params.id, metaPatch);
  }

  const updated = await store.getConversation(req.user.id, req.params.id);
  res.json({ conversation: updated });
});

router.delete('/:id', async (req, res) => {
  const deleted = await store.deleteConversation(req.user.id, req.params.id);
  if (!deleted) throw new HttpError(404, 'Conversation not found.', 'not_found');
  res.json({ ok: true });
});

router.delete('/:id/messages/:messageId', async (req, res) => {
  const conversation = await store.getConversation(req.user.id, req.params.id);
  if (!conversation) throw new HttpError(404, 'Conversation not found.', 'not_found');
  const deleted = await store.deleteMessage(req.user.id, req.params.messageId);
  if (!deleted) throw new HttpError(404, 'Message not found.', 'not_found');
  res.json({ ok: true });
});

/** Export a conversation as Markdown or JSON so work is never trapped. */
router.get('/:id/export', async (req, res) => {
  const conversation = await store.getConversation(req.user.id, req.params.id);
  if (!conversation) throw new HttpError(404, 'Conversation not found.', 'not_found');
  const messages = await store.listMessages(req.user.id, conversation.id);
  const format = req.query.format === 'json' ? 'json' : 'md';
  const safeName = String(conversation.title || 'conversation')
    .replace(/[^\w\- ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60) || 'conversation';

  if (format === 'json') {
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}.json"`);
    res.type('application/json').send(
      JSON.stringify(
        {
          title: conversation.title,
          createdAt: conversation.createdAt,
          updatedAt: conversation.updatedAt,
          messages: messages.map((m) => ({ role: m.role, content: m.content, createdAt: m.createdAt })),
        },
        null,
        2,
      ),
    );
    return;
  }

  const body = messages
    .map((m) => {
      const who = m.role === 'user' ? 'You' : 'Abumusa AI';
      return `### ${who} · ${new Date(m.createdAt).toLocaleString()}\n\n${m.content || '_(no content)_'}\n`;
    })
    .join('\n');

  res.setHeader('Content-Disposition', `attachment; filename="${safeName}.md"`);
  res.type('text/markdown').send(`# ${conversation.title}\n\n${body}`);
});

export default router;
