import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';

/**
 * Workspace store: the data that sits alongside chat history — user
 * preferences, folders, projects, saved memory, per-conversation metadata
 * (pin/archive/folder/project), uploaded files, generated images and the
 * server-side error/usage log used by the admin area.
 *
 * It is deliberately separate from the account/conversation store so that
 * whichever backend holds the chats (local files or Supabase) keeps working
 * unchanged. Every record carries a userId and every read is scoped by it, so
 * one user's notes can never appear in another user's session.
 */

const DB_PATH = path.join(config.dataDir, 'workspace.json');
let writeChain = Promise.resolve();

export const DEFAULT_PREFS = {
  assistantName: 'Abumusa AI',
  language: 'auto',
  style: 'friendly',
  length: 'medium',
  explanation: 'balanced',
  mode: 'general',
  customInstructions: '',
  memoryEnabled: true,
  speakReplies: false,
  defaultModel: '',
};

function emptyDb() {
  return {
    prefs: {},
    folders: [],
    projects: [],
    memories: [],
    meta: [],
    uploads: [],
    images: [],
    logs: [],
  };
}

async function load() {
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    const base = emptyDb();
    return {
      prefs: parsed.prefs && typeof parsed.prefs === 'object' ? parsed.prefs : base.prefs,
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      projects: Array.isArray(parsed.projects) ? parsed.projects : [],
      memories: Array.isArray(parsed.memories) ? parsed.memories : [],
      meta: Array.isArray(parsed.meta) ? parsed.meta : [],
      uploads: Array.isArray(parsed.uploads) ? parsed.uploads : [],
      images: Array.isArray(parsed.images) ? parsed.images : [],
      logs: Array.isArray(parsed.logs) ? parsed.logs : [],
    };
  } catch (err) {
    if (err.code === 'ENOENT') return emptyDb();
    throw err;
  }
}

async function persist(db) {
  await fs.mkdir(config.dataDir, { recursive: true });
  const tmp = `${DB_PATH}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), 'utf8');
  await fs.rename(tmp, DB_PATH);
}

function mutate(work) {
  const run = writeChain.then(async () => {
    const db = await load();
    const result = await work(db);
    await persist(db);
    return result;
  });
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

const now = () => new Date().toISOString();
const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

function publicProject(record) {
  if (!record) return null;
  return {
    id: record.id,
    name: record.name,
    instructions: record.instructions || '',
    files: Array.isArray(record.files) ? record.files : [],
    color: record.color || 'blue',
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export function createWorkspaceStore() {
  return {
    /* ---------------------------- preferences ---------------------------- */

    async getPrefs(userId) {
      const db = await load();
      const stored = db.prefs[userId] || {};
      return { ...DEFAULT_PREFS, ...stored };
    },

    async savePrefs(userId, patch = {}) {
      return mutate((db) => {
        const current = { ...DEFAULT_PREFS, ...(db.prefs[userId] || {}) };
        const next = { ...current };
        for (const key of Object.keys(DEFAULT_PREFS)) {
          if (patch[key] === undefined) continue;
          if (typeof DEFAULT_PREFS[key] === 'boolean') next[key] = Boolean(patch[key]);
          else if (typeof patch[key] === 'string') next[key] = patch[key].slice(0, 4000);
        }
        db.prefs[userId] = next;
        return next;
      });
    },

    /* ------------------------------ folders ------------------------------ */

    async listFolders(userId) {
      const db = await load();
      return db.folders
        .filter((f) => f.userId === userId)
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
        .map(({ userId: _ignored, ...rest }) => rest);
    },

    async createFolder(userId, name) {
      return mutate((db) => {
        const record = { id: crypto.randomUUID(), userId, name: clean(name, 60) || 'New folder', createdAt: now() };
        db.folders.push(record);
        const { userId: _ignored, ...rest } = record;
        return rest;
      });
    },

    async updateFolder(userId, id, patch) {
      return mutate((db) => {
        const record = db.folders.find((f) => f.id === id && f.userId === userId);
        if (!record) return null;
        if (patch.name !== undefined) record.name = clean(patch.name, 60) || record.name;
        const { userId: _ignored, ...rest } = record;
        return rest;
      });
    },

    async deleteFolder(userId, id) {
      return mutate((db) => {
        const exists = db.folders.some((f) => f.id === id && f.userId === userId);
        if (!exists) return false;
        db.folders = db.folders.filter((f) => !(f.id === id && f.userId === userId));
        for (const m of db.meta) {
          if (m.userId === userId && m.folderId === id) m.folderId = null;
        }
        return true;
      });
    },

    /* ----------------------------- projects ------------------------------ */

    async listProjects(userId) {
      const db = await load();
      return db.projects
        .filter((p) => p.userId === userId)
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .map(publicProject);
    },

    async getProject(userId, id) {
      const db = await load();
      return publicProject(db.projects.find((p) => p.id === id && p.userId === userId));
    },

    async createProject(userId, { name, instructions = '' } = {}) {
      return mutate((db) => {
        const stamp = now();
        const record = {
          id: crypto.randomUUID(),
          userId,
          name: clean(name, 80) || 'New project',
          instructions: String(instructions || '').slice(0, 8000),
          files: [],
          color: 'blue',
          createdAt: stamp,
          updatedAt: stamp,
        };
        db.projects.push(record);
        return publicProject(record);
      });
    },

    async updateProject(userId, id, patch = {}) {
      return mutate((db) => {
        const record = db.projects.find((p) => p.id === id && p.userId === userId);
        if (!record) return null;
        if (patch.name !== undefined) record.name = clean(patch.name, 80) || record.name;
        if (patch.instructions !== undefined) record.instructions = String(patch.instructions).slice(0, 8000);
        if (patch.color !== undefined) record.color = clean(patch.color, 20) || record.color;
        record.updatedAt = now();
        return publicProject(record);
      });
    },

    async addProjectFile(userId, id, file) {
      return mutate((db) => {
        const record = db.projects.find((p) => p.id === id && p.userId === userId);
        if (!record) return null;
        record.files = [...(record.files || []), file].slice(-40);
        record.updatedAt = now();
        return publicProject(record);
      });
    },

    async deleteProject(userId, id) {
      return mutate((db) => {
        const exists = db.projects.some((p) => p.id === id && p.userId === userId);
        if (!exists) return false;
        db.projects = db.projects.filter((p) => !(p.id === id && p.userId === userId));
        for (const m of db.meta) {
          if (m.userId === userId && m.projectId === id) m.projectId = null;
        }
        db.memories = db.memories.filter((m) => !(m.userId === userId && m.projectId === id));
        return true;
      });
    },

    /* ------------------------------ memory ------------------------------- */

    async listMemories(userId, { projectId = null } = {}) {
      const db = await load();
      return db.memories
        .filter((m) => m.userId === userId && (projectId ? m.projectId === projectId : true))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map(({ userId: _ignored, ...rest }) => rest);
    },

    async createMemory(userId, { text, projectId = null, source = 'manual' } = {}) {
      return mutate((db) => {
        const record = {
          id: crypto.randomUUID(),
          userId,
          text: String(text || '').replace(/\s+/g, ' ').trim().slice(0, 600),
          projectId: projectId || null,
          source,
          createdAt: now(),
        };
        if (!record.text) return null;
        db.memories.push(record);
        const { userId: _ignored, ...rest } = record;
        return rest;
      });
    },

    async updateMemory(userId, id, patch = {}) {
      return mutate((db) => {
        const record = db.memories.find((m) => m.id === id && m.userId === userId);
        if (!record) return null;
        if (patch.text !== undefined) record.text = String(patch.text).replace(/\s+/g, ' ').trim().slice(0, 600);
        const { userId: _ignored, ...rest } = record;
        return rest;
      });
    },

    async deleteMemory(userId, id) {
      return mutate((db) => {
        const before = db.memories.length;
        db.memories = db.memories.filter((m) => !(m.id === id && m.userId === userId));
        return db.memories.length < before;
      });
    },

    async clearMemories(userId) {
      return mutate((db) => {
        const before = db.memories.length;
        db.memories = db.memories.filter((m) => m.userId !== userId);
        return before - db.memories.length;
      });
    },

    /* ------------------- per-conversation workspace meta ----------------- */

    async listMeta(userId) {
      const db = await load();
      return db.meta.filter((m) => m.userId === userId).map(({ userId: _ignored, ...rest }) => rest);
    },

    async getMeta(userId, conversationId) {
      const db = await load();
      const found = db.meta.find((m) => m.userId === userId && m.conversationId === conversationId);
      return found ? { ...found, userId: undefined } : null;
    },

    async setMeta(userId, conversationId, patch = {}) {
      return mutate((db) => {
        let record = db.meta.find((m) => m.userId === userId && m.conversationId === conversationId);
        if (!record) {
          record = {
            userId,
            conversationId,
            pinned: false,
            archived: false,
            folderId: null,
            projectId: null,
            model: null,
            createdAt: now(),
          };
          db.meta.push(record);
        }
        if (patch.pinned !== undefined) record.pinned = Boolean(patch.pinned);
        if (patch.archived !== undefined) record.archived = Boolean(patch.archived);
        if (patch.folderId !== undefined) record.folderId = patch.folderId || null;
        if (patch.projectId !== undefined) record.projectId = patch.projectId || null;
        if (patch.model !== undefined) record.model = patch.model ? String(patch.model).slice(0, 80) : null;
        const { userId: _ignored, ...rest } = record;
        return rest;
      });
    },

    async deleteMeta(userId, conversationId) {
      return mutate((db) => {
        db.meta = db.meta.filter((m) => !(m.userId === userId && m.conversationId === conversationId));
        return true;
      });
    },

    /* ------------------------------ uploads ------------------------------ */

    async addUpload(record) {
      return mutate((db) => {
        db.uploads.push(record);
        return { ...record };
      });
    },

    async getUpload(userId, id) {
      const db = await load();
      return db.uploads.find((u) => u.id === id && u.userId === userId) || null;
    },

    async listUploads(userId) {
      const db = await load();
      return db.uploads
        .filter((u) => u.userId === userId)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map(({ path: _p, ...rest }) => rest);
    },

    async deleteUpload(userId, id) {
      return mutate((db) => {
        const found = db.uploads.find((u) => u.id === id && u.userId === userId);
        if (!found) return null;
        db.uploads = db.uploads.filter((u) => !(u.id === id && u.userId === userId));
        return found;
      });
    },

    /* --------------------------- generated images ------------------------ */

    async addImage(record) {
      return mutate((db) => {
        db.images.push(record);
        return { ...record };
      });
    },

    async listImages(userId) {
      const db = await load();
      return db.images
        .filter((i) => i.userId === userId)
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map(({ userId: _ignored, ...rest }) => rest);
    },

    async deleteImage(userId, id) {
      return mutate((db) => {
        const found = db.images.find((i) => i.id === id && i.userId === userId);
        if (!found) return null;
        db.images = db.images.filter((i) => !(i.id === id && i.userId === userId));
        return found;
      });
    },

    /* -------------------------------- logs ------------------------------- */

    async logEvent(entry) {
      return mutate((db) => {
        db.logs.push({
          id: crypto.randomUUID(),
          at: now(),
          level: entry.level === 'warn' ? 'warn' : 'error',
          code: String(entry.code || 'unknown').slice(0, 60),
          message: String(entry.message || '').slice(0, 600),
          userId: entry.userId || null,
          meta: entry.meta && typeof entry.meta === 'object' ? entry.meta : {},
        });
        // Keep the log bounded so the file cannot grow without limit.
        if (db.logs.length > 500) db.logs = db.logs.slice(-500);
        return true;
      });
    },

    async listLogs({ limit = 50, code = null } = {}) {
      const db = await load();
      return db.logs
        .filter((l) => (code ? l.code === code : true))
        .slice(-Math.min(Math.max(limit, 1), 200))
        .reverse();
    },

    async clearLogs() {
      return mutate((db) => {
        db.logs = [];
        return true;
      });
    },

    /* ------------------------------ lifecycle ---------------------------- */

    async purgeUser(userId) {
      return mutate((db) => {
        delete db.prefs[userId];
        for (const key of ['folders', 'projects', 'memories', 'meta', 'uploads', 'images']) {
          db[key] = db[key].filter((record) => record.userId !== userId);
        }
        return true;
      });
    },

    async stats() {
      const db = await load();
      return {
        folders: db.folders.length,
        projects: db.projects.length,
        memories: db.memories.length,
        uploads: db.uploads.length,
        images: db.images.length,
        logs: db.logs.length,
      };
    },
  };
}
