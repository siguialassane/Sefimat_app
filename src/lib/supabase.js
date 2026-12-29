import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
if (!url || !key) throw new Error("Configuration Supabase manquante.");

export const SUPABASE_SCHEMA = import.meta.env.VITE_SUPABASE_SCHEMA || "sefimap";

export const supabase = createClient(url, key, {
  db: { schema: SUPABASE_SCHEMA },
  auth: { storageKey: "sefimap-bureau-session", persistSession: true, autoRefreshToken: true },
});
// Le formulaire public ne doit pas remplacer la session de lâ€™administrateur.
export const signupClient = createClient(url, key, {
  db: { schema: SUPABASE_SCHEMA },
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

// Les liens de section et les QR sont des capacités distinctes des sessions bureau.
export function createCapabilityClient(header, token) {
  return createClient(url, key, {
    db: { schema: SUPABASE_SCHEMA },
    global: { headers: { [header]: token } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
