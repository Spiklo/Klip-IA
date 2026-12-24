// Lancer : node --experimental-strip-types --test supabase/tests/media.test.mjs
// Aucune vraie banque n'est appelée : toutes les réponses sont simulées.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
let serveur, urls = [], cache, droits, pixabayKO;
const env = { SUPABASE_URL: "http://sb", SUPABASE_SERVICE_ROLE_KEY: "s", PIXABAY_API_KEY: "p", FREESOUND_API_KEY: "f", ANTHROPIC_API_KEY: "a" };
globalThis.Deno = { env: { get: k => env[k] }, serve: f => { serveur = f } };
console.log = () => {};
globalThis.fetch = async (a, o = {}) => {
  const u = String(a); urls.push(u);
  if (u.includes("/auth/v1/user")) return Response.json({ id: "m1" });
  if (u.includes("klipia_members")) return Response.json([{ id: "m1" }]);
  if (u.includes("klipia_hit")) return Response.json(droits);
  if (u.includes("klipia_media_cache")) { if (o.method === "POST") cache.push(JSON.parse(o.body)); return Response.json([]) }
  if (u.includes("anthropic.com")) return Response.json({ content: [{ type: "text", text: "beach" }] });
  if (u.includes("pixabay.com/api/videos")) return pixabayKO ? new Response("", { status: 400 }) : Response.json({ hits: Array.from({ length: 60 }, (_, i) => ({ id: i, duration: 9, tags: "beach", videos: { medium: { url: `https://cdn.pixabay.com/v${i}.mp4`, width: 9, height: 16 } } })) });
  if (u.includes("pixabay.com/api/")) { const t = new URL(u).searchParams.get("image_type"); return Response.json({ hits: Array.from({ length: 3 }, (_, i) => ({ id: t + i, largeImageURL: `https://pixabay.com/get/${t}${i}.png`, tags: "beach" })) }) }
  if (u.includes("freesound.org")) return Response.json({ results: Array.from({ length: 60 }, (_, i) => ({ id: i, name: "whoosh", duration: 2, previews: { "preview-hq-mp3": `https://cdn.freesound.org/${i}.mp3` } })) });
  return Response.json({ results: [], collection: { items: [] } });
};
await import("../functions/klipia-media/index.ts");
const appel = async qs => { const r = await serveur(new Request("http://x/?" + qs, { headers: { authorization: "Bearer t" } })); return { s: r.status, d: await r.json() } };
const vers = h => urls.filter(u => u.includes(h));
beforeEach(() => { urls = []; cache = []; droits = true; pixabayKO = false });

test("vidéos : 60 résultats par page et la page demandée est transmise", async () => {
  const { s, d } = await appel("q=beach&type=videos&tr=0&n=150&page=3");
  assert.equal(s, 200); assert.equal(d.items.length, 60);
  assert.match(vers("pixabay.com/api/videos")[0], /per_page=60.*page=3/);
  assert.equal(vers("anthropic").length, 0, "un thème ne paie pas de traduction");
});
test("effets animés : animations Pixabay seulement", async () => {
  await appel("q=snow&type=effets&tr=0&n=150");
  assert.match(vers("pixabay.com")[0], /video_type=animation/); assert.equal(vers("nasa").length, 0);
});
test("images : illustrations et dessins vectoriels mélangés", async () => {
  const { d } = await appel("q=beach&type=images&tr=0&n=150");
  assert.deepEqual(d.items.map(x => x.id).slice(0, 2).sort(), ["pbillustration0", "pbvector0"]); assert.equal(d.items.length, 6);
});
test("sons : 60 par page, avec la page demandée", async () => {
  const { d } = await appel("q=whoosh&type=sfx&tr=0&n=150&page=2");
  assert.equal(d.items.length, 60); assert.match(vers("freesound.org")[0], /page_size=60&page=2/);
});
test("les choix automatiques du Studio gardent 30 résultats", async () => {
  assert.equal((await appel("q=beach&type=videos&n=20")).d.items.length, 30);
});
test("page trop loin : liste vide, pas d'erreur", async () => {
  pixabayKO = true; const { s, d } = await appel("q=beach&type=effets&tr=0&page=8");
  assert.equal(s, 200); assert.deepEqual(d.items, []);
});
test("le cache distingue le type et la page", async () => {
  await appel("q=beach&type=videos&tr=0&page=2"); await appel("q=beach&type=effets&tr=0&page=2"); await appel("q=beach&type=effets&tr=0");
  assert.equal(new Set(cache.map(c => c.k)).size, 3);
});
test("limite du jour atteinte ou compteur en panne : refus, aucune banque appelée", async () => {
  droits = false; assert.equal((await appel("q=beach&type=images")).s, 429); assert.equal(vers("pixabay").length, 0);
});
test("sans connexion : refus", async () => {
  assert.equal((await serveur(new Request("http://x/?q=beach"))).status, 401);
});
