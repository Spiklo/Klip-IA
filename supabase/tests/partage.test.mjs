// Lancer : node --experimental-strip-types --test supabase/tests/partage.test.mjs
// Tout est simulé : aucune IA, aucun vrai fichier.
import { test } from "node:test";
import assert from "node:assert/strict";
let serveur, reponse, ecrits;
const env = { SUPABASE_URL: "http://sb", SUPABASE_SERVICE_ROLE_KEY: "s", ANTHROPIC_API_KEY: "a" };
globalThis.Deno = { env: { get: k => env[k] }, serve: f => { serveur = f } };
console.log = () => {};
globalThis.fetch = async (a, o = {}) => {
  const u = String(a); if (o.method === "POST") ecrits.push(u);
  if (u.includes("/auth/v1/user")) return Response.json({ id: "m1" });
  if (u.includes("klipia_members")) return Response.json([{ id: "m1" }]);
  if (u.includes("klipia_hit")) return Response.json(true);
  if (u.includes("anthropic.com")) return Response.json({ content: reponse ? [{ type: "text", text: reponse }] : [] });
  return u.includes("/storage/") ? new Response("son") : Response.json([]);
};
await import("../functions/klipia-partage/index.ts");
const publier = async t => { reponse = t; ecrits = []; const r = await serveur(new Request("http://x/", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ action: "publier", chemin: "m1/a.mp3", type: "sfx", titre: "Vent", tags: "vent" }) })); return [r.status, ecrits.some(u => u.includes("klipia_bloques")), ecrits.some(u => u.includes("klipia_partages"))] };
test("accepté : publié", async () => assert.deepEqual(await publier('{"ok": true}'), [200, false, true]));
test("refusé : fichier interdit", async () => assert.deepEqual(await publier('{"ok": false, "raison": "marque connue"}'), [422, true, false]));
test("réponse vide ou coupée : ni publié, ni interdit", async () => { for (const t of ["", '{"ok"', "{}"]) assert.deepEqual(await publier(t), [422, false, false]) });
