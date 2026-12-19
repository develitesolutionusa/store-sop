import { createClient } from '@supabase/supabase-js';

const DEFAULT_SUPABASE_URL = 'https://eiapipqeiihoqcwwtwcc.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_imlGr2-SgrjmgFALohzHYw_zNPxoNnB';

const envUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
const envKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

const SUPABASE_URL =
  envUrl && envUrl.startsWith('https://') ? envUrl : DEFAULT_SUPABASE_URL;

// Guard against truncated env values (such as a partial key in Secrets)
const SUPABASE_PUBLISHABLE_KEY =
  envKey && envKey.length >= 32 ? envKey : DEFAULT_SUPABASE_PUBLISHABLE_KEY;

const memoryStorage = new Map<string, string>();

const safeStorage = {
  getItem(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memoryStorage.get(key) ?? null;
    }
  },
  setItem(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      memoryStorage.set(key, value);
    }
  },
  removeItem(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      memoryStorage.delete(key);
    }
  },
};

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: safeStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
