// Lancer (Playwright requis) : node tests/consigne.test.cjs [chemin/index.html]
// La vidéo suit la demande : textes repris, images triées par l'IA, hors sujet refusé, fiches produit, mur et fin de marque. Aucun vrai service n'est appelé.
// Variables facultatives : MEDIAS=dossier (clips .webm réels), PRODUITS=dossier (photos .jpg), CAPTURES=dossier.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs");
const page0 = "file://" + path.resolve(process.argv[2] || path.join(__dirname, "../index.html")), { CAPTURES: dos, MEDIAS: reels, PRODUITS: prod } = process.env;
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const banque = [["navette", "runway, landing, space shuttle", "NASA"], ["avion", "runway, airplane, airport", "Pixabay"], ["defile", "fashion show, runway, model, woman", "Pixabay"], ["mode", "fashion model, dress, posing", "Pixabay"], ["public", "audience, spotlight, stage", "Pixabay"]];
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: dos ? 2 : 1 }), prompts = [], musiques = [], erreurs = []; let plan, tri; p.on("pageerror", e => erreurs.push(e.message));
  const films = reels ? fs.readdirSync(reels).filter(f => f.endsWith(".webm")) : [];
  await p.route(/^https?:/, async r => {
    const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
    if (u.includes("/klipia-ai")) { const t = JSON.parse(r.request().postData()).prompt; prompts.push(t); return r.fulfill({ headers: cors, json: { text: JSON.stringify(/vidéos de banque décrites/.test(t) ? tri(t) : plan) } }) }
    if (u.includes("proxy=")) return u.includes("webm") ? r.fulfill({ headers: cors, contentType: "video/webm", body: fs.readFileSync(path.join(reels, films[+u.match(/f(\d+)\.webm/)[1] % films.length])) }) : r.fulfill({ headers: cors, contentType: "image/png", body: png });
    if (u.includes("/klipia-media")) { const q = new URL(u).searchParams, t = q.get("type"); if (t === "music") musiques.push(q.get("q")); const ext = t === "videos" && films.length ? ".webm" : t === "photos" ? ".png" : "";
      return r.fulfill({ headers: cors, json: { items: ext ? banque.flatMap(([n, tags, source], i) => [0, 1, 2].map(k => ({ id: n + k, url: `https://cdn.pixabay.com/${n}${k}-f${i}${ext}`, source, auteur: n + k, tags, w: 720, h: 1280, score: 1 - i / 100 }))) : [] } }) }
    return r.abort();
  });
  const clic = s => p.evaluate(x => document.querySelector(x).click(), s), scenes = () => p.evaluate(() => JSON.parse(localStorage.getItem("klipia.projet")).scenes), fini = () => p.waitForFunction(() => !document.getElementById("gen").disabled, null, { timeout: 40000 });
  await p.goto(page0); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); await clic('#chVoix [data-v="non"]');
  const demande = "Défilé des années 70 pour ma marque MIRAYA.STUDIO. Textes : « Notre génération », « mérite un aller simple », « pour les années 70 ». Puis mes robes, puis la fin avec le logo.";
  await p.fill("#sujet", demande); const jpg = prod ? fs.readdirSync(prod).filter(f => f.endsWith(".jpg")).sort() : [];
  await p.setInputFiles("#medMulti", (jpg.length ? jpg : ["1", "2", "3", "4", "5", "6"]).map((f, i) => ({ name: "robe" + i + (jpg.length ? ".jpg" : ".png"), mimeType: jpg.length ? "image/jpeg" : "image/png", buffer: jpg.length ? fs.readFileSync(path.join(prod, f)) : png }))); await p.waitForFunction(() => document.querySelectorAll("#mesv span").length >= 4);
  const f = (demande, gros, visuels) => ({ demande, mise: "film", gros, texte: "", dit: "", visuels, duree: 2 });
  plan = { compris: "vous voulez un défilé des années 70.", limite: "vos robes portées par un mannequin.", titre: "Rétro", marque: "MIRAYA.STUDIO", palette: ["#4d0626", "#f2b31b", "#e8611c", "#f6ead6"], montage: "affiche", sujetEn: "fashion show", musique: "pop",
    scenes: [f("défilé", "Notre génération", ["runway stage"]), f("défilé", "mérite un aller simple", ["fashion model walking"]), f("années 70", "pour les années 70", ["seventies disco room"]), { demande: "mes robes", mise: "mur", gros: "Courte. Longue.", duree: 3 }, { demande: "mes robes", mise: "fiche", nom: "Modèle E2", detail: "Robe longue fleurie", duree: 2 }, { demande: "mes robes", mise: "fiche", nom: "Modèle D3", detail: "Robe chemise ceinturée", duree: 2 }, { demande: "la fin avec le logo", mise: "fin", nom: "MIRAYA.STUDIO", gros: "Rétro Chic 2027", detail: "Notre génération mérite un aller simple", texte: "Découvrez la collection", duree: 3 }] };
  // L'IA du test garde seulement ce qui parle de mode ; rien ne convient au plan 3
  tri = t => { const l = [...t.matchAll(/^(\w+) : (.*)$/gm)], bon = n => l.filter(([, c, m]) => c.startsWith(n) && /fashion|audience/.test(m)).map(x => x[1]); return { choix: Object.fromEntries([1, 2, 3].map(i => [i, new RegExp(`Plan ${i},.*disco`).test(t) ? [] : bon(String(i))])), general: [] } };
  await clic("#gen"); await fini();
  const l = await scenes(), clips = l.filter(x => x.clip).map(x => x.clip.id); if (dos) console.log(clips.join(), l.map(x => (x.mise || "film") + " " + x.duree).join(" | "));
  assert.ok(prompts[0].includes(demande)); assert.match(prompts[0], /N'invente rien/); assert.ok(prompts[1].includes(demande), "l'IA qui trie relit la demande"); assert.ok(!/shuttle/.test(prompts[1]), "pas de NASA pour un podium"); assert.match(prompts[1], /airplane/); assert.ok(!/posing|woman/.test(prompts[1]), "les mannequins filmés ne sont même pas proposés"); assert.match(prompts[1], /présente SON produit/);
  assert.ok(clips.length >= 1 && clips.every(i => /^public/.test(i)), "ses robes : aucun mannequin habillé autrement, seulement l'ambiance : " + clips);
  assert.deepEqual(l.filter(x => x.mise).map(x => x.mise), ["mur", "fiche", "fiche", "fin"]); assert.ok(l.filter(x => !x.mise && !x.clip).length >= 2, "plan introuvable : sa photo, avec son texte"); assert.equal(l.find(x => x.mise === "fiche").nomP, "Modèle E2");
  const gros = l.map(x => x.gros).join("|"); for (const t of ["Notre génération", "mérite un aller simple", "pour les années 70"]) assert.ok(gros.includes(t), "texte perdu : " + t);
  assert.match(await p.textContent("#compris"), /À savoir : vos robes/);
  // Chaque mise en page se dessine, et reste après rechargement
  const max = l.reduce((a, x) => a + x.duree, 0); let t = 0; const vues = new Set();
  for (const [i, x] of l.entries()) { const m = t + x.duree * .75; t += x.duree; await p.evaluate(v => { const e = document.getElementById("prog"); e.value = v; e.dispatchEvent(new Event("input", { bubbles: true })) }, m / max * await p.evaluate(() => +document.getElementById("prog").max)); await p.waitForTimeout(dos ? 250 : 60); const img = await p.evaluate(() => document.getElementById("cv").toDataURL("image/jpeg", .8)); vues.add(img.length); if (dos) fs.writeFileSync(path.join(dos, `consigne-${String(i).padStart(2, "0")}.jpg`), Buffer.from(img.split(",")[1], "base64")) }
  assert.ok(vues.size >= l.length - 2);
  if (dos) await p.screenshot({ path: path.join(dos, "consigne-page.png") });
  await p.evaluate(() => { const e = document.getElementById("prog"); e.value = .5; e.dispatchEvent(new Event("input", { bubbles: true })) }); await clic("#cv"); await p.waitForSelector("#fse:not([hidden])"); await clic('#fseTools [data-t="edit"]'); await clic('[data-a="mise"][data-v="fin"]'); assert.equal((await scenes()).filter(x => x.mise === "fin").length, 2); await p.waitForSelector("#fseNom", { state: "attached" }); if (dos) await p.screenshot({ path: path.join(dos, "consigne-edit.png") });
  // Demande réelle d'un client : la durée écrite et le genre de musique sont suivis, même si la banque ne comprend pas la phrase entière
  await p.reload(); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); await clic('#chVoix [data-v="non"]'); await clic('#chDuree [data-v="15"]'); musiques.length = 0; prompts.length = 0;
  await p.evaluate(() => document.getElementById("sujet").value = "créez-moi une vidéo publicitaire de ma marque de vêtements avec des vrais mannequins, personnes réelles, une vidéo qui dure 30 secondes avec une musique des années 70.");
  plan = { compris: "une publicité.", montage: "chic", sujetEn: "fashion model", musique: "pop", musiqueMots: "70s funk disco, groovy", scenes: [1, 2, 3, 4].map(() => f("mannequins", "", ["fashion model posing"])) }; tri = t => ({ choix: Object.fromEntries([1, 2, 3, 4].map(i => [i, [...t.matchAll(/^(\w+) : (.*)$/gm)].filter(m => m[1].startsWith(i) && /model/.test(m[2])).map(m => m[1])])), general: [...t.matchAll(/^(s\w) : .*model/gm)].map(m => m[1]) });
  await p.evaluate(() => document.getElementById("gen").click()); await fini(); assert.match(prompts[0], /Durée : 30 secondes/); assert.match(prompts[0], /ajouter ses photos/);
  const tot = (await scenes()).reduce((a, x) => a + x.duree, 0); assert.ok(Math.abs(tot - 30) < 2, "durée : " + tot); assert.deepEqual(musiques.slice(0, 4), ["funk disco groovy", "funk disco", "funk", "disco"]);
  // La même avec ses photos, l'IA ayant oublié les fiches : elles y sont quand même
  await p.setInputFiles("#medMulti", [1, 2].map(i => ({ name: i + ".png", mimeType: "image/png", buffer: png }))); await p.waitForFunction(() => document.querySelectorAll("#mesv span").length === 2); await p.evaluate(() => document.getElementById("gen").click()); await fini();
  const av = await scenes(); assert.equal(av.filter(x => x.mise === "fiche").length, 2); assert.ok(av.every(x => !x.clip), "aucun autre vêtement que le sien"); assert.ok(av.filter(x => !x.mise).length >= 3); assert.match(await p.textContent("#genStat"), /d'autres vêtements que les vôtres : je n'en ai mis aucune.*Mannequins IA/);
  assert.deepEqual(erreurs, []); await b.close(); console.log("OK : la vidéo suit la demande");
})().catch(e => { console.error("ÉCHEC :", e); process.exit(1) });
