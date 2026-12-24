// Lancer (Playwright requis) : node tests/etapes.test.cjs [chemin/index.html]
// « Aucun » à chaque étape, étape « Trouver des effets », et bande de montage visible avec un panneau ouvert. Aucun vrai service n'est appelé.
// Variable facultative CAPTURES=dossier : enregistre des images de l'écran.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs");
const src = path.resolve(process.argv[2] || path.join(__dirname, "../index.html")), dos = process.env.CAPTURES, tmp = path.join(path.dirname(src), "test_etapes_tmp.html");
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
function wav(sec) { const sr = 8000, n = sec * sr, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(9000 * Math.sin(i / 6)), 44 + i * 2); return b }
fs.writeFileSync(tmp, fs.readFileSync(src, "utf8").replace("const PY = atelier(", "window.__e = c => eval(c);\nconst PY = atelier("));
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dos ? 2 : 1, hasTouch: true }), prompts = [], cherches = [], voixDem = [], erreurs = []; p.on("pageerror", e => erreurs.push(e.message));
  // Trois petits films fabriqués ici : une image, un effet sur fond noir, un effet sur fond blanc (à refuser)
  await p.goto("about:blank"); const films = {}; for (const [n, fond, point] of [["plan", "#3a7d44", "#d9b26f"], ["noir", "#000", "#fff"], ["blanc", "#fff", "#ccc"]]) films[n] = Buffer.from(await p.evaluate(async ([fond, point]) => {
    const c = document.createElement("canvas"); c.width = 180; c.height = 320; const g = c.getContext("2d"), r = new MediaRecorder(c.captureStream(20), { mimeType: "video/webm" }), l = []; r.ondataavailable = e => l.push(e.data); r.start(); let k = 0; const t = setInterval(() => { g.fillStyle = fond; g.fillRect(0, 0, 180, 320); g.fillStyle = point; g.fillRect(20 + k++ * 2, 90, 50, 50) }, 50);
    await new Promise(ok => setTimeout(ok, 1500)); clearInterval(t); await new Promise(ok => { r.onstop = ok; r.stop() }); return new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result.split(",")[1]); f.readAsDataURL(new Blob(l)) });
  }, [fond, point]), "base64");
  let reponse, lent = 0, n = 0;
  await p.route(/^https?:/, async r => {
    const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }; if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
    if (u.includes("/klipia-ai")) { const q = JSON.parse(r.request().postData()).prompt; if (/correcteur professionnel/.test(q)) return r.fulfill({ headers: cors, json: { text: "{\"textes\":{}}" } }); prompts.push(q); return r.fulfill({ headers: cors, json: { text: JSON.stringify(/réalisateur et monteur/.test(q) ? reponse : {}) } }) }
    if (u.includes("/klipia-voice")) { voixDem.push(1); if (lent) await new Promise(ok => setTimeout(ok, 800)); return r.fulfill({ headers: cors, contentType: "audio/wav", body: wav(10) }) }
    const f = u.includes("proxy=") ? decodeURIComponent(u.split("proxy=")[1]) : u;
    if (f.endsWith(".mp3")) return r.fulfill({ headers: cors, contentType: "audio/wav", body: wav(35) }); const m = f.match(/(plan|noir|blanc)\d*\.webm$/); if (m) return r.fulfill({ headers: cors, contentType: "video/webm", body: films[m[1]] });
    if (u.includes("/klipia-media")) { const s = new URL(u).searchParams, t = s.get("type"), q = s.get("q"); cherches.push([t, q]); if (lent) await new Promise(ok => setTimeout(ok, lent)); const un = (x, tags) => ({ id: x + ++n, url: "https://cdn.pixabay.com/" + n + "/" + x, source: "Pixabay", auteur: "a", score: 1, tags, titre: tags });
      return r.fulfill({ headers: cors, json: { items: t === "effets" ? [un("noir.webm", "ocean waves"), un("blanc.webm", q + " white"), un("noir.webm", q + " overlay")] : t === "videos" ? [1, 2, 3, 4].map(i => un("plan" + i + ".webm", q)) : t === "music" ? [un("a.mp3", "pop happy")] : [] } }) }
    return r.abort();
  });
  const e = c => p.evaluate(x => window.__e(x), c), clic = s => p.evaluate(x => document.querySelector(x).click(), s), fini = () => p.waitForFunction(() => !document.getElementById("gen").disabled, null, { timeout: 60000 });
  const scenes = () => e("JSON.parse(JSON.stringify(S.scenes.map(x => ({...x, m: media[x.id] ? media[x.id].kind : ''}))))"), photo = async x => { if (dos) { await p.waitForTimeout(350); await p.screenshot({ path: path.join(dos, "etapes-" + x + ".png") }) } };
  const plan = () => ({ compris: "un café", titre: "Mon café", montage: "retro", sujetEn: "coffee", voix: "cedar", jeu: "", musique: "pop", musiqueMots: "pop", hashtags: ["#cafe"], scenes: ["LE CAFÉ", "", "", ""].map((gros, i) => ({ demande: "le café", dit: "Une phrase de voix numéro " + i, texte: "Texte " + i, gros, visuels: ["coffee cup " + i], duree: 4, effet: ["lumiere", "neige", "bokeh", ""][i], voile: ["", "light leak", "snow", ""][i] })) });
  const creer = async t => { await e('vue("creer")'); await p.fill("#sujet", t); reponse = plan(); await clic("#gen") };
  await p.goto("file://" + tmp); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); await clic('#chDuree [data-v="15"]');

  // Automatique : l'étape existe, un effet filmé est trouvé, seulement sur fond noir et dans le sujet ; la neige non demandée est refusée
  lent = 500; await creer("Une vidéo de mon café"); await p.waitForTimeout(300); assert.match(await p.textContent("#avance"), /Trouver des effets/); assert.ok(await p.locator("#avance button").count() >= 3); await photo("creation"); lent = 0; await fini();
  assert.ok(prompts[0].length < 12000, "consigne : " + prompts[0].length); assert.match(prompts[0], /"voile"/); assert.doesNotMatch(prompts[0].match(/- "effet"[^\n]*/)[0], /neige|pluie/);
  let s = await scenes(); assert.equal(s.find(x => x.grp === 1).fx, "lumiere"); assert.equal(s.find(x => x.grp === 3).fx, "bokeh"); assert.ok(s.every(x => x.fx !== "neige"));
  const v = s.filter(x => x.sur); assert.equal(v.length, 1); assert.equal(v[0].grp, 2); assert.match(v[0].sur.url, /noir\.webm/); assert.match(v[0].sur.titre, /light leak/); assert.ok(!cherches.some(x => x[0] === "effets" && /snow/.test(x[1])));
  assert.match(await p.textContent("#genPlus"), /Effets ajoutés/); assert.equal(voixDem.length, 1);

  // Vidéo sur un lieu : la première scène sans image reprend un passage du lieu, jamais un carton de couleur
  s = await p.evaluate(() => window.__e(`(async () => { const l = S.scenes.filter(x => media[x.id]).slice(0, 2), T = S.sec; S.lieu = { nom: "Lisbonne", noms: ["Lisbon"], autres: [], sujet: true }; const un = { ...l[0], id: "vide1", clip: null, sur: null, gros: "MON VOYAGE", mise: "", duree: 4 }; S.scenes = [un, ...l]; restesLieu = () => []; await completerLieu("Mon voyage à Lisbonne"); const x = S.scenes[0], r = { id: x.id, mise: x.mise, gros: x.gros, image: !!media[x.id] }; S.lieu = null; return r })()`)); assert.deepEqual(s, { id: "vide1", mise: "", gros: "MON VOYAGE", image: true });

  // « Sans effet » écrit dans la demande : rien n'est cherché ni ajouté, même par le style
  cherches.length = 0; await creer("Une vidéo de mon café, sans effet et sans transition"); await fini(); s = await scenes(); assert.ok(s.every(x => x.fx === "aucun" && !x.sur && x.son === "aucun" && x.filtre === "aucun" && x.trans === "coupe")); assert.ok(!cherches.some(x => x[0] === "effets")); assert.doesNotMatch(prompts.at(-1), /"voile"/);
  assert.match(await p.textContent("#genPlus"), /sans rien mettre à la place : effet, transition/);

  // « Aucune » touchée pendant la création : la musique et la voix ne sont pas dans la vidéo
  lent = 500; await creer("Une vidéo de mon café"); await p.waitForTimeout(300); await clic('#avance [data-k="mus"]'); await clic('#avance [data-k="voix"]'); assert.match(await p.textContent("#avance li.non"), /aucune/); lent = 0; await fini(); assert.equal(await e("!!musBuf || !!voiceBuf"), false); assert.equal(await p.inputValue("#musSel"), "aucune");

  // Choix avant de créer : images, musique, textes. La vidéo suivante en « Auto » retrouve la musique
  await e('vue("creer")'); await p.click("#etapesRes"); for (const k of ["img", "mus"]) await clic(`#ch-${k} [data-v="non"]`); assert.match(await p.textContent("#etapesRes"), /Sans : images filmées, musique/); await p.locator("#plusEtapes").scrollIntoViewIfNeeded(); await photo("choix"); cherches.length = 0; await creer("Une vidéo de mon café"); await fini();
  s = await scenes(); assert.ok(!cherches.some(x => /videos|photos|music/.test(x[0]))); assert.ok(s.every(x => !x.m && x.mise === "titre")); assert.ok(Math.abs(s.reduce((a, x) => a + x.duree, 0) - 15) < .3);
  await e('vue("creer")'); await clic('#ch-txt [data-v="non"]'); await clic("#gen"); assert.match(await p.textContent("#genStat"), /rien à voir/); for (const k of ["img", "mus"]) await clic(`#ch-${k} [data-v="auto"]`); await creer("Une vidéo de mon café"); await fini();
  assert.equal(await e("S.gros"), false); assert.equal(await e("S.style"), "aucun"); assert.equal(await e("!!musBuf"), true); await e('vue("creer")'); await clic('#ch-txt [data-v="auto"]'); await creer("Une vidéo de mon café"); await fini(); assert.notEqual(await e("S.gros"), false);

  // Montage : la bande reste visible avec un panneau ouvert, et le panneau suit la scène touchée
  await e("cv.click()"); await p.waitForTimeout(400); await p.click('#fseTools [data-t="edit"]'); await p.waitForTimeout(400); const h = await p.locator("#fseTl").boundingBox(), f = await p.locator("#fseSh").boundingBox(), im = await p.locator("#fseStage").boundingBox(); assert.ok(h && h.height > 90 && f.y >= h.y + h.height - 1 && im.height > 200, JSON.stringify([h, f, im])); await photo("modifier");
  await p.click('#fseTools [data-t="fx"]', { force: true }).catch(() => {}); await e('document.querySelector("#fseTools [data-t=fx]").click()'); await e('document.querySelector("#fseIn .clip[data-i=\\"1\\"]").click()'); await p.waitForTimeout(350); assert.match(await p.textContent("#fseSh .hd b"), /Effets · Scène 2/); await photo("effets");
  await clic('#fseSh [data-a="surX"]'); assert.equal((await scenes())[1].sur, null); assert.equal(await p.locator('#fseSh [data-a="tr"]').first().textContent(), "Aucune"); await clic('#fseSh [data-a="tr"][data-v="coupe"]'); await e("stop()"); assert.equal((await scenes())[1].trans, "coupe");
  // Tirer la fin, puis le début : durée et départ du film changent, une seule annulation remet tout
  await e('document.querySelector("#fseTools [data-t=edit]").click()'); await e("draw(startOf(1) + .5)"); await p.waitForTimeout(1200); assert.match(await p.textContent("#fseSh .hd b"), /Scène 2/); let d0 = (await scenes())[1];
  const tirer = async (c, dx) => { const q = await p.locator("#fseIn .clip.on .fsePo." + c).boundingBox(), x = q.x + q.width / 2, y = q.y + 30; await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x + dx / 2, y); await p.mouse.move(x + dx, y); await p.mouse.up(); await p.waitForTimeout(700) };
  await tirer("d", -56); let d1 = (await scenes())[1]; assert.ok(Math.abs(d0.duree - d1.duree - 1) < .12, d0.duree + " " + d1.duree); assert.equal(d1.off, d0.off); await clic("#fseUndo"); await p.waitForTimeout(400); assert.equal((await scenes())[1].duree, d0.duree);
  await e("draw(startOf(1) + .5)"); await p.waitForTimeout(700); await tirer("g", 28); d1 = (await scenes())[1]; assert.ok(Math.abs(d0.duree - d1.duree - .5) < .12); assert.ok(Math.abs(d1.off - d0.off - .5) < .12, d0.off + " " + d1.off);
  // Couper ici, puis enlever après
  const k = (await scenes()).length; await e("draw(startOf(1) + 1)"); await clic('#fseSh [data-a="cut"]'); s = await scenes(); assert.equal(s.length, k + 1); assert.ok(Math.abs(s[1].duree - 1) < .06 && Math.abs(s[2].off - s[1].off - 1) < .06 && s[2].trans === "coupe"); const a = s[0].duree; await e("draw(startOf(0) + .6)"); await clic('#fseSh [data-a="cutD"]'); s = await scenes(); assert.ok(a > .6 && Math.abs(s[0].duree - .6) < .06);
  // « Aucune » pour l'écriture, la voix et la musique dans le montage
  await e('document.querySelector("#fseTools [data-t=txt]").click()'); await clic('#fseSh [data-a="police"][data-v="0"]'); assert.equal(await e("S.gros === false && S.style"), "aucun"); await e('document.querySelector("#fseTools [data-t=son]").click()'); assert.equal(await p.locator('#fseSh [data-a="mus"]').first().textContent(), "Aucune"); await clic('#fseSh [data-a="vt"][data-v="non"]'); assert.equal(await e("!!voiceBuf"), false); await photo("son");
  await e('document.querySelector("#fseTools [data-t=bib]").click()'); await p.waitForTimeout(200); assert.ok((await p.locator("#fseTl").boundingBox()).height > 90, "bande visible avec la bibliothèque"); await photo("bibliotheque");
  // Chaque outil garde la bande, la ligne blanche et une image lisible, même sur un petit écran avec les barres de Safari
  for (const [w, h] of [[393, 659], [375, 548], [430, 740]]) { await p.setViewportSize({ width: w, height: h }); for (const t of ["edit", "son", "txt", "fx", "sup", "sub", "flt", "ia", "fmt", "bib"]) { await e(`document.querySelector("#fseTools [data-t=${t}]").click()`); if (await p.isHidden("#fseSh")) await e(`document.querySelector("#fseTools [data-t=${t}]").click()`); await p.waitForTimeout(120);
    const [l, f, g, c] = await p.evaluate(() => ["#fseTl", "#fseSh", "#fseStage", "#fseIn .clip"].map(x => { const q = document.querySelector(x).getBoundingClientRect(); return { y: q.y, height: q.height } })); assert.ok(l.height >= 70 && c.y >= l.y && c.y + 62 <= l.y + l.height + 1 && g.height >= 130 && f.height >= 150 && f.y >= l.y + l.height - 1 && f.y + f.height <= h + 1, t + " " + h + " " + JSON.stringify([l, f, g, c])); if (dos && h === 659 && /edit|son/.test(t)) await photo("safari-" + t) } }
  // Annuler puis rétablir ; + ajoute une scène et propose des images
  await e('document.querySelector("#fseTools [data-t=edit]").click()'); const n0 = (await scenes()).length; await clic("#fsePlus"); assert.equal((await scenes()).length, n0 + 1); assert.match(await p.textContent("#fseSh .hd b"), /Bibliothèque/); await clic("#fseUndo"); assert.equal((await scenes()).length, n0); await p.waitForTimeout(100); await clic("#fseRedo"); assert.equal((await scenes()).length, n0 + 1);
  assert.deepEqual(erreurs, []); await b.close(); console.log("etapes OK");
})().catch(e => { console.error(e); process.exitCode = 1 }).finally(() => { try { fs.unlinkSync(tmp) } catch(e){} if (process.exitCode) process.exit(1) });
