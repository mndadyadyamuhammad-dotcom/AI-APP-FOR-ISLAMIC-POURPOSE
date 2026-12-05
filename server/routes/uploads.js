import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { config } from '../config.js';
import { HttpError, parseBody } from '../lib/http.js';
import { store } from '../store/index.js';
import { requireAuth } from '../middleware/auth.js';
import { AiError, generateImage, getAiStatus } from '../ai/providers.js';

const router = Router();

router.use(requireAuth);

const TEXT_MIME = /^(text\/|application\/(json|xml|x-yaml|javascript|typescript))/i;
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|js|jsx|ts|tsx|py|java|c|cpp|h|cs|go|rs|rb|php|html|css|scss|sql|yml|yaml|sh|env|log|ini|toml|xml)$/i;

function classify(name, mime) {
  if (/^image\//i.test(mime)) return 'image';
  if (/^application\/pdf$/i.test(mime)) return 'pdf';
  if (TEXT_MIME.test(mime) || TEXT_EXT.test(name)) return 'text';
  return 'other';
}

async function ensureDir(dir) {
  await fs.mkdir(dir, { recursive: true });
}

/* -------------------------------- uploads -------------------------------- */

router.post('/uploads', async (req, res) => {
  const body = parseBody(
    z.object({
      name: z.string().trim().min(1).max(200),
      mime: z.string().max(120).optional(),
      dataBase64: z.string().min(1),
    }),
    req.body,
  );

  const mime = body.mime || 'application/octet-stream';
  const buffer = Buffer.from(body.dataBase64, 'base64');
  if (buffer.length === 0) throw new HttpError(400, 'The file is empty.', 'upload_empty');
  if (buffer.length > config.uploads.maxBytes) {
    throw new HttpError(
      413,
      `That file is larger than the ${Math.round(config.uploads.maxBytes / (1024 * 1024))} MB limit.`,
      'upload_too_large',
    );
  }

  const kind = classify(body.name, mime);
  const id = crypto.randomUUID();
  const dir = path.join(config.uploads.dir, 'files');
  await ensureDir(dir);
  const filePath = path.join(dir, id);
  await fs.writeFile(filePath, buffer);

  let text = '';
  if (kind === 'text') {
    text = buffer.toString('utf8').slice(0, 200_000);
  }

  const upload = await store.addUpload({
    id,
    userId: req.user.id,
    name: body.name,
    mime,
    size: buffer.length,
    kind,
    path: filePath,
    text,
    createdAt: new Date().toISOString(),
  });

  res.status(201).json({
    upload: {
      id: upload.id,
      name: upload.name,
      mime: upload.mime,
      size: upload.size,
      kind: upload.kind,
      hasText: Boolean(upload.text),
      url: `/api/uploads/${upload.id}/file`,
      createdAt: upload.createdAt,
    },
  });
});

router.get('/uploads/:id/file', async (req, res) => {
  const upload = await store.getUpload(req.user.id, req.params.id);
  if (!upload) throw new HttpError(404, 'File not found.', 'not_found');
  const data = await fs.readFile(upload.path).catch(() => null);
  if (!data) throw new HttpError(404, 'File data is no longer available.', 'not_found');
  res.type(upload.mime || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(upload.name)}"`);
  res.send(data);
});

router.delete('/uploads/:id', async (req, res) => {
  const upload = await store.getUpload(req.user.id, req.params.id);
  if (!upload) throw new HttpError(404, 'File not found.', 'not_found');
  await fs.unlink(upload.path).catch(() => undefined);
  await store.deleteUpload(req.user.id, upload.id);
  res.json({ ok: true });
});

/* --------------------------------- images -------------------------------- */

router.post('/images', async (req, res) => {
  const { prompt } = parseBody(
    z.object({ prompt: z.string().trim().min(3, 'Describe the image you want.').max(1200) }),
    req.body,
  );

  const controller = new AbortController();
  req.on('close', () => controller.abort());

  try {
    const result = await generateImage({ prompt, signal: controller.signal });
    const dir = path.join(config.uploads.dir, 'images');
    await ensureDir(dir);
    const id = crypto.randomUUID();
    const filePath = path.join(dir, id);
    await fs.writeFile(filePath, Buffer.from(result.base64, 'base64'));

    const image = await store.addImage({
      id,
      userId: req.user.id,
      prompt,
      mime: result.mimeType,
      model: result.model,
      path: filePath,
      createdAt: new Date().toISOString(),
    });

    res.status(201).json({
      image: { id: image.id, prompt: image.prompt, model: image.model, url: `/api/images/${image.id}/file`, createdAt: image.createdAt },
    });
  } catch (error) {
    if (error instanceof AiError) {
      await store
        .logEvent({
          level: 'error',
          code: error.code,
          message: error.message,
          userId: req.user.id,
          meta: { route: 'images', detail: error.detail },
        })
        .catch(() => undefined);
      return res.status(error.status || 502).json({
        error: error.code,
        message: error.message,
        retryable: Boolean(error.retryable),
      });
    }
    throw error;
  }
});

router.get('/images', async (req, res) => {
  res.json({ images: await store.listImages(req.user.id), available: getAiStatus().imageGeneration });
});

router.get('/images/:id/file', async (req, res) => {
  const image = await store.listImages(req.user.id).then((all) => all.find((i) => i.id === req.params.id));
  if (!image) throw new HttpError(404, 'Image not found.', 'not_found');
  const data = await fs.readFile(image.path).catch(() => null);
  if (!data) throw new HttpError(404, 'Image data is no longer available.', 'not_found');
  res.type(image.mime || 'image/png');
  res.send(data);
});

router.delete('/images/:id', async (req, res) => {
  const image = await store.listImages(req.user.id).then((all) => all.find((i) => i.id === req.params.id));
  if (!image) throw new HttpError(404, 'Image not found.', 'not_found');
  await fs.unlink(image.path).catch(() => undefined);
  await store.deleteImage(req.user.id, image.id);
  res.json({ ok: true });
});

export default router;
