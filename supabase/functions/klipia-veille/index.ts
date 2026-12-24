// Veille de Klip-IA : vérifie chaque heure les crédits et l'espace, et prévient par e-mail
const TO = "troc-france@outlook.fr";
const SB = () => ({ url: Deno.env.get("SUPABASE_URL")!, key: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! });
async function rest(path: string, init: RequestInit = {}) {
  const { url, key } = SB();
  const r = await fetch(url + "/rest/v1/" + path, { ...init, headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", ...(init.headers || {}) } });
  return r.ok ? await r.json().catch(() => null) : null;
}
// Limites quotidiennes réglées dans les fonctions du site
const CAPS: Record<string, [string, number]> = { ai: ["IA Claude", 500], voice: ["voix off OpenAI", 100], ecoute: ["dictée au micro OpenAI", 200], media: ["recherches de clips et sons", 3000] };
const DB_MAX = 500 * 1024 * 1024; // base de données Supabase gratuite : 500 Mo

async function sendMail(subject: string, lines: string[]) {
  const key = (Deno.env.get("RESEND_API_KEY") || "").trim();
  if (!key) return "no_mail_key";
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5"><h2 style="color:#5b5bf6">Klip-IA : avertissement</h2><ul>${lines.map(l => `<li>${l}</li>`).join("")}</ul><p style="color:#666;font-size:13px">Message automatique de la veille de Klip-IA (https://spiklo.github.io/Klip-IA/). Vous recevez au plus un message par sujet et par jour.</p></div>`;
  const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ from: "Klip-IA <onboarding@resend.dev>", to: [TO], subject, html }) });
  return r.ok ? "sent" : "mail_error_" + r.status + " " + (await r.text()).slice(0, 200);
}

Deno.serve(async (req) => {
  const cfg = await rest("klipia_cfg?select=v&k=eq.veille_token");
  const tok = cfg?.[0]?.v;
  if (!tok || req.headers.get("x-veille") !== tok) return new Response("forbidden", { status: 403 });
  const test = new URL(req.url).searchParams.get("test") === "1";
  if (new URL(req.url).searchParams.get("check") === "sons") {
    const fs = (Deno.env.get("FREESOUND_API_KEY") || "").trim().replace(/^["']|["']$/g, "");
    const out: Record<string, unknown> = { freesound_key: fs ? "présente" : "absente" };
    if (fs) {
      const f = encodeURIComponent('license:"Creative Commons 0" duration:[0 TO 5]');
      const r = await fetch(`https://freesound.org/apiv2/search/text/?query=whoosh&filter=${f}&fields=id,name,previews&page_size=3&token=${fs}`);
      out.freesound = r.status; try { const d = await r.json(); out.freesound_n = d.count; out.exemple = d.results?.[0]?.name } catch (_) {}
    }
    const o = await fetch("https://api.openverse.org/v1/audio/?q=happy&category=music&license=cc0,pdm&page_size=3", { headers: { "User-Agent": "Klip-IA/1.0 (https://spiklo.github.io/Klip-IA/)" } });
    out.openverse = o.status; try { out.openverse_n = (await o.json()).result_count } catch (_) {}
    return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
  }

  const alerts: { k: string; urgent: boolean; txt: string }[] = [];
  // 1. Incidents des 2 dernières heures (crédit épuisé, clé refusée)
  const since = new Date(Date.now() - 2 * 3600e3).toISOString();
  const ev: any[] = (await rest(`klipia_events?select=kind,at&at=gte.${since}`)) || [];
  const has = (k: string) => ev.some(e => e.kind === k);
  if (has("ai_no_credit")) alerts.push({ k: "ai_no_credit", urgent: true, txt: "<b>Crédit IA Claude épuisé</b> : l'IA ne répond plus. Rechargez votre compte sur console.anthropic.com (Billing)." });
  if (has("ai_bad_key")) alerts.push({ k: "ai_bad_key", urgent: true, txt: "<b>Clé IA Claude refusée</b> : vérifiez la clé ANTHROPIC_API_KEY dans Supabase." });
  if (has("voice_no_credit")) alerts.push({ k: "voice_no_credit", urgent: true, txt: "<b>Crédit OpenAI épuisé</b> : la voix off ne marche plus. Rechargez sur platform.openai.com (Billing)." });
  if (has("voice_bad_key")) alerts.push({ k: "voice_bad_key", urgent: true, txt: "<b>Clé OpenAI refusée</b> : vérifiez la clé OPENAI_API_KEY dans Supabase." });
  if (has("media_error")) alerts.push({ k: "media_error", urgent: false, txt: "La banque de clips Pixabay a refusé des recherches : vérifiez la clé PIXABAY_API_KEY." });
  if (has("partage_signale")) alerts.push({ k: "partage_signale", urgent: false, txt: "Un fichier de la bibliothèque de la communauté a été signalé : il a été <b>supprimé et bloqué automatiquement</b>. Rien à faire." });
  if (has("partage_banni")) alerts.push({ k: "partage_banni", urgent: false, txt: "Un membre a atteint 3 fichiers interdits ou signalés : il ne peut <b>plus rien partager</b> (table klipia_bans dans Supabase pour le débloquer si besoin)." });

  // 2. Usage du jour par rapport aux limites (alerte à 80 %)
  const today = new Date().toISOString().slice(0, 10);
  const use: any[] = (await rest(`klipia_usage?select=kind,n&day=eq.${today}`)) || [];
  const tot: Record<string, number> = {}; use.forEach(u => tot[u.kind] = (tot[u.kind] || 0) + u.n);
  for (const [k, [nom, max]] of Object.entries(CAPS)) {
    const n = tot[k] || 0, pct = Math.round(n / max * 100);
    if (pct >= 80) alerts.push({ k: "cap_" + k, urgent: pct >= 100, txt: `Limite du jour presque atteinte pour la <b>${nom}</b> : ${n} sur ${max} (${pct} %). Au-delà, le site met cette fonction en pause jusqu'à demain.` });
  }

  // 3. Espace de la base de données
  const { url, key } = SB();
  const sz = await fetch(url + "/rest/v1/rpc/klipia_db_size", { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: "{}" }).then(r => r.json()).catch(() => 0);
  const dbPct = Math.round(+sz / DB_MAX * 100);
  if (dbPct >= 80) alerts.push({ k: "db", urgent: dbPct >= 95, txt: `<b>Espace de la base de données</b> : ${Math.round(+sz / 1048576)} Mo sur 500 Mo (${dbPct} %).` });

  // Nettoyage des vieux incidents
  await rest(`klipia_events?at=lt.${new Date(Date.now() - 30 * 864e5).toISOString()}`, { method: "DELETE" });

  if (test) alerts.push({ k: "test_" + Date.now(), urgent: false, txt: "Ceci est un <b>message de test</b> : les avertissements de Klip-IA arriveront bien à cette adresse." });

  // Un seul e-mail par sujet et par 24 h
  const prev: any[] = (await rest("klipia_alerts?select=k,last")) || [];
  const fresh = alerts.filter(a => { const p = prev.find(x => x.k === a.k); return !p || Date.now() - Date.parse(p.last) > 24 * 3600e3 });
  let mail = "nothing";
  if (fresh.length) {
    const urgent = fresh.some(a => a.urgent);
    mail = await sendMail((urgent ? "URGENT · " : "") + "Klip-IA : " + (fresh.length > 1 ? fresh.length + " avertissements" : "avertissement"), [...fresh.map(a => a.txt), `Usage aujourd'hui : IA ${tot.ai || 0}, voix ${tot.voice || 0}, recherches ${tot.media || 0}. Base de données : ${dbPct} %.`]);
    if (mail === "sent") await rest("klipia_alerts", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" }, body: JSON.stringify(fresh.map(a => ({ k: a.k, last: new Date().toISOString() }))) });
  }
  return new Response(JSON.stringify({ alerts: alerts.map(a => a.k), mail, usage: tot, dbPct }), { headers: { "Content-Type": "application/json" } });
});
