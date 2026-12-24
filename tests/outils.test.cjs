// Lancer (Playwright requis) : node tests/outils.test.cjs [dossier du site]
// Outils photo : enlever le fond, poser devant un décor, améliorer, revenir à l'origine. Le modèle est le vrai ; les autres services sont simulés.
// Variables facultatives : ORT=dossier contenant les fichiers dist d'onnxruntime-web 1.31.1 (sinon téléchargés), CAPTURES=dossier.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), http = require("node:http");
const site = path.resolve(process.argv[2] || path.join(__dirname, "..")), dos = process.env.CAPTURES, ORT = process.env.ORT;
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
(async () => {
  const srv = http.createServer((q, r) => { try { r.end(fs.readFileSync(path.join(site, path.normalize(q.url.split("?")[0]).replace(/^\/$/, "/index.html")))) } catch (e) { r.statusCode = 404; r.end() } }).listen(0), port = srv.address().port;
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dos ? 2 : 1 }), cherches = [], envois = [], erreurs = [], prompts = []; let reponse;
  p.on("pageerror", e => erreurs.push(e.message));
  // Une « robe » rouge sur fond clair, fabriquée ici, et un décor vert
  const image = (w, h, js) => p.evaluate(([w, h, js]) => { const c = document.createElement("canvas"); c.width = w; c.height = h; new Function("x", js)(c.getContext("2d")); return c.toDataURL("image/png").split(",")[1] }, [w, h, js]).then(x => Buffer.from(x, "base64"));
  const robe = await image(600, 900, `x.fillStyle="#eee";x.fillRect(0,0,600,900);x.fillStyle="#b01030";x.beginPath();x.moveTo(240,120);x.lineTo(360,120);x.lineTo(350,350);x.lineTo(480,800);x.lineTo(120,800);x.lineTo(250,350);x.fill()`), vert = await image(72, 128, `x.fillStyle="#0a0";x.fillRect(0,0,72,128)`);
  await p.route(/^https:/, async r => {
    const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }; if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    if (r.request().method() === "POST") envois.push([u, (r.request().postData() || "").length]);
    if (u.includes("onnxruntime-web")) return ORT ? r.fulfill({ headers: cors, contentType: u.endsWith("wasm") ? "application/wasm" : "text/javascript", body: fs.readFileSync(path.join(ORT, u.split("/dist/")[1])) }) : r.continue();
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
    if (u.includes("/klipia-ai")) { prompts.push(JSON.parse(r.request().postData()).prompt); return r.fulfill({ headers: cors, json: { text: JSON.stringify(reponse) } }) }
    if (u.includes("proxy=")) return r.fulfill({ headers: cors, contentType: "image/png", body: vert });
    if (u.includes("/klipia-media")) { const q = new URL(u).searchParams, n = cherches.push(q.get("q")); return r.fulfill({ headers: cors, json: { items: q.get("type") === "photos" ? [{ id: "d" + n, url: `https://cdn.pixabay.com/d${n}.png`, source: "Pixabay", auteur: "a" + n, tags: "abbey, interior, fashion, show, runway, beach, waves, model", score: 1 }] : [] } }) }
    return r.abort();
  });
  const clic = s => p.evaluate(x => document.querySelector(x).click(), s), fini = id => p.waitForFunction(i => !document.getElementById(i).disabled, id, { timeout: 60000 }), dit = t => p.waitForFunction(x => document.getElementById("fseMsg").textContent === x, t, { timeout: 60000 });
  const pixel = (x, y) => p.evaluate(([x, y]) => { const c = document.getElementById("cv"); return [...c.getContext("2d").getImageData(c.width * x, c.height * y, 1, 1).data].slice(0, 3) }, [x, y]), vertQ = c => c[1] > 90 && c[1] > c[0] * 2, rougeQ = c => c[0] > 90 && c[0] > c[1] * 2;
  await p.goto(`http://localhost:${port}/`); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent));
  await p.fill("#sujet", "Un défilé dans une abbaye avec mes vêtements"); await p.setInputFiles("#medMulti", [{ name: "robe.png", mimeType: "image/png", buffer: robe }]); await p.waitForFunction(() => document.querySelectorAll("#mesv span").length === 1);
  // Création : l'IA demande un décor, la robe est détourée et posée devant
  reponse = { compris: "un défilé.", titre: "Défilé", montage: "chic", sujetEn: "fashion show", musique: "aucune", decors: ["abbey interior"], scenes: [0, 1, 2].map(() => ({ dit: "", texte: "", gros: "", visuels: ["fashion show runway"], duree: 5 })) };
  await clic("#gen"); await fini("gen"); assert.match(prompts[0], /"decors"/); assert.ok(cherches.includes("abbey interior"));
  const sc = await p.evaluate(() => JSON.parse(localStorage.getItem("klipia.projet")).scenes), i = sc.findIndex(x => x.clip && x.clip.q === "abbey interior"); assert.ok(i >= 0);
  const deb = sc.slice(0, i).reduce((a, x) => a + x.duree, 0), va = f => p.evaluate(t => { const e = document.getElementById("prog"); e.step = "any"; e.value = t; e.dispatchEvent(new Event("input")) }, deb + sc[i].duree * f);
  await va(.5); assert.ok(vertQ(await pixel(.1, .15)), "décor derrière : " + await pixel(.1, .15)); assert.ok(rougeQ(await pixel(.5, .75)), "robe devant : " + await pixel(.5, .75)); if (dos) await p.screenshot({ path: path.join(dos, "outils-1.png") });
  // Montage : retour à l'origine, fond seul, amélioration, décor au choix
  await clic("#cv"); await p.waitForSelector("#fse:not([hidden])"); await clic('#fseTools [data-t="edit"]'); assert.equal(await p.locator('#fseSh [data-a="pOrig"]').count(), 1); if (dos) await p.screenshot({ path: path.join(dos, "outils-2.png") });
  await clic('#fseSh [data-a="pOrig"]'); assert.ok(!vertQ(await pixel(.1, .15))); await clic('#fseSh [data-a="pNet"]'); await dit("Photo améliorée"); await clic('#fseSh [data-a="pDet"]'); await dit("Fond enlevé");
  await clic('#fseSh [data-a="pDec"][data-v="beach waves"]'); await dit("Décor en place"); assert.equal(cherches.at(-1), "beach waves"); assert.ok(vertQ(await pixel(.1, .15)));
  await clic('#fseSh [data-a="ok"]'); await clic("#fseX");
  // En un geste, puis en écrivant
  await clic('#gestes [data-g="images"]'); await clic('#geste [data-a="decor"]'); await clic('#geste [data-a="decorOk"][data-v="fashion show runway"]'); await p.waitForFunction(() => /1 photo\(s\) dans le décor/.test(document.getElementById("gesteStat").textContent), null, { timeout: 60000 });
  await p.fill("#askQ", "Mets ma robe dans une abbaye"); reponse = { reponse: "Voilà.", decors: [{ scene: i, recherche: "abbey interior" }] }; const n = cherches.length; await clic("#askGo"); await fini("askGo"); assert.ok(cherches.slice(n).includes("abbey interior")); assert.match(await p.textContent("#askLog"), /Voilà\./);
  assert.ok(envois.every(([u, l]) => /klipia-(ai|studio)$/.test(u) && l < 30000), "aucune photo envoyée"); assert.deepEqual(erreurs, []); await b.close(); srv.close(); console.log("OK : outils photo sur l'appareil, décors filmés");
})().catch(e => { console.error("ÉCHEC :", e); process.exit(1) });
