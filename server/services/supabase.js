import { createClient } from '@supabase/supabase-js';
import { config } from '../config.js';

let adminClient = null;
let authClient = null;

/** Service-role client: server only, never sent to the browser. */
export function getSupabaseAdmin() {
  if (!config.supabase.enabled) return null;
  if (!adminClient) {
    adminClient = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return adminClient;
}

/** Anon-key client used only to verify user credentials during sign-in. */
export function getSupabaseAuthClient() {
  if (!config.supabase.enabled) return null;
  if (!authClient) {
    authClient = createClient(config.supabase.url, config.supabase.anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
  }
  return authClient;
}
