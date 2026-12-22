import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  console.warn("Supabase não configurado (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY): access_logs desativado.");
}

/**
 * Supabase is only used for the `access_logs` audit table. It is optional:
 * `createClient` throws on an empty URL, which used to blank the whole app
 * when the env vars were missing, so the client is null in that case.
 */
export const supabase = url && anonKey ? createClient(url, anonKey) : null;
