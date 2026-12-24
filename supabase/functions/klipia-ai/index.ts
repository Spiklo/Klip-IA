import { cors, hit, json, member, evt, rendre } from "./common.ts";
const MODEL = "claude-haiku-5-5";
const clean = (v?: string) => (v || "").trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
async function ask(key: string, body: any) {
  let r: Response; try { r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify(body),
  }) } catch (e) { console.log("anthropic_injoignable", String(e).slice(0, 80)); r = new Response("{}", { status: 503 }) }
  let d: any = null; try { d = await r.json() } catch { }
  return { r, d };
}
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method" }, 405);
  const key = clean(Deno.env.get("ANTHROPIC_API_KEY"));
  if (!key) return json(req, { error: "not_configured" }, 503);
  let b: any; try { b = await req.json() } catch { return json(req, { error: "bad_request" }, 400) }
  const prompt = String(b?.prompt || "").slice(0, 12000);
  if (!prompt) return json(req, { error: "bad_request" }, 400);
  // Photos du client à lire : 4 au plus, JPEG réduits par l'appareil. Jamais enregistrées, jamais dans les journaux
  const photos: string[] = Array.isArray(b?.photos) ? b.photos : [];
  if (photos.length > 4 || photos.some((x) => typeof x !== "string" || x.length > 1_600_000 || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(x))) return json(req, { error: "bad_request" }, 400);
  const w = await member(req);
  if (!w) return json(req, { error: "login_required" }, 401);
  if (!(await hit(w, "ai", 40, 500))) return json(req, { error: "day_limit" }, 429);
  if (photos.length && !(await hit(w, "ai-photos", 15, 150))) { await rendre(w, ["ai"]); return json(req, { error: "day_limit" }, 429) }
  const comptes = photos.length ? ["ai", "ai-photos"] : ["ai"];
  const web = !!b?.web && (await hit(w, "web", 5, 50));
  const body: any = {
    model: MODEL,
    // Ce modèle réfléchit avant de répondre, et sa réflexion compte dans max_tokens : sans marge, la réponse était coupée
    max_tokens: Math.min(4000, Math.max(200, +b?.max || 2500)) + 6000,
    output_config: { effort: "low" },
    system: "Tu es l'IA du site Klip-IA, éditeur gratuit de vidéos courtes. Tu refuses tout contenu illégal, haineux, sexuel ou dangereux. Quand on te demande du JSON, tu réponds uniquement avec du JSON valide, sans texte autour.",
    messages: [{ role: "user", content: photos.length ? [...photos.map((data) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data } })), { type: "text", text: prompt }] : prompt }],
  };
  if (web) body.tools = [{ type: "web_search_20250305", name: "web_search", max_uses: 3 }];
  let { r, d } = await ask(key, body);
  if (!r.ok && web && r.status === 400) { delete body.tools; ({ r, d } = await ask(key, body)); }
  if (!r.ok) {
    await rendre(w, comptes);
    const t = d?.error?.type || "", m = String(d?.error?.message || "").slice(0, 300);
    console.log("anthropic_error", r.status, t, m, "keylen=" + key.length, "prefix=" + key.slice(0, 7));
    if (r.status === 429) return json(req, { error: "rate_limited" }, 429);
    const code = r.status === 401 ? "bad_key" : /credit|billing|balance/i.test(m) ? "no_credit" : "ai_error";
    if (code !== "ai_error") await evt("ai_" + code, m);
    return json(req, { error: code, status: r.status, type: t }, 502);
  }
  const text = (d?.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("");
  // Réponse vide ou illisible : rien d'utile pour le client, sa demande lui est rendue
  let utile = !!text.trim(); if (utile && b?.json === true) try { JSON.parse(text.match(/\{[\s\S]*\}/)?.[0] || text) } catch { utile = false }
  if (!utile) await rendre(w, comptes, true);
  // Aucun texte du client dans les journaux : seulement la raison d'arrêt et les tailles
  console.log("ia", d?.stop_reason, "photos=" + photos.length, "entree=" + d?.usage?.input_tokens, "sortie=" + d?.usage?.output_tokens, "texte=" + text.length);
  return json(req, { text });
});
