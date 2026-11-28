import { getSupabaseAdmin } from '../services/supabase.js';

/**
 * Supabase-backed storage. All access uses the service role on the server and
 * is always scoped by user_id; the SQL policies in supabase/schema.sql add a
 * second layer of protection for direct client access.
 */

function mapProfile(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.display_name || '',
    language: row.language || 'auto',
    theme: row.theme || 'light',
    createdAt: row.created_at,
  };
}

function mapConversation(row) {
  if (!row) return null;
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMessage(row) {
  if (!row) return null;
  return {
    id: row.id,
    conversationId: row.conversation_id,
    userId: row.user_id,
    role: row.role,
    content: row.content,
    createdAt: row.created_at,
  };
}

function fail(context, error) {
  const wrapped = new Error(`Supabase ${context} failed: ${error?.message || 'unknown error'}`);
  wrapped.status = 502;
  wrapped.cause = error;
  throw wrapped;
}

export function createSupabaseStore() {
  const db = () => getSupabaseAdmin();

  return {
    mode: 'supabase',

    async getProfile(id) {
      const { data, error } = await db().from('profiles').select('*').eq('id', id).maybeSingle();
      if (error) fail('profile lookup', error);
      return mapProfile(data);
    },

    async getProfileByEmail(email) {
      const normalized = String(email || '').toLowerCase();
      const { data, error } = await db()
        .from('profiles')
        .select('*')
        .eq('email', normalized)
        .maybeSingle();
      if (error) fail('profile lookup', error);
      return mapProfile(data);
    },

    // Passwords live in Supabase Auth; the application never stores hashes here.
    async getPasswordHash() {
      return null;
    },

    async createProfile({ id, email, name }) {
      const normalized = String(email || '').toLowerCase();
      const { data, error } = await db()
        .from('profiles')
        .upsert({ id, email: normalized, display_name: name || '' }, { onConflict: 'id' })
        .select('*')
        .single();
      if (error) fail('profile creation', error);
      return mapProfile(data);
    },

    async updateProfile(id, patch) {
      const row = {};
      if (typeof patch.name === 'string') row.display_name = patch.name;
      if (typeof patch.language === 'string') row.language = patch.language;
      if (typeof patch.theme === 'string') row.theme = patch.theme;
      if (Object.keys(row).length === 0) return this.getProfile(id);
      const { data, error } = await db()
        .from('profiles')
        .update(row)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      if (error) fail('profile update', error);
      return mapProfile(data);
    },

    async deleteProfile(id) {
      const { error } = await db().from('profiles').delete().eq('id', id);
      if (error) fail('profile deletion', error);
      return true;
    },

    async listConversations(userId) {
      const { data, error } = await db()
        .from('conversations')
        .select('*')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false });
      if (error) fail('conversation listing', error);
      return (data || []).map(mapConversation);
    },

    async getConversation(userId, id) {
      const { data, error } = await db()
        .from('conversations')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle();
      if (error) fail('conversation lookup', error);
      return mapConversation(data);
    },

    async createConversation({ userId, title }) {
      const { data, error } = await db()
        .from('conversations')
        .insert({ user_id: userId, title: (title || 'New conversation').slice(0, 120) })
        .select('*')
        .single();
      if (error) fail('conversation creation', error);
      return mapConversation(data);
    },

    async updateConversation(userId, id, patch) {
      const row = {};
      if (typeof patch.title === 'string') row.title = patch.title.slice(0, 120);
      if (typeof patch.updatedAt === 'string') row.updated_at = patch.updatedAt;
      if (Object.keys(row).length === 0) return this.getConversation(userId, id);
      const { data, error } = await db()
        .from('conversations')
        .update(row)
        .eq('id', id)
        .eq('user_id', userId)
        .select('*')
        .maybeSingle();
      if (error) fail('conversation update', error);
      return mapConversation(data);
    },

    async deleteConversation(userId, id) {
      const { error, count } = await db()
        .from('conversations')
        .delete({ count: 'exact' })
        .eq('id', id)
        .eq('user_id', userId);
      if (error) fail('conversation deletion', error);
      return (count ?? 0) > 0;
    },

    async listMessages(userId, conversationId) {
      const { data, error } = await db()
        .from('messages')
        .select('*')
        .eq('conversation_id', conversationId)
        .eq('user_id', userId)
        .order('created_at', { ascending: true });
      if (error) fail('message listing', error);
      return (data || []).map(mapMessage);
    },

    async addMessage({ userId, conversationId, role, content }) {
      const { data, error } = await db()
        .from('messages')
        .insert({ conversation_id: conversationId, user_id: userId, role, content })
        .select('*')
        .single();
      if (error) fail('message creation', error);
      return mapMessage(data);
    },
  };
}
