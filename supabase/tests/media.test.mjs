// Lancer : node --experimental-strip-types --test supabase/tests/media.test.mjs
// Aucune vraie banque n'est appelée : toutes les réponses sont simulées.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
let traductions, traducKO, freesoundDe, serveur, relaisOk, relaisCorps, legerKO, urls = [], cache, droits, pixabayKO, inatKO, iconifyKO;
const env = { SUPABASE_URL: "http://sb", SUPABASE_SERVICE_ROLE_KEY: "s", PIXABAY_API_KEY: "p", FREESOUND_API_KEY: "f", ANTHROPIC_API_KEY: "a" };
globalThis.Deno = { env: { get: k => env[k] }, serve: f => { serveur = f } };
console.log = () => {};
globalThis.fetch = async (a, o = {}) => {
  const u = String(a); urls.push(u);
  if (u.includes("/auth/v1/user")) return Response.json({ id: "m1" });
  if (u.includes("klipia_members")) return Response.json([{ id: "m1" }]);
  if (u.includes("klipia_relais")) { relaisCorps = JSON.parse(o.body); return relaisOk === null ? new Response("", { status: 500 }) : Response.json(relaisOk) }
  if (u.startsWith("https://cdn.pixabay.com/video/")) return legerKO && u.includes("_small") ? new Response("", { status: 404 }) : new Response("film", { headers: { "content-length": "4000001", "content-type": "video/mp4" } });
  if (u.includes("klipia_hit")) return Response.json(droits);
  if (u.includes("klipia_media_cache")) { if (o.method === "POST") cache.push(JSON.parse(o.body)); return Response.json([]) }
  if (u.includes("anthropic.com")) { traductions.push(JSON.parse(o.body)); if (traducKO) return traducKO === 500 ? new Response("", { status: 500 }) : Response.json({ stop_reason: "max_tokens", content: [] }) }
  if (u.includes("anthropic.com")) return Response.json({ content: [{ type: "text", text: "beach" }] });
  if (u.includes("pixabay.com/api/videos")) return pixabayKO ? new Response("", { status: 400 }) : Response.json({ hits: Array.from({ length: 60 }, (_, i) => ({ id: i, duration: 9, tags: "beach", videos: { medium: { url: `https://cdn.pixabay.com/v${i}.mp4`, width: 9, height: 16 } } })) });
  if (u.includes("pixabay.com/api/")) { const t = new URL(u).searchParams.get("image_type"); return Response.json({ hits: Array.from({ length: 3 }, (_, i) => ({ id: t + i, largeImageURL: `https://pixabay.com/get/${t}${i}.png`, tags: "beach" })) }) }
  if (freesoundDe && u.includes("freesound.org")) { const q = new URL(u).searchParams.get("query"); return Response.json({ results: (freesoundDe[q] || []).map(([id, name, duration]) => ({ id, name, duration, previews: { "preview-hq-mp3": `https://cdn.freesound.org/${id}.mp3` } })) }) }
  if (u.includes("freesound.org")) return Response.json({ results: Array.from({ length: 60 }, (_, i) => ({ id: i, name: "whoosh", duration: 2, previews: { "preview-hq-mp3": `https://cdn.freesound.org/${i}.mp3` } })) });
  if (u.includes("api.iconify.design")) return iconifyKO ? new Response("", { status: 500 }) : Response.json({ icons: ["fluent-emoji:birthday-cake", "twemoji:cake", "noto:raised-hand", "noto:raised-hand-dark-skin-tone", "noto:horizontal-traffic-light", "openmoji:cake", "noto:x\"><script>"], total: 7 });
  if (u.includes("api.artic.edu")) return Response.json({ data: [
    { id: 1, title: "The Beach", image_id: "aa-1", is_public_domain: true, artwork_type_title: "Painting", term_titles: ["beach"] },
    { id: 2, title: "Protected", image_id: "aa-2", is_public_domain: false, artwork_type_title: "Painting" },
    { id: 3, title: "Bather", image_id: "aa-3", is_public_domain: true, artwork_type_title: "Print", term_titles: ["nudes"] },
    { id: 4, title: "Fragment", image_id: "aa-4", is_public_domain: true, artwork_type_title: "Textile" }] });
  if (u.includes("api.inaturalist.org")) { if (inatKO) return new Response("", { status: 500 }); const o = (id, n, l = "cc0") => ({ uri: "https://www.inaturalist.org/observations/" + id, taxon: { preferred_common_name: n }, photos: [{ id, license_code: l, url: `https://inaturalist-open-data.s3.amazonaws.com/photos/${id}/square.jpg` }] });
    return Response.json({ results: [o(1, "Domestic Cat"), o(2, "Cat Flea"), o(3, "Great Horned Owl"), o(4, "Domestic Cat", "cc-by-nc"), ...Array.from({ length: 12 }, (_, i) => o(10 + i, "Domestic Cat"))] }) }
  return Response.json({ results: [], collection: { items: [] } });
};
await import("../functions/klipia-media/index.ts");
const appel = async qs => { const r = await serveur(new Request("http://x/?" + qs, { headers: { authorization: "Bearer t" } })); return { s: r.status, d: await r.json() } };
const vers = h => urls.filter(u => u.includes(h));
beforeEach(() => { traductions = []; traducKO = 0; freesoundDe = null; relaisOk = true; relaisCorps = null; legerKO = false; urls = []; cache = []; droits = true; pixabayKO = false; inatKO = false; iconifyKO = false });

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
  assert.deepEqual(d.items.map(x => x.id).slice(0, 2).sort(), ["pbillustration0", "pbvector0"]); assert.equal(d.items.filter(x => x.source === "Pixabay").length, 6);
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
test("musée : seulement les œuvres du domaine public, sans nu ni textile, après Pixabay", async () => {
  const { d } = await appel("q=beach&type=images&tr=0&n=150"), m = d.items.filter(x => x.id.startsWith("ai"));
  assert.deepEqual(m.map(x => x.id), ["ai1"]); assert.equal(m[0].url, "https://www.artic.edu/iiif/2/aa-1/full/843,/0/default.jpg"); assert.equal(d.items.at(-1).id, "ai1");
});
test("iNaturalist : photos CC0 de la bonne espèce, 8 au plus par espèce", async () => {
  const m = (await appel("q=cat&type=photos&tr=0&n=150")).d.items.filter(x => x.source === "iNaturalist");
  assert.equal(m.length, 8); assert.ok(m.every(x => x.titre === "Domestic Cat" && x.id !== "in4" && x.url.endsWith("/large.jpg")));
});
test("une nouvelle banque en panne ne bloque pas les autres", async () => {
  inatKO = true; const { s, d } = await appel("q=cat&type=photos&tr=0"); assert.equal(s, 200); assert.ok(d.items.length);
});
test("le relais accepte les nouvelles banques et refuse les autres adresses", async () => {
  const px = async a => (await serveur(new Request("http://x/?proxy=" + encodeURIComponent(a)))).status;
  assert.equal(await px("https://www.artic.edu/iiif/2/aa-1/full/843,/0/default.jpg"), 200);
  assert.equal(await px("https://inaturalist-open-data.s3.amazonaws.com/photos/1/large.jpg"), 200);
  assert.equal(await px("https://www.artic.edu/autre"), 403); assert.equal(await px("https://autre.s3.amazonaws.com/photos/1/large.jpg"), 403);
});

test("stickers : collections autorisées seulement, un seul dessin par couleur de peau, crédit signalé", async () => {
  const { s, d } = await appel("q=cake&type=stickers&tr=0&n=150&page=2");
  assert.equal(s, 200); assert.deepEqual(d.items.map(x => x.id).sort(), ["icfluent-emoji:birthday-cake", "icnoto:horizontal-traffic-light", "icnoto:raised-hand", "ictwemoji:cake"]);
  assert.equal(d.items.find(x => x.id === "ictwemoji:cake").credit, true); assert.equal(d.items.find(x => x.id === "icfluent-emoji:birthday-cake").credit, false);
  assert.match(vers("iconify")[0], /start=120/); assert.equal(vers("pixabay").length + vers("openverse").length + vers("klipia_partages").length, 0);
});
test("stickers : collection en panne, erreur claire et rien en cache", async () => {
  iconifyKO = true; const { s } = await appel("q=cake&type=stickers&tr=0"); assert.equal(s, 502); assert.equal(cache.length, 0);
});
const film = "https://cdn.pixabay.com/video/2020/1/1/12-34_medium.mp4", relayer = u => serveur(new Request("http://x/?proxy=" + encodeURIComponent(u)));
test("relais : version légère, trafic compté", async () => {
  const r = await relayer(film); assert.equal(r.status, 200); assert.equal(await r.text(), "film");
  assert.deepEqual(vers("cdn.pixabay.com"), [film.replace("_medium", "_small")]); assert.deepEqual(relaisCorps, { p_ko: 4001, p_max_jour: 500000, p_max_mois: 4000000 });
});
test("relais : l'originale si la version légère manque", async () => { legerKO = true; assert.equal((await relayer(film)).status, 200); assert.equal(vers("cdn.pixabay.com")[1], film) });
test("relais : limite atteinte ou compteur en panne, refusé", async () => { for (relaisOk of [false, null]) assert.equal((await relayer(film)).status, 429) });
// Chaque recherche a ses propres mots : une traduction réussie est gardée en mémoire par la fonction
for (const [type, q] of [["videos", "boulanger pétrit"], ["photos", "salon de coiffure"], ["images", "dessin de gâteau"], ["effets", "confettis dorés"], ["stickers", "gâteau"], ["music", "musique joyeuse"], ["sfx", "applaudissements"]]) {
  test("traduction sans réflexion, réponse entière : " + type, async () => {
    const { s, d } = await appel(`q=${encodeURIComponent(q)}&type=${type}&n=150`); assert.equal(s, 200); assert.equal(d.q, "beach");
    assert.equal(traductions.length, 1); assert.deepEqual(traductions[0].thinking, { type: "disabled" }); if (type !== "music") assert.equal(cache.length, 1); // musique : le faux son de 2 s est écarté
  });
  test("traduction vide ou en panne : recherche faite, rien gardé en cache : " + type, async () => {
    for (traducKO of [500, 200]) { const { s, d } = await appel(`q=${encodeURIComponent(q + " encore")}&type=${type}&n=150`); assert.equal(s, 200); assert.equal(d.q, ""); }
    assert.equal(traductions.length, 2, "réessayée la fois suivante"); assert.equal(cache.length, 0);
  });
}
test("musique : trois mots presque introuvables, le genre seul complète", async () => {
  freesoundDe = { "disco funk groovy music": [[1, "disco funk groovy", 25.8]], "disco funk music": [[2, "disco funk", 120], [1, "disco funk groovy", 25.8]], "disco music": [[3, "disco", 90]] };
  const { d } = await appel("q=disco%20funk%20groovy&type=music&tr=0&n=60"); assert.deepEqual(d.items.map(x => x.id), ["fs1", "fs2", "fs3"]);
  urls = []; await appel("q=piano&type=music&tr=0&n=60"); assert.equal(vers("freesound.org").length, 1, "un seul mot : une seule demande");
});
