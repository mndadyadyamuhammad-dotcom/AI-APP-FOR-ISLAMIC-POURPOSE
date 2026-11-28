import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { HttpError, parseBody } from '../lib/http.js';
import * as accounts from '../services/accounts.js';
import { clearSessionCookie, setSessionCookie } from '../auth/session.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'too_many_requests',
    message: 'Too many attempts. Please wait a few minutes and try again.',
  },
});

const emailSchema = z.preprocess(
  (value) => (typeof value === 'string' ? value.trim().toLowerCase() : value),
  z.email('Enter a valid email address.').max(254),
);

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(200, 'Password is too long.');

const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  name: z.string().trim().max(80).optional().default(''),
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(200),
});

router.post('/register', authLimiter, async (req, res) => {
  const { email, password, name } = parseBody(registerSchema, req.body);
  const user = await accounts.registerUser({ email, password, name });
  setSessionCookie(res, user);
  res.status(201).json({ user });
});

router.post('/login', authLimiter, async (req, res) => {
  const { email, password } = parseBody(loginSchema, req.body);
  const user = await accounts.loginUser({ email, password });
  setSessionCookie(res, user);
  res.json({ user });
});

router.post('/logout', (req, res) => {
  clearSessionCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

router.post('/forgot-password', authLimiter, async (req, res) => {
  const { email } = parseBody(z.object({ email: emailSchema }), req.body);
  const origin = `${req.protocol}://${req.get('host')}`;
  const result = await accounts.requestPasswordReset({ email, origin });
  res.json(result);
});

router.post('/reset-password', authLimiter, async (req, res) => {
  const { accessToken, password } = parseBody(
    z.object({
      accessToken: z.string().min(10, 'This reset link is incomplete. Request a new one.').max(4000),
      password: passwordSchema,
    }),
    req.body,
  );
  await accounts.completePasswordReset({ accessToken, password });
  res.json({ ok: true, message: 'Your password has been updated. You can sign in now.' });
});

router.use((err, req, res, next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.code || 'error', message: err.message });
  }
  next(err);
});

export default router;
