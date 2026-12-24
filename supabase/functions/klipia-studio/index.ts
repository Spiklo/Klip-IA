// Création payante (images, plans filmés, musique, voix) par fal.ai : une seule clé pour plusieurs modèles.
// Fermé par défaut : il faut le secret FAL_KEY ET l'identifiant du membre dans la table klipia_cfg, ligne « studio_membres » (séparés par des virgules).
import { cors, hit, json, member, evt } from "./common.ts";
type Demande = { prompt: string; image?: string; duree: number; format: string };
type Modele = { nom: string; type: "video" | "image" | "musique" | "voix"; url: (d: Demande) => string; corps: (d: Demande) => unknown; prix: (d: Demande) => number; durees?: number[] };
// Prix en centimes de dollar, relevés sur fal.ai le 2026-12-24
const M: Record<string, Modele> = {
  // La photo du vêtement sert de référence : le mannequin est créé en le portant
  mannequin: { nom: "Mannequin (MiniMax H3)", type: "video", durees: [5], url: () => "minimax/h3/reference-to-video", prix: d => 6 * d.duree, corps: d => ({ prompt: d.prompt, reference_image_urls: [d.image], duration: d.duree, resolution: "768P", aspect_ratio: d.format }) },
  hailuo: { nom: "Hailuo (MiniMax H3)", type: "video", durees: [5, 8], url: () => "minimax/h3-max-turbo/image-to-video", prix: d => 4 * d.duree, corps: d => ({ prompt: d.prompt, image_url: d.image, duration: d.duree, resolution: "768P", generate_audio: false }) },
  luma: { nom: "Luma", type: "video", durees: [5], url: () => "luma/agent/ray/v3.2/image-to-video", prix: () => 30, corps: d => ({ prompt: d.prompt, image_url: d.image, duration: "5s", resolution: "720p", aspect_ratio: d.format }) },
  pika: { nom: "Pika", type: "video", durees: [5], url: () => "fal-ai/pika/v2.2/image-to-video", prix: () => 20, corps: d => ({ prompt: d.prompt, image_url: d.image, duration: 5, resolution: "720p" }) },
  kling: { nom: "Kling", type: "video", durees: [5, 8], url: () => "fal-ai/kling-video/v3/standard/image-to-video", prix: d => 8.4 * d.duree, corps: d => ({ prompt: d.prompt, start_image_url: d.image, duration: String(d.duree), generate_audio: false }) },
  veo: { nom: "Google Veo", type: "video", durees: [4, 6, 8], url: () => "fal-ai/veo3.1/fast/image-to-video", prix: d => 10 * d.duree, corps: d => ({ prompt: d.prompt, image_url: d.image, duration: d.duree + "s", resolution: "720p", aspect_ratio: d.format === "1:1" ? "auto" : d.format, generate_audio: false }) },
  seedance: { nom: "Seedance", type: "video", durees: [5], url: () => "bytedance/seedance-2.0/fast/image-to-video", prix: d => 24.19 * d.duree, corps: d => ({ prompt: d.prompt, image_url: d.image, duration: String(d.duree), resolution: "720p", aspect_ratio: "auto", generate_audio: false }) },
  image: { nom: "Image", type: "image", url: d => d.image ? "fal-ai/nano-banana-2/edit" : "fal-ai/nano-banana-2", prix: () => 8, corps: d => ({ prompt: d.prompt, ...(d.image ? { image_urls: [d.image] } : {}), num_images: 1, resolution: "1K", output_format: "jpeg", aspect_ratio: d.format }) },
  musique: { nom: "Musique ElevenLabs", type: "musique", url: () => "elevenlabs/music/v2.5", prix: d => 60 * Math.ceil(d.duree / 60), corps: d => ({ prompt: d.prompt, music_length_ms: Math.round(d.duree * 1000), force_instrumental: true }) },
  voix: { nom: "Voix ElevenLabs", type: "voix", url: () => "fal-ai/elevenlabs/tts/eleven-v3", prix: d => Math.max(1, d.prompt.length / 100), corps: d => ({ text: d.prompt, language_code: "fr" }) },
};
const MAX_JOUR = { video: 6, image: 20, musique: 5, voix: 10 };
const SUIVI = /^[a-z0-9-]+\/[a-z0-9.-]+\/requests\/[a-zA-Z0-9-]{8,64}$/;
export function demande(b: any): { m: Modele; d: Demande; prix: number } | null {
  const m = Object.hasOwn(M, String(b?.modele)) ? M[b.modele] : null; if (!m) return null;
  const prompt = String(b.prompt || "").trim().slice(0, m.type === "voix" ? 1500 : 1000), image = typeof b.image === "string" ? b.image : "";
  if (!prompt || (image && (image.length > 3_000_000 || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)))) return null;
  if (m.type === "video" && !image) return null;
  const n = Number(b.duree) || 0, duree = m.durees ? (m.durees.includes(n) ? n : m.durees[0]) : Math.min(120, Math.max(5, n));
  const d = { prompt, image: image || undefined, duree, format: ["9:16", "16:9", "1:1"].includes(b.format) ? b.format : "9:16" };
  return { m, d, prix: Math.ceil(m.prix(d)) };
}
// Liste lue côté serveur seulement ; table illisible : personne n'est autorisé
async function autorise(w: string): Promise<boolean> {
  try {
    const cle = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, r = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/klipia_cfg?select=v&k=eq.studio_membres", { headers: { apikey: cle, Authorization: "Bearer " + cle }, signal: AbortSignal.timeout(5000) });
    return r.ok && String((await r.json())?.[0]?.v || "").split(",").map(x => x.trim()).includes(w);
  } catch { return false }
}
export async function handler(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method" }, 405);
  const w = await member(req); if (!w) return json(req, { error: "login_required" }, 401);
  const cle = (Deno.env.get("FAL_KEY") || "").trim(), ouvert = !!cle && await autorise(w);
  if (Number(req.headers.get("content-length")) > 3_200_000) return json(req, { error: "too_big" }, 413);
  let b: any; try { b = await req.json() } catch { return json(req, { error: "bad_request" }, 400) }
  if (b?.op === "etat") return json(req, { actif: ouvert, modeles: ouvert ? Object.entries(M).map(([id, m]) => ({ id, nom: m.nom, type: m.type, durees: m.durees })) : [] });
  if (!ouvert) return json(req, { error: "not_configured" }, 503);
  const fal = (chemin: string, o: RequestInit = {}) => fetch("https://queue.fal.run/" + chemin, { ...o, signal: AbortSignal.timeout(30000), headers: { Authorization: "Key " + cle, "Content-Type": "application/json" } });
  try {
    if (b?.op === "prix" || b?.op === "lancer") {
      const x = demande(b); if (!x) return json(req, { error: "bad_request" }, 400);
      if (b.op === "prix") return json(req, { prix: x.prix, duree: x.d.duree });
      if (b.accord !== x.prix) return json(req, { error: "price_changed", prix: x.prix }, 409); // le client a vu et accepté ce prix exact
      const t = x.m.type; if (!(await hit(w, "studio-" + t, MAX_JOUR[t], MAX_JOUR[t]))) return json(req, { error: "rate_limited" }, 429);
      const r = await fal(x.m.url(x.d), { method: "POST", body: JSON.stringify(x.m.corps(x.d)) });
      if (!r.ok) { console.error("fal", b.modele, r.status, (await r.text()).slice(0, 200)); if (r.status === 401 || r.status === 403) await evt("studio_refus", "fal " + r.status); return json(req, { error: r.status === 401 || r.status === 403 ? "no_credit" : "studio_error" }, 502) }
      const suivi = String((await r.json())?.response_url || "").replace("https://queue.fal.run/", "");
      return SUIVI.test(suivi) ? json(req, { suivi, prix: x.prix }) : json(req, { error: "studio_error" }, 502);
    }
    if (b?.op === "suivre" || b?.op === "fichier") {
      const s = String(b.suivi || ""); if (!SUIVI.test(s)) return json(req, { error: "bad_request" }, 400);
      if (b.op === "suivre") { const r = await fal(s + "/status"); if (!r.ok) return json(req, { error: "studio_error" }, 502); const e = await r.json(); return json(req, { fini: e.status === "COMPLETED", echec: !!e.error }) }
      const r = await fal(s); if (!r.ok) return json(req, { error: "studio_error" }, 502);
      const o = await r.json(), u = String(o?.video?.url || o?.images?.[0]?.url || o?.audio?.url || "");
      let hote = ""; try { const x = new URL(u); if (x.protocol === "https:") hote = x.hostname } catch { /* adresse illisible */ }
      if (!/(^|\.)fal\.media$/.test(hote)) { console.error("fal_hote", hote); return json(req, { error: "studio_error" }, 502) }
      const f = await fetch(u, { redirect: "error", signal: AbortSignal.timeout(60000) }); if (!f.ok) return json(req, { error: "studio_error" }, 502);
      const h = new Headers(cors(req)); h.set("Content-Type", f.headers.get("content-type") || "application/octet-stream"); return new Response(f.body, { headers: h });
    }
  } catch (e) { console.error("studio", String(e)); return json(req, { error: "studio_error" }, 502) }
  return json(req, { error: "bad_request" }, 400);
}
if (typeof Deno.serve === "function") Deno.serve(handler);
