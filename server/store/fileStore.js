import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from '../config.js';

/**
 * Local JSON storage used when Supabase is not configured.
 * It keeps the application fully functional (accounts, history) during
 * development and in single-instance deployments without external services.
 * The public interface mirrors supabaseStore.js so routes never branch.
 */

const DB_PATH = path.join(config.dataDir, 'db.json');
let writeChain = Promise.resolve();

function emptyDb() {
  return { profiles: [], conversations: [], messages: [] };
}

async function load() {
  try {
    const raw = await fs.readFile(DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      conversations: Array.isArray(parsed.conversations) ? parsed.conversations : [],
      messages: Array.isArray(parsed.messages) ? parsed.messages : [],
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

function publicProfile(record) {
  if (!record) return null;
  return {
    id: record.id,
    email: record.email,
    name: record.name || '',
    language: record.language || 'auto',
    theme: record.theme || 'light',
    createdAt: record.createdAt,
  };
}

export function createFileStore() {
  return {
    mode: 'local',

    async getProfile(id) {
      const db = await load();
      return publicProfile(db.profiles.find((p) => p.id === id));
    },

    async getProfileByEmail(email) {
      const db = await load();
      const normalized = String(email || '').toLowerCase();
      return publicProfile(db.profiles.find((p) => p.email === normalized));
    },

    async getPasswordHash(id) {
      const db = await load();
      return db.profiles.find((p) => p.id === id)?.passwordHash ?? null;
    },

    async createProfile({ id, email, name, passwordHash }) {
      return mutate((db) => {
        const normalized = String(email || '').toLowerCase();
        if (db.profiles.some((p) => p.email === normalized)) {
          const error = new Error('An account with this email already exists.');
          error.status = 409;
          throw error;
        }
        const record = {
          id: id || crypto.randomUUID(),
          email: normalized,
          name: name || '',
          language: 'auto',
          theme: 'light',
          passwordHash: passwordHash || null,
          createdAt: new Date().toISOString(),
        };
        db.profiles.push(record);
        return publicProfile(record);
      });
    },

    async updateProfile(id, patch) {
      return mutate((db) => {
        const record = db.profiles.find((p) => p.id === id);
        if (!record) return null;
        if (typeof patch.name === 'string') record.name = patch.name;
        if (typeof patch.language === 'string') record.language = patch.language;
        if (typeof patch.theme === 'string') record.theme = patch.theme;
        if (typeof patch.passwordHash === 'string') record.passwordHash = patch.passwordHash;
        return publicProfile(record);
      });
    },

    async deleteProfile(id) {
      return mutate((db) => {
        const conversationIds = new Set(db.conversations.filter((c) => c.userId === id).map((c) => c.id));
        db.messages = db.messages.filter((m) => m.userId !== id && !conversationIds.has(m.conversationId));
        db.conversations = db.conversations.filter((c) => c.userId !== id);
        db.profiles = db.profiles.filter((p) => p.id !== id);
        return true;
      });
    },

    async listConversations(userId) {
      const db = await load();
      return db.conversations
        .filter((c) => c.userId === userId)
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .map((c) => ({ ...c }));
    },

    async getConversation(userId, id) {
      const db = await load();
      const found = db.conversations.find((c) => c.id === id && c.userId === userId);
      return found ? { ...found } : null;
    },

    async createConversation({ userId, title }) {
      return mutate((db) => {
        const now = new Date().toISOString();
        const conversation = {
          id: crypto.randomUUID(),
          userId,
          title: (title || 'New conversation').slice(0, 120),
          createdAt: now,
          updatedAt: now,
        };
        db.conversations.push(conversation);
        return { ...conversation };
      });
    },

    async updateConversation(userId, id, patch) {
      return mutate((db) => {
        const conversation = db.conversations.find((c) => c.id === id && c.userId === userId);
        if (!conversation) return null;
        if (typeof patch.title === 'string') conversation.title = patch.title.slice(0, 120);
        if (typeof patch.updatedAt === 'string') conversation.updatedAt = patch.updatedAt;
        return { ...conversation };
      });
    },

    async deleteConversation(userId, id) {
      return mutate((db) => {
        const exists = db.conversations.some((c) => c.id === id && c.userId === userId);
        if (!exists) return false;
        db.conversations = db.conversations.filter((c) => !(c.id === id && c.userId === userId));
        db.messages = db.messages.filter((m) => m.conversationId !== id);
        return true;
      });
    },

    async listMessages(userId, conversationId) {
      const db = await load();
      return db.messages
        .filter((m) => m.conversationId === conversationId && m.userId === userId)
        .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)))
        .map((m) => ({ ...m }));
    },

    async addMessage({ userId, conversationId, role, content }) {
      return mutate((db) => {
        const message = {
          id: crypto.randomUUID(),
          conversationId,
          userId,
          role,
          content,
          createdAt: new Date().toISOString(),
        };
        db.messages.push(message);
        return { ...message };
      });
    },
  };
}
