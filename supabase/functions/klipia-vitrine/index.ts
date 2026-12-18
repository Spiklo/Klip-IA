// Fonction ponctuelle : prépare les vraies photos des catégories de Klip-IA dans le stockage public « vitrine »
const SB = () => ({ url: Deno.env.get("SUPABASE_URL")!, key: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")! });
const clean = (v?: string) => (v || "").trim().replace(/^["']|["']$/g, "");
const CATS: [string, string, string][] = [
  ["coiffure", "hairdresser cutting hair salon", "hairdresser"],
  ["restaurant", "chef plating food restaurant", "chef"],
  ["immobilier", "modern apartment living room interior", "interior"],
  ["artisan", "carpenter woodworking workshop", "carpenter"],
  ["sport", "personal trainer fitness gym", "fitness"],
  ["mode", "fashion boutique clothing store", "fashion"],
  ["boulangerie", "baker bread bakery", "bread"],
  ["beaute", "beautician facial skincare spa", "facial"],
  ["entreprise", "entrepreneur working laptop office", "entrepreneur"],
  ["association", "volunteers charity helping community", "volunteer"],
  ["voyage", "travel woman mountains landscape", "travel"],
  ["mariage", "wedding couple ceremony", "wedding"],
];
Deno.serve(async (req) => {
  const { url, key } = SB();
  const cfg = await fetch(url + "/rest/v1/klipia_cfg?select=v&k=eq.veille_token", { headers: { apikey: key, Authorization: "Bearer " + key } }).then(r => r.json()).catch(() => []);
  if (!cfg?.[0]?.v || req.headers.get("x-veille") !== cfg[0].v) return new Response("forbidden", { status: 403 });
  const pex = clean(Deno.env.get("PEXELS_API_KEY")), pix = clean(Deno.env.get("PIXABAY_API_KEY"));
  const out: any[] = [];
  for (const [slug, q, must] of CATS) {
    const c: any[] = [];
    if (pex) {
      const r = await fetch(`https://api.pexels.com/v1/search?query=${encodeURIComponent(q)}&orientation=portrait&per_page=15`, { headers: { Authorization: pex } });
      if (r.ok) (await r.json()).photos?.forEach((p: any) => c.push({ img: p.src?.portrait || p.src?.large, auteur: p.photographer, page: p.url, source: "Pexels", tags: ((p.alt || "") + " " + p.url).toLowerCase() }));
    }
    if (pix) {
      const r = await fetch(`https://pixabay.com/api/?key=${pix}&q=${encodeURIComponent(q)}&image_type=photo&orientation=vertical&safesearch=true&per_page=15`);
      if (r.ok) (await r.json()).hits?.forEach((p: any) => c.push({ img: p.webformatURL, auteur: p.user, page: p.pageURL, source: "Pixabay", tags: (p.tags || "").toLowerCase() }));
    }
    const best = c.find(x => x.img && x.tags.includes(must)) || c.find(x => x.img);
    if (!best) { out.push({ slug, ok: false }); continue }
    const im = await fetch(best.img); if (!im.ok) { out.push({ slug, ok: false, status: im.status }); continue }
    const up = await fetch(`${url}/storage/v1/object/vitrine/${slug}.jpg`, { method: "POST", headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": im.headers.get("content-type") || "image/jpeg", "x-upsert": "true", "cache-control": "604800" }, body: await im.arrayBuffer() });
    out.push({ slug, ok: up.ok, auteur: best.auteur, source: best.source, page: best.page, tagok: best.tags.includes(must) });
  }
  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
});
