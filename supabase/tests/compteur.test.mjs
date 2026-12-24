// Lancer : node --experimental-strip-types --test supabase/tests/compteur.test.mjs
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";

const dossier = new URL("../functions/", import.meta.url);
const copies = readdirSync(dossier).map(f => new URL(f + "/common.ts", dossier)).filter(u => existsSync(u));

globalThis.Deno = { env: { get: k => ({ SUPABASE_URL: "http://test", SUPABASE_SERVICE_ROLE_KEY: "cle-de-test" })[k] } };
console.error = () => {};
const vraiFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = vraiFetch });

const cas = [
  ["compteur OK, sous la limite", async () => Response.json(true), true],
  ["limite atteinte", async () => Response.json(false), false],
  ["erreur 500", async () => new Response("panne", { status: 500 }), false],
  ["fonction absente (404)", async () => Response.json({ code: "PGRST202" }, { status: 404 }), false],
  ["réseau coupé", async () => { throw new TypeError("network") }, false],
  ["réponse illisible", async () => new Response("<html>"), false],
];

for (const u of copies) {
  const nom = u.pathname.split("/").at(-2);
  for (const [titre, faux, attendu] of cas) {
    test(`${nom} : ${titre} → ${attendu ? "accepte" : "refuse"}`, async () => {
      const { hit } = await import(u.href);
      globalThis.fetch = faux;
      assert.equal(await hit("membre", "ai", 1, 1), attendu);
    });
  }
  test(`${nom} : la demande au compteur a un délai maximum`, async () => {
    const { hit } = await import(u.href);
    let options;
    globalThis.fetch = async (_, o) => { options = o; return Response.json(true) };
    await hit("membre", "ai", 1, 1);
    assert.ok(options.signal instanceof AbortSignal);
  });
}

test("toutes les copies de common.ts ont la même fonction hit", () => {
  const corps = copies.map(u => readFileSync(u, "utf8").match(/export async function hit[\s\S]*?\n}/)[0]);
  assert.ok(corps.length >= 6);
  assert.equal(new Set(corps).size, 1);
});
