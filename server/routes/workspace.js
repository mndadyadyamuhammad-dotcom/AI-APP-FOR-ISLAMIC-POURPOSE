import { Router } from 'express';
import { z } from 'zod';
import { HttpError, parseBody } from '../lib/http.js';
import { store } from '../store/index.js';
import { requireAuth } from '../middleware/auth.js';
import { STYLE_PRESETS, LENGTH_PRESETS, EXPLANATION_PRESETS, MODE_PRESETS } from '../ai/prompts.js';

const router = Router();

router.use(requireAuth);

const nameSchema = z.string().trim().min(1, 'A name is required.').max(80);

/* ------------------------------- preferences ------------------------------ */

const prefsSchema = z.object({
  assistantName: z.string().trim().max(40).optional(),
  language: z.enum(['auto', 'en', 'ha', 'ar', 'fr', 'sw', 'ur', 'id', 'tr']).optional(),
  style: z.enum(Object.keys(STYLE_PRESETS)).optional(),
  length: z.enum(Object.keys(LENGTH_PRESETS)).optional(),
  explanation: z.enum(Object.keys(EXPLANATION_PRESETS)).optional(),
  mode: z.enum(Object.keys(MODE_PRESETS)).optional(),
  customInstructions: z.string().max(4000).optional(),
  memoryEnabled: z.boolean().optional(),
  speakReplies: z.boolean().optional(),
  defaultModel: z.string().max(80).nullable().optional(),
});

router.get('/prefs', async (req, res) => {
  res.json({
    prefs: await store.getPrefs(req.user.id),
    options: {
      styles: Object.entries(STYLE_PRESETS).map(([id, v]) => ({ id, label: v.label, description: v.description })),
      lengths: Object.entries(LENGTH_PRESETS).map(([id, v]) => ({ id, label: v.label, description: v.description })),
      explanations: Object.entries(EXPLANATION_PRESETS).map(([id, v]) => ({ id, label: v.label, description: v.description })),
      modes: Object.entries(MODE_PRESETS).map(([id, v]) => ({ id, label: v.label, description: v.description })),
    },
  });
});

router.patch('/prefs', async (req, res) => {
  const patch = parseBody(prefsSchema, req.body);
  res.json({ prefs: await store.savePrefs(req.user.id, patch) });
});

/* --------------------------------- folders -------------------------------- */

router.get('/folders', async (req, res) => {
  res.json({ folders: await store.listFolders(req.user.id) });
});

router.post('/folders', async (req, res) => {
  const { name } = parseBody(z.object({ name: nameSchema }), req.body);
  res.status(201).json({ folder: await store.createFolder(req.user.id, name) });
});

router.patch('/folders/:id', async (req, res) => {
  const { name } = parseBody(z.object({ name: nameSchema }), req.body);
  const folder = await store.updateFolder(req.user.id, req.params.id, { name });
  if (!folder) throw new HttpError(404, 'Folder not found.', 'not_found');
  res.json({ folder });
});

router.delete('/folders/:id', async (req, res) => {
  const ok = await store.deleteFolder(req.user.id, req.params.id);
  if (!ok) throw new HttpError(404, 'Folder not found.', 'not_found');
  res.json({ ok: true });
});

/* -------------------------------- projects -------------------------------- */

const projectSchema = z.object({
  name: nameSchema,
  instructions: z.string().max(8000).optional(),
});

router.get('/projects', async (req, res) => {
  res.json({ projects: await store.listProjects(req.user.id) });
});

router.get('/projects/:id', async (req, res) => {
  const project = await store.getProject(req.user.id, req.params.id);
  if (!project) throw new HttpError(404, 'Project not found.', 'not_found');
  const conversations = await store.listConversations(req.user.id, { projectId: project.id });
  res.json({ project, conversations });
});

router.post('/projects', async (req, res) => {
  const body = parseBody(projectSchema, req.body);
  res.status(201).json({ project: await store.createProject(req.user.id, body) });
});

router.patch('/projects/:id', async (req, res) => {
  const body = parseBody(projectSchema.partial(), req.body);
  const project = await store.updateProject(req.user.id, req.params.id, body);
  if (!project) throw new HttpError(404, 'Project not found.', 'not_found');
  res.json({ project });
});

router.post('/projects/:id/files', async (req, res) => {
  const { uploadId } = parseBody(z.object({ uploadId: z.string().min(1).max(80) }), req.body);
  const upload = await store.getUpload(req.user.id, uploadId);
  if (!upload) throw new HttpError(404, 'File not found.', 'not_found');
  const project = await store.addProjectFile(req.user.id, req.params.id, {
    name: upload.name,
    mime: upload.mime,
    size: upload.size,
    text: (upload.text || '').slice(0, 20000),
  });
  if (!project) throw new HttpError(404, 'Project not found.', 'not_found');
  res.json({ project });
});

router.delete('/projects/:id', async (req, res) => {
  const ok = await store.deleteProject(req.user.id, req.params.id);
  if (!ok) throw new HttpError(404, 'Project not found.', 'not_found');
  res.json({ ok: true });
});

/* --------------------------------- memory --------------------------------- */

router.get('/memories', async (req, res) => {
  const projectId = typeof req.query.projectId === 'string' && req.query.projectId ? req.query.projectId : null;
  res.json({ memories: await store.listMemories(req.user.id, { projectId }) });
});

router.post('/memories', async (req, res) => {
  const body = parseBody(
    z.object({
      text: z.string().trim().min(1, 'Memory text is required.').max(500),
      projectId: z.string().max(80).nullable().optional(),
    }),
    req.body,
  );
  res.status(201).json({ memory: await store.createMemory(req.user.id, { ...body, source: 'manual' }) });
});

router.patch('/memories/:id', async (req, res) => {
  const { text } = parseBody(z.object({ text: z.string().trim().min(1).max(500) }), req.body);
  const memory = await store.updateMemory(req.user.id, req.params.id, { text });
  if (!memory) throw new HttpError(404, 'Memory not found.', 'not_found');
  res.json({ memory });
});

router.delete('/memories/:id', async (req, res) => {
  const ok = await store.deleteMemory(req.user.id, req.params.id);
  if (!ok) throw new HttpError(404, 'Memory not found.', 'not_found');
  res.json({ ok: true });
});

router.delete('/memories', async (req, res) => {
  await store.clearMemories(req.user.id);
  res.json({ ok: true });
});

/* --------------------------------- library -------------------------------- */

router.get('/library', async (req, res) => {
  res.json({
    uploads: await store.listUploads(req.user.id),
    images: await store.listImages(req.user.id),
  });
});

export default router;
