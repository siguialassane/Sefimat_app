import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const response = (body: object, status = 200) => Response.json(body, { status, headers: cors });
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return response({ error: "Méthode non autorisée." }, 405);
  const url = Deno.env.get("SUPABASE_URL")!;
  const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authHeader = req.headers.get("Authorization") || "";
  const caller = createClient(url, anon, { db: { schema: "sefimap" }, global: { headers: { Authorization: authHeader } }, auth: { persistSession: false } });
  const { data: { user }, error: authError } = await caller.auth.getUser();
  if (authError || !user) return response({ error: "Connexion requise." }, 401);
  const { data: profile } = await caller.from("comptes_bureau").select("role,statut").eq("user_id", user.id).maybeSingle();
  if (profile?.role !== "manager" || profile?.statut !== "actif") return response({ error: "Accès refusé." }, 403);
  let body;
  try { body = await req.json(); } catch { return response({ error: "Requête invalide." }, 400); }
  if (body.action !== "reset_password" || typeof body.user_id !== "string" || typeof body.password !== "string" || body.password.length < 8 || body.password.length > 72 || body.user_id === user.id) return response({ error: "Données invalides." }, 400);
  const service = createClient(url, serviceKey, { db: { schema: "sefimap" }, auth: { persistSession: false, autoRefreshToken: false } });
  const { data: target, error: targetError } = await service.from("comptes_bureau").select("role").eq("user_id", body.user_id).maybeSingle();
  if (targetError || !target || target.role === "manager") return response({ error: "Compte introuvable ou protégé." }, 404);
  const { error } = await service.auth.admin.updateUserById(body.user_id, { password: body.password });
  if (error) return response({ error: "Réinitialisation impossible." }, 500);
  const { error: revokeError } = await service.rpc("revoquer_sessions_bureau", { cible: body.user_id });
  if (revokeError) return response({ error: "Mot de passe modifié, mais les sessions n’ont pas pu être révoquées." }, 500);
  return response({ ok: true });
});
