import { config } from '../config.js';
import { createFileStore } from './fileStore.js';
import { createSupabaseStore } from './supabaseStore.js';

/**
 * Single storage entry point. Supabase is used whenever it is fully
 * configured; otherwise the server runs in local mode so that every feature
 * stays usable during development. The active mode is reported by /api/config
 * and shown honestly in the interface.
 */

let store;
let storeMode;
let storeWarning = null;

if (config.supabase.enabled) {
  try {
    store = createSupabaseStore();
    storeMode = 'supabase';
  } catch (error) {
    console.warn('[abumusa] Supabase could not be initialised, falling back to local storage:', error.message);
    store = createFileStore();
    storeMode = 'local';
    storeWarning = 'Supabase is configured but could not be initialised. Local storage is being used instead.';
  }
} else {
  store = createFileStore();
  storeMode = 'local';
  if (config.supabase.missing.length > 0 && config.supabase.missing.length < 3) {
    storeWarning = `Supabase is partially configured; missing ${config.supabase.missing.join(', ')}. Local storage is being used instead.`;
  }
}

export { store, storeMode, storeWarning };
