export const ORIGINS = ["https://spiklo.github.io", "http://localhost:8080", "null"];
export function cors(req: Request) {
  const o = req.headers.get("origin") || "";
  const ok = ORIGINS.includes(o) || o.startsWith("http://localhost") || o.startsWith("http://127.0.0.1");
  return {
    "Access-Control-Allow-Origin": ok ? o : ORIGINS[0],
    "Access-Control-Allow-Headers": "content-type, range, authorization, apikey",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Expose-Headers": "content-length, content-range, accept-ranges",
    "Vary": "Origin",
  };
}
export async function who(req: Request) {
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "inconnu";
  const d = new TextEncoder().encode("klipia-sel-2026:" + ip);
  const h = await crypto.subtle.digest("SHA-256", d);
  return [...new Uint8Array(h)].slice(0, 12).map(b => b.toString(16).padStart(2, "0")).join("");
}
// Compteur de demandes par jour. En panne (erreur, réponse illisible, plus de 5 s) : la demande est refusée, pour ne jamais dépenser sans compter
export async function hit(w: string, kind: string, maxWho: number, maxAll: number) {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  try {
    const r = await fetch(url + "/rest/v1/rpc/klipia_hit", {
      method: "POST",
      headers: { apikey: key!, Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ p_who: w, p_kind: kind, p_max_who: maxWho, p_max_all: maxAll }),
      signal: AbortSignal.timeout(5000),
    });
    if (r.ok) return (await r.json()) === true;
    console.error("compteur_panne", kind, r.status);
  } catch (e) { console.error("compteur_panne", kind, String(e)) }
  return false;
}
// Rend une demande quand le service n'a rien livré : un échec ne compte pas dans la limite du jour. Dix fois par jour au plus si l'échec a quand même coûté
export async function rendre(w: string, kinds: string[], coute = false) {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  try {
    if (coute && !(await hit(w, "rendu", 10, 100))) return;
    for (const k of kinds) await fetch(url + "/rest/v1/rpc/klipia_rendre", { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ p_who: w, p_kind: k }), signal: AbortSignal.timeout(5000) });
  } catch (_) {}
}
export const json = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), "Content-Type": "application/json" } });

export async function member(req: Request): Promise<string | null> {
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!tok) return null;
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const u = await fetch(url + "/auth/v1/user", { headers: { apikey: key, Authorization: "Bearer " + tok } });
  if (!u.ok) return null;
  const id = (await u.json())?.id; if (!id) return null;
  const m = await fetch(url + "/rest/v1/klipia_members?select=id&id=eq." + id, { headers: { apikey: key, Authorization: "Bearer " + key } });
  if (!m.ok) return null;
  const rows = await m.json();
  return Array.isArray(rows) && rows.length ? id : null;
}

// Note un incident (crédit épuisé, clé refusée…) pour la veille par e-mail
export async function evt(kind: string, detail = "") {
  try {
    const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    await fetch(url + "/rest/v1/klipia_events", { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ kind, detail: detail.slice(0, 300) }) });
  } catch (_) {}
}
