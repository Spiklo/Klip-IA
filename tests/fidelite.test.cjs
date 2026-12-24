// Lancer (Playwright requis) : node tests/fidelite.test.cjs [chemin/index.html]
// Les images suivent la demande (mots anglais envoyés tels quels, média hors sujet refusé) et la barre de lecture se glisse. Aucun vrai service n'est appelé.
// Variables facultatives : MEDIAS=dossier (clips .webm réels), CAPTURES=dossier.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs");
const page0 = "file://" + path.resolve(process.argv[2] || path.join(__dirname, "../index.html")), dos = process.env.CAPTURES, reels = process.env.MEDIAS;
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
// Banque d'images fabriquée : le hors sujet vient en premier, avec la meilleure note du serveur
const banque = [["reveil", "alarm, clock, time, retro, vintage, watch"], ["avion", "model airplane, scale model, hobby"], ["foret", "man, walking, forest, fog"],
  ["defile", "woman, fashion model, runway, fashion show, gown"], ["mode", "woman, fashion model, dress, posing"], ["abbaye", "abbey, interior, stone, arches"], ["cloitre", "cloister, arches, columns, abbey"], ["eglise", "church, columns, interior"]];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: dos ? 2 : 1 }), prompts = [], cherches = [], erreurs = [];
  p.on("pageerror", e => erreurs.push(e.message));
  const films = reels ? fs.readdirSync(reels).filter(f => f.endsWith(".webm")) : []; let reponse;
  await p.route(/^https?:/, async r => {
    const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
    if (u.includes("/klipia-ai") && JSON.parse(r.request().postData()).photos) return r.fulfill({ headers: cors, json: { text: JSON.stringify({ photos: [] }) } });
    if (u.includes("/klipia-ai")) { prompts.push(JSON.parse(r.request().postData()).prompt); return r.fulfill({ headers: cors, json: { text: JSON.stringify(reponse) } }) }
    if (u.includes("proxy=")) return u.includes("webm") ? r.fulfill({ headers: cors, contentType: "video/webm", body: fs.readFileSync(path.join(reels, films[+u.match(/f(\d+)\.webm/)[1] % films.length])) }) : r.fulfill({ headers: cors, contentType: "image/png", body: png });
    if (u.includes("/klipia-media")) {
      const q = new URL(u).searchParams, t = q.get("type"); cherches.push([t, q.get("q"), q.get("tr")]);
      const ext = t === "videos" && films.length ? ".webm" : t === "photos" && !films.length ? ".png" : "";
      return r.fulfill({ headers: cors, json: { items: ext ? banque.flatMap(([n, tags], i) => [0, 1, 2].map(k => ({ id: n + k, url: `https://cdn.pixabay.com/${n}${k}-f${i}${ext}`, source: "Pixabay", auteur: n + k, tags, w: 720, h: 1280, score: 1 - i / 100 }))) : [] } });
    }
    return r.abort();
  });
  const clic = s => p.evaluate(x => document.querySelector(x).click(), s), scenes = () => p.evaluate(() => JSON.parse(localStorage.getItem("klipia.projet")).scenes);
  const fini = id => p.waitForFunction(i => !document.getElementById(i).disabled, id, { timeout: 40000 }), clips = l => l.filter(x => x.clip).map(x => x.clip.id);
  await p.goto(page0); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent));
  const sc = visuels => ({ dit: "", texte: "Texte", gros: "", visuels, duree: 5 });
  await p.fill("#sujet", "Un défilé de mode"); await p.setInputFiles("#medMulti", [{ name: "robe.png", mimeType: "image/png", buffer: png }]); await p.waitForFunction(() => document.querySelectorAll("#mesv span").length === 1);
  reponse = { compris: "un défilé.", titre: "Défilé", montage: "retro", sujetEn: "fashion model", musique: "aucune", scenes: [sc(["vintage fashion shoot", "fashion model posing"]), sc(["fashion show runway"]), sc(["fashion model dress"]), sc(["quantum blockchain idea"])] };
  await clic("#gen"); await fini("gen");
  let l = await scenes(); assert.ok(clips(l).length >= 3); assert.ok(clips(l).every(i => /^(defile|mode)/.test(i)), "clips hors sujet : " + clips(l));
  assert.ok(cherches.filter(x => x[0] === "videos" || x[0] === "photos").every(x => x[2] === "0"), "les mots anglais de l'IA ne sont pas retraduits");
  assert.match(prompts[0], /Ne mélange jamais le sujet et le lieu/);
  // Les couleurs des photos du client ne sont pas changées par le style ; les clips filmés, si
  assert.ok(l.some(x => !x.clip && x.filtre === "aucun")); assert.ok(l.filter(x => x.clip).every(x => x.filtre === "vintage"));

  // « Dans une abbaye » : sujet et lieu, une recherche ratée essaie les autres, jamais d'image hors sujet
  const reg = l.map((x, i) => [x, i]).filter(([x]) => x.clip).map(([, i]) => i), mots = ["fashion show runway", "abbey interior", "zzz introuvable", "cloister arches"];
  reponse = { reponse: "Voilà.", sujet: "Défilé dans une abbaye", montage: "chic", clips: reg.map((n, k) => ({ scene: n, recherche: mots[k % 4] })) };
  await p.fill("#askQ", "Je veux le défilé dans une abbaye"); await clic("#askGo"); await fini("askGo");
  l = await scenes(); assert.ok(clips(l).some(i => /^(abbaye|cloitre)/.test(i))); assert.ok(clips(l).some(i => /^defile/.test(i))); assert.ok(clips(l).every(i => !/^(reveil|avion|foret)/.test(i)), "hors sujet : " + clips(l));
  assert.ok(l.filter(x => !x.clip).length >= 1, "la photo du client reste"); assert.ok(l.filter(x => x.clip).every(x => x.duree <= 4.6), "plans filmés trop longs : " + l.map(x => x.duree));

  // Barre de lecture : le petit cercle se glisse au doigt, la lecture reprend si elle était en cours
  const val = () => p.evaluate(() => +document.getElementById("prog").value), max = await p.evaluate(() => +document.getElementById("prog").max), txt = () => p.textContent("#play");
  assert.ok(max > 5); await p.locator(".barre").scrollIntoViewIfNeeded(); const z = await p.locator(".barre").boundingBox(), y = z.y + z.height / 2; assert.ok(z.height >= 44, "zone assez grande pour le doigt");
  await p.mouse.move(z.x + 11, y); await p.mouse.down(); await p.mouse.move(z.x + z.width * .5, y, { steps: 5 }); assert.ok(Math.abs(await val() - max / 2) < .3); if (dos) await p.screenshot({ path: path.join(dos, "barre.png") });
  await p.mouse.move(z.x + z.width * .25, y, { steps: 5 }); const recul = await val(); assert.ok(recul < max * .3 && recul > max * .15, "recule"); await p.mouse.up(); assert.equal(await txt(), "Lecture");
  await clic("#play"); await p.waitForTimeout(400); assert.ok(await val() > recul, "la lecture repart de l'endroit choisi"); assert.equal(await txt(), "Pause");
  await p.mouse.move(z.x + z.width * .5, y); await p.mouse.down(); assert.equal(await txt(), "Lecture"); await p.mouse.up(); assert.equal(await txt(), "Pause"); await p.waitForTimeout(300); assert.ok(await val() > max * .48);
  await clic("#play"); const a = await val(); await p.focus("#prog"); for (let i = 0; i < 20; i++) await p.keyboard.press("ArrowLeft"); assert.ok(await val() < a - .5, "flèches du clavier");
  await p.touchscreen.tap(z.x + z.width * .8, y); assert.ok(Math.abs(await val() - max * .8) < max * .06, "un toucher suffit"); assert.match(await p.textContent("#tps1"), /^00:\d\d$/);
  assert.deepEqual(erreurs, []); await b.close(); console.log("OK : images fidèles à la demande, barre de lecture");
})().catch(e => { console.error("ÉCHEC :", e); process.exit(1) });
