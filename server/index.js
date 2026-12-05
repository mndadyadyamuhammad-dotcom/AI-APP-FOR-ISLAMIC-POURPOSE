import express from 'express';
import cookieParser from 'cookie-parser';
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { storeMode, storeWarning } from './store/index.js';
import { attachUser } from './middleware/auth.js';
import { getAiStatus } from './ai/providers.js';
import { HttpError } from './lib/http.js';
import authRoutes from './routes/auth.js';
import conversationRoutes from './routes/conversations.js';
import chatRoutes from './routes/chat.js';
import accountRoutes from './routes/account.js';
import workspaceRoutes from './routes/workspace.js';
import uploadRoutes from './routes/uploads.js';
import adminRoutes from './routes/admin.js';

const app = express();

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(express.json({ limit: '12mb' }));
app.use(cookieParser());

// Conservative security headers. The client loads no third-party resources, so
// a strict policy is safe and protects user conversations from script injection.
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "form-action 'self'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      'object-src \'none\'',
    ].join('; '),
  );
  next();
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', storage: storeMode, ai: getAiStatus().configured });
});

app.get('/api/config', (req, res) => {
  res.json({
    app: {
      name: 'Abumusa AI',
      tagline: 'Knowledge, Intelligence and Beneficial Innovation',
    },
    ai: getAiStatus(),
    storage: {
      mode: storeMode,
      warning: storeWarning,
      supabaseMissing: config.supabase.missing,
    },
  });
});

app.use(attachUser);

app.use('/api/auth', authRoutes);
app.use('/api/conversations', conversationRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/account', accountRoutes);
app.use('/api/workspace', workspaceRoutes);
app.use('/api', uploadRoutes);
app.use('/api/admin', adminRoutes);

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'not_found', message: 'Unknown API endpoint.' });
});

const indexHtml = path.join(config.clientDist, 'index.html');
const hasClientBuild = fs.existsSync(indexHtml);

if (hasClientBuild) {
  app.use(
    express.static(config.clientDist, {
      index: false,
      maxAge: config.isProduction ? '1h' : 0,
      setHeaders(res, filePath) {
        if (filePath.endsWith('sw.js') || filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache');
        }
      },
    }),
  );

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/')) return next();
    return res.sendFile(indexHtml);
  });
} else {
  app.get('/', (req, res) => {
    res
      .type('text/plain')
      .send(
        'Abumusa AI API is running. Build the client first with "npm run build", then reload this page.',
      );
  });
}

app.use((err, req, res, next) => {
  const status = err instanceof HttpError ? err.status : Number(err?.status) || 500;
  if (status >= 500) console.error('[abumusa] request failed:', err);
  if (res.headersSent) {
    try {
      res.end();
    } catch {
      /* connection already closed */
    }
    return;
  }
  const safeMessage =
    status >= 500 && !(err instanceof HttpError)
      ? 'Something went wrong on the server. Please try again.'
      : err?.message || 'Request failed.';
  res.status(status).json({ error: err?.code || 'server_error', message: safeMessage });
});

app.listen(config.port, '0.0.0.0', () => {
  console.log(`[abumusa] listening on http://0.0.0.0:${config.port}`);
  console.log(`[abumusa] storage mode: ${storeMode}`);
  if (storeWarning) console.warn(`[abumusa] ${storeWarning}`);
  if (config.sessionSecretGenerated) {
    console.warn('[abumusa] SESSION_SECRET is not set; using a temporary secret. Sessions will be invalidated on restart.');
  }
  const ai = getAiStatus();
  if (ai.configured) {
    console.log(`[abumusa] AI provider: ${ai.provider} (${ai.model})`);
  } else {
    console.warn(`[abumusa] No AI provider configured. Set ${ai.requiredKey} to enable chat.`);
  }
});

export default app;
