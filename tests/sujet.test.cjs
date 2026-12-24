// Lancer (Playwright requis) : node tests/sujet.test.cjs [chemin/index.html]
// Vérifie que « Générer avec l'IA » garde le sujet demandé dans « Demandez à l'IA ». Aucun vrai service n'est appelé.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path");
const page0 = "file://" + path.resolve(process.argv[2] || path.join(__dirname, "../index.html"));
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), prompts = [], erreurs = [];
  p.on("pageerror", e => erreurs.push(e.message));
  let sansSujet = false;
  await p.route(/^https?:/, async r => {
    const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
    if (u.includes("/klipia-ai")) {
      const q = JSON.parse(r.request().postData()).prompt; prompts.push(q);
      if (q.startsWith("Propose 3 idées")) return r.fulfill({ headers: cors, json: { text: JSON.stringify({ items: [1, 2, 3, 4].map(i => ({ titre: "Idée " + i, idee: "<img src=x> phrase" })) }) } });
      const scenes = [{ n: -1, texte: "Bienvenue à Istanbul", duree: 3, visuel: "istanbul" }, { n: -1, texte: "Le Grand Bazar", duree: 3, visuel: "grand bazaar" }];
      const o = { reponse: "Voilà", titre: "Istanbul express", scenes }; if (!sansSujet) o.sujet = "Visite d'Istanbul";
      return r.fulfill({ headers: cors, json: { text: JSON.stringify(o) } });
    }
    if (u.includes("/klipia-media")) return r.fulfill({ headers: cors, json: { items: [] } });
    return r.abort();
  });
  const pret = () => p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent));
  const clic = id => p.evaluate(i => document.getElementById(i).click(), id);
  const fini = id => p.waitForFunction(i => !document.getElementById(i).disabled, id, { timeout: 40000 });
  const demander = async t => { await p.fill("#askQ", t); await clic("askGo"); await fini("askGo") };

  await p.goto(page0); await pret();
  await p.evaluate(() => { document.getElementById("voixOn").checked = false });
  await clic("gen"); await p.waitForTimeout(300);
  assert.equal(prompts.length, 0, "sujet vide : aucune demande payante ne doit partir");
  assert.match(await p.textContent("#genStat"), /Écrivez d'abord le sujet/);

  await demander("Fais-moi visiter Istanbul");
  assert.equal(await p.inputValue("#sujet"), "Visite d'Istanbul");
  await clic("gen"); await fini("gen");
  assert.match(prompts.at(-1), /Sujet : Visite d'Istanbul/);
  assert.doesNotMatch(prompts.at(-1).split("Ton :")[0], /économiser/);

  sansSujet = true; await p.fill("#sujet", "Ancien sujet"); await demander("Fais-moi visiter Istanbul");
  assert.equal(await p.inputValue("#sujet"), "Istanbul express");

  // Idées : un métier touché donne 3 idées sans appel payant ; une activité écrite passe par l'IA
  let n = prompts.length;
  await p.click('#idM button[data-m="Boulangerie"]');
  assert.equal(await p.locator("#tl .tr").count(), 3); assert.equal(prompts.length, n);
  await clic("refresh"); assert.match(await p.textContent("#maj"), /Écrivez d'abord/); assert.equal(prompts.length, n);
  await p.fill("#idQ", "bijoux faits main"); await clic("refresh"); await fini("refresh");
  assert.match(prompts.at(-1), /bijoux faits main/);
  assert.equal(await p.locator("#tl .tr").count(), 3); assert.equal(await p.locator("#tl img").count(), 0);
  await p.evaluate(() => document.querySelector("#tl button").click()); await fini("gen");
  assert.match(prompts.at(-1), /Sujet : Idée 1 \(bijoux faits main\)/);
  assert.deepEqual(erreurs, []);
  console.log("OK : le sujet suit la demande"); await b.close();
})().catch(e => { console.error("ÉCHEC :", e.message); process.exit(1) });
