// Lancer (Playwright requis) : node tests/trafic.test.cjs [dossier du site]
// Trafic Supabase : un média est pris à la source ; le relais ne sert que si le site refuse, et ce refus est retenu.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), http = require("node:http");
const site = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
(async () => {
  const srv = http.createServer((q, r) => { try { const f = q.url.split("?")[0]; let d = fs.readFileSync(path.join(site, path.normalize(f).replace(/^\/$/, "/index.html"))); if (f === "/") d = String(d).replace("const PY = atelier(", "window.__e = c => eval(c); const PY = atelier("); r.end(d) } catch (e) { r.statusCode = 404; r.end() } }).listen(0);
  const b = await chromium.launch();
  const p = await b.newPage(), vus = [], headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
  await p.route(/^https:/, r => { const u = r.request().url(); if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux }); if (/ouvert\.test|ferme\.test/.test(u)) vus.push(u);
    return u.includes("proxy=") || u.startsWith("https://ouvert.test") ? r.fulfill({ headers, body: "film" }) : r.abort() });
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => window.__e);
  const taille = u => p.evaluate(x => window.__e(`dl(${JSON.stringify(x)})`).then(y => y.size), u);
  assert.equal(await taille("https://ouvert.test/a.mp4"), 4); assert.equal(vus.length, 1, "rien par le relais");
  assert.equal(await taille("https://ferme.test/a.mp4"), 4); assert.equal(await taille("https://ferme.test/b.mp4"), 4);
  assert.deepEqual(vus.slice(1).map(u => u.includes("proxy=")), [false, true, true], "un seul essai direct sur un site qui refuse");
  await b.close(); srv.close(); console.log("OK : médias pris à la source, relais en secours");
})().catch(e => { console.error("ÉCHEC :", e); process.exit(1) });
