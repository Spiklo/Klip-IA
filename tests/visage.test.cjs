// Lancer (Playwright requis) : PHOTO=portrait.jpg VOIX=voix.f32 node tests/visage.test.cjs [dossier du site]
// Filtres de visage et de fond (MediaPipe), sous-titres écrits par Whisper, animations LottieFiles. Les vrais outils sont chargés.
// PHOTO : une photo avec un visage. VOIX (facultatif) : une voix française, Float32 mono à 16 kHz. CAPTURES : dossier des images.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), http = require("node:http");
const site = path.resolve(process.argv[2] || path.join(__dirname, "..")), { PHOTO, VOIX, CAPTURES: dos } = process.env, types = { ".mjs": "text/javascript", ".html": "text/html" };
(async () => {
  assert.ok(PHOTO, "PHOTO est nécessaire");
  const srv = http.createServer((q, r) => { try { const f = q.url.split("?")[0]; let d = fs.readFileSync(path.join(site, path.normalize(f).replace(/^\/$/, "/index.html"))); if (f === "/") d = String(d).replace("const PY = atelier(", "window.__e = c => eval(c); const PY = atelier("); r.setHeader("content-type", types[path.extname(f) || ".html"] || "application/octet-stream"); r.end(d) } catch (e) { r.statusCode = 404; r.end() } }).listen(0); await new Promise(o => srv.once("listening", o));
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage(), erreurs = [], envois = []; p.on("pageerror", e => erreurs.push(e.message)); p.on("console", m => /visage|ecoute|integrity/i.test(m.text()) && console.log(m.text().slice(0, 800)));
  await c.route(/^https:/, r => { const u = r.request().url(); if (r.request().method() === "POST") envois.push(u); return u.startsWith("https://cdn.jsdelivr.net/") ? r.continue() : r.abort() });
  const e = f => p.evaluate(x => window.__e(x), f), clic = s => p.evaluate(x => document.querySelector(x).click(), s), dit = (t, ms = 90000) => p.waitForFunction(x => new RegExp(x).test(document.getElementById("fseMsg").textContent), t, { timeout: ms }), photo = async n => { if (dos) await p.screenshot({ path: path.join(dos, "visage-" + n + ".png") }) };
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => window.__e);
  await p.evaluate(async s => { const i = new Image(); i.src = s; await i.decode(); window.im = i }, "data:image/jpeg;base64," + fs.readFileSync(PHOTO).toString("base64"));
  await e(`(() => { S.scenes = S.scenes.slice(0, 2); S.scenes.forEach(s => { s.duree = 4; s.texte = "" }); media[S.scenes[0].id] = {kind: "img", el: window.im}; renderMeta(); draw(0) })()`);
  await clic("#cv"); await p.waitForSelector("#fse:not([hidden])"); await p.evaluate(() => { let x = document.elementFromPoint(195, 400); const f = document.getElementById("fse"); while (x && !f.contains(x) && x.parentElement !== document.body) x = x.parentElement; if (x && !f.contains(x)) x.style.display = "none" }); await clic('#fseTools [data-t="fx"]');
  const vus = new Set();
  for (const f of ["flou", "gris", "couleur", "peau", "levres", "lunettes", "oreilles", "couronne"]) {
    const t = Date.now(); await e(`document.getElementById("fseMsg").textContent = ""`); await clic(`[data-a="ar"][data-v="${f}"]`); await dit("^Filtre posé"); const d = Date.now() - t;
    const [o, ms, img] = await e(`(() => { const s = S.scenes[0], m = media[s.id]; delete arEtat[s.id]; const t = performance.now(), c = avecAR(s, m.el); let n = 0; if (c !== m.el){ const a = c.getContext("2d").getImageData(0, 0, c.width, c.height).data, k = document.createElement("canvas"); k.width = c.width; k.height = c.height; const x = k.getContext("2d"); x.drawImage(m.el, 0, 0, k.width, k.height); const b = x.getImageData(0, 0, k.width, k.height).data; for (let i = 0; i < a.length; i += 4) n += Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) > 12 } return [c === m.el ? 0 : n / c.width / c.height, performance.now() - t, c === m.el ? "" : c.toDataURL("image/jpeg", .85)] })()`);
    console.log(f, "prêt en", d, "ms, dessin", Math.round(ms), "ms, pixels changés", (o * 100).toFixed(1) + " %"); if (dos && img) fs.writeFileSync(path.join(dos, "ar-" + f + ".jpg"), Buffer.from(img.split(",")[1], "base64")); assert.ok(o > .0005, f + " visible"); vus.add(img);
  }
  assert.equal(vus.size, 8); await photo("filtres"); assert.equal(await e(`(() => { const p = JSON.parse(JSON.stringify(S)); p.scenes[0].ar = "inconnu"; return ARS.some(x => x[0] === p.scenes[0].ar) })()`), false);
  await clic('[data-a="ar"][data-v=""]'); assert.equal(await e("avecAR(S.scenes[0], window.im) === window.im"), true);
  // Animation LottieFiles, avec une expression (du code) qui ne doit jamais s'exécuter
  const lot = { v: "5.7.0", fr: 30, ip: 0, op: 60, w: 200, h: 200, assets: [], layers: [{ ty: 4, ip: 0, op: 60, st: 0, ks: { o: { k: 100, x: "window.pirate = 1" }, p: { k: [100, 100] }, a: { k: [0, 0] }, s: { k: [100, 100] }, r: { k: 0 } }, shapes: [{ ty: "gr", it: [{ ty: "el", p: { k: [0, 0] }, s: { k: [150, 150] } }, { ty: "fl", c: { k: [1, 0, 0, 1] }, o: { k: 100 } }, { ty: "tr", p: { k: [0, 0] }, a: { k: [0, 0] }, s: { k: [100, 100] }, r: { k: 0 }, o: { k: 100 } }] }] }] };
  await clic('#fseTools [data-t="sup"]'); await clic('[data-a="lotImp"]'); await p.setInputFiles("#lotIn", { name: "rond.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(lot)) }); await dit("^Animation ajoutée");
  assert.deepEqual(await e(`(() => { const c = imageSticker(S.scenes[0].stick, .5); return [...c.getContext("2d").getImageData(160, 160, 1, 1).data] })()`), [255, 0, 0, 255]); assert.equal(await p.evaluate(() => window.pirate), undefined); await photo("lottie");
  await clic('[data-a="lotImp"]'); await p.setInputFiles("#lotIn", { name: "x.json", mimeType: "application/json", buffer: Buffer.from("{}") }); await dit("^Ce fichier");
  assert.deepEqual(await e(`[{u: S.scenes[0].stick.w.u}, {u: "perso:absent"}, {u: "https://pirate.fr/a.svg?height=5"}].map(w => !!stickerPropre(w))`), [true, false, false]);
  // Enregistrement avec un filtre
  await e(`(() => { S.scenes[0].ar = "flou"; S.scenes.forEach(s => s.duree = 1.5); doExport() })()`); await p.waitForSelector("#dl", { state: "attached", timeout: 30000 }); assert.ok(await e(`fetch(document.querySelector("#out video").src).then(r => r.blob()).then(b => b.size > 10000)`));
  // Whisper
  if (VOIX) {
    await p.exposeFunction("voixTest", () => fs.readFileSync(VOIX).toString("base64"));
    await e(`(async () => { ensureAC(); const s = atob(await window.voixTest()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); const f = new Float32Array(u.buffer), b = ac.createBuffer(1, f.length, 16000); b.getChannelData(0).set(f); voiceBuf = b; S.scenes.forEach(x => x.duree = b.duration / S.scenes.length) })()`);
    await clic('#fseTools [data-t="son"]'); const t = Date.now(); await clic('[data-a="ouie"]'); await dit("^Sous-titres écrits"); const x = await e("S.scenes.map(s => s.texte)"); console.log("whisper", Date.now() - t, "ms", x); assert.ok(x.every(t => t.length > 5)); await photo("son");
  }
  assert.deepEqual(envois.filter(u => !/supabase/.test(u)), []); assert.deepEqual(erreurs, []); await b.close(); srv.close(); console.log("OK : filtres de visage, animations et sous-titres");
})().catch(e => { console.error("ÉCHEC :", e); process.exit(1) });
