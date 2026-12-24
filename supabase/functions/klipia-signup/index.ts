import { cors, who, hit, json } from "./common.ts";
// Inscription sans e-mail de confirmation : le compte est créé directement, avec l'acceptation des conditions enregistrée.
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method" }, 405);
  let b: any; try { b = await req.json() } catch { return json(req, { error: "bad_request" }, 400) }
  const email = String(b?.email || "").trim().toLowerCase().slice(0, 200);
  const password = String(b?.password || "");
  const cgu = String(b?.cgu || "").slice(0, 20);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json(req, { error: "bad_email" }, 400);
  if (password.length < 8 || password.length > 72) return json(req, { error: "weak_password" }, 400);
  if (b?.accept !== true || !cgu) return json(req, { error: "cgu_required" }, 400);
  if (!(await hit(await who(req), "signup", 5, 1000))) return json(req, { error: "rate_limited" }, 429);
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const h = { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" };
  const now = new Date().toISOString();
  const r = await fetch(url + "/auth/v1/admin/users", {
    method: "POST", headers: h,
    body: JSON.stringify({ email, password, email_confirm: true, user_metadata: { cgu_version: cgu, cgu_date: now } }),
  });
  const d: any = await r.json().catch(() => ({}));
  if (!r.ok) {
    const m = JSON.stringify(d).toLowerCase();
    if (/already|registered|exists/.test(m)) return json(req, { error: "exists" }, 409);
    if (/password/.test(m)) return json(req, { error: "weak_password" }, 400);
    console.log("signup_error", r.status, m.slice(0, 200));
    return json(req, { error: "signup_error" }, 502);
  }
  const id = d?.id || d?.user?.id;
  if (id) await fetch(url + "/rest/v1/klipia_members", {
    method: "POST", headers: { ...h, Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({ id, email, cgu_version: cgu, accepted_at: now }),
  });
  return json(req, { ok: true });
});
