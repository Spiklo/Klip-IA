// Lancer : node --experimental-strip-types --test supabase/tests/ai.test.mjs
// L'IA est simulée : aucun appel payant.
import { test } from "node:test";
import assert from "node:assert/strict";
let serveur, envoye, compteur = true, rendus = [], panne = 0, texte = "{\"a\":1}";
const env = { SUPABASE_URL: "http://sb", SUPABASE_SERVICE_ROLE_KEY: "s", ANTHROPIC_API_KEY: "a" };
globalThis.Deno = { env: { get: k => env[k] }, serve: f => { serveur = f } };
console.log = () => {};
globalThis.fetch = async (a, o = {}) => {
  const u = String(a);
  if (u.includes("/auth/v1/user")) return Response.json({ id: "m1" });
  if (u.includes("klipia_members")) return Response.json([{ id: "m1" }]);
  if (u.includes("klipia_hit")) return Response.json(compteur);
  if (u.includes("klipia_rendre")) { rendus.push(JSON.parse(o.body).p_kind); return Response.json(null) }
  if (panne === "reseau") throw new Error("coupé"); if (panne) return Response.json({ error: { type: "overloaded_error" } }, { status: panne });
  envoye = JSON.parse(o.body); return Response.json({ stop_reason: "end_turn", usage: { output_tokens: 9 }, content: [{ type: "thinking", thinking: "" }, { type: "text", text: texte }] });
};
await import("../functions/klipia-ai/index.ts");
test("la réflexion du modèle a sa propre marge : la réponse n'est plus coupée", async () => {
  const r = await serveur(new Request("http://x/", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ prompt: "x", max: 3800 }) }));
  assert.deepEqual(await r.json(), { text: "{\"a\":1}" }); assert.equal(envoye.max_tokens, 9800); assert.equal(envoye.output_config.effort, "low");
});

test("photos du client : quatre JPEG au plus, comptées à part, placées avant la consigne", async () => {
  const lancer = photos => serveur(new Request("http://x/", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ prompt: "x", photos }) }));
  assert.equal((await lancer(["/9j/AAAA"])).status, 200); assert.deepEqual(envoye.messages[0].content.map(x => x.type), ["image", "text"]); assert.equal(envoye.messages[0].content[0].source.media_type, "image/jpeg");
  for (const faux of [Array(5).fill("/9j/AAAA"), ["https://x/y.jpg"], ["iVBORw0KGgo"], [1], ["/9j/" + "A".repeat(1600000)]]) assert.equal((await lancer(faux)).status, 400);
});

test("limite du jour atteinte : le client l'apprend, l'IA n'est pas appelée", async () => {
  compteur = false; envoye = null;
  const r = await serveur(new Request("http://x/", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ prompt: "x" }) }));
  compteur = true; assert.equal(r.status, 429); assert.deepEqual(await r.json(), { error: "day_limit" }); assert.equal(envoye, null);
});

test("une demande qui échoue est rendue au client, une demande réussie est comptée", async () => {
  const lancer = o => serveur(new Request("http://x/", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ prompt: "x", json: true, ...o }) }));
  rendus = []; assert.equal((await lancer({})).status, 200); assert.deepEqual(rendus, []);
  for (const p of [529, 429, 500, "reseau"]) { panne = p; rendus = []; assert.ok((await lancer({ photos: ["/9j/AAAA"] })).status >= 429); assert.deepEqual(rendus, ["ai", "ai-photos"], String(p)) } panne = 0;
  for (const t of ["", "{\"a\":"]) { texte = t; rendus = []; await lancer({}); assert.deepEqual(rendus, ["ai"]) } texte = "{\"a\":1}";
});
