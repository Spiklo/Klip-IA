// Lancer (Playwright requis) : node tests/sujet.test.cjs [chemin/index.html]
// Vérifie que « Générer avec l'IA » garde le sujet demandé dans « Demandez à l'IA ». Aucun vrai service n'est appelé.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path");
const page0 = "file://" + path.resolve(process.argv[2] || path.join(__dirname, "../index.html"));
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), prompts = [], erreurs = [], medias = [];
  p.on("pageerror", e => erreurs.push(e.message));
  let sansSujet = false, nouvelle = false, biblioPleine = false;
  await p.route(/^https?:/, async r => {
    const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
    if (u.includes("/klipia-ai") && /correcteur professionnel/.test(r.request().postData())) return r.fulfill({ headers: cors, json: { text: "{\"textes\":{}}" } });
    if (u.includes("/klipia-ai")) {
      const q = JSON.parse(r.request().postData()).prompt; prompts.push(q);
      if (q.startsWith("Propose 3 idées")) return r.fulfill({ headers: cors, json: { text: JSON.stringify({ items: [1, 2, 3, 4].map(i => ({ titre: "Idée " + i, idee: "<img src=x> phrase" })) }) } });
      if (nouvelle && q.startsWith("Tu es l'assistant")) return r.fulfill({ headers: cors, json: { text: '{"nouvelle":"Tokyo la nuit"}' } });
      const scenes = [{ n: -1, texte: "Bienvenue à Istanbul", duree: 3, visuel: "istanbul" }, { n: -1, texte: "Le Grand Bazar", duree: 3, visuel: "grand bazaar" }];
      const o = { reponse: "Voilà", titre: "Istanbul express", scenes }; if (!sansSujet) o.sujet = "Visite d'Istanbul";
      return r.fulfill({ headers: cors, json: { text: JSON.stringify(o) } });
    }
    if (u.includes("/klipia-media")) {
      const q = new URL(u).searchParams; medias.push(Object.fromEntries(q)); if (!biblioPleine) return r.fulfill({ headers: cors, json: { items: [] } });
      const pg = +(q.get("page") || 1), t = q.get("type");
      return r.fulfill({ headers: cors, json: { q: q.get("tr") === "0" ? "" : "beach", items: pg > 2 ? [] : Array.from({ length: 60 }, (_, i) => ({ id: t + pg + "-" + i, url: `https://cdn.pixabay.com/${t}/${pg}/${i}.x`, titre: t + i, source: "Pixabay", thumb: "data:image/gif;base64,R0lGODlhAQABAAAAACw=" })) } });
    }
    return r.abort();
  });
  const pret = () => p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent));
  const ecrire = (id, t) => p.evaluate(([i, v]) => { document.getElementById(i).value = v }, [id, t]);
  const clic = id => p.evaluate(i => document.getElementById(i).click(), id);
  const fini = id => p.waitForFunction(i => !document.getElementById(i).disabled, id, { timeout: 40000 });
  const clicSh = s => p.evaluate(x => document.querySelector("#fseSh " + x).click(), s);
  const demander = async t => { await ecrire("askQ", t); await clic("askGo"); await fini("askGo") };

  await p.goto(page0); await pret();
  await p.evaluate(() => { document.getElementById("voixOn").checked = false });
  await clic("gen"); await p.waitForTimeout(300);
  assert.equal(prompts.length, 0, "sujet vide : aucune demande payante ne doit partir");
  assert.match(await p.textContent("#genStat"), /Écrivez d'abord ce que vous voulez/);

  await demander("Fais-moi visiter Istanbul");
  assert.equal(await p.inputValue("#sujet"), "Visite d'Istanbul");
  await clic("gen"); await fini("gen");
  assert.match(prompts.at(-1), /<<<\nVisite d'Istanbul\n>>>/);
  assert.doesNotMatch(prompts.at(-1), /économiser/);
  // Une demande de nouvelle vidéo relance toute la création avec ce sujet
  nouvelle = true; await demander("Fais plutôt une vidéo sur Tokyo"); assert.match(prompts.at(-1), /<<<\nTokyo la nuit\n>>>/); assert.equal(await p.inputValue("#sujet"), "Tokyo la nuit"); nouvelle = false;

  sansSujet = true; await ecrire("sujet", "Ancien sujet"); await demander("Fais-moi visiter Istanbul");
  assert.equal(await p.inputValue("#sujet"), "Istanbul express");

  await p.evaluate(() => document.querySelector('#etapes [data-v="creer"]').click());
  // Idées : un métier touché donne 3 idées sans appel payant ; une activité écrite passe par l'IA
  let n = prompts.length;
  await p.click('#idM button[data-m="Boulangerie"]');
  assert.equal(await p.locator("#tl .tr").count(), 3); assert.equal(prompts.length, n);
  await clic("refresh"); assert.match(await p.textContent("#maj"), /Écrivez d'abord/); assert.equal(prompts.length, n);
  await p.fill("#idQ", "bijoux faits main"); await clic("refresh"); await fini("refresh");
  assert.match(prompts.at(-1), /bijoux faits main/);
  assert.equal(await p.locator("#tl .tr").count(), 3); assert.equal(await p.locator("#tl img").count(), 0);
  await p.evaluate(() => document.querySelector("#tl button").click()); await fini("gen");
  assert.match(prompts.at(-1), /<<<\nIdée 1 \(bijoux faits main\)/);

  // Bibliothèque : 7 familles, thèmes sans traduction, « Voir plus », recherche libre
  biblioPleine = true; medias.length = 0;
  const nb = sel => p.locator("#fseSh " + sel).count(), attendre = (sel, x) => p.waitForFunction(([a, b]) => document.querySelectorAll(a.split(",").map(y => "#fseSh " + y).join(",")).length === b, [sel === '[data-a="bibU"]' ? sel + ',[data-a="bibC"]' : sel, x], { timeout: 8000 });
  assert.equal(await p.locator("#cats button").count(), 7); assert.equal(await p.locator("#subOn").count(), 0);
  await p.evaluate(() => document.querySelector('#cats button[data-k="images"]').click());
  await attendre('[data-a="bibU"]', 60); assert.equal(medias.at(-1).parcourir, "1"); assert.equal(medias.at(-1).type, "images");
  await clicSh('[data-a="bibMore"]'); await attendre('[data-a="bibU"]', 120); assert.equal(medias.at(-1).page, "2");
  for (const t of ["videos", "effets", "photos", "images", "music", "sfx"]) {
    await clicSh(`[data-a="bibT"][data-v="${t}"]`); await attendre('[data-a="bibU"]', 60); assert.equal(medias.at(-1).type, t); assert.ok(await nb('[data-a="bibS"]') >= 20);
  }
  await clicSh('[data-a="bibS"][data-v="thunder"]'); await attendre('[data-a="bibU"]', 60); assert.equal(medias.at(-1).tr, "0"); assert.equal(medias.at(-1).q, "thunder");
  await p.fill("#fseSh #bibQ", "plage"); await clicSh('[data-a="bibGo"]'); await p.waitForTimeout(300); assert.equal(medias.at(-1).q, "plage"); assert.equal(medias.at(-1).tr, undefined);
  await clicSh('[data-a="bibMore"]'); await attendre('[data-a="bibU"]', 120); assert.equal(medias.at(-1).q, "beach"); assert.equal(medias.at(-1).tr, "0");
  await clicSh('[data-a="bibMore"]'); await attendre('[data-a="bibMore"]', 0); assert.equal(await nb('[data-a="bibU"]'), 120);
  assert.deepEqual(erreurs, []);
  console.log("OK : le sujet suit la demande"); await b.close();
})().catch(e => { console.error("ÉCHEC :", e.stack); process.exit(1) });
