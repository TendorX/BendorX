import { createClient } from '@supabase/supabase-js';

const CFG = window.CFG || {};

const supabase = CFG.url && CFG.anon ? createClient(CFG.url, CFG.anon, {
  auth: { persistSession: false, autoRefreshToken: false }
}) : null;

const tg = window.Telegram?.WebApp;
const API_URL = `${String(CFG.url || '').replace(/\/$/, '')}/functions/v1/api`;

export { CFG, supabase, tg, API_URL };
