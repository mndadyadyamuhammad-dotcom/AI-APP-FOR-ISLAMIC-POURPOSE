import { Router } from 'express';
import { z } from 'zod';
import { parseBody } from '../lib/http.js';
import { store } from '../store/index.js';
import { requireAuth } from '../middleware/auth.js';
import { changePassword, deleteAccount } from '../services/accounts.js';
import { clearSessionCookie } from '../auth/session.js';

const router = Router();

router.use(requireAuth);

const profileSchema = z.object({
  name: z.string().trim().max(80, 'Names are limited to 80 characters.').optional(),
  language: z.enum(['auto', 'en', 'ha', 'ar', 'fr', 'sw', 'ur', 'id', 'tr']).optional(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
});

router.patch('/', async (req, res) => {
  const patch = parseBody(profileSchema, req.body);
  const user = await store.updateProfile(req.user.id, patch);
  res.json({ user });
});

router.post('/password', async (req, res) => {
  const { currentPassword, newPassword } = parseBody(
    z.object({
      currentPassword: z.string().min(1, 'Enter your current password.').max(200),
      newPassword: z
        .string()
        .min(8, 'The new password must be at least 8 characters long.')
        .max(200, 'The new password is too long.'),
    }),
    req.body,
  );
  await changePassword({ user: req.user, currentPassword, newPassword });
  res.json({ ok: true, message: 'Your password has been updated.' });
});

router.delete('/conversations', async (req, res) => {
  const conversations = await store.listConversations(req.user.id);
  for (const conversation of conversations) {
    await store.deleteConversation(req.user.id, conversation.id);
  }
  res.json({ ok: true, deleted: conversations.length });
});

router.delete('/', async (req, res) => {
  const { password } = parseBody(
    z.object({ password: z.string().min(1, 'Enter your password to delete your account.').max(200) }),
    req.body,
  );
  await deleteAccount({ user: req.user, password });
  clearSessionCookie(res);
  res.json({ ok: true });
});

export default router;
