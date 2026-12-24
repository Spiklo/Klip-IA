// Lancer (Playwright requis) : node tests/montage.test.cjs [chemin/index.html]
// La création donne un vrai montage : plans multiples, voix variée, plans calés sur la voix et le rythme. Aucun vrai service n'est appelé.
// Variable facultative CAPTURES=dossier : enregistre des images de chaque écran.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs");
const page0 = "file://" + path.resolve(process.argv[2] || path.join(__dirname, "../index.html")), dos = process.env.CAPTURES, reels = process.env.MEDIAS;
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
// Son WAV fabriqué : un coup toutes les « pas » secondes (0 = son continu)
function wav(sec, pas) {
  const sr = 22050, n = sec * sr, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) { const t = i / sr, e = pas ? Math.exp(-18 * (t % pas)) : .5; b.writeInt16LE(Math.round(20000 * e * Math.sin(2 * Math.PI * 110 * t)), 44 + i * 2) } return b;
}
const musique = wav(40, .5), voix = wav(13, 0);
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dos ? 2 : 1 }), prompts = [], voixDem = [], cherches = [], erreurs = [];
  p.on("pageerror", e => erreurs.push(e.message));
  const films = reels ? fs.readdirSync(reels).filter(f => f.endsWith(".webm")) : [];
  let reponse, ko = false;
  await p.route(/^https?:/, async r => {
    const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
    if (u.includes("/klipia-ai") && /correcteur professionnel/.test(r.request().postData())) return r.fulfill({ headers: cors, json: { text: "{\"textes\":{}}" } });
    if (u.includes("/klipia-ai")) { prompts.push(JSON.parse(r.request().postData()).prompt); return ko ? r.fulfill({ status: 502, headers: cors, json: { error: "ai_error" } }) : r.fulfill({ headers: cors, json: { text: JSON.stringify(reponse) } }) }
    if (u.includes("/klipia-voice")) { voixDem.push(JSON.parse(r.request().postData())); return r.fulfill({ headers: cors, contentType: "audio/wav", body: voix }) }
    if (u.includes("proxy=")) { const s = decodeURIComponent(u.split("proxy=")[1]); if (s.endsWith(".mp3")) return r.fulfill({ headers: cors, contentType: "audio/wav", body: musique }); if (s.endsWith(".webm")) return r.fulfill({ headers: cors, contentType: "video/webm", body: fs.readFileSync(path.join(reels, path.basename(s))) }); return r.fulfill({ headers: cors, contentType: "image/png", body: png }) }
    if (u.includes("/klipia-media")) {
      const q = new URL(u).searchParams, t = q.get("type"), n = cherches.push([t, q.get("q")]), un = x => ({ id: "m" + n, url: "https://cdn.pixabay.com/" + x, source: "Pixabay", auteur: "a" + n, score: 1 });
      return r.fulfill({ headers: cors, json: { items: t === "music" ? [un(n + ".mp3")] : t === "photos" && !films.length ? [un(n + ".png")] : t === "videos" && films.length ? films.map((f, i) => ({ ...un(f), id: f, url: "https://cdn.pixabay.com/" + i + "/" + f, auteur: f })) : [] } });
    }
    return r.abort();
  });
  const clic = s => p.evaluate(x => document.querySelector(x).click(), s), projet = () => p.evaluate(() => JSON.parse(localStorage.getItem("klipia.projet")));
  const vueDe = () => p.evaluate(() => document.body.dataset.vue), fini = () => p.waitForFunction(() => !document.getElementById("gen").disabled, null, { timeout: 40000 });
  const photo = async (n, y) => { if (!dos) return; if (y != null) await p.evaluate(v => scrollTo(0, v), y); await p.waitForTimeout(150); await p.screenshot({ path: path.join(dos, n + ".png") }) };
  await p.goto(page0); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent));
  assert.equal(await vueDe(), "creer"); assert.equal(await p.isVisible("#vueResultat"), false); assert.equal(await p.isVisible("#wiz"), false);
  const dem = "Défilé de mode dans Paris, des femmes en robe, ambiance chic";
  await p.fill("#sujet", dem);
  await p.setInputFiles("#medMulti", films.length ? ["mode.jpg", "beaute.jpg"].map(f => path.join(reels, f)) : [0, 1].map(i => ({ name: i + ".png", mimeType: "image/png", buffer: png })));
  await p.waitForFunction(() => document.querySelectorAll("#mesv span").length === 2); await photo("1-decrire", 0); await photo("1b-decrire", 420);

  reponse = { compris: "un défilé de mode chic dans Paris.", titre: "Défilé à Paris", montage: "energique", sujetEn: "fashion", voix: "cedar", jeu: "élégant", musique: "electro", musiqueMots: "fashion electro", hashtags: ["#mode"],
    scenes: ["LA MODE EN VILLE", "", "", "ROBES D'ÉTÉ", "", ""].map((gros, i) => ({ dit: "Une phrase de voix numéro " + i + (i === 2 ? " nettement plus longue que toutes les autres" : ""), texte: "Texte " + i, gros, visuels: ["fashion runway " + i, "dress closeup " + i], duree: 5 })) };
  await clic("#gen"); assert.equal(await vueDe(), "travail"); await fini(); assert.equal(await vueDe(), "resultat");
  assert.match(prompts[0], new RegExp(dem)); assert.match(await p.textContent("#compris"), /défilé de mode chic/);
  let s = await projet(), sc = s.scenes;
  assert.ok(sc.length > 6 && sc.length <= 14, "plus de plans que de scènes écrites : " + sc.length);
  assert.ok(new Set(sc.map(x => x.trans)).size >= 3); assert.ok(new Set(sc.map(x => x.mv)).size >= 3);
  assert.equal(sc.filter(x => x.gros).length, 2); assert.ok(sc.every(x => x.emoji === ""), "pas d'emoji ajouté");
  assert.ok(cherches.some(x => x[1] === "fashion runway 4"));
  // Durée = voix + 0,8 s ; les coupes tombent sur les temps de la musique (un toutes les 0,5 s) quand ils sont proches
  const tot = sc.reduce((a, x) => a + x.duree, 0); assert.ok(Math.abs(tot - 30) < .15, "30 secondes demandées, même si la voix est plus courte : " + tot);
  let t = 0; const bords = sc.slice(0, -1).map(x => t += x.duree), pasDe = await p.evaluate(() => 0), phases = bords.map(x => ((x % .5) + .5) % .5);
  const ref = phases.map(a => phases.filter(c => Math.min(Math.abs(a - c), .5 - Math.abs(a - c)) < .04).length), cales = Math.max(...ref); assert.ok(cales >= bords.length * .7 + pasDe, "coupes en rythme : " + cales + "/" + bords.length);
  assert.ok(await p.evaluate(() => [...document.querySelectorAll("#scenes .hd span")].every(x => /·/.test(x.textContent))), "chaque plan a une image");
  // Les photos du client sont mêlées aux autres images
  const src = await p.evaluate(() => [...document.querySelectorAll("#scenes .hd span")].map(x => /votre média/.test(x.textContent))); assert.equal(src.filter(Boolean).length, 2); assert.ok(!(src[0] && src[1]));
  await photo("3-resultat", 0); await photo("4-modifier", 760);

  // Une autre création ne reprend pas la même voix ; le choix « Homme » est respecté
  const v1 = voixDem.at(-1).voice; await clic("#gen"); await fini(); assert.notEqual(voixDem.at(-1).voice, v1);
  assert.ok(["cedar", "ash", "onyx", "echo", "verse"].includes(voixDem.at(-1).voice));
  await clic('#chVoix [data-v="f"]'); await clic("#gen"); await fini(); assert.ok(["marin", "coral", "shimmer", "sage", "nova"].includes(voixDem.at(-1).voice));
  // Sans voix : aucune voix demandée, durée choisie respectée
  await clic('#chVoix [data-v="non"]'); await clic('#chDuree [data-v="15"]'); const nv = voixDem.length; await clic("#gen"); await fini(); assert.equal(voixDem.length, nv);
  s = await projet(); assert.ok(Math.abs(s.scenes.reduce((a, x) => a + x.duree, 0) - 15) < .2); assert.match(prompts.at(-1), /IL N'EN VEUT PAS/);

  // Un geste change le style ; une petite modification ne touche que la scène demandée
  await clic('#gestes [data-g="style"]'); await clic('#geste [data-v="cinema"]'); { const f = (await projet()).scenes.filter(x => x.clip).map(x => x.filtre); assert.ok(f.length && f.every(x => x === "tealo")) } await photo("5-style", 760);
  const avant = (await projet()).scenes; reponse = { reponse: "Titre changé.", modifs: [{ n: 1, gros: "PRINTEMPS" }] };
  await p.evaluate(() => { document.getElementById("askQ").value = "Mets PRINTEMPS en grand sur la scène 2" }); await clic("#askGo"); await fini();
  const apres = (await projet()).scenes; assert.equal(apres[1].gros, "PRINTEMPS"); assert.equal(apres.length, avant.length); assert.equal(apres[2].texte, avant[2].texte); assert.equal(voixDem.length, nv);
  // Panne de l'IA : la demande reste, aucun modèle tout fait
  ko = true; await clic('#etapes [data-v="creer"]'); await clic("#gen"); await fini(); assert.equal(await vueDe(), "creer"); assert.equal(await p.inputValue("#sujet"), dem); assert.match(await p.textContent("#genStat"), /demande est gardée/); ko = false;

  // Montage plein écran : vitesse, mouvement et cadrage
  await clic('#etapes [data-v="resultat"]'); await clic('#gestes [data-g="montage"]'); await p.waitForTimeout(500); await photo("6-montage");
  await clic('#fseTools [data-t="edit"]'); await clic('#fseSh [data-a="mv"][data-v="haut"]'); await clic('#fseSh [data-a="cadre"][data-v="entier"]');
  assert.ok((await projet()).scenes.some(x => x.mv === "haut" && x.cadre === "entier")); await photo("7-outil");
  assert.deepEqual(erreurs, []);
  if (dos) for (const [i, x] of [[0, .9], [1, 1], [2, .6], [4, .7]]) { const d = await p.evaluate(([k, l]) => { document.querySelector("#fseSh [data-a=ok]")?.click(); document.querySelectorAll('#scenes .sc')[k].querySelector('[data-k="v"]').click(); return document.getElementById("cv").toDataURL("image/jpeg", .85) }, [i, x]); fs.writeFileSync(path.join(dos, "plan" + i + ".jpg"), Buffer.from(d.split(",")[1], "base64")) }
  console.log("OK : vrai montage, voix variée, plans en rythme"); await b.close();
})().catch(e => { console.error("ÉCHEC :", e.stack); process.exit(1) });
