// Lancer : node --experimental-strip-types --test supabase/tests/ai.test.mjs
// L'IA est simulée : aucun appel payant.
import { test } from "node:test";
import assert from "node:assert/strict";
let serveur, envoye;
const env = { SUPABASE_URL: "http://sb", SUPABASE_SERVICE_ROLE_KEY: "s", ANTHROPIC_API_KEY: "a" };
globalThis.Deno = { env: { get: k => env[k] }, serve: f => { serveur = f } };
console.log = () => {};
globalThis.fetch = async (a, o = {}) => {
  const u = String(a);
  if (u.includes("/auth/v1/user")) return Response.json({ id: "m1" });
  if (u.includes("klipia_members")) return Response.json([{ id: "m1" }]);
  if (u.includes("klipia_hit")) return Response.json(true);
  envoye = JSON.parse(o.body); return Response.json({ stop_reason: "end_turn", usage: { output_tokens: 9 }, content: [{ type: "thinking", thinking: "" }, { type: "text", text: "{\"a\":1}" }] });
};
await import("../functions/klipia-ai/index.ts");
test("la réflexion du modèle a sa propre marge : la réponse n'est plus coupée", async () => {
  const r = await serveur(new Request("http://x/", { method: "POST", headers: { authorization: "Bearer t" }, body: JSON.stringify({ prompt: "x", max: 3800 }) }));
  assert.deepEqual(await r.json(), { text: "{\"a\":1}" }); assert.equal(envoye.max_tokens, 9800); assert.equal(envoye.output_config.effort, "low");
});
