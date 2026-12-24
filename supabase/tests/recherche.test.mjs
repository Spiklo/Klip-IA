// Lancer : node --experimental-strip-types --test supabase/tests/recherche.test.mjs
// Aucun appel réel : l'IA, la connexion et le compteur sont simulés.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";

let traiter;
globalThis.Deno = {
  env: { get: k => ({ SUPABASE_URL: "http://test", SUPABASE_SERVICE_ROLE_KEY: "cle-de-test", ANTHROPIC_API_KEY: "cle-ia-de-test" })[k] },
  serve: f => { traiter = f },
};
console.error = () => {};
await import("../functions/klipia-search/index.ts");

const texte = t => Response.json({ content: [{ type: "text", text: t }] });
let monde, appels;
beforeEach(() => {
  monde = { membre: true, compteur: async () => Response.json(true), ia: async () => texte('{"results":[]}') };
  appels = { ia: 0, corps: null, compteur: null };
  globalThis.fetch = async (u, o) => {
    u = String(u);
    if (u.endsWith("/auth/v1/user")) return monde.membre ? Response.json({ id: "m1" }) : new Response("", { status: 401 });
    if (u.includes("klipia_members")) return Response.json([{ id: "m1" }]);
    if (u.includes("klipia_hit")) { appels.compteur = JSON.parse(o.body); return monde.compteur() }
    if (u.includes("klipia_events")) return new Response("");
    if (u.includes("api.anthropic.com")) { appels.ia++; appels.corps = JSON.parse(o.body); return monde.ia() }
    throw new Error("appel inattendu : " + u);
  };
});
const demander = (corps = { query: "logo gratuit" }, jeton = "j") => traiter(new Request("http://test/klipia-search", { method: "POST", headers: jeton ? { authorization: "Bearer " + jeton } : {}, body: JSON.stringify(corps) }));

test("sans connexion : refusé, l'IA n'est pas appelée", async () => {
  assert.equal((await demander(undefined, "")).status, 401);
  monde.membre = false; assert.equal((await demander()).status, 401);
  assert.equal(appels.ia, 0);
});
test("compteur en panne ou limite atteinte : refusé, l'IA n'est pas appelée", async () => {
  monde.compteur = async () => new Response("panne", { status: 500 }); assert.equal((await demander()).status, 429);
  monde.compteur = async () => Response.json(false); assert.equal((await demander()).status, 429);
  assert.equal(appels.ia, 0);
});
test("demande vide : refusée sans compter", async () => {
  assert.equal((await demander({ query: "  " })).status, 400);
  assert.equal(appels.compteur, null);
});
test("limites par jour et nombre de recherches web bornés", async () => {
  await demander();
  assert.deepEqual([appels.compteur.p_who, appels.compteur.p_kind, appels.compteur.p_max_who, appels.compteur.p_max_all], ["m1", "search", 3, 20]);
  assert.equal(appels.corps.tools[0].max_uses, 3);
});
test("cinq résultats au plus, liens https seulement", async () => {
  const bon = i => ({ title: "R" + i, url: "https://exemple.fr/" + i, description: "d", free_status: "Gratuit" });
  monde.ia = async () => texte("Voici : " + JSON.stringify({ results: [{ title: "X", url: "javascript:alert(1)" }, { title: "Y", url: "http://exemple.fr" }, ...[1, 2, 3, 4, 5, 6].map(bon)] }));
  const r = await demander(); assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).results.map(x => x.title), ["R1", "R2", "R3", "R4", "R5"]);
});
test("réponse illisible, crédit épuisé, réseau coupé : erreur claire", async () => {
  monde.ia = async () => texte("désolé"); assert.equal((await (await demander()).json()).error, "bad_response");
  monde.ia = async () => Response.json({ error: { message: "Your credit balance is too low" } }, { status: 400 }); assert.equal((await (await demander()).json()).error, "no_credit");
  monde.ia = async () => { throw new TypeError("network") }; assert.equal((await (await demander()).json()).error, "search_error");
});
