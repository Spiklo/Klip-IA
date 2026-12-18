// Renouvelle chaque jour les photos de KLIP-IA CATÉGORIES avec les nouveautés de Pixabay (et Pexels)
const SB = () => ({ url: Deno.env.get("SUPABASE_URL")!, key: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! });
const clean = (v?: string) => (v || "").trim().replace(/^["']|["']$/g, "");
const CATS: [string, string, string][] = [
  ["coiffure", "hairdresser salon", "hair"],
  ["restaurant", "chef cooking restaurant", "chef"],
  ["immobilier", "living room interior", "interior"],
  ["artisan", "carpenter craftsman workshop", "work"],
  ["sport", "fitness workout gym", "fitness"],
  ["mode", "fashion clothing store", "fashion"],
  ["boulangerie", "bakery bread", "bread"],
  ["beaute", "beauty salon facial spa", "spa"],
  ["entreprise", "business woman office laptop", "office"],
  ["association", "volunteers helping community", "volunteer"],
  ["voyage", "travel landscape mountains", "travel"],
  ["mariage", "wedding couple", "wedding"],
];
const shuffle = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
Deno.serve(async (req) => {
  const { url, key } = SB();
  const H = { apikey: key, Authorization: "Bearer " + key };
  const cfg = await fetch(url + "/rest/v1/klipia_cfg?select=v&k=eq.veille_token", { headers: H }).then(r => r.json()).catch(() => []);
  if (!cfg?.[0]?.v || req.headers.get("x-veille") !== cfg[0].v) return new Response("forbidden", { status: 403 });
  const pex = clean(Deno.env.get("PEXELS_API_KEY")), pix = clean(Deno.env.get("PIXABAY_API_KEY"));
  // Photos déjà montrées : on ne les reprend pas
  const old: any = await fetch(`${url}/storage/v1/object/public/vitrine/vitrine.json?t=${Date.now()}`).then(r => r.ok ? r.json() : {}).catch(() => ({}));
  const deja = new Set<string>([...(old.deja || [])]);
  const out: Record<string, unknown> = {};
  for (const [slug, q, must] of CATS) {
    const c: any[] = [];
    if (pix) {
      // Nouveautés d'abord (order=latest), puis les plus appréciées en secours
      for (const order of ["latest", "popular"]) {
        const r = await fetch(`https://pixabay.com/api/?key=${pix}&q=${encodeURIComponent(q)}&image_type=photo&orientation=vertical&safesearch=true&editors_choice=false&order=${order}&per_page=40`);
        if (r.ok) (await r.json()).hits?.forEach((p: any) => c.push({ id: "pb" + p.id, img: p.webformatURL, auteur: p.user, page: p.pageURL, source: "Pixabay", tags: (p.tags || "").toLowerCase(), likes: p.likes || 0, w: p.webformatWidth, h: p.webformatHeight, order }));
      }
    }
    if (pex) {
      const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&orientation=portrait&per_page=20&page=${1 + Math.floor(Math.random() * 3)}`, { headers: { Authorization: pex } });
      if (r.ok) (await r.json()).photos?.forEach((p: any) => c.push({ id: "px" + p.id, img: p.src?.portrait, auteur: p.photographer, page: p.url, source: "Pexels", tags: ((p.alt || "") + " " + p.url).toLowerCase(), likes: 5, order: "pexels" }));
    }
    const bons = c.filter(x => x.img && x.tags.includes(must) && !deja.has(x.id) && (!x.w || x.h > x.w));
    // Une nouveauté de qualité si possible, sinon une autre photo pertinente jamais montrée
    const nouv = shuffle(bons.filter(x => x.order === "latest" && x.likes >= 3));
    const choix = nouv[0] || shuffle(bons)[0] || c.find(x => x.img && x.tags.includes(must));
    if (!choix) { out[slug] = old[slug] || null; continue }
    const im = await fetch(choix.img); if (!im.ok) { out[slug] = old[slug] || null; continue }
    const up = await fetch(`${url}/storage/v1/object/vitrine/${slug}.jpg`, { method: "POST", headers: { ...H, "Content-Type": im.headers.get("content-type") || "image/jpeg", "x-upsert": "true", "cache-control": "3600" }, body: await im.arrayBuffer() });
    if (!up.ok) { out[slug] = old[slug] || null; continue }
    deja.add(choix.id);
    out[slug] = { auteur: choix.auteur, source: choix.source, page: choix.page };
  }
  const v = Date.now();
  const doc = { maj: new Date(v).toISOString(), v, ...out, deja: [...deja].slice(-600) };
  await fetch(`${url}/storage/v1/object/vitrine/vitrine.json`, { method: "POST", headers: { ...H, "Content-Type": "application/json", "x-upsert": "true", "cache-control": "300" }, body: JSON.stringify(doc) });
  return new Response(JSON.stringify({ maj: doc.maj, cats: Object.keys(out).filter(k => out[k]).length }), { headers: { "Content-Type": "application/json" } });
});
