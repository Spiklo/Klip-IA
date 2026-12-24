import { cors, hit, json, member, evt } from "./common.ts";
// Bibliothèque de la communauté : modération automatique avant publication, suppression et blocage immédiats au signalement
const URL0 = Deno.env.get("SUPABASE_URL")!, KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const H = { apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json" };
const rest = (p: string, o: RequestInit = {}) => fetch(URL0 + "/rest/v1/" + p, { ...o, headers: { ...H, ...(o.headers || {}) } });
const supprimerFichier = (chemin: string) => fetch(URL0 + "/storage/v1/object/communaute/" + chemin.split("/").map(encodeURIComponent).join("/"), { method: "DELETE", headers: { apikey: KEY, Authorization: "Bearer " + KEY } }).catch(() => {});
async function banni(uid: string) { const r = await rest(`klipia_bans?select=user_id&user_id=eq.${uid}`); return r.ok && (await r.json()).length > 0 }
// Inscrit le fichier comme interdit et bannit l'auteur au 3e fichier refusé ou signalé
async function bloquer(hash: string, uid: string | null, raison: string) {
  await rest("klipia_bloques", { method: "POST", body: JSON.stringify({ hash, user_id: uid, raison: raison.slice(0, 200) }) });
  if (!uid) return;
  const r = await rest(`klipia_bloques?select=hash&user_id=eq.${uid}`);
  const n = r.ok ? (await r.json()).length : 0;
  if (n >= 3) { await rest("klipia_bans", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates" }, body: JSON.stringify({ user_id: uid, raison: "3 fichiers interdits ou signalés" }) }); await evt("partage_banni", uid) }
}
async function sha256(b: ArrayBuffer) { return [...new Uint8Array(await crypto.subtle.digest("SHA-256", b))].map(x => x.toString(16).padStart(2, "0")).join("") }

async function moderer(type: string, titre: string, tags: string, apercu: string): Promise<{ ok: boolean, raison: string }> {
  const key = (Deno.env.get("ANTHROPIC_API_KEY") || "").trim();
  if (!key) return { ok: false, raison: "Vérification indisponible, réessayez plus tard." };
  const content: any[] = [];
  const m = /^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(apercu || "");
  if (m && m[3].length < 4_000_000) content.push({ type: "image", source: { type: "base64", media_type: m[1], data: m[3] } });
  else if (type === "photos" || type === "videos") return { ok: false, raison: "Aperçu manquant, réessayez." };
  content.push({ type: "text", text: `Tu es le modérateur strict de la bibliothèque partagée de Klip-IA (site gratuit de vidéos courtes, ouvert au public). Un membre veut partager un fichier de type « ${type} » (music = musique, sfx = effet sonore, photos, videos)${m ? ", dont voici une image" : ""}.
Titre : « ${titre} »
Mots-clés : « ${tags} »
REFUSE si l'image, le titre ou les mots-clés contiennent ou suggèrent : nudité ou contenu sexuel, mineur dans une situation inappropriée, violence choquante ou sang, haine, harcèlement, insultes, terrorisme, drogues, armes mises en valeur, contenu illégal ou dangereux, données personnelles (téléphone, adresse, plaque), une œuvre protégée évidente (affiche ou extrait de film/série, pochette d'album, clip d'artiste, logo de marque mis en avant, personnage de dessin animé), ou un titre/mot-clé nommant une chanson, un artiste, un film ou une marque connus (musique ou vidéo protégée). ACCEPTE les contenus ordinaires : paysages, objets, nourriture, ambiances, sons du quotidien, musiques originales sans nom d'artiste connu.
Réponds uniquement en JSON : {"ok": true} ou {"ok": false, "raison": "explication courte en français pour le membre"}` });
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 4000, output_config: { effort: "low" }, messages: [{ role: "user", content }] }) });
    if (!r.ok) { console.log("moderation_http", r.status); return { ok: false, raison: "Vérification indisponible, réessayez plus tard." } }
    const d = await r.json();
    const t = (d?.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join(" ");
    // Réponse coupée ou vide : « indisponible », jamais un refus, car un refus interdit le fichier et peut bannir le membre
    const j = JSON.parse((t.match(/\{[\s\S]*\}/) || [""])[0]); if (typeof j.ok !== "boolean") throw "réponse illisible";
    return j.ok === true ? { ok: true, raison: "" } : { ok: false, raison: String(j.raison || "Contenu non autorisé.").slice(0, 200) };
  } catch (e) { console.log("moderation_err", String(e)); return { ok: false, raison: "Vérification indisponible, réessayez plus tard." } }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method" }, 405);
  const uid = await member(req);
  if (!uid) return json(req, { error: "login_required" }, 401);
  let b: any; try { b = await req.json() } catch { return json(req, { error: "bad_request" }, 400) }

  if (b?.action === "publier") {
    const chemin = String(b.chemin || ""), type = String(b.type || ""), titre = String(b.titre || "").trim().slice(0, 80), tags = String(b.tags || "").trim().slice(0, 200), pseudo = String(b.pseudo || "").trim().slice(0, 40);
    if (!chemin.startsWith(uid + "/") || chemin.includes("..") || !["music", "sfx", "photos", "videos"].includes(type) || titre.length < 2) return json(req, { error: "bad_request" }, 400);
    if (await banni(uid)) { await supprimerFichier(chemin); return json(req, { error: "banni", raison: "Votre compte ne peut plus partager de fichiers (contenus interdits ou signalés)." }, 403) }
    if (!(await hit(uid, "partage", 10, 200))) { await supprimerFichier(chemin); return json(req, { error: "limite", raison: "Limite de 10 partages par jour atteinte." }, 429) }
    const f = await fetch(URL0 + "/storage/v1/object/communaute/" + chemin.split("/").map(encodeURIComponent).join("/"), { headers: { apikey: KEY, Authorization: "Bearer " + KEY } });
    if (!f.ok) return json(req, { error: "fichier", raison: "Fichier introuvable, réessayez l'envoi." }, 400);
    const hash = await sha256(await f.arrayBuffer());
    const bl = await rest(`klipia_bloques?select=hash&hash=eq.${hash}&limit=1`);
    if (bl.ok && (await bl.json()).length) { await supprimerFichier(chemin); await bloquer(hash, uid, "renvoi d'un fichier déjà interdit"); return json(req, { error: "refuse", raison: "Ce fichier a déjà été interdit sur Klip-IA." }, 422) }
    const mo = await moderer(type, titre, tags, String(b.apercu || ""));
    if (!mo.ok) {
      await supprimerFichier(chemin);
      if (!/indisponible|manquant/.test(mo.raison)) await bloquer(hash, uid, "refusé : " + mo.raison);
      return json(req, { error: "refuse", raison: mo.raison }, 422);
    }
    const duree = Number(b.duree) > 0 ? Math.min(36000, Number(b.duree)) : null;
    const ins = await rest("klipia_partages", { method: "POST", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ user_id: uid, type, titre, tags, pseudo, chemin, duree, hash }) });
    if (!ins.ok) { await supprimerFichier(chemin); console.log("insert", ins.status, await ins.text()); return json(req, { error: "erreur", raison: "L'envoi n'a pas marché, réessayez." }, 500) }
    return json(req, { ok: true });
  }

  if (b?.action === "signaler") {
    const id = String(b.id || "");
    if (!/^[0-9a-f-]{36}$/.test(id)) return json(req, { error: "bad_request" }, 400);
    if (await banni(uid)) return json(req, { error: "banni" }, 403);
    if (!(await hit(uid, "signal", 10, 1000))) return json(req, { error: "limite", raison: "Trop de signalements aujourd'hui." }, 429);
    const r = await rest(`klipia_partages?select=id,user_id,chemin,hash,titre&id=eq.${id}`);
    const row = r.ok ? (await r.json())[0] : null;
    if (!row) return json(req, { ok: true });
    await rest(`klipia_partages?id=eq.${id}`, { method: "DELETE" });
    await supprimerFichier(row.chemin);
    if (row.user_id !== uid) { await bloquer(row.hash || ("chemin:" + row.chemin), row.user_id, "signalé"); await evt("partage_signale", `« ${row.titre} » supprimé et bloqué`) }
    return json(req, { ok: true });
  }
  return json(req, { error: "bad_request" }, 400);
});
