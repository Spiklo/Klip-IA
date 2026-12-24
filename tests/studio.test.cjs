// Lancer (Playwright requis) : node tests/studio.test.cjs [dossier du site]
// Création payante par fal.ai : invisible si elle est fermée, prix montré avant tout lancement. Tout est simulé, rien n'est dépensé.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), http = require("node:http");
const site = path.resolve(process.argv[2] || path.join(__dirname, "..")), dos = process.env.CAPTURES;
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
(async () => {
  const srv = http.createServer((q, r) => { try { const f = q.url.split("?")[0]; let d = fs.readFileSync(path.join(site, path.normalize(f).replace(/^\/$/, "/index.html"))); if (f === "/") d = String(d).replace("const PY = atelier(", "window.__e = c => eval(c); const PY = atelier("); r.end(d) } catch (e) { r.statusCode = 404; r.end() } }).listen(0);
  const b = await chromium.launch();
  for (const actif of [false, true]) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } }), recus = [], erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
    const png = Buffer.from(await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 72; c.height = 128; const x = c.getContext("2d"); x.fillStyle = "#00f"; x.fillRect(0, 0, 72, 128); return c.toDataURL("image/jpeg").split(",")[1] }), "base64");
    await p.route(/^https:/, r => {
      const u = r.request().url(), headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }; if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers });
      if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux }); if (!u.includes("klipia-studio")) return r.abort();
      const d = JSON.parse(r.request().postData()); recus.push(d);
      if (d.op === "etat") return r.fulfill({ headers, json: { actif, modeles: actif ? [{ id: "kling", nom: "Kling", type: "video", durees: [5, 8] }, { id: "image", nom: "Image", type: "image" }] : [] } });
      if (d.op === "prix") return r.fulfill({ headers, json: { prix: d.modele === "kling" ? 42 : 8, duree: 5 } }); if (d.op === "lancer") return r.fulfill({ headers, json: { suivi: "a/b/requests/12345678" } });
      return d.op === "suivre" ? r.fulfill({ headers, json: { fini: true, echec: false } }) : r.fulfill({ headers, contentType: "image/jpeg", body: png });
    });
    const e = f => p.evaluate(x => window.__e(x), f), clic = s => p.evaluate(x => document.querySelector(x).click(), s), dit = t => p.waitForFunction(x => new RegExp(x).test(document.getElementById("fseMsg").textContent), t, { timeout: 20000 });
    await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); await p.waitForTimeout(300);
    await e(`(async () => { const c = toile(90, 160); c.getContext("2d").fillRect(0, 0, 90, 160); media[S.scenes[0].id] = {kind: "img", el: await enImage(c)}; draw(0) })()`);
    await clic("#cv"); await p.waitForSelector("#fse:not([hidden])"); await clic('#fseTools [data-t="edit"]'); const n = await p.locator('#fseSh [data-a="stGo"]').count();
    if (!actif) assert.equal(n, 0, "rien de visible quand c'est fermé");
    else {
      assert.equal(n, 2); await p.fill("#fseSt", "une mannequin porte cette robe"); await clic('[data-a="stGo"][data-v="kling"]'); await dit("Prix : 0,42"); if (dos) await p.screenshot({ path: path.join(dos, "studio.png") }); assert.ok(!recus.some(x => x.op === "lancer"));
      await clic('[data-a="stGo"][data-v="image"]'); await dit("Prix : 0,08"); assert.ok(!recus.some(x => x.op === "lancer"), "changer de modèle redemande le prix");
      await clic('[data-a="stGo"][data-v="image"]'); await dit("Création ajoutée"); const l = recus.filter(x => x.op === "lancer"); assert.equal(l.length, 1); assert.equal(l[0].accord, 8); assert.match(l[0].image, /^data:image\/jpeg/); await p.waitForFunction(() => window.__e("media[S.scenes[0].id].el.naturalWidth") === 72);
    }
    assert.deepEqual(erreurs, []); await p.close();
  }
  await b.close(); srv.close(); console.log("OK : création payante fermée par défaut, prix accepté avant lancement");
})().catch(e => { console.error("ÉCHEC :", e); process.exit(1) });
