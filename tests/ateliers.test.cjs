// Lancer (Playwright requis) : node tests/ateliers.test.cjs [dossier du site]
// Python et FFmpeg sur l'appareil : restaurer, agrandir, transformer une photo, nettoyer une voix, convertir la vidéo. Les vrais outils sont chargés.
// Variables facultatives : PYO=dossier des fichiers de Pyodide 314.0.8, FFM=dossier dist/esm de @ffmpeg/core 0.13.0 (sinon téléchargés), CAPTURES=dossier.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), http = require("node:http");
const site = path.resolve(process.argv[2] || path.join(__dirname, "..")), { PYO, FFM, CAPTURES: dos } = process.env, types = { ".mjs": "text/javascript", ".html": "text/html" };
(async () => {
  const srv = http.createServer((q, r) => { try { const f = q.url.split("?")[0]; let d = fs.readFileSync(path.join(site, path.normalize(f).replace(/^\/$/, "/index.html"))); if (f === "/") d = String(d).replace("const PY = atelier(", "window.__e = c => eval(c); const PY = atelier("); r.setHeader("content-type", types[path.extname(f) || ".html"] || "text/plain"); r.end(d) } catch (e) { r.statusCode = 404; r.end() } }).listen(0);
  const b = await chromium.launch(), c = await b.newContext({ viewport: { width: 390, height: 844 }, acceptDownloads: true }), p = await c.newPage(), erreurs = [], envois = []; p.on("pageerror", e => erreurs.push(e.message)); p.on("console", m => /atelier|ffmpeg|Traceback|Error/.test(m.text()) && console.log(m.text().slice(0, 1500)));
  await c.route(/^https:/, r => {
    const u = r.request().url(), cors = { "access-control-allow-origin": "*" }; if (r.request().method() === "POST") envois.push(u);
    const loc = u.includes("/pyodide/") ? PYO : u.includes("@ffmpeg/core") ? FFM : null; if (loc) return r.fulfill({ headers: cors, contentType: u.endsWith("wasm") ? "application/wasm" : /js$/.test(u) ? "text/javascript" : "application/octet-stream", body: fs.readFileSync(path.join(loc, path.basename(u))) });
    return /cdn\.jsdelivr\.net\/(pyodide|npm\/@ffmpeg)/.test(u) ? r.continue() : r.abort();
  });
  const e = f => p.evaluate(x => window.__e(x), f), dit = (t, ms = 90000) => p.waitForFunction(x => document.getElementById("fseMsg").textContent === x, t, { timeout: ms }), clic = s => p.evaluate(x => document.querySelector(x).click(), s), photo = async n => { if (dos) await p.screenshot({ path: path.join(dos, "ateliers-" + n + ".png") }) };
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => window.__e);
  // Une photo ancienne fabriquée ici : couleurs passées, grain, rayure blanche
  const src = process.env.PHOTO ? "data:image/jpeg;base64," + fs.readFileSync(process.env.PHOTO).toString("base64") : null;
  await p.evaluate(async src => { const c = document.createElement("canvas"); c.width = 480; c.height = 720; const x = c.getContext("2d"); if (src) { const i = new Image(); i.src = src; await i.decode(); x.drawImage(i, 0, 0, 480, 720) } else { const g = x.createLinearGradient(0, 0, 0, 720); g.addColorStop(0, "#8ab"); g.addColorStop(1, "#cba"); x.fillStyle = g; x.fillRect(0, 0, 480, 720); x.fillStyle = "#a33"; x.beginPath(); x.arc(240, 300, 130, 0, 7); x.fill(); x.fillStyle = "#364"; x.fillRect(120, 460, 240, 200) }
    const d = x.getImageData(0, 0, 480, 720); let s = 7; for (let i = 0; i < d.data.length; i += 4) for (let k = 0; k < 3; k++) { s = (s * 16807) % 2147483647; d.data[i + k] = 70 + d.data[i + k] * .5 + (s / 2147483647 - .5) * 34 } x.putImageData(d, 0, 0); x.strokeStyle = "#fff"; x.lineWidth = 2; x.beginPath(); x.moveTo(330, 20); x.lineTo(345, 700); x.stroke();
    const im = new Image(); im.src = c.toDataURL("image/png"); await im.decode(); window.vieille = im }, src);
  await e(`(() => { S.scenes = S.scenes.slice(0, 1); S.scenes[0].duree = 3; media[S.scenes[0].id] = {kind: "img", el: window.vieille}; renderMeta(); draw(0) })()`);
  const px = (x, y) => e(`(() => { const c = copie(media[S.scenes[0].id].el, 4000), k = c.width / 480; return [...c.getContext("2d").getImageData(Math.round(${x} * k), Math.round(${y} * k), 1, 1).data] })()`), taille = () => e("media[S.scenes[0].id].el.naturalWidth");
  const garder = async n => { if (dos) fs.writeFileSync(path.join(dos, "atelier-" + n + ".jpg"), Buffer.from((await e(`copie(media[S.scenes[0].id].el, 720).toDataURL("image/jpeg", .9)`)).split(",")[1], "base64")) };
  await clic("#cv"); await p.waitForSelector("#fse:not([hidden])"); await clic('#fseTools [data-t="edit"]'); await garder("0"); await photo("1");
  assert.ok((await px(337, 360))[1] > 240, "rayure au départ");
  let t = Date.now(); await clic('[data-a="pPy"][data-v="restaurer"]'); await dit("Photo restaurée"); console.log("restaurer", Date.now() - t, "ms"); await garder("restaurer"); const v = await px(337, 360), w = await px(325, 360); assert.ok(Math.abs(v[1] - w[1]) < 40, "rayure effacée : " + v + " / " + w);
  await clic('[data-a="pPy"][data-v="agrandir"]'); await dit("Photo agrandie"); assert.equal(await taille(), 960); await garder("agrandir");
  const vus = new Set(); for (const s of ["crayon", "peinture", "bd", "deuxtons", "neon"]) { t = Date.now(); await e(`document.getElementById("fseMsg").textContent = ""`); await clic(`[data-a="pPy"][data-v="${s}"]`); await dit("Photo transformée"); console.log(s, Date.now() - t, "ms"); await garder(s); vus.add(String(await px(240, 300))) } assert.equal(vus.size, 5); await photo("2");
  await clic('[data-a="pOrig"]'); assert.equal(await taille(), 480); assert.ok(!(await e("media[S.scenes[0].id].art")));
  // Voix : une note entrecoupée, dans un souffle continu
  const bruit = `(() => { const d = voiceBuf.getChannelData(0), z = (a, b) => { let s = 0; for (let i = a; i < b; i++) s += d[i] ** 2; return Math.sqrt(s / (b - a)) }, n = voiceBuf.sampleRate; return [z(n * .7 | 0, n * .95 | 0), z(n * .1 | 0, n * .4 | 0), d.length] })()`;
  await e(`(() => { ensureAC(); const n = ac.sampleRate, b = ac.createBuffer(1, n * 3, n), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (i / n % 1 < .5 ? .3 * Math.sin(i / n * 2 * Math.PI * 440) : 0) + (Math.random() - .5) * .08; voiceBuf = b; window.avant = b })()`);
  const a0 = await e(bruit); await clic('#fseTools [data-t="son"]'); t = Date.now(); await clic('[data-a="voixPy"]'); await dit("Voix nettoyée en profondeur"); console.log("voix", Date.now() - t, "ms"); const a1 = await e(bruit); assert.equal(a1[2], a0[2]); assert.ok(a1[1] / a1[0] > 5 * a0[1] / a0[0], "bruit : " + a0 + " / " + a1); await photo("3");
  await clic("#fseX");
  // Conversions de la vidéo enregistrée
  await e("doExport()"); await p.waitForSelector("#dl", { state: "attached", timeout: 30000 });
  const debuts = { mp4: /^....ftyp/s, leger: /^....ftyp/s, gif: /^GIF89a/, mp3: /^(ID3|\xff[\xe0-\xff])/ };
  for (const f of ["mp4", "leger", "gif", "mp3"]) {
    if (!await p.locator(`[data-f="${f}"]`).count()) continue; t = Date.now(); await clic(`[data-f="${f}"]`); await p.waitForFunction(() => /^Prêt|pas/.test(document.getElementById("ffStat").textContent) && !/Préparation/.test(document.getElementById("ffStat").textContent), null, { timeout: 100000 });
    console.log(f, Date.now() - t, "ms", await p.textContent("#ffStat")); const [d] = await Promise.all([p.waitForEvent("download"), clic(`[data-f="${f}"]`)]), o = fs.readFileSync(await d.path()); assert.match(o.toString("latin1", 0, 12), debuts[f], f); if (dos) fs.writeFileSync(path.join(dos, d.suggestedFilename().replace(/klip-ia-\d+/, "film")), o);
  }
  const lg = await e(`fetch(document.querySelector("#out video").src).then(r => r.blob()).then(b => filmLeger(b, 3, () => {})).then(async b => [b.size, await b.slice(4, 8).text()])`); assert.ok(lg[0] > 10000 && lg[1] === "ftyp", "version légère sans FFmpeg : " + lg);
  assert.match(await e(`fetch(document.querySelector("#out video").src).then(r => r.arrayBuffer()).then(film => FF.faire({op: "mp4", film, duree: 3}, [])).then(b => b.slice(4, 8).text())`), /ftyp/);
  const srt = await e("enSrt()"); assert.match(srt, /^1\n00:00:00,000 --> 00:00:03,000\n/);
  // Police importée depuis une archive ZIP, comme sur DaFont
  if (process.env.POLICE) { const z = require("node:zlib"), o = fs.readFileSync(process.env.POLICE), c = z.deflateRawSync(o), n = Buffer.from("Ma-Police.ttf"), L = Buffer.alloc(30), C = Buffer.alloc(46), E = Buffer.alloc(22); L.writeUInt32LE(0x04034b50); L.writeUInt16LE(8, 8); L.writeUInt32LE(c.length, 18); L.writeUInt32LE(o.length, 22); L.writeUInt16LE(n.length, 26); C.writeUInt32LE(0x02014b50); C.writeUInt16LE(8, 10); C.writeUInt32LE(c.length, 20); C.writeUInt32LE(o.length, 24); C.writeUInt16LE(n.length, 28); E.writeUInt32LE(0x06054b50); E.writeUInt16LE(1, 10); E.writeUInt32LE(46 + n.length, 12); E.writeUInt32LE(30 + n.length + c.length, 16);
    await p.setInputFiles("#polIn", { name: "ma_police.zip", mimeType: "application/zip", buffer: Buffer.concat([L, n, c, C, n, E]) }); await p.waitForFunction(() => /^Klip perso /.test(window.__e("S.police"))); assert.ok(await e(`document.fonts.check('400 40px "' + S.police + '"')`)) }
  await p.setInputFiles("#polIn", { name: "x.zip", mimeType: "application/zip", buffer: Buffer.from("pas une police") }); await p.waitForTimeout(300);
  await photo("4"); assert.deepEqual(envois, []); assert.deepEqual(erreurs, []); await b.close(); srv.close(); console.log("OK : ateliers Python et FFmpeg sur l'appareil");
})().catch(e => { console.error("ÉCHEC :", e); process.exit(1) });
