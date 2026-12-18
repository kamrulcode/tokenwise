import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Browser Supabase client (anon key) — the client-side counterpart to
 * server.ts (service role, server-only).
 *
 * Initial file: nothing in the UI queries Supabase directly yet (all data
 * flows through the validated API routes, and RLS grants the anon role no
 * table access — see supabase/migrations/0001_init.sql). This factory exists
 * so future browser-side reads have exactly one sanctioned construction
 * point, and it returns null when public env vars are absent instead of
 * throwing during render.
 */
export function createBrowserSupabaseClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey);
}
