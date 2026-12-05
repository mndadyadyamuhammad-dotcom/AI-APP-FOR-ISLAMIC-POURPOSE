import { config } from '../config.js';
import { createFileStore } from './fileStore.js';
import { createSupabaseStore } from './supabaseStore.js';
import { createWorkspaceStore } from './workspaceStore.js';

/**
 * Single storage entry point. Supabase is used whenever it is fully
 * configured; otherwise the server runs in local mode so that every feature
 * stays usable during development. The active mode is reported by /api/config
 * and shown honestly in the interface.
 *
 * The workspace layer (preferences, folders, projects, memory, uploads,
 * images, logs) is merged onto whichever backend holds accounts and chats, so
 * routes never need to know which storage mode is active.
 */

let base;
let storeMode;
let storeWarning = null;

if (config.supabase.enabled) {
  try {
    base = createSupabaseStore();
    storeMode = 'supabase';
  } catch (error) {
    console.warn('[abumusa] Supabase could not be initialised, falling back to local storage:', error.message);
    base = createFileStore();
    storeMode = 'local';
    storeWarning = 'Supabase is configured but could not be initialised. Local storage is being used instead.';
  }
} else {
  base = createFileStore();
  storeMode = 'local';
  if (config.supabase.missing.length > 0 && config.supabase.missing.length < 3) {
    storeWarning = `Supabase is partially configured; missing ${config.supabase.missing.join(', ')}. Local storage is being used instead.`;
  }
}

const workspace = createWorkspaceStore();

/* ----------------------------- conversations ---------------------------- */

async function listConversations(userId, options = {}) {
  const { archived = false, search = '', projectId = null, folderId = null, pinnedOnly = false } = options;
  const [conversations, meta] = await Promise.all([base.listConversations(userId), workspace.listMeta(userId)]);
  const metaByConversation = new Map(meta.map((entry) => [entry.conversationId, entry]));

  const merged = conversations.map((conversation) => {
    const extra = metaByConversation.get(conversation.id) || {};
    return {
      ...conversation,
      pinned: Boolean(extra.pinned),
      archived: Boolean(extra.archived),
      folderId: extra.folderId || null,
      projectId: extra.projectId || null,
      model: extra.model || null,
    };
  });

  const needle = String(search || '').trim().toLowerCase();
  return merged
    .filter((c) => (archived ? c.archived : !c.archived))
    .filter((c) => (projectId ? c.projectId === projectId : true))
    .filter((c) => (folderId ? c.folderId === folderId : true))
    .filter((c) => (pinnedOnly ? c.pinned : true))
    .filter((c) => (needle ? String(c.title || '').toLowerCase().includes(needle) : true))
    .sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return String(b.updatedAt).localeCompare(String(a.updatedAt));
    });
}

async function getConversation(userId, id) {
  const conversation = await base.getConversation(userId, id);
  if (!conversation) return null;
  const extra = (await workspace.getMeta(userId, id)) || {};
  return {
    ...conversation,
    pinned: Boolean(extra.pinned),
    archived: Boolean(extra.archived),
    folderId: extra.folderId || null,
    projectId: extra.projectId || null,
    model: extra.model || null,
  };
}

async function deleteConversation(userId, id) {
  const deleted = await base.deleteConversation(userId, id);
  await workspace.deleteMeta(userId, id);
  return deleted;
}

async function deleteProfile(userId) {
  const result = await base.deleteProfile(userId);
  await workspace.purgeUser(userId);
  return result;
}

/** Search across message bodies, used by the sidebar search. */
async function searchMessages(userId, query, { limit = 30 } = {}) {
  const needle = String(query || '').trim().toLowerCase();
  if (needle.length < 2) return [];
  const conversations = await base.listConversations(userId);
  const results = [];
  for (const conversation of conversations) {
    if (results.length >= limit) break;
    const messages = await base.listMessages(userId, conversation.id);
    const hit = messages.find((m) => String(m.content || '').toLowerCase().includes(needle));
    if (!hit) continue;
    results.push({
      conversationId: conversation.id,
      title: conversation.title,
      updatedAt: conversation.updatedAt,
      snippet: String(hit.content || '').slice(0, 180),
      role: hit.role,
    });
  }
  return results;
}

export const store = {
  ...base,
  ...workspace,
  listConversations,
  getConversation,
  deleteConversation,
  deleteProfile,
  searchMessages,
  mode: storeMode,
};

export { storeMode, storeWarning, workspace };
