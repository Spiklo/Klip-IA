import { cors, hit, json, member, evt } from "./common.ts";
// Fichiers autorisés à passer par le proxy (vidéos, photos, musiques, sons)
const OK_HOSTS = /^https:\/\/((videos|images)\.pexels\.com|cdn\.pixabay\.com|pixabay\.com\/get|cdn\.freesound\.org|freesound\.org\/data|upload\.wikimedia\.org|([\w-]+\.)?storage\.jamendo\.com|mp3l\.jamendo\.com|ccmixter\.org\/content|images-assets\.nasa\.gov|live\.staticflickr\.com|www\.artic\.edu\/iiif\/2|inaturalist-open-data\.s3\.amazonaws\.com\/photos|farm\d+\.staticflickr\.com|uikdyqgfobcewvcuuzle\.supabase\.co\/storage\/v1\/object\/public\/communaute)\//;
// Clé Pexels refusée (émission de clés en pause chez Pexels) : on la met de côté quelques heures, Pixabay prend le relais
let pexKO = 0;
const clean = (v?: string) => (v || "").trim().replace(/^["']|["']$/g, "");
const STOP = new Set(["a","an","the","of","in","on","at","with","and","for","to","by","from","is","her","his","their","its","video","footage","clip","shot","stock","close","up","view"]);
const words = (s: string) => String(s || "").toLowerCase().replace(/[^a-z0-9à-ÿ ]+/g, " ").split(/\s+/).filter(w => w.length > 1 && !STOP.has(w)).map(w => w.replace(/(ies)$/, "y").replace(/(es|s)$/, ""));
// Pertinence : part des mots-clés de la demande retrouvés dans les tags du média
function score(qw: string[], tags: string){
  if (!qw.length) return 0;
  const tw = new Set(words(tags)); let k = 0;
  for (const w of qw) if (tw.has(w) || [...tw].some(t => t.length > 3 && w.length > 3 && (t.startsWith(w) || w.startsWith(t)))) k++;
  return k / qw.length;
}
const SB = () => ({ url: Deno.env.get("SUPABASE_URL")!, key: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! });
async function cacheGet(k: string){
  try {
    const { url, key } = SB();
    const r = await fetch(url + "/rest/v1/klipia_media_cache?select=items,at&k=eq." + encodeURIComponent(k), { headers: { apikey: key, Authorization: "Bearer " + key } });
    const rows = r.ok ? await r.json() : [];
    if (rows[0] && Date.now() - Date.parse(rows[0].at) < 20 * 3600e3) return rows[0].items;
  } catch (_) {}
  return null;
}
async function cachePut(k: string, items: unknown){
  try {
    const { url, key } = SB();
    await fetch(url + "/rest/v1/klipia_media_cache", { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates" }, body: JSON.stringify({ k, items, at: new Date().toISOString() }) });
    // De temps en temps, on retire les recherches périmées pour garder une base légère
    if (Math.random() < .02) await fetch(url + "/rest/v1/klipia_media_cache?at=lt." + new Date(Date.now() - 2 * 864e5).toISOString(), { method: "DELETE", headers: { apikey: key, Authorization: "Bearer " + key } });
  } catch (_) {}
}

// Trafic relayé : 500 Mo par jour et 4 Go sur 30 jours, sous les 5 Go gratuits de Supabase. Compteur en panne : refusé
async function relais(octets: number): Promise<boolean> {
  try {
    const { url, key } = SB();
    const r = await fetch(url + "/rest/v1/rpc/klipia_relais", { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: JSON.stringify({ p_ko: Math.ceil(octets / 1000), p_max_jour: 500_000, p_max_mois: 4_000_000 }), signal: AbortSignal.timeout(5000) });
    if (r.ok) return (await r.json()) === true; console.error("relais_panne", r.status);
  } catch (e) { console.error("relais_panne", String(e)) }
  return false;
}
// Types : videos (clips filmés), effets (animations), photos, images (dessins et illustrations), music, sfx
const estVideo = (t: string) => t === "videos" || t === "effets";
const PAR_PAGE = 60; // Pixabay donne au plus 500 résultats par recherche, soit 8 pages
async function pixabay(pix: string, q: string, type: string, ori: string, page = 1, popular = false, id = ""){
  const extra = (popular ? "&order=popular" : "") + (page > 1 ? `&page=${page}` : "") + (id ? `&id=${encodeURIComponent(id)}` : "");
  if (type === "images" && !id) {
    const [a, b] = await Promise.all(["illustration", "vector"].map(t => pixabayAppel(pix, q, type, ori, extra, t, PAR_PAGE / 2)));
    return a.flatMap((x: any, k: number) => b[k] ? [x, b[k]] : [x]).concat(b.slice(a.length));
  }
  return pixabayAppel(pix, q, type, ori, extra, id ? "all" : "photo", PAR_PAGE);
}
async function pixabayAppel(pix: string, q: string, type: string, ori: string, extra: string, sorte: string, nb: number): Promise<any[]> {
  const api = estVideo(type)
    ? `https://pixabay.com/api/videos/?key=${pix}&q=${encodeURIComponent(q)}&video_type=${type === "effets" ? "animation" : "film"}&safesearch=true&per_page=${nb}${extra}`
    : `https://pixabay.com/api/?key=${pix}&q=${encodeURIComponent(q)}&image_type=${sorte}&safesearch=true&per_page=${nb}&orientation=${ori === "landscape" ? "horizontal" : ori === "portrait" ? "vertical" : "all"}${extra}`;
  const r = await fetch(api); if (!r.ok) throw r.status;
  const d = await r.json();
  if (estVideo(type)) return (d.hits || []).map((v: any) => {
    const f = v.videos?.medium?.url ? v.videos.medium : v.videos?.small?.url ? v.videos.small : v.videos?.large;
    return f?.url && { id: "pb" + v.id, url: f.url, w: f.width, h: f.height, dur: v.duration, poster: f.thumbnail, auteur: v.user || "", page: v.pageURL, source: "Pixabay", tags: v.tags || "" };
  }).filter(Boolean);
  return (d.hits || []).map((p: any) => ({ id: "pb" + p.id, url: p.largeImageURL || p.webformatURL, thumb: p.webformatURL || p.previewURL || "", w: p.imageWidth, h: p.imageHeight, auteur: p.user || "", page: p.pageURL, source: "Pixabay", tags: p.tags || "" })).filter((x: any) => x.url);
}
async function pexels(pex: string, q: string, type: string, ori: string, page = 1){
  const api = type === "videos"
    ? `https://api.pexels.com/videos/search?query=${encodeURIComponent(q)}&orientation=${ori}&per_page=${PAR_PAGE}&page=${page}&size=medium`
    : `https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&orientation=${ori}&per_page=${PAR_PAGE}&page=${page}`;
  const r = await fetch(api, { headers: { Authorization: pex } }); if (!r.ok) throw r.status;
  const d = await r.json();
  const slug = (u: string) => String(u || "").split("/").filter(Boolean).pop()?.replace(/-\d+$/, "").replace(/-/g, " ") || "";
  if (type === "videos") return (d.videos || []).map((v: any) => {
    const files = (v.video_files || []).filter((f: any) => f.file_type === "video/mp4" && f.link);
    files.sort((a: any, b: any) => Math.abs(Math.min(a.width, a.height) - 720) - Math.abs(Math.min(b.width, b.height) - 720));
    const f = files[0];
    return f && { id: "px" + v.id, url: f.link, w: f.width, h: f.height, dur: v.duration, poster: v.image, auteur: v.user?.name || "", page: v.url, source: "Pexels", tags: slug(v.url) };
  }).filter(Boolean);
  return (d.photos || []).map((p: any) => ({ id: "px" + p.id, url: ori === "landscape" ? p.src?.large : p.src?.portrait || p.src?.large, thumb: p.src?.medium || p.src?.tiny || "", w: p.width, h: p.height, auteur: p.photographer || "", page: p.url, source: "Pexels", tags: (p.alt || "") + " " + slug(p.url) })).filter((x: any) => x.url);
}
// Musiques et effets sonores libres (CC0 / domaine public d'abord, puis CC BY avec crédit)
let ovKO = 0, ovTok = "", ovTokExp = 0, ovTokKO = 0;
// Jeton Openverse (identifiants rangés dans le coffre Supabase) : limites bien plus hautes qu'en anonyme
async function ovToken(): Promise<string> {
  if (ovTok && Date.now() < ovTokExp) return ovTok;
  if (Date.now() < ovTokKO) return "";
  ovTokKO = Date.now() + 10 * 60e3;
  try {
    const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const c = await (await fetch(url + "/rest/v1/rpc/klipia_openverse_creds", { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" }, body: "{}" })).json();
    if (!c?.id || !c?.secret) return "";
    const r = await fetch("https://api.openverse.org/v1/auth_tokens/token/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Klip-IA/1.0 (https://spiklo.github.io/Klip-IA/)" }, body: new URLSearchParams({ grant_type: "client_credentials", client_id: c.id, client_secret: c.secret }) });
    if (!r.ok) { console.log("openverse_token", r.status); return "" }
    const d = await r.json();
    if (!d?.access_token) return "";
    ovTok = d.access_token; ovTokExp = Date.now() + Math.max(60, (+d.expires_in || 3600) - 120) * 1000; ovTokKO = 0;
    return ovTok;
  } catch (_) { return "" }
}
async function openverse(q: string, type: string, page = 1){
  if (Date.now() < ovKO) throw 429;
  const cat = type === "music" ? "music" : "sound_effect";
  const len = type === "music" ? "&length=short,medium" : "&length=shortest";
  const get = async (lic: string, large = false) => {
    const adr = `https://api.openverse.org/v1/audio/?q=${encodeURIComponent(q)}${large ? "" : `&category=${cat}${len}`}&license=${lic}&page_size=20&page=${page}&mature=false`;
    const tok = await ovToken(), h: Record<string, string> = { "User-Agent": "Klip-IA/1.0 (https://spiklo.github.io/Klip-IA/)" };
    if (tok) h.Authorization = "Bearer " + tok;
    let r = await fetch(adr, { headers: h });
    if (tok && (r.status === 401 || r.status === 403)) { console.log("openverse_auth", r.status); ovTok = ""; ovTokKO = Date.now() + 10 * 60e3; delete h.Authorization; r = await fetch(adr, { headers: h }) }
    if (r.status === 429) ovKO = Date.now() + 90e3;
    if (!r.ok) throw r.status;
    const d = await r.json();
    return (d.results || []).filter((a: any) => a.url && OK_HOSTS.test(a.url) && (!a.duration || (type === "music" ? a.duration >= (large ? 15000 : 20000) && a.duration <= 600000 : a.duration <= (large ? 30000 : 6000))))
      .map((a: any) => ({ id: "ov" + a.id, url: a.url, dur: a.duration ? a.duration / 1000 : 0, titre: a.title || "", auteur: a.creator || "", page: a.foreign_landing_url || "", source: ({ wikimedia_audio: "Wikimedia", freesound: "Freesound", jamendo: "Jamendo", ccmixter: "ccMixter", europeana: "Europeana" } as Record<string, string>)[a.source] || String(a.source || "Openverse").replace(/_/g, " ").replace(/^./, (c: string) => c.toUpperCase()), licence: (a.license || "").toUpperCase(), credit: a.license !== "cc0" && a.license !== "pdm", tags: (a.tags || []).map((t: any) => t.name).join(" ") + " " + (a.title || "") }));
  };
  let items = await get("cc0,pdm");
  if (items.length < 4 && Date.now() >= ovKO) { try { items = items.concat(await get("by")) } catch (_) {} }
  if (items.length < 4 && Date.now() >= ovKO) { try { items = items.concat(await get("cc0,pdm,by", true)) } catch (_) {} }
  return items;
}

// NASA (sans clé) : photos et vidéos du domaine public
async function nasa(q: string, type: string, page = 1){
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 7000);
  try {
    const r = await fetch(`https://images-api.nasa.gov/search?q=${encodeURIComponent(q)}&media_type=${type === "videos" ? "video" : "image"}&page_size=${type === "videos" ? 8 : 20}&page=${page}`, { signal: ctl.signal });
    if (!r.ok) throw r.status;
    const its = ((await r.json())?.collection?.items || []).slice(0, type === "videos" ? 6 : 20);
    const out = await Promise.all(its.map(async (it: any) => {
      const d = it.data?.[0] || {}, th = (it.links || []).find((l: any) => l.rel === "preview")?.href || "";
      let url = "";
      if (type === "videos") { try { const m = await (await fetch(it.href, { signal: ctl.signal })).json(); url = (m || []).find((u: string) => /~mobile\.mp4$/.test(u)) || (m || []).find((u: string) => /~(medium|small)\.mp4$/.test(u)) || "" } catch (_) {} }
      else url = th.replace("~thumb.", "~medium.");
      url = String(url).replace(/^http:/, "https:").replace(/ /g, "%20");
      return url && OK_HOSTS.test(url) && { id: "na" + d.nasa_id, url, poster: th, thumb: th, auteur: "NASA", page: "https://images.nasa.gov/details/" + d.nasa_id, source: "NASA", licence: "Domaine public", credit: false, tags: (d.title || "") + " " + (d.keywords || []).join(" "), titre: d.title || "" };
    }));
    return out.filter(Boolean);
  } finally { clearTimeout(t) }
}

// Openverse images (Flickr, Wikimedia… licences libres)
async function ovImages(q: string, ori: string, page = 1, dessin = false){
  if (Date.now() < ovKO) throw 429;
  const tok = await ovToken(), h: Record<string, string> = { "User-Agent": "Klip-IA/1.0 (https://spiklo.github.io/Klip-IA/)" };
  if (tok) h.Authorization = "Bearer " + tok;
  const r = await fetch(`https://api.openverse.org/v1/images/?q=${encodeURIComponent(q)}&license=cc0,pdm,by&page_size=20&page=${page}${dessin ? "&category=illustration" : ""}&mature=false${ori === "portrait" ? "&aspect_ratio=tall" : ori === "landscape" ? "&aspect_ratio=wide" : ""}`, { headers: h });
  if (r.status === 429) ovKO = Date.now() + 90e3;
  if (!r.ok) throw r.status;
  return ((await r.json()).results || []).filter((a: any) => a.url && OK_HOSTS.test(a.url)).map((a: any) => ({ id: "oi" + a.id, url: a.url, thumb: a.thumbnail || a.url, w: a.width, h: a.height, auteur: a.creator || "", page: a.foreign_landing_url || "", source: a.source === "flickr" ? "Flickr" : a.source === "wikimedia" ? "Wikimedia" : String(a.source || "Openverse"), licence: (a.license || "").toUpperCase(), credit: a.license !== "cc0" && a.license !== "pdm", tags: (a.tags || []).map((t: any) => t.name).join(" ") + " " + (a.title || ""), titre: a.title || "" }));
}

// Lecture d'une banque sans clé, abandonnée au bout de 6 secondes pour ne jamais ralentir la recherche
async function lire(adr: string): Promise<any> {
  const r = await fetch(adr, { signal: AbortSignal.timeout(6000) });
  if (!r.ok) throw r.status;
  return await r.json();
}
// Art Institute of Chicago (sans clé) : tableaux, estampes et dessins du domaine public
const ART = new Set(["Painting", "Print", "Drawing and Watercolor"]);
const ART_NON = /\b(nudes?|naked|erotic\w*|sexual\w*|death|dead|corpse|crucifixion|execution|suicide|murder|torture|beheading)\b/i;
async function artic(q: string, page = 1){
  const d = await lire(`https://api.artic.edu/api/v1/artworks/search?q=${encodeURIComponent(q)}&limit=100&page=${page}&fields=id,title,image_id,artist_title,is_public_domain,term_titles,artwork_type_title,thumbnail`);
  return (d.data || []).filter((a: any) => a.is_public_domain && /^[\w-]+$/.test(a.image_id || "") && ART.has(a.artwork_type_title) && !ART_NON.test([a.title, a.thumbnail?.alt_text, ...(a.term_titles || [])].join(" "))).map((a: any) => {
    const img = (l: number) => `https://www.artic.edu/iiif/2/${a.image_id}/full/${l},/0/default.jpg`;
    return { id: "ai" + a.id, url: img(843), thumb: img(400), w: a.thumbnail?.width, h: a.thumbnail?.height, auteur: a.artist_title || "", page: "https://www.artic.edu/artworks/" + a.id, source: "Musée de Chicago", licence: "Domaine public", credit: false, tags: (a.title || "") + " " + (a.term_titles || []).join(" "), titre: a.title || "", _o: .2 };
  });
}
// iNaturalist (sans clé) : photos CC0 d'animaux et de plantes. Le nom de l'espèce doit finir par les mots cherchés
// (« cat » garde « Domestic Cat » mais écarte « Cat Flea ») ; les animaux morts sont écartés.
async function inaturalist(q: string, page = 1){
  const qw = words(q); if (!qw.length || qw.length > 3) return [];
  const d = await lire(`https://api.inaturalist.org/v2/observations?taxon_name=${encodeURIComponent(q)}&photo_license=cc0&photos=true&quality_grade=research&without_term_value_id=19&order_by=votes&per_page=100&page=${page}&fields=(id:!t,uri:!t,user:(login:!t),taxon:(preferred_common_name:!t,name:!t),photos:(id:!t,url:!t,license_code:!t))`);
  const nb: Record<string, number> = {}; // au plus 8 photos par espèce, pour varier
  return (d.results || []).map((o: any) => {
    const nom = o.taxon?.preferred_common_name || o.taxon?.name || "", ph = (o.photos || []).find((x: any) => x.license_code === "cc0" && /\/square\.\w+$/.test(x.url || ""));
    if (!ph || words(nom).slice(-qw.length).join(" ") !== qw.join(" ")) return null;
    const img = (t: string) => ph.url.replace(/\/square\./, `/${t}.`);
    if (!OK_HOSTS.test(ph.url) || (nb[nom] = (nb[nom] || 0) + 1) > 8) return null;
    return { id: "in" + ph.id, url: img("large"), thumb: img("medium"), auteur: o.user?.login || "", page: o.uri || "", source: "iNaturalist", licence: "CC0", credit: false, tags: nom + " " + (o.taxon?.name || ""), titre: nom, _o: .2 };
  }).filter(Boolean);
}

// Communauté Klip-IA : fichiers partagés par les membres
async function communaute(type: string, mots: string[]){
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const ws = [...new Set(mots.map(w => w.replace(/[^\p{L}\p{N}]/gu, "")).filter(w => w.length > 2))].slice(0, 6);
  if (!ws.length) return [];
  const or = ws.flatMap(w => [`titre.ilike.*${w}*`, `tags.ilike.*${w}*`]).join(",");
  const r = await fetch(`${url}/rest/v1/klipia_partages?select=id,titre,tags,pseudo,chemin,duree&type=eq.${type}&masque=eq.false&or=(${encodeURIComponent(or)})&order=created_at.desc&limit=20`, { headers: { apikey: key, Authorization: "Bearer " + key } });
  if (!r.ok) throw r.status;
  return (await r.json()).map((a: any) => { const f = `${url}/storage/v1/object/public/communaute/${a.chemin}`; return { id: "km" + a.id, pid: a.id, url: f, poster: type === "photos" ? f : "", thumb: type === "photos" ? f : "", dur: a.duree || 0, titre: a.titre, auteur: a.pseudo || "Membre Klip-IA", page: "", source: "Communauté", licence: "Partage Klip-IA", credit: false, tags: a.titre + " " + a.tags } });
}

// Jamendo (clé gratuite JAMENDO_CLIENT_ID) : musiques sous licence Creative Commons, crédit à citer
async function jamendo(id: string, q: string, page = 1){
  const r = await fetch(`https://api.jamendo.com/v3.0/tracks/?client_id=${encodeURIComponent(id)}&format=json&limit=50&offset=${(page - 1) * 50}&audioformat=mp32&search=${encodeURIComponent(q)}&order=relevance`);
  if (!r.ok) throw r.status;
  const d = await r.json();
  if (d?.headers?.status && d.headers.status !== "success") throw d.headers.code || "jamendo";
  return (d.results || []).filter((a: any) => a.audio && OK_HOSTS.test(a.audio)).map((a: any) => ({ id: "jm" + a.id, url: a.audio, dur: a.duration || 0, titre: a.name || "", auteur: a.artist_name || "", page: a.shareurl || "", source: "Jamendo", licence: String(a.license_ccurl || "CC").replace(/^https?:\/\/creativecommons\.org\/licenses\//, "CC ").replace(/\/.*$/, "").toUpperCase(), credit: true, tags: (a.name || "") + " " + (a.artist_name || "") + " " + q }));
}

// ccMixter (sans clé) : musiques Creative Commons, crédit à citer
async function ccmixter(q: string, page = 1){
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(`https://ccmixter.org/api/query?f=json&limit=20&offset=${(page - 1) * 20}&sort=rank&search=${encodeURIComponent(q)}`, { signal: ctl.signal });
    if (!r.ok) throw r.status;
    const d = await r.json();
    return (Array.isArray(d) ? d : []).map((a: any) => {
      const f = (a.files || []).find((x: any) => /\.mp3$/i.test(x.download_url || x.file_name || "")); const url = String(f?.download_url || "").replace(/^http:/, "https:");
      const dur = f?.file_format_info?.ps ? String(f.file_format_info.ps).split(":").reduce((s: number, x: string) => s * 60 + (+x || 0), 0) : 0;
      return url && OK_HOSTS.test(url) && { id: "cc" + a.upload_id, url, dur, titre: a.upload_name || "", auteur: a.user_real_name || a.user_name || "", page: a.file_page_url || "", source: "ccMixter", licence: /noncommercial/i.test(a.license_name || "") ? "CC BY-NC" : /attribution/i.test(a.license_name || "") ? "CC BY" : /zero|public/i.test(a.license_name || "") ? "CC0" : "CC", credit: true, tags: (a.upload_tags || "") + " " + (a.upload_name || "") };
    }).filter(Boolean);
  } finally { clearTimeout(t) }
}

// Freesound (clé gratuite FREESOUND_API_KEY) : effets sonores et boucles musicales CC0
async function freesound(fs: string, q: string, type: string, page = 1){
  const dur = type === "music" ? "duration:[20 TO 300]" : "duration:[0 TO 15]";
  const f = encodeURIComponent(`license:("Creative Commons 0" OR "Attribution") ${dur}`);
  const r = await fetch(`https://freesound.org/apiv2/search/text/?query=${encodeURIComponent(q + (type === "music" ? " music" : ""))}&filter=${f}&fields=id,name,previews,duration,username,url,tags,license&page_size=60&page=${page}&sort=score&token=${fs}`);
  if (!r.ok) throw r.status;
  const d = await r.json();
  return (d.results || []).map((a: any) => { const url = a.previews?.["preview-hq-mp3"] || a.previews?.["preview-lq-mp3"]; return url && { id: "fs" + a.id, url, dur: a.duration || 0, titre: a.name || "", auteur: a.username || "", page: a.url || "", source: "Freesound", licence: /zero|publicdomain/i.test(a.license || "") ? "CC0" : "CC BY", credit: !/zero|publicdomain/i.test(a.license || ""), tags: (a.tags || []).join(" ") + " " + (a.name || "") } }).filter(Boolean);
}

// Stickers : Iconify (sans clé), limité aux collections en couleur dont la licence permet l'usage commercial
const STICKERS: Record<string, [string, string, boolean]> = {
  "fluent-emoji": ["Fluent (Microsoft)", "MIT", false], "fluent-emoji-flat": ["Fluent plat (Microsoft)", "MIT", false], "noto": ["Noto (Google)", "Apache 2.0", false],
  "flat-color-icons": ["Flat Color Icons", "MIT", false], "meteocons": ["Meteocons", "MIT", false], "circle-flags": ["Circle Flags", "MIT", false],
  "twemoji": ["Twemoji", "CC BY 4.0", true], "streamline-emojis": ["Streamline Emojis", "CC BY 4.0", true], "streamline-ultimate-color": ["Streamline", "CC BY 4.0", true],
};
async function stickers(q: string, page = 1){
  const r = await fetch(`https://api.iconify.design/search?query=${encodeURIComponent(q)}&prefixes=${Object.keys(STICKERS).join(",")}&limit=120&start=${(page - 1) * 120}`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw r.status;
  const noms: string[] = ((await r.json()).icons || []).map(String), tous = new Set(noms);
  return noms.filter(n => /^[a-z0-9-]+:[a-z0-9-]+$/.test(n) && STICKERS[n.split(":")[0]])
    // Une seule couleur de peau par dessin
    .filter(n => { const base = n.replace(/-(medium-light|medium-dark|light|medium|dark)(-skin-tone)?$/, ""); return base === n || !tous.has(base) })
    .map(n => { const [p, nom] = n.split(":"), [source, licence, credit] = STICKERS[p], u = `https://api.iconify.design/${p}/${nom}.svg?height=`; return { id: "ic" + n, url: u + 512, thumb: u + 96, titre: nom.replace(/-/g, " "), auteur: "", page: `https://icon-sets.iconify.design/${p}/${nom}/`, source, licence, credit, tags: nom.replace(/-/g, " ") } });
}

// Traduction des recherches en anglais (les banques de médias sont surtout indexées en anglais)
const trads = new Map<string, string>();
// null : traduction impossible pour l'instant, la recherche se fait avec les mots d'origine et n'est pas gardée en cache
async function enAnglais(q: string, type = "videos"): Promise<string | null> {
  if (q.length < 2) return q;
  const tk = type + "|" + q; if (trads.has(tk)) return trads.get(tk)!;
  const key = (Deno.env.get("ANTHROPIC_API_KEY") || "").trim(); if (!key) return null;
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
    // Sans réflexion : elle est comptée dans max_tokens et pouvait vider la réponse, la recherche partait alors en français
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", signal: ctl.signal, headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: "claude-haiku-5-5", max_tokens: 300, thinking: { type: "disabled" }, messages: [{ role: "user", content: (type === "music"
        ? "A user wants royalty-free music for a short video and typed this search (any language). If it names a famous song, film soundtrack or artist, describe its musical style instead (genre, mood, instruments). Reply with 2 to 4 simple English words for a music library search engine, no commas, no punctuation, nothing else.\n\n"
        : type === "sfx"
        ? "A user wants a free sound effect for a short video and typed this search (any language). Reply with 1 to 3 simple English words naming the concrete sound for a sound-effects search engine (for a theme, pick its most typical sound), no commas, no punctuation, nothing else.\n\n"
        : type === "stickers"
        ? "Translate this sticker search (any language) into 1 simple English noun for an icon search engine. No punctuation, nothing else.\n\n"
        : "Translate this stock video or photo search (any language) into 1 to 3 simple English words describing what should be visible, for a search engine. No commas, no punctuation, nothing else.\n\n") + q }] }) });
    clearTimeout(t);
    if (!r.ok) { console.log("traduction", r.status); return null }
    const d = await r.json(); const en = String((d?.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join(" ")).split(/[,;\n]/)[0].replace(/["'.]/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 5).join(" ").slice(0, 60);
    if (en) { trads.set(tk, en); if (trads.size > 500) trads.clear(); return en }
    console.log("traduction vide", d?.stop_reason || "");
  } catch (e) { console.log("traduction", String(e).slice(0, 80)) }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  const u = new URL(req.url);
  const proxy = u.searchParams.get("proxy");
  if (proxy){
    if (!OK_HOSTS.test(proxy)) return json(req, { error: "forbidden" }, 403);
    const h: Record<string, string> = {}; const rg = req.headers.get("range"); if (rg) h.range = rg;
    // Vidéo Pixabay : la version légère d'abord (environ trois fois moins de trafic), l'originale si elle n'existe pas
    const leger = proxy.replace(/^(https:\/\/cdn\.pixabay\.com\/video\/.+)_(large|medium)\.mp4/, "$1_small.mp4");
    let r = await fetch(leger, { headers: h }); if (!r.ok && leger !== proxy) { await r.body?.cancel(); r = await fetch(proxy, { headers: h }) }
    if (r.ok && !(await relais(Number(r.headers.get("content-length")) || 5e6))) { await r.body?.cancel(); return json(req, { error: "trafic" }, 429) }
    const out = new Headers(cors(req));
    for (const k of ["content-type", "content-length", "content-range", "accept-ranges"]) { const v = r.headers.get(k); if (v) out.set(k, v) }
    out.set("Cache-Control", "public, max-age=86400");
    return new Response(r.body, { status: r.status, headers: out });
  }
  const pix = clean(Deno.env.get("PIXABAY_API_KEY")), pex = clean(Deno.env.get("PEXELS_API_KEY"));
  let q = (u.searchParams.get("q") || "").slice(0, 90).trim();
  // Parcourir Pixabay comme sur pixabay.com/videos (populaires, page par page), sans recherche
  if (!q && u.searchParams.get("parcourir") === "1") {
    const tp0 = ["photos", "images", "effets"].includes(u.searchParams.get("type") || "") ? u.searchParams.get("type")! : "videos", page = Math.min(8, Math.max(1, +(u.searchParams.get("page") || 1)));
    const ori0 = ["portrait", "landscape", "square"].includes(u.searchParams.get("orientation") || "") ? u.searchParams.get("orientation")! : "portrait";
    const w0 = await member(req); if (!w0) return json(req, { error: "login_required" }, 401);
    if (!(await hit(w0, "media", 300, 3000))) return json(req, { error: "rate_limited" }, 429);
    const pix0 = clean(Deno.env.get("PIXABAY_API_KEY")); if (!pix0) return json(req, { error: "not_configured" }, 503);
    const pid = (u.searchParams.get("pid") || "").replace(/\D/g, "").slice(0, 12);
    const ck0 = pid ? `pixabay-id|${tp0}|${pid}` : `parcourir2|${tp0}|${ori0}|${page}`;
    let it0: any[] | null = await cacheGet(ck0);
    if (!it0) { try { it0 = await pixabay(pix0, "", tp0, pid ? "all" : ori0, pid ? 1 : page, !pid, pid) } catch (e) { return json(req, { error: "media_error", status: [String(e)] }, 502) } if (it0.length) await cachePut(ck0, it0) }
    return json(req, { items: it0, page });
  }
  if (!q) return json(req, { error: "bad_request" }, 400);
  const tp = u.searchParams.get("type") || "";
  const type = ["photos", "images", "effets", "music", "sfx", "stickers"].includes(tp) ? tp : "videos";
  const ori = ["portrait", "landscape", "square"].includes(u.searchParams.get("orientation") || "") ? u.searchParams.get("orientation")! : "portrait";
  const n = Math.min(150, Math.max(1, +(u.searchParams.get("n") || 10)));
  const page = Math.min(8, Math.max(1, Math.floor(+(u.searchParams.get("page") || 1)) || 1));
  const dejaAnglais = u.searchParams.get("tr") === "0"; // thèmes du site et pages suivantes : pas de traduction à payer
  const w = await member(req);
  if (!w) return json(req, { error: "login_required" }, 401);
  if (!(await hit(w, "media", 300, 3000))) return json(req, { error: "rate_limited" }, 429);
  let qw = words(q);
  const ck = "v8|" + type + "|" + (type === "music" || type === "sfx" || type === "stickers" ? "" : ori) + "|" + page + (dejaAnglais ? "|en|" : "|") + qw.join(" ");
  let items: any[] | null = await cacheGet(ck), pixKO = false, traduit = true;
  if (!items) {
    const errs: unknown[] = []; let tent = 0;
    const qo = q, en = dejaAnglais ? q : await enAnglais(q, type); traduit = en !== null; if (!dejaAnglais && en) q = en.split(/[,;]/)[0].replace(/\b(royalty[- ]free|no copyright|free|instrumental|background)\b/gi, " ").replace(/\s+/g, " ").trim() || q; if (q !== qo) qw = words(q);
    if (type === "stickers") { tent = 1; items = await stickers(q, page).catch(e => { errs.push("iconify " + e); return [] }) }
    else if (type === "music" || type === "sfx") {
      const fs = clean(Deno.env.get("FREESOUND_API_KEY"));
      items = [];
      const jm = clean(Deno.env.get("JAMENDO_CLIENT_ID"));
      tent = 1 + (fs ? 1 : 0) + (jm && type === "music" ? 1 : 0);
      if (jm && type === "music") { try { items = items.concat(await jamendo(jm, q, page)) } catch (e) { errs.push("jamendo " + e) } }
      const [ov, cm] = await Promise.all([
        openverse(q, type, page).catch(e => { errs.push("openverse " + e); return [] }),
        type === "music" ? ccmixter(q, page).catch(e => { errs.push("ccmixter " + e); return [] }) : [],
      ]);
      items = items.concat(ov, cm); if (type === "music") tent++;
      if (fs) { try { items = items.concat(await freesound(fs, q, type, page)) } catch (e) { errs.push("freesound " + e) } }
      // Trois mots exacts ne donnent presque rien (« disco funk groovy » : un seul extrait) : on ajoute les deux premiers mots, puis le genre seul
      const mots = q.split(" "), chansons = () => items!.filter(x => !x.dur || x.dur >= 45).length;
      if (type === "music" && page === 1) for (const court of [...new Set([mots.slice(0, 2).join(" "), mots[0]])]) {
        if (court === q || chansons() >= 12) continue;
        const plus = await Promise.all([fs ? freesound(fs, court, type).catch(e => { errs.push("freesound " + e); return [] }) : [], jm ? jamendo(jm, court).catch(() => []) : [], fs || jm ? [] : openverse(court, type).catch(() => [])]);
        items = items.concat(...plus);
      }
      if (qo !== q) { try { items = (await openverse(qo, type, page)).concat(items) } catch (_) {} }
    } else {
      if (!pix && !pex) return json(req, { error: "not_configured" }, 503);
      const pexOk = !!pex && Date.now() > pexKO && (type === "videos" || type === "photos");
      tent = (pix ? 1 : 0) + (pexOk ? 1 : 0);
      const nasaOk = type === "videos" || type === "photos", ovOk = type === "photos" || type === "images";
      tent += (nasaOk ? 1 : 0) + (ovOk ? 2 : 0); // Openverse, plus iNaturalist (photos) ou le musée (images)
      const res = await Promise.all([
        nasaOk ? nasa(q, type, page).catch(e => { errs.push("nasa " + e); return [] }) : [],
        ovOk ? ovImages(q, ori, page, type === "images").catch(e => { errs.push("ovimages " + e); return [] }) : [],
        pix ? pixabay(pix, q, type, ori, page).catch(e => { if (e === 400 && page > 1) return []; errs.push(e); if (e === 400 || e === 401 || e === 403) pixKO = true; return [] }) : [],
        pexOk ? pexels(pex, q, type, ori, page).catch(e => { if (e === 401 || e === 403) { pexKO = Date.now() + 6 * 3600e3; console.log("pexels_key_refused", e) } else errs.push(e); return [] }) : [],
        type === "images" ? artic(q, page).catch(e => { errs.push("artic " + e); return [] }) : [],
        type === "photos" ? inaturalist(q, page).catch(e => { errs.push("inaturalist " + e); return [] }) : [],
      ]);
      items = res.flat();
      if (estVideo(type)) {
        const want = (x: any) => ori === "portrait" ? (x.h >= x.w ? 0 : .15) : ori === "landscape" ? (x.w >= x.h ? 0 : .15) : 0;
        items.forEach(x => x._o = want(x));
      }
    }
    if (type === "music") items = items.filter(x => !/ringtone|sonnerie|ring tone|notification|alarm|jingle|sample|loop \d|\bbpm\b|test/i.test((x.titre || "") + " " + (x.tags || "")) && (!x.dur || x.dur >= 25));
    const seen = new Set<string>();
    items = items.filter(x => !seen.has(x.url) && seen.add(x.url)).map(x => { const s = score(qw, x.tags) - (x._o || 0); delete x._o; return { ...x, score: Math.round(s * 100) / 100 } });
    items.sort((a, b) => b.score - a.score);
    if (pixKO) await evt("media_error", "pixabay " + errs.map(String).join(","));
    if (errs.length) console.log("media_errs", type, q, errs.map(String).join(","));
    if (page === 1 && !items.length && errs.length && errs.length >= tent) return json(req, { error: "media_error", status: errs.map(String) }, 502);
    if (items.length && traduit) await cachePut(ck, items);
  }
  // La communauté n'est jamais mise en cache : les nouveaux partages apparaissent tout de suite
  if (page === 1 && type !== "images" && type !== "effets" && type !== "stickers") try { const q0 = (u.searchParams.get("q") || "").slice(0, 90).trim(), cm = await communaute(type, words(q0 + " " + (trads.get(type + "|" + q0) || ""))); if (cm.length) items = [...cm, ...(items || []).filter((x: any) => x.source !== "Communauté")] } catch (e) { console.log("communaute", e) }
  return json(req, { items: (items || []).slice(0, Math.max(n, 30)), q: trads.get(type + "|" + (u.searchParams.get("q") || "").slice(0, 90).trim()) || "" });
});
