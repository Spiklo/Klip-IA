// Lancer (Playwright requis) : node tests/web.test.cjs [chemin/index.html]
// Transitions, filtres, stickers et effets viennent du web ; si le web ne répond pas, la vidéo reste utilisable. Aucun vrai service n'est appelé.
// Variables facultatives : CAPTURES=dossier (images des écrans), PAQUETS=dossier (vrais paquets npm décompressés : gt, ig, lottie-web)
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs");
const page0 = "file://" + path.resolve(process.argv[2] || path.join(__dirname, "../index.html")), dos = process.env.CAPTURES, paq = process.env.PAQUETS;
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
const rouge = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR42mP4z8AAAAMBAQD3A0FDAAAAAElFTkSuQmCC", "base64");
const svg = c => `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512"><rect width="512" height="512" fill="${c}"/></svg>`;
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), erreurs = [], urls = [], streamline = []; let horsLigne = false;
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dos ? 2 : 1 }); p.on("pageerror", e => erreurs.push(e.message));
  await p.route(/^https?:/, async r => {
    const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }, lire = f => fs.readFileSync(path.join(paq, f)); urls.push(u);
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
    if (horsLigne) return r.abort();
    if (u.includes("gl-transitions")) return r.fulfill({ headers: cors, body: paq ? lire("gt/package/transitions/" + path.basename(u)) : "uniform float force; // = 1\nvec4 transition(vec2 uv){return uv.x<progress*force?getToColor(uv):getFromColor(uv);}" });
    if (u.includes("instagram.css")) return r.fulfill({ headers: cors, body: paq ? lire("ig/package/dist/instagram.min.css") : ".filter-moon{-webkit-filter:grayscale(1);filter:grayscale(1)}.filter-moon::before{background:rgba(0,0,0,.1);mix-blend-mode:multiply}" });
    if (u.includes("lottie-web")) return paq ? r.fulfill({ headers: cors, contentType: "text/javascript", body: lire("lottie-web/package/build/player/lottie_canvas.min.js") }) : r.abort();
    if (u.includes("notoemoji") && paq) return r.fulfill({ headers: cors, contentType: u.endsWith("svg") ? "image/svg+xml" : "application/json", body: Buffer.from(await (await fetch(u)).arrayBuffer()) });
    if (u.includes("iconify.design/search")) { streamline.push(new URL(u).searchParams.get("query")); return r.fulfill({ headers: cors, json: { icons: ["streamline-plump-color:camera-1", "streamline-plump-color:camera-1-flat", "fa7-brands:tiktok", "logos:spotify", "autre:x"] } }) }
    if (u.includes("iconify.design")) return r.fulfill({ headers: cors, contentType: "image/svg+xml", body: svg("#00ff00") });
    if (u.includes("commons.wikimedia.org/w/api")) { const v = (id, lic, h) => ({ pageid: id, index: id, title: "File:Beach.webm", videoinfo: [{ duration: 9, thumburl: "https://upload.wikimedia.org/p.jpg", descriptionurl: "https://commons.wikimedia.org/x", extmetadata: { LicenseShortName: { value: lic }, Artist: { value: "<a href='x'>Zoé</a>" } }, derivatives: [{ src: "https://upload.wikimedia.org/" + id + ".webm", type: "video/webm; codecs=vp9", width: 854, height: h }] }] });
      return r.fulfill({ headers: cors, json: { query: { pages: { 1: v(1, "CC BY 4.0", 480), 2: v(2, "CC BY-SA 4.0", 480), 3: v(3, "Public domain", 480), 4: v(4, "CC0", 1080) } } } }) }
    if (u.includes("proxy=")) return r.fulfill({ headers: cors, contentType: "image/png", body: rouge });
    if (u.includes("/klipia-media")) { const q = new URL(u).searchParams, t = q.get("type");
      return r.fulfill({ headers: cors, json: { items: t === "stickers" ? [{ id: "ic1", url: "https://api.iconify.design/twemoji/cake.svg?height=512", thumb: "https://api.iconify.design/twemoji/cake.svg?height=96", titre: "cake", source: "Twemoji", licence: "CC BY 4.0", credit: true }] : t === "videos" ? [{ id: "pb1", url: "https://cdn.pixabay.com/1.mp4", poster: "https://cdn.pixabay.com/1.jpg", source: "Pixabay", auteur: "a" }] : [] } }) }
    return r.abort();
  });
  const sc = (id, o) => ({ id, texte: "", duree: 3, couleurs: ["#ff0000", "#ff0000"], fond: "uni", trans: "fondu", son: "aucun", ...o });
  const poser = scenes => p.evaluate(s => localStorage.setItem("klipia.projets", JSON.stringify([{ id: "p1", nom: "T", date: 1798000000000, data: { titre: "", style: "aucun", scenes: s } }])), scenes);
  const ouvrir = async () => { await p.goto(page0); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); if (await p.locator("#pList [data-o]").count()) await p.evaluate(() => document.querySelector("#pList [data-o]").click()) };
  const clic = s => p.evaluate(x => { const e = document.querySelector(x); if (!e) throw new Error("absent : " + x); e.click() }, s), projet = () => p.evaluate(() => JSON.parse(localStorage.getItem("klipia.projet")));
  const pixel = (x, y) => p.evaluate(([x, y]) => { const c = document.getElementById("cv"); return [...c.getContext("2d").getImageData(c.width * x, c.height * y, 1, 1).data].slice(0, 3) }, [x, y]);
  const photo = n => dos && p.screenshot({ path: path.join(dos, n + ".png") });
  await ouvrir();
  await poser([sc("a", { filtre: "w:moon" }), sc("b", { couleurs: ["#0000ff", "#0000ff"], trans: "w:WhipPan" })]); await ouvrir(); await p.waitForTimeout(700);
  // Filtre du web : l'image rouge devient grise
  const g = await pixel(.5, .5); assert.ok(Math.max(...g) - Math.min(...g) < 12, "filtre gris attendu : " + g);
  assert.ok(urls.some(u => /gl-transitions@[\d.]+\/transitions\/WhipPan\.glsl$/.test(u)));
  // Stickers : la liste animée s'ouvre d'abord, puis une recherche
  await p.evaluate(() => window.ouvrirBiblio("stickers", "")); await p.waitForTimeout(paq ? 2500 : 200);
  assert.ok(await p.evaluate(() => document.querySelectorAll(".fseBibG.stk img").length) > 100); await photo("web-1-stickers");
  await clic('[data-a="bibS"][data-v="cake"]'); await p.waitForFunction(() => document.querySelectorAll(".fseBibG.stk img").length === 4); assert.deepEqual(streamline, ["cake"]); assert.ok(await p.locator(".fseBibG.stk img[src='https://api.iconify.design/fa7-brands/tiktok.svg?height=96&color=%23ffffff']").count()); await clic('[data-a="bibU"]'); await p.waitForTimeout(400);
  let s = (await projet()).scenes[0]; assert.equal(s.stick.w.u, "https://api.iconify.design/twemoji/cake.svg?height=512");
  assert.match(await p.textContent("#credits"), /Crédit à ajouter.*Twemoji/); await photo("web-2-sticker");
  assert.ok(await p.evaluate(() => { const c = document.getElementById("cv"), d = c.getContext("2d").getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 4) if (d[i + 1] > 240 && d[i] < 20) return true }), "le sticker est dessiné");
  // Transitions et filtres proposés dans l'éditeur
  await p.evaluate(() => document.querySelector('#fseTools [data-t="fx"]').click()); assert.equal(await p.evaluate(() => document.querySelectorAll('[data-a="tr"]').length), 18 + 48);
  await clic('[data-a="trT"]'); assert.ok(await p.evaluate(() => document.querySelectorAll('[data-a="tr"]').length) > 500); await photo("web-3-effets");
  await p.evaluate(() => document.querySelector('#fseTools [data-t="flt"]').click()); assert.ok(await p.evaluate(() => document.querySelectorAll('[data-a="flt"]').length) >= 60); await photo("web-4-filtres");
  // Vidéos : Wikimedia Commons s'ajoute à Pixabay, sans les licences « partage à l'identique »
  await p.evaluate(() => window.ouvrirBiblio("videos", "")); await clic('[data-a="bibS"][data-v="sea"]'); await p.waitForFunction(() => /Wikimedia/.test(document.querySelector("#bibR").textContent));
  assert.equal(await p.evaluate(() => document.querySelectorAll(".fseBibG button").length), 3);
  // Rien d'étranger n'est gardé dans un projet
  await poser([sc("a", { filtre: "w:<x>", trans: "w:../../x", stick: { e: "x", w: { u: "https://mechant.example/a.svg" } } })]); await ouvrir(); s = (await projet()).scenes[0];
  assert.equal(s.filtre, "aucun"); assert.notEqual(s.trans, "w:../../x"); assert.equal(s.stick.w, undefined);
  // Web injoignable : la page marche, les réglages sont conservés
  horsLigne = true; await poser([sc("a", { filtre: "w:moon", stick: { e: "🔥" } }), sc("b", { trans: "w:Cube" })]); await ouvrir(); await p.waitForTimeout(300);
  assert.ok((await pixel(.5, .5))[0] > 200, "image visible sans filtre"); assert.equal((await projet()).scenes[1].trans, "w:Cube");
  assert.deepEqual(erreurs, []); console.log("OK : ressources du web branchées, et la vidéo marche sans elles"); await b.close();
})().catch(e => { console.error("ÉCHEC :", e.stack); process.exit(1) });
