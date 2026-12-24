// Lancer (Playwright requis) : FILM=plan.webm PHOTOS=planche.jpg,large.jpg,c.jpg,d.jpg,logo.jpg [AUTRES=plat.jpg,salon.jpg] [MUSIQUE=m.wav] [CAPTURES=dossier] node tests/parcours.test.cjs
// Parcours complet d'un client, IA et banques simulées : la durée finale doit être celle demandée, avant et après « Remettre mes plans déjà payés »,
// le plan payé ouvre la vidéo en entier, les scènes se lisent, rien n'est fixe, et la musique est prouvée par ses étiquettes.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), http = require("node:http");
const site = path.join(__dirname, ".."), dos = process.env.CAPTURES, photos = (process.env.PHOTOS || "").split(",").filter(Boolean), autres = (process.env.AUTRES || "").split(",").filter(Boolean), seul = process.env.CAS;
if (!process.env.FILM || !photos.length) { console.log("Test sauté : FILM et PHOTOS manquent."); process.exit(0) }
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
function wav(s) { const n = 8000 * s, b = Buffer.alloc(44 + n * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + n * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(16000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(n * 2, 40); for (let i = 0; i < n; i++) b.writeInt16LE(Math.sin(i / 8) * 9000, 44 + i * 2); return b }
// Vraies réponses de Freesound relevées le 2026-12-24 pour « disco » et « funk »
const MUS = [["Raising heartbeats (Mild version)", 78, "Anxious Bass Beat Creepy Dark Disco Groovy Halloween Horror"], ["FUNK!!!!!!.wav", 26, "cool dance disco discomusic funk funky garbage groovy improvised music oldie"], ["Disco Vaporwave Intro", 105, "80s cinematic nostalgic retro slow vaporwave"], ["Diisco time - Cinematic Disco Retro Music.wav", 69, "Beat Cinematic Dance Disco Music Retro"], ["Indian 70's Vintage Retro Bollywood", 74, "70 70s Bollywood Brass Dance Desi Disco Indian Retro Vintage"], ["Diisco 70's - Cinematic Disco Retro Music.wav", 71, "Beat Cinematic Dance Disco Music Retro"], ["Boogie 70s Pop Talkbox Synth Keys Organ Retro Dance Cinematic Music Mastered.wav", 76, "70s Boogie Cinematic Dance Disco Experimental Keys Organ Pop Retro Synth Talkbox"], ["Retro Party Dance 80s 70s Funk Talkbox Synth Organ Drum Music Cinematic.wav", 86, "70s 80s Bass Dance Funk Organ Party Retro Synth Vintage"], ["Funk Music Theme", 50, "70s band bass beat drummer drums fun funk funky guitar guitarist jam slap solo"], ["Techno bass drum and loco lead.", 144, "Techno bass club disco electronic house rave trance"], ["Happy Music", 128, "Beat Dance Drums Free Funk Funky Loop Music"]]
  .map(([titre, dur, tags], i) => ({ id: "fs" + i, url: "https://cdn.freesound.org/m" + i + ".mp3", titre, dur, tags: tags + " " + titre, source: "Freesound", licence: "CC0", auteur: "a", score: 1 - i * .02 }));
const PUB = "créez-moi une vidéo publicitaire de ma marque de vêtements avec des vrais mannequins, personnes réelles, une vidéo qui dure 30 secondes avec une musique des années 70";
const lireRobes = [{ n: 1, type: "produit", nom: "Robe F1", matiere: "100 % coton", taille: "38" }, { n: 2, type: "produit", nom: "Trois modèles de robes" }, { n: 3, type: "produit", nom: "Robe E2" }, { n: 4, type: "produit", nom: "Robe D3" }, { n: 5, type: "logo", nom: "Logo" }];
const CAS = {
  "30 s": { demande: PUB, sec: 30, photos, lu: lireRobes, mots: "disco funk, groovy", payes: 1, ep: "70" },
  "15 s": { demande: PUB.replace("30 secondes", "15 secondes"), sec: 15, photos, lu: lireRobes, mots: "disco funk, groovy", payes: 1, ep: "70" },
  "1 min": { demande: PUB.replace("30 secondes", "1 minute"), sec: 60, photos, lu: lireRobes, mots: "disco funk, groovy", payes: 1, ep: "70" },
  "une seule photo": { demande: PUB, sec: 30, photos: photos.slice(0, 1), lu: lireRobes.slice(0, 1), mots: "disco funk, groovy", payes: 1, ep: "70" },
  "musique introuvable": { demande: PUB.replace("années 70", "années 50"), sec: 30, photos, lu: lireRobes, mots: "rockabilly, swing", ep: "50", sans: true },
  ...(autres[0] ? { "restaurant": { demande: "une vidéo de 30 secondes pour mon restaurant avec mon plat du jour, musique funk", sec: 30, photos: [autres[0]], lu: [{ n: 1, type: "produit", nom: "Plat du jour" }], mots: "funk, groovy" } } : {}),
  ...(autres[1] ? { "coiffure": { demande: "publicité de 15 secondes pour mon salon de coiffure, avec ma photo, musique funk", sec: 15, photos: [autres[1]], lu: [{ n: 1, type: "personne", nom: "" }], mots: "funk, groovy" } } : {}),
};
(async () => {
  const srv = http.createServer((q, r) => { try { const f = q.url.split("?")[0]; let d = fs.readFileSync(path.join(site, path.normalize(f).replace(/^\/$/, "/index.html"))); if (f === "/") d = String(d).replace("const PY = atelier(", "window.__e = c => eval(c); const PY = atelier("); r.end(d) } catch (e) { r.statusCode = 404; r.end() } }).listen(0), b = await chromium.launch();
  for (const [nom, c] of Object.entries(CAS)) {
    if (seul && seul !== nom) continue;
    const p = await b.newPage({ viewport: { width: 390, height: 844 } }), headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }; p.on("pageerror", e => assert.fail(nom + " : " + e.message));
    const mode = /v[êe]tement/.test(c.demande), plan = { compris: "une publicité", limite: "", produit: true, titre: "Publicité", marque: "", palette: ["#4d0626", "#f2b31b", "#e8611c", "#f6ead6"], montage: "affiche", sujetEn: mode ? "fashion runway" : "food", voix: "nova", jeu: "", description: "", hashtags: [], musique: "electro", musiqueMots: c.mots,
      scenes: [{ demande: "ma marque", mise: "fiche", nom: c.lu[0].nom, detail: "", duree: c.sec * .3 }, { demande: "mes produits", mise: "film", gros: mode ? "Ma marque de vêtements" : "", visuels: ["disco ball party"], duree: c.sec * .25 }, { demande: "mes produits", mise: "film", visuels: ["fashion runway"], duree: c.sec * .25 }, { demande: "mes produits", mise: "film", visuels: [], duree: c.sec * .2 }].map(x => ({ dit: "", texte: "", ...x })) };
    const banques = [];
    await p.route(/^https:/, r => {
      const u = r.request().url(); if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers });
      if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
      if (u.includes("klipia-ai")) return r.fulfill({ headers, json: { text: JSON.stringify(/correcteur professionnel/.test(r.request().postData()) ? { textes: {} } : JSON.parse(r.request().postData()).photos ? { marque: mode ? "MIRAYA.STUDIO" : "", collection: mode ? "Collection 2027" : "", site: "", photos: c.lu, contradiction: "", doutes: [] } : plan) } });
      if (u.includes("klipia-studio")) { const d = JSON.parse(r.request().postData()); return d.op === "etat" ? r.fulfill({ headers, json: { actif: true, modeles: [{ id: "mannequin", type: "video", durees: [5] }] } }) : d.op === "suivre" ? r.fulfill({ headers, json: { fini: true } }) : d.op === "fichier" ? r.fulfill({ headers, contentType: "video/webm", body: fs.readFileSync(process.env.FILM) }) : assert.fail("dépense interdite : " + d.op) }
      if (u.includes("klipia-media") && !u.includes("proxy")) { if (/type=(videos|photos)/.test(u)) banques.push(decodeURIComponent(u.replace(/^.*?\?/, ""))); return r.fulfill({ headers, json: { items: /type=music/.test(u) ? MUS : [], q: "" } }) }
      return /freesound/.test(u) ? r.fulfill({ headers, contentType: "audio/wav", body: process.env.MUSIQUE ? fs.readFileSync(process.env.MUSIQUE) : wav(70) }) : r.abort();
    });
    await p.goto("http://localhost:" + srv.address().port); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); const e = x => p.evaluate(k => window.__e(k), x);
    await p.fill("#sujet", c.demande); await p.setInputFiles("#medMulti", c.photos); await p.waitForTimeout(800); banques.length = 0; await p.click("#gen"); await p.waitForSelector("#vueResultat:not([hidden])", { timeout: 90000 });
    const etat = () => e(`({T: total(), l: S.scenes.map(x => ({k: x.kind || x.mise || "film", d: +x.duree.toFixed(2), t: x.trans, mann: !!x.mann, stock: !!(media[x.id] && media[x.id].stock), gp: x.gp || 0, nom: x.nomP || "", gros: x.gros || ""}))})`);
    // Une image toutes les demi-secondes : combien de points changent ?
    const regarder = async n => {
      const T = await e("total()"), im = []; await e("sel = -1");
      for (let t = .25; t < T; t += .5) { await e(`draw(${t})`); if (c.payes) await p.waitForTimeout(70); im.push({ t, a: await p.evaluate(([t, garde]) => { window.__e(`draw(${t})`); const k = document.createElement("canvas"), g = k.getContext("2d", { willReadFrequently: true }); k.width = 72; k.height = 128; g.drawImage(document.getElementById("cv"), 0, 0, 72, 128); const d = [...g.getImageData(0, 0, 72, 128).data]; k.width = 216; k.height = 384; g.drawImage(document.getElementById("cv"), 0, 0, 216, 384); return { d, j: garde ? k.toDataURL("image/jpeg", .8).split(",")[1] : "" } }, [t, !!dos]) }) }
      if (dos) im.filter((_, i) => i % 2).forEach((x, i) => fs.writeFileSync(path.join(dos, `${nom.replace(/\W/g, "_")}_${n}_${String(i).padStart(2, "0")}.jpg`), Buffer.from(x.a.j, "base64")));
      return im.slice(1).map((x, i) => { let k = 0; for (let j = 0; j < x.a.d.length; j += 4) if (Math.abs(x.a.d[j] - im[i].a.d[j]) + Math.abs(x.a.d[j + 1] - im[i].a.d[j + 1]) + Math.abs(x.a.d[j + 2] - im[i].a.d[j + 2]) > 30) k++; return { t: im[i].t, part: k / (72 * 128) } });
    };
    const verifier = async (n, paye) => {
      const s = await etat(), txt = nom + ", " + n + " : " + JSON.stringify(s.l.map(x => [x.k, x.d, x.t, x.mann ? "mannequin" : "", x.nom, x.gros].join(" ").trim()));
      if (process.env.VOIR) console.log(s.T, txt);
      assert.ok(Math.abs(s.T - c.sec) < .15, "durée " + s.T + " au lieu de " + c.sec + ". " + txt);
      assert.ok(s.l.every(x => !x.stock) && !banques.length, "aucune image de banque : " + banques + txt); assert.ok(s.l.every(x => ["coupe", "fondu"].includes(x.t)), "transitions sobres : " + txt);
      assert.ok(s.l.every(x => x.d >= 1.45 && x.d <= 5.05), "scènes lisibles : " + txt); assert.ok(s.l.filter(x => x.d >= 1.95).length >= s.l.length * (c.sec > 15 ? .9 : .5), "au moins deux secondes : " + txt);
      if (paye) assert.ok(s.l[0].mann && !s.l[0].gp && s.l[0].d >= Math.min(5, c.sec * .25) - .1, "le plan payé ouvre la vidéo : " + txt);
      if (mode) assert.ok(s.l.at(-1).k === "fin" || s.l.at(-1).k === "outro", "la marque ferme la vidéo : " + txt);
      const m = await regarder(n), fixes = m.filter(x => x.part < .012); assert.ok(fixes.length <= m.length * .08, "images fixes à " + fixes.map(x => x.t).join(", ") + " s. " + txt);
      return s;
    };
    await verifier("création", false);
    // Musique : les étiquettes prouvent l'époque et le genre, et le client peut choisir
    const m = await e(`({t: musBuf && musInfo ? musInfo.titre + " " + musInfo.tags : "", n: musChoix.length, sur: musChoix.filter(x => x.sure).length})`);
    if (c.sans) { assert.equal(m.t, ""); assert.match(await p.textContent("#genStat"), /musique demandée n'a pas été trouvée/) }
    else { assert.match(m.t.toLowerCase(), c.ep ? new RegExp("\\b(19)?" + c.ep + "'?s?\\b") : /funk/); assert.match(m.t.toLowerCase(), /disco|funk/); assert.ok(m.n >= 3 && m.n <= 5 && m.sur >= 3, JSON.stringify(m)); assert.ok(!(await p.textContent("#musP")).match(/heartbeats|Techno/));
      await p.click('#musP [data-i="1"]'); await p.waitForFunction(() => /Vous l'entendez/.test(document.getElementById("musStat").textContent)); assert.equal(await e("musInfo.url === musChoix[1].it.url && playing"), true); await e("stop()"); assert.ok(Math.abs(await e("total()") - c.sec) < .15) }
    if (c.payes) {
      await e(`localStorage.setItem("klipia.payes", JSON.stringify([{suivi: "a/b/requests/1234567", t: Date.now()}])); majMann()`);
      await p.click('#mannP [data-m="reprendre"]'); await p.waitForFunction(() => /plan\(s\) ajout/.test(document.getElementById("mannStat").textContent), null, { timeout: 30000 }); await verifier("plan remis", true);
    }
    // Export : premier toucher, la vidéo est préparée ; second toucher, la feuille de partage reçoit le fichier fini, de la bonne durée
    if (nom === "30 s") {
      await e(`(navigator.canShare = () => true, navigator.share = async d => { window.__f = d }, 0)`); await p.click("#sortir"); await p.click("#optVal"); await p.waitForFunction(() => document.getElementById("sortir").textContent === "Choisir Photos ou Fichiers", null, { timeout: 90000 });
      assert.equal(await p.evaluate(() => !!window.__f), false, "rien n'est partagé sans un toucher"); await p.click("#sortir"); await p.waitForFunction(() => window.__f); const f = await p.evaluate(async () => { const x = window.__f.files[0], b = new Uint8Array(await x.arrayBuffer()); let t = ""; for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768)); return { cles: Object.keys(window.__f).join(), nom: x.name, type: x.type, b: btoa(t) } });
      assert.equal(f.cles, "files"); assert.match(f.nom, /\.(mp4|webm)$/); const c2 = path.join(require("node:os").tmpdir(), f.nom); fs.writeFileSync(c2, Buffer.from(f.b, "base64"));
      const paquets = require("node:child_process").execFileSync("ffprobe", ["-v", "error", "-show_entries", "packet=stream_index,pts_time", "-of", "csv=p=0", c2]).toString().trim().split("\n").map(l => l.split(",")), fin = Math.max(...paquets.map(x => +x[1] || 0)); if (dos) fs.copyFileSync(c2, path.join(dos, "export" + path.extname(c2))); fs.unlinkSync(c2);
      assert.ok(new Set(paquets.map(x => x[0])).size >= 2, "image et son"); assert.ok(Math.abs(fin - 30) < .8, "fichier exporté : " + fin + " s"); console.log("export", f.nom.split(".").pop(), fin.toFixed(2) + " s");
      await e("(S.scenes[1].texte = 'autre', majSortir())"); assert.equal(await p.textContent("#sortir"), "Exporter vers Photos ou Fichiers", "une vidéo modifiée est préparée de nouveau"); await e("(S.scenes[1].texte = '', 0)");
    }
    // Une voix courte ajoutée après coup ne raccourcit pas la vidéo (essai du 2026-12-24 : 9 secondes au lieu de 30)
    for (const ia of [true, false]) { await p.evaluate(async ([o, ia]) => { window.__v = new Blob([new Uint8Array(o)], { type: "audio/wav" }); await window.__e(`setVoice(window.__v, "Voix", ${ia})`) }, [[...wav(8)], ia]); assert.ok(Math.abs(await e("total()") - c.sec) < .15, nom + " : la voix change la durée, " + await e("total()")) }
    await p.close();
  }
  await b.close(); srv.close(); console.log("OK parcours");
})().catch(e => { console.error(e.message || e); process.exit(1) });
