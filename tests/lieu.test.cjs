// Lancer (Playwright et ffmpeg requis) : node tests/lieu.test.cjs
// Un client demande une vidéo sur une ville réelle, sans image fixe : chaque plan vient d'une vidéo qui nomme cette ville, jamais d'une autre ville ni d'une photo.
// Quand il n'y en a presque pas, c'est dit, et les textes sont accordés à ce qui se voit.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), os = require("node:os"), http = require("node:http"), { execFileSync } = require("node:child_process");
const site = path.join(__dirname, ".."), d0 = fs.mkdtempSync(path.join(os.tmpdir(), "lieu")), film = (n, s, t) => { const f = path.join(d0, n + ".webm"); execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", `testsrc2=s=320x180:r=15:d=${s}`, "-vf", `hue=h=${t}`, "-c:v", "libvpx", "-b:v", "300k", f]); return fs.readFileSync(f) };
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
const v = (id, tags, dur = 9) => ({ id: "pv" + id, url: `https://cdn.pixabay.com/video/${id}.mp4`, w: 1920, h: 1080, dur, tags, auteur: "a" + id, source: "Pixabay", page: `https://pixabay.com/videos/id-${id}/`, score: 1 });
// Étiquettes relevées sur Pixabay en décembre 2026, plus des leurres : autres villes, homonyme, drapeau
const MARRAKECH = [v(159727, "marrakech, morocco, koutobia"), v(137321, "marrakech, morocco, jemaa el-fnaa square, square, market, crowd"), v(245025, "marrakech, morocco, culture, arabic, market, souk, food"), v(128300, "morocco, marrakech, jemaa el-fnaa, market place, sunset"), v(137528, "spice, spice market, morocco, marrakech, souk, market stall"), v(394850, "essaouira, morocco, port, fortress"), v(202963, "mosque, morocco, casablanca"), v(113622, "desert, sand, morocco"), v(1, "marrakech restaurant, paris, france")];
const ALGER = [v(4488, "sea, pliers, beach, algiers, seaweed, jellyfish, water, waves", 29), v(133260, "algeria, flag, national flag, country"), v(373114, "algeria, africa, lake"), v(2, "algiers, new orleans, louisiana, ferry"), v(3, "casbah, tunis, tunisia")];
const CAS = {
  "Marrakech": { demande: "Fais-moi une vidéo sur Marrakech, 20 secondes, 0 image fixe", lieu: { nom: "Marrakech", noms: ["Marrakesh"], autres: ["Paris"], sujet: true }, bons: [159727, 137321, 245025, 128300, 137528], l: MARRAKECH, q: ["marrakech medina", "marrakech market", "marrakech koutoubia", "marrakech square"] },
  "Alger": { demande: "Une vidéo de 20 secondes sur Alger avec que des vraies vidéos", lieu: { nom: "Alger", noms: ["Algiers"], autres: ["New Orleans"], sujet: true }, bons: [4488], l: ALGER, q: ["algiers casbah", "algiers bay", "algiers post office", "algiers garden"], peu: true },
  "aucune": { demande: "Une vidéo de 20 secondes sur Alger, aucune image fixe", lieu: { nom: "Alger", noms: ["Algiers"], autres: ["New Orleans"], sujet: true }, bons: [], l: ALGER.slice(1), q: ["algiers casbah", "algiers bay", "algiers post office", "algiers garden"], peu: true },
  "lieu inventé": { demande: "Une vidéo de 20 secondes sur le café", lieu: { nom: "Rome", noms: ["Rome"], autres: [], sujet: true }, bons: [5, 6, 7, 8], l: [v(5, "coffee, cup"), v(6, "coffee, beans"), v(7, "coffee, barista"), v(8, "coffee, espresso")], q: ["coffee cup", "coffee beans", "coffee barista", "coffee espresso"], sans: true },
};
(async () => {
  const court = film("c", 9, 0), long = film("l", 29, 90), srv = http.createServer((q, r) => { try { const f = q.url.split("?")[0]; let d = fs.readFileSync(path.join(site, path.normalize(f).replace(/^\/$/, "/index.html"))); if (f === "/") d = String(d).replace("const PY = atelier(", "window.__e = c => eval(c); const PY = atelier("); r.end(d) } catch (e) { r.statusCode = 404; r.end() } }).listen(0), b = await chromium.launch();
  for (const [nom, c] of Object.entries(CAS)) {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } }), headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, vus = [], ia = []; p.on("pageerror", e => assert.fail(nom + " : " + e.message));
    const plan = { compris: "une vidéo", limite: "", lieu: c.lieu, titre: nom, marque: "", palette: ["#4d0626", "#f2b31b", "#e8611c", "#f6ead6"], montage: "naturel", sujetEn: "travel", voix: "nova", jeu: "", description: "La Grande Poste vous attend.", hashtags: [], musique: "pop", musiqueMots: "pop, happy", scenes: c.q.map((q, i) => ({ demande: "la ville", mise: "film", dit: "", texte: "La Casbah se visite.", gros: i ? "" : nom, visuels: [q], duree: 5 })) };
    await p.route(/^https:/, r => {
      const u = r.request().url(); if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers });
      if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
      if (u.includes("klipia-ai")) {
        const t = JSON.parse(r.request().postData()).prompt; ia.push(t); const accord = /images réellement trouvées/.test(t);
        // L'IA qui trie se trompe exprès : elle accepte tout. La preuve par les étiquettes doit suffire
        const tri = /vidéos de banque décrites/.test(t) && { choix: Object.fromEntries(c.q.map((_, i) => [i + 1, [...t.matchAll(new RegExp(`^(${i + 1}[a-h]) :`, "gm"))].map(x => x[1])])), general: [...t.matchAll(/^([sl][a-l]) :/gm)].map(x => x[1]) };
        return r.fulfill({ headers, json: { text: JSON.stringify(/correcteur professionnel/.test(t) ? { textes: {} } : accord ? { voix: "", description: "La ville au bord de la mer.", scenes: c.q.map((_, i) => ({ n: i + 1, gros: "La mer", texte: "La mer brille." })) } : tri || plan) } });
      }
      if (u.includes("commons.wikimedia.org")) return r.fulfill({ headers, json: {} });
      if (u.includes("klipia-media") && !u.includes("proxy")) { vus.push(u); return r.fulfill({ headers, json: { items: /type=videos/.test(u) ? c.l : /type=photos/.test(u) ? [{ ...v(99, c.lieu.noms[0] + ", city"), id: "photo" }] : [], q: "" } }) }
      return /cdn\.pixabay/.test(u) ? r.fulfill({ headers, contentType: "video/webm", body: /4488/.test(u) ? long : court }) : r.abort();
    });
    await p.goto("http://localhost:" + srv.address().port); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); const e = x => p.evaluate(k => window.__e(k), x);
    if (await p.locator("#voixOn").count()) await e(`(document.getElementById("voixOn").checked = false, 0)`);
    await p.fill("#sujet", c.demande); await p.click("#gen"); await p.waitForSelector("#vueResultat:not([hidden])", { timeout: 90000 });
    const s = await e(`({T: total(), d: S.description, l: S.scenes.map(x => ({k: x.kind || x.mise || "film", d: +x.duree.toFixed(2), id: x.clip ? +x.clip.id.slice(2) : 0, off: +(x.off || 0).toFixed(1), im: !!media[x.id] && media[x.id].kind, texte: x.texte, gros: x.gros}))})`), dit = await p.textContent("#genPlus"), txt = nom + " : " + s.T + " " + JSON.stringify(s.l) + dit;
    if (process.env.VOIR) console.log(txt);
    assert.ok(Math.abs(s.T - 20) < .15, "durée : " + txt); assert.ok(s.l.every(x => x.im !== "img"), "aucune photo : " + txt); 
    if (c.sans) { assert.ok(s.l.some(x => c.bons.includes(x.id)), txt); await p.close(); continue }
    assert.ok(!vus.some(u => /type=photos/.test(u)), "aucune recherche de photo"); assert.ok(s.l.every(x => !x.id || c.bons.includes(x.id)), "une image d'ailleurs : " + txt);
    if (c.bons.length) assert.ok(s.l.filter(x => x.id).reduce((a, x) => a + x.d, 0) > 16, "surtout des plans filmés : " + txt);
    if (c.peu) { assert.match(dit, /Alger/); assert.match(dit, c.bons.length ? /une seule vidéo/ : /aucune vidéo/); assert.ok(!/Casbah|Poste/.test(JSON.stringify(s)), "textes accordés aux images : " + txt); const o = s.l.filter(x => x.id).map(x => x.off); assert.equal(new Set(o).size, o.length, "des passages différents : " + txt) }
    else { assert.ok(new Set(s.l.filter(x => x.id).map(x => x.id)).size >= 4, "des vidéos variées : " + txt); assert.ok(!/trouvé que|Pas trouvé/.test(dit), txt) }
    console.log(nom, "OK"); await p.close();
  }
  await b.close(); srv.close(); fs.rmSync(d0, { recursive: true }); console.log("OK lieu");
})().catch(e => { console.error(e.message); process.exit(1) });
