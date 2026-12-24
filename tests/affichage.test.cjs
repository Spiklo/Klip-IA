// Lancer (Playwright requis) : node tests/affichage.test.cjs [chemin/index.html]
// La page doit s'afficher même si les polices Google ne répondent jamais (sinon : page vide sur une connexion lente).
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path");
const page0 = "file://" + path.resolve(process.argv[2] || path.join(__dirname, "../index.html"));
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } });
  await p.route(/^https?:/, r => /fonts\.googleapis/.test(r.request().url()) ? new Promise(() => {}) : r.abort());
  p.goto(page0).catch(() => {});
  await new Promise(r => setTimeout(r, 3000));
  const affiche = await p.evaluate(() => performance.getEntriesByType("paint").length);
  assert.ok(affiche > 0, "la page reste vide tant que les polices ne répondent pas");
  // Le flou d'arrière-plan laisse parfois la page vide dans Safari sur iOS 26.2 : il ne doit pas revenir
  const flous = await p.evaluate(() => [...document.querySelectorAll("body *")].filter(e => { const c = getComputedStyle(e); return (c.backdropFilter || "none") !== "none" || /blur/.test(c.filter) }).length);
  assert.equal(flous, 0);
  console.log("OK : la page s'affiche sans attendre les polices");
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1) });
