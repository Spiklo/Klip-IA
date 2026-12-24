// Lancer (Playwright requis) : node tests/produits.test.cjs
// La photo montrée est celle du produit nommé dans la phrase dite, et aucune phrase ne perd sa scène.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), http = require("node:http");
const site = path.join(__dirname, "..");
(async () => {
  const srv = http.createServer((q, r) => { try { const f = q.url.split("?")[0]; let d = fs.readFileSync(path.join(site, path.normalize(f).replace(/^\/$/, "/index.html"))); if (f === "/") d = String(d).replace("const PY = atelier(", "window.__e = c => eval(c); const PY = atelier("); r.end(d) } catch (e) { r.statusCode = 404; r.end() } }).listen(0), b = await chromium.launch(), p = await b.newPage();
  await p.route(/^https:/, r => r.abort()); await p.goto(`http://localhost:${srv.address().port}/`); const e = x => p.evaluate(k => window.__e(k), x);
  const noms = (l, x) => e(`(() => { const m = ${JSON.stringify(l)}.map(nom => ({kind: "img", lu: {type: "produit", nom}})), r = photoDite(m, ${JSON.stringify(x)}); return r && r.lu ? r.lu.nom : r })()`), robes = ["Robe fleurie col V", "Robe F1 longue fendue"], plats = ["Couscous royal", "Tajine de poulet"];
  assert.equal(await noms(robes, { dit: "La robe fleurie, aux fleurs stylisées." }), robes[0]); assert.equal(await noms(robes, { dit: "La robe F1, en coton." }), robes[1]);
  assert.equal(await noms(robes, { dit: "Ses couleurs sont vives." }), "suite"); assert.equal(await noms(robes, { dit: "Deux robes à découvrir." }), null, "un mot commun ne désigne rien"); assert.equal(await noms([robes[0]], { dit: "La robe fleurie" }), null, "une seule photo : rien à choisir");
  assert.equal(await noms(plats, { dit: "Notre tajine mijote longtemps." }), plats[1]);
  // Six phrases, deux photos : six scènes gardées, une fiche par produit, la bonne photo à chaque fois
  const l = await e(`(() => { const c = document.createElement("canvas"); c.width = 60; c.height = 100; const ph = ${JSON.stringify(plats)}.map(nom => ({kind: "img", el: c, lu: {type: "produit", nom}}));
    S.scenes = ["Bienvenue.", "Le couscous royal.", "Il est servi chaud.", "Le tajine de poulet.", "Sa cuisson est lente.", "Le couscous, encore."].map((dit, i) => ({id: "s" + i, mise: "fiche", nomP: "x", detail: "", dit, duree: 4, poids: 40})); for (const k in media) delete media[k]; placer(ph); return S.scenes.map(x => [x.mise, media[x.id].lu.nom]) })()`);
  assert.deepEqual(l.map(x => x[1]), [plats[0], plats[0], plats[0], plats[1], plats[1], plats[0]]); assert.deepEqual(l.map(x => x[0]), ["fiche", "macro", "macro", "fiche", "macro", "macro"]);
  await b.close(); srv.close(); console.log("OK produits") })().catch(e => { console.error("ÉCHEC :", e.message); process.exit(1) });
