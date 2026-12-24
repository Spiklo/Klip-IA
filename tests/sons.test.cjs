// Lancer (Playwright requis) : node tests/sons.test.cjs [chemin/index.html]
// Écritures, fonds animés, voix retirée d'une musique, voix nettoyée. Aucun service n'est appelé.
// Le script de la page est isolé : une copie temporaire expose ses fonctions au test.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), os = require("node:os"), dos = process.env.CAPTURES;
const src = fs.readFileSync(path.resolve(process.argv[2] || path.join(__dirname, "../index.html")), "utf8"), i = src.lastIndexOf("}\n</script>"), tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "klip-")), "page.html");
fs.writeFileSync(tmp, src.slice(0, i) + "window.__e = c => eval(c);\n" + src.slice(i));
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), erreurs = [], polices = []; p.on("pageerror", e => erreurs.push(e.message));
  await p.route(/^https?:/, r => { const u = r.request().url(); if (/fonts\.googleapis/.test(u)){ polices.push(u); return r.fulfill({ contentType: "text/css", body: "" }) } return r.abort() });
  await p.goto("file://" + tmp); await p.waitForFunction(() => window.__e);
  const e = c => p.evaluate(x => window.__e(x), c);
  // Musique stéréo : une voix à 1000 Hz au centre, un instrument à 440 Hz à gauche, une basse à 60 Hz au centre
  const forces = await e(`(async () => { ensureAC(); const sr = 44100, n = sr * 3, b = ac.createBuffer(2, n, sr), f = (x, h) => { let a = 0, c = 0; const d = x.getChannelData(0); for (let i = sr; i < sr * 2; i++){ a += d[i] * Math.sin(2 * Math.PI * h * i / sr); c += d[i] * Math.cos(2 * Math.PI * h * i / sr) } return Math.hypot(a, c) / sr * 2 };
    for (let k = 0; k < 2; k++){ const d = b.getChannelData(k); for (let i = 0; i < n; i++) d[i] = .3 * Math.sin(2 * Math.PI * 1000 * i / sr) + .3 * Math.sin(2 * Math.PI * 60 * i / sr) + (k ? 0 : .3 * Math.sin(2 * Math.PI * 440 * i / sr)) }
    musBuf = b; musInfo = {licence: "CC BY"}; const m = await musiqueSansVoix(), r = [m, f(musBuf, 1000), f(musBuf, 440), f(musBuf, 60)]; await musiqueSansVoix(); r.push(musBuf === b); musInfo = {licence: "CC BY-NC-ND"}; r.push(await musiqueSansVoix()); return r })()`);
  assert.equal(forces[0], "Voix retirée de la musique"); assert.ok(forces[1] < .03, "voix : " + forces[1]); assert.ok(forces[2] > .2, "instrument : " + forces[2]); assert.ok(forces[3] > .2, "basse : " + forces[3]); assert.equal(forces[4], true); assert.match(forces[5], /interdit/);
  // Voix : du souffle partout, des mots une demi-seconde sur deux
  const v = await e(`(async () => { const sr = 44100, n = sr * 4, b = ac.createBuffer(1, n, sr), d = b.getChannelData(0), mes = (x, a, z) => { let s = 0; const q = x.getChannelData(0); for (let i = a * sr | 0; i < z * sr; i++) s += q[i] * q[i]; return Math.sqrt(s / ((z - a) * sr)) };
    for (let i = 0; i < n; i++) d[i] = (Math.random() - .5) * .02 + (i / sr % 1 < .5 ? .25 * Math.sin(2 * Math.PI * 300 * i / sr) : 0); voiceBuf = b; const av = mes(b, 1.1, 1.4) / mes(b, 1.75, 1.95), m = await nettoyerVoix(); return [m, av, mes(voiceBuf, 1.1, 1.4) / mes(voiceBuf, 1.75, 1.95), voiceBuf.duration] })()`);
  assert.equal(v[0], "Voix nettoyée"); assert.ok(v[2] > v[1] * 3, "souffle réduit : " + v[1] + " puis " + v[2]); assert.ok(Math.abs(v[3] - 4) < .01);
  // Chaque fond animé se dessine et bouge
  const img = await e(`(() => { voiceBuf = null; const o = document.createElement("canvas"); o.width = 1080; o.height = 640; const g = o.getContext("2d"); let fixes = []; FONDS.forEach(([f], k) => { setProject({titre: "x", scenes: [{texte: "", duree: 4, fond: f, couleurs: ["#1a1040", "#3a2a80"]}]}); S.style = "aucun"; draw(.5); const a = cv.toDataURL(); draw(2); if (f !== "uni" && a === cv.toDataURL()) fixes.push(f); g.drawImage(cv, k % 6 * 180, (k / 6 | 0) * 320, 180, 320) }); return [fixes, o.toDataURL("image/jpeg").split(",")[1]] })()`);
  assert.deepEqual(img[0], []); if (dos) fs.writeFileSync(path.join(dos, "fonds.jpg"), Buffer.from(img[1], "base64"));
  await e(`choisirPolice("Playfair Display")`); assert.ok(polices.some(u => u.includes("Playfair+Display:wght@700"))); assert.equal(await e(`S.police`), "Playfair Display"); assert.match(await e(`ecriture(40, "")`), /Playfair/);
  assert.deepEqual(erreurs, []); await b.close(); fs.rmSync(path.dirname(tmp), { recursive: true }); console.log("OK : écritures, fonds animés, sons");
})().catch(e => { console.error("ÉCHEC :", e); process.exit(1) });
