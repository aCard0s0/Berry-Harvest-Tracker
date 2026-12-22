const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

/**
 * Record a login in the Supabase `access_logs` audit table.
 *
 * Best-effort by design: it never throws and should not be awaited by the
 * login flow, so a Supabase outage or a weak signal in the field cannot keep
 * an operator out. The Supabase client (~100 kB) is loaded on demand, and the
 * app works without the env vars (logging is simply skipped).
 */
export async function logAccess(role: string): Promise<void> {
  if (!url || !anonKey) {
    console.warn("Supabase não configurado (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY): access_logs desativado.");
    return;
  }
  try {
    const { createClient } = await import("@supabase/supabase-js");
    const { error } = await createClient(url, anonKey).from("access_logs").insert({ role });
    if (error) console.warn("access_logs insert failed:", error.message);
  } catch (err) {
    console.warn("access_logs insert failed:", err);
  }
}
