// Lancer : node --experimental-strip-types --test supabase/tests/studio.test.mjs
// Aucun service payant n'est appelé : fal.ai et la base sont simulés.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
let env, membres, compteur, appels, membre;
globalThis.Deno = { env: { get: k => env[k] } }; console.error = () => {};
const { handler } = await import(new URL("../functions/klipia-studio/index.ts", import.meta.url)), IMG = "data:image/jpeg;base64,AAAA", ID = "11111111-2222-3333-4444-555555555555", suivi = "fal-ai/kling-video/requests/" + ID;
beforeEach(() => { env = { SUPABASE_URL: "http://base", SUPABASE_SERVICE_ROLE_KEY: "s", FAL_KEY: "cle" }; membres = "autre, moi"; compteur = true; appels = []; membre = "moi" });
let resultat = { video: { url: "https://v3.fal.media/files/a.mp4" } };
globalThis.fetch = async (u, o = {}) => {
  if (u.includes("/auth/v1/user")) return Response.json({ id: membre }); if (u.includes("klipia_members")) return Response.json([{ id: membre }]);
  if (u.includes("klipia_cfg")) return membres === null ? new Response("", { status: 500 }) : Response.json(membres ? [{ v: membres }] : []);
  if (u.includes("klipia_hit")) return compteur === null ? new Response("", { status: 500 }) : Response.json(compteur);
  appels.push([u, o]); if (o.method === "POST") return Response.json({ response_url: "https://queue.fal.run/" + suivi });
  if (u.endsWith("/status")) return Response.json({ status: "COMPLETED" }); if (u.includes("queue.fal.run")) return Response.json(resultat); return new Response("film", { headers: { "content-type": "video/mp4" } });
};
const appel = async (b, jeton = "t") => { const r = await handler(new Request("http://f", { method: "POST", headers: jeton ? { authorization: "Bearer " + jeton } : {}, body: JSON.stringify(b) })); return [r.status, r.headers.get("content-type").includes("json") ? await r.json() : await r.text()] };
const kling = { op: "lancer", modele: "kling", prompt: "elle marche", image: IMG, duree: 5, accord: 42 };
test("sans connexion : refus", async () => assert.equal((await appel(kling, ""))[0], 401));
test("fermé sans clé, ou pour un membre non autorisé", async () => { env.FAL_KEY = ""; assert.equal((await appel(kling))[0], 503); env.FAL_KEY = "cle"; membre = "intrus"; assert.equal((await appel(kling))[0], 503); assert.deepEqual((await appel({ op: "etat" }))[1], { actif: false, modeles: [] }); membre = "moi"; for (membres of ["", null]) assert.equal((await appel(kling))[0], 503); assert.equal(appels.length, 0) });
test("prix annoncé, accord exact obligatoire", async () => { assert.deepEqual((await appel({ ...kling, op: "prix" }))[1], { prix: 42, duree: 5 }); for (const accord of [undefined, 41, "42"]) assert.equal((await appel({ ...kling, accord }))[0], 409); assert.equal(appels.length, 0) });
test("compteur atteint ou en panne : rien n'est dépensé", async () => { for (compteur of [false, null]) assert.equal((await appel(kling))[0], 429); assert.equal(appels.length, 0) });
test("lancement : bon modèle, bons champs, clé côté serveur", async () => { assert.deepEqual(await appel(kling), [200, { suivi, prix: 42 }]); const [u, o] = appels[0]; assert.equal(u, "https://queue.fal.run/fal-ai/kling-video/v3/standard/image-to-video"); assert.equal(o.headers.Authorization, "Key cle"); assert.deepEqual(JSON.parse(o.body), { prompt: "elle marche", start_image_url: IMG, duration: "5", generate_audio: false }) });
test("demandes invalides refusées", async () => { for (const x of [{ modele: "constructor" }, { prompt: "" }, { image: "https://interne/" }, { image: undefined }]) assert.equal((await appel({ ...kling, ...x }))[0], 400); for (const s of ["../x", "https://mal.example/requests/12345678", "a/b/requests/../../../x"]) assert.equal((await appel({ op: "suivre", suivi: s }))[0], 400); assert.equal(appels.length, 0) });
test("suivi puis fichier, seulement depuis fal.media", async () => { assert.deepEqual((await appel({ op: "suivre", suivi }))[1], { fini: true, echec: false }); assert.equal((await appel({ op: "fichier", suivi }))[1], "film"); for (const url of ["http://169.254.169.254/", "https://fal.media.mal.example/a", ""]) { resultat = { video: { url } }; assert.equal((await appel({ op: "fichier", suivi }))[0], 502) } });
test("mannequin : la photo du vêtement sert de référence", async () => { const b = { op: "lancer", modele: "mannequin", prompt: "elle défile", image: IMG, duree: 5, format: "9:16", accord: 30 }; assert.equal((await appel(b))[1].prix, 30); assert.equal(appels[0][0], "https://queue.fal.run/minimax/h3/reference-to-video"); assert.deepEqual(JSON.parse(appels[0][1].body), { prompt: "elle défile", reference_image_urls: [IMG], duration: 5, resolution: "768P", aspect_ratio: "9:16" }) });
