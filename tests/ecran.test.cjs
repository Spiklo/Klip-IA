// Lancer (Playwright requis) : node tests/ecran.test.cjs
// iPhone qui s'éteint pendant la création : l'écran est gardé allumé, et une demande coupée (voix, IA) repart une fois au retour, sans boucle ni double envoi sinon.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), http = require("node:http");
const site = path.join(__dirname, ".."), page = fs.readFileSync(path.join(site, "index.html"), "utf8").replace("const PY = atelier(", "window.__e = c => eval(c);\nconst PY = atelier(");
const srv = http.createServer((q, r) => { if (q.url === "/") { r.setHeader("content-type", "text/html"); return r.end(page) } try { r.end(fs.readFileSync(path.join(site, path.normalize(q.url.split("?")[0])))) } catch { r.statusCode = 404; r.end() } });
(async () => {
  await new Promise(ok => srv.listen(0, ok)); const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }); p.on("pageerror", e => assert.fail(e.message));
  await p.addInitScript(() => { window.vue_ = "visible"; Object.defineProperty(document, "visibilityState", { get: () => window.vue_ }); window.voir = v => { window.vue_ = v; document.dispatchEvent(new Event("visibilitychange")) }; window.verrous = []; Object.defineProperty(navigator, "wakeLock", { value: { request: async () => { const v = { pris: true, release: async () => { v.pris = false } }; window.verrous.push(v); return v } } }) });
  await p.route(/^https:/, r => r.abort()); await p.goto("http://localhost:" + srv.address().port); await p.waitForFunction(() => window.__e);
  const e = x => p.evaluate(k => window.__e(k), x);
  // Coupée par l'écran éteint : une seule relance, au retour
  const coupe = await e(`(async () => { let n = 0; const f = () => { n++; if (n === 1){ window.voir("hidden"); throw new TypeError("Load failed") } return "ok" }; const t = tenace(f); await new Promise(r => setTimeout(r, 50)); const avant = n; window.voir("visible"); return [await t, avant, n] })()`); assert.deepEqual(coupe, ["ok", 1, 2]);
  // Écran resté allumé, ou refus du serveur : pas de second envoi
  for (const err of [`new TypeError("Load failed")`, `{code: "rate_limited"}`]) assert.equal(await e(`(async () => { let n = 0; await tenace(() => { n++; ${/code/.test(err) ? `window.voir("hidden"); window.voir("visible");` : ""} throw ${err} }).catch(() => 0); return n })()`), 1);
  // La vraie voix : coupée puis obtenue
  const voix = await e(`(async () => { let n = 0; const vrai = window.fetch; window.fetch = async (u, o) => { if (!/klipia-voice/.test(u)) return vrai(u, o); n++; if (n === 1){ window.voir("hidden"); setTimeout(() => window.voir("visible"), 50); throw new TypeError("Load failed") } const w = new Uint8Array(44 + 16000), d = new DataView(w.buffer); "RIFF".split("").forEach((c, i) => w[i] = c.charCodeAt(0)); d.setUint32(4, 16036, true); "WAVEfmt ".split("").forEach((c, i) => w[8 + i] = c.charCodeAt(0)); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 16000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); "data".split("").forEach((c, i) => w[36 + i] = c.charCodeAt(0)); d.setUint32(40, 16000, true); return new Response(new Blob([w], {type: "audio/wav"})) }; S.voixoff = "Bienvenue à Marrakech."; const ok = await voixIA(); window.fetch = vrai; return [ok, n, !!voiceBuf] })()`); assert.deepEqual(voix, [true, 2, true]);
  // Écran allumé pendant la création, repris au retour, rendu à la fin
  await e(`occupe(true)`); await p.waitForFunction(() => window.verrous.length === 1); await e(`(window.voir("hidden"), window.voir("visible"), 0)`); await p.waitForFunction(() => window.verrous.length === 2);
  assert.equal(await e(`document.getElementById("gen").disabled`), true); await e(`(occupe(false), 0)`); await p.waitForFunction(() => !window.verrous[1].pris); assert.equal(await e(`document.getElementById("gen").disabled`), false);
  await b.close(); srv.close(); console.log("OK : écran gardé allumé, demande coupée relancée une fois");
})().catch(e => { console.error(e); process.exit(1) });
