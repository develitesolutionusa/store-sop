import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';

const DEFAULT_SUPABASE_URL = 'https://eiapipqeiihoqcwwtwcc.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY =
  'sb_publishable_imlGr2-SgrjmgFALohzHYw_zNPxoNnB';

const extra = (Constants.expoConfig?.extra ?? {}) as {
  supabaseUrl?: string;
  supabasePublishableKey?: string;
};

const envUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() || extra.supabaseUrl?.trim();
const envKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
  extra.supabasePublishableKey?.trim();

export const SUPABASE_URL =
  envUrl && envUrl.startsWith('https://') ? envUrl : DEFAULT_SUPABASE_URL;

export const SUPABASE_PUBLISHABLE_KEY =
  envKey && envKey.length >= 32 ? envKey : DEFAULT_SUPABASE_PUBLISHABLE_KEY;

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
  auth: {
    storage: AsyncStorage,
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  },
});
