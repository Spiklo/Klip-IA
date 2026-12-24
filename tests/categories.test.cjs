// Lancer (Playwright requis) : node tests/categories.test.cjs [chemin/index.html]
// Tous les métiers, exemples, idées et thèmes de la bibliothèque : création complète, mots anglais, titre et image d'accord. Aucun vrai service n'est appelé.
// Variable facultative : MEDIAS=dossier (clips .webm réels).
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs");
const page0 = "file://" + path.resolve(process.argv[2] || path.join(__dirname, "../index.html")), { MEDIAS: reels } = process.env;
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 390, height: 844 } }), erreurs = []; let prompts = [], cherches = [], plan, tri; p.on("pageerror", e => erreurs.push(e.message));
  const films = reels ? fs.readdirSync(reels).filter(f => f.endsWith(".webm")) : [];
  await p.route(/^https?:/, async r => {
    const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
    if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
    if (u.includes("/klipia-ai") && /correcteur professionnel/.test(r.request().postData())) return r.fulfill({ headers: cors, json: { text: "{\"textes\":{}}" } });
    if (u.includes("/klipia-ai") && JSON.parse(r.request().postData()).photos) return r.fulfill({ headers: cors, json: { text: JSON.stringify({ photos: [] }) } });
    if (u.includes("/klipia-ai")) { const t = JSON.parse(r.request().postData()).prompt; prompts.push(t); return r.fulfill({ headers: cors, json: { text: JSON.stringify(/vidéos de banque décrites/.test(t) ? tri(t) : plan) } }) }
    if (u.includes("proxy=")) return u.includes("webm") ? r.fulfill({ headers: cors, contentType: "video/webm", body: fs.readFileSync(path.join(reels, films[0])) }) : r.fulfill({ headers: cors, contentType: "image/png", body: png });
    if (u.includes("/klipia-media")) { const s = new URL(u).searchParams, t = s.get("type"), q = s.get("q") || ""; cherches.push({ t, q, tr: s.get("tr") }); if (!["videos", "photos", "images"].includes(t)) return r.fulfill({ headers: cors, json: { items: [] } });
      const ext = t === "videos" && films.length ? ".webm" : ".png", id = q.replace(/\W/g, "-");
      return r.fulfill({ headers: cors, json: { items: t === "videos" && !films.length ? [] : Array.from({ length: 12 }, (_, k) => k).map(k => ({ id: id + "-" + k, url: `https://cdn.pixabay.com/${id}-${k}${ext}`, source: "Pixabay", auteur: id + k, tags: q, w: 720, h: 1280, score: 1 })) } }) }
    return r.abort();
  });
  const clic = s => p.evaluate(x => document.querySelector(x).click(), s), scenes = () => p.evaluate(() => JSON.parse(localStorage.getItem("klipia.projet")).scenes), fini = () => p.waitForFunction(() => !document.getElementById("gen").disabled, null, { timeout: 40000 }), stat = () => p.evaluate(() => document.getElementById("genStat").textContent + " " + document.getElementById("genPlus").textContent);
  await p.goto(page0); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); await clic('#chVoix [data-v="non"]');
  const f = (demande, gros, visuels) => ({ demande, mise: "film", gros, texte: "Texte", dit: "", visuels, duree: 5 }), tout = t => ({ choix: Object.fromEntries([1, 2, 3, 4, 5, 6].map(i => [i, [...t.matchAll(/^(\w+) : (.*)$/gm)].filter(m => m[1].startsWith(String(i))).map(m => m[1])])), general: [] });
  // Les 12 exemples en images, puis les 12 métiers de la page Idées : une vidéo complète à chaque fois
  const EN = [["hairdresser cutting hair", "hair salon"], ["chef cooking", "restaurant plate"], ["living room interior", "modern kitchen"], ["construction worker", "wall painting"], ["fitness trainer", "home workout"], ["clothing store", "fashion model"], ["baker kneading dough", "bread oven"], ["facial treatment", "skin care"], ["entrepreneur working", "office desk"], ["volunteers helping", "food donation"], ["mountain landscape", "city street"], ["wedding couple", "wedding party"]];
  const creer = async (mots, lancer) => { prompts = []; cherches = []; tri = tout; plan = { compris: "votre métier.", titre: "Vidéo", montage: "naturel", sujetEn: mots[0], musique: "pop", scenes: [f("le métier", "Bienvenue", [mots[0]]), f("le lieu", "", [mots[1]]), f("le geste", "", [mots[0]])] }; await lancer(); await fini(); };
  const juge = async (nom, mots) => { const l = await scenes(), c = l.filter(x => x.clip); assert.ok(c.length >= 2, nom + " : " + await stat()); assert.match(await stat(), /Votre vidéo est prête/); assert.ok(!/Pas trouvé/.test(await stat()), nom);
    for (const x of c) assert.ok(mots.some(m => x.clip.id.startsWith(m.replace(/\W/g, "-"))), nom + " : " + x.clip.id); assert.ok(cherches.every(x => x.tr === "0"), nom + " : mots anglais envoyés sans retraduction") };
  const exs = await p.$$eval("#exs button", l => l.map(x => x.getAttribute("aria-label"))); assert.equal(exs.length, 12);
  for (const [i, nom] of exs.entries()) { await creer(EN[i], () => p.evaluate(n => document.querySelectorAll("#exs button")[n].click(), i)); await juge(nom, EN[i]); assert.ok(prompts[0].includes(await p.inputValue("#sujet")) && prompts.length === 2, nom) }
  const metiers = await p.$$eval("#idM button", l => l.map(x => x.dataset.m)); assert.equal(metiers.length, 12);
  for (const [i, m] of metiers.entries()) {
    await p.evaluate(n => document.querySelectorAll("#idM button")[n].click(), i); const idees = await p.$$eval("#tl .tr", l => l.map(x => x.textContent.trim())); assert.equal(idees.length, 3, m); assert.equal(new Set(idees).size, 3);
    await creer(EN[i], () => p.evaluate(n => document.querySelectorAll("#tl button")[n].click(), i % 3)); await juge(m, EN[i]); assert.ok(prompts[0].includes("(" + m + ")"), m);
  }
  // Tous les thèmes des 7 familles : mots anglais, sans traduction à payer ; le nom du thème écrit au clavier donne la même recherche
  let nb = 0;
  for (const type of ["videos", "effets", "stickers", "photos", "images", "music", "sfx"]) {
    await p.evaluate(t => window.ouvrirBiblio(t, ""), type); const th = await p.$$eval('[data-a="bibS"]', l => l.map(x => [x.textContent, x.dataset.v])); assert.ok(th.length >= 20, type); assert.equal(new Set(th.map(x => x[1])).size, th.length, type + " : deux thèmes identiques");
    for (const [nom, en] of th) { if (en[0] === "@") continue; nb++; assert.match(en, /^[a-z ]+$/, nom);
      for (const ecrit of [false, true]) { cherches = []; await p.evaluate(([v, n, k]) => { if (!k) return [...document.querySelectorAll('[data-a="bibS"]')].find(x => x.dataset.v === v).click(); document.querySelector("#bibQ").value = n.toUpperCase(); document.querySelector('[data-a="bibGo"]').click() }, [en, nom, ecrit]); await p.waitForFunction(() => !/Recherche dans/.test(document.querySelector("#bibR").textContent)); assert.deepEqual(cherches.map(x => [x.t, x.q, x.tr])[0], [type, en, "0"], type + " " + nom) } }
  }
  cherches = []; await p.evaluate(() => { document.querySelector("#bibQ").value = "tondeuse à gazon"; document.querySelector('[data-a="bibGo"]').click() }); await p.waitForTimeout(200); assert.deepEqual([cherches[0].q, cherches[0].tr], ["tondeuse à gazon", null], "un mot libre est traduit par le serveur");
  // Demande réelle : une photo de robe à fleurs, un clip de robe noire refusé
  await p.reload(); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); await clic('#chVoix [data-v="non"]');
  const robe = async scenesIA => { await p.evaluate(() => document.getElementById("sujet").value = "Une robe à fleurs, de vrais mannequins défilent dans une abbaye en portant ma robe, musique des années 70"); if (!await p.$("#mesv span")) { await p.setInputFiles("#medMulti", [{ name: "robe.png", mimeType: "image/png", buffer: png }]); await p.waitForFunction(() => document.querySelectorAll("#mesv span").length === 1) }
    plan = { compris: "une publicité.", titre: "Robe", montage: "affiche", sujetEn: "fashion model", musique: "pop", scenes: scenesIA }; prompts = []; await p.evaluate(() => document.getElementById("gen").click()); await fini(); return scenes() };
  tri = tout; const quatre = [f("à fleurs", "Robe à fleurs", ["fashion model dress"]), f("musique des années 70", "Années 70", ["disco ball"]), f("de vrais mannequins défilent en portant", "Défilé", ["fashion show runway"]), f("une abbaye", "", ["abbey interior"])];
  let l = await robe([...quatre, { demande: "ma robe", mise: "fiche", nom: "Robe", detail: "à fleurs", duree: 4 }]);
  assert.ok(!l[0].clip && ["carte", "macro"].includes(l[0].mise), "la vidéo s'ouvre sur la photo du client"); assert.equal(l[0].gros, "Robe à fleurs"); assert.ok(l.some(x => x.mise === "fiche"));
  assert.deepEqual([...new Set(l.filter(x => x.clip).map(x => x.clip.id.replace(/-\d+$/, "")))].sort(), ["abbey-interior"], "le lieu demandé, jamais une autre robe ni une boule disco pour illustrer la musique"); assert.ok(!l.find(x => x.gros === "Défilé").clip, "sa photo sous son titre");
  assert.ok(!/Pas trouvé/.test(await stat()), "ni bout de phrase, ni musique : " + await stat()); assert.match(await stat(), /votre photo.*je n'en ai mis aucune/); assert.match(prompts[0], /va sur la fiche de sa photo/); assert.match(prompts[0], /"produit":true/); assert.match(prompts[0], /ne change jamais sa demande/);
  // « Modifier la vidéo » suit la même règle : pas d'autre robe, sauf si le client demande une personne
  const modifier = async (q, mots) => { const n = l.findIndex(x => x.clip); plan = { reponse: "Voilà.", clips: [{ scene: n, recherche: mots }] }; prompts = []; await p.fill("#askQ", q); await clic("#askGo"); await p.waitForFunction(() => !document.getElementById("askGo").disabled, null, { timeout: 40000 }); assert.match(prompts[0], /ne change jamais sa demande.*présente SON produit/); return (await scenes())[n].clip.id };
  assert.ok(!/fashion/.test(await modifier("Change la scène 2", "fashion model walking"))); assert.match(await modifier("Mets une femme qui marche", "fashion model walking"), /fashion-model-walking/);
  // Un autre métier avec ses photos : l'IA dit que c'est son produit, ce qu'il cite et qui manque montre ses photos, et c'est annoncé
  tri = () => ({ choix: {}, general: ["sa"] }); await p.evaluate(() => document.getElementById("sujet").value = "Mes pains au levain, un four à bois et une vitrine"); plan = { compris: "vos pains.", produit: true, titre: "Pains", montage: "naturel", sujetEn: "bread loaf", musique: "pop", scenes: [f("les pains au levain", "Mes pains", ["bread loaf"]), f("un four à bois", "", ["wood oven"]), f("une vitrine", "Vitrine", ["bakery shop"])] };
  await p.evaluate(() => document.getElementById("gen").click()); await fini(); l = await scenes(); assert.ok(l.every(x => !x.clip && x.filtre === "aucun")); assert.match(await stat(), /Pas trouvé dans les banques gratuites : un four à bois ; une vitrine\. Vos photos sont montrées à la place/);
  // Sans photo : un titre refusé devient un carton
  await clic("#nouveau").catch(() => {}); await p.reload(); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); await clic('#chVoix [data-v="non"]');
  tri = t => { const c = tout(t); c.choix[2] = []; return c }; await p.evaluate(() => document.getElementById("sujet").value = "Un défilé"); plan = { compris: "un défilé.", titre: "D", montage: "naturel", sujetEn: "fashion show", musique: "pop", scenes: [f("un défilé", "Défilé", ["fashion show runway"]), f("une robe à fleurs", "Robe à fleurs", ["floral dress"]), f("le public", "", ["audience"]), f("les lumières", "", ["stage lights"])] };
  await p.evaluate(() => document.getElementById("gen").click()); await fini(); l = await scenes(); assert.equal(l.find(x => x.gros === "Robe à fleurs").mise, "titre", "jamais un titre sur une image refusée"); assert.match(prompts.at(-1), /titre à l'écran « Robe à fleurs »/);
  assert.deepEqual(await p.evaluate(() => __e('nonTrouves(["à fleurs", "de vrais mannequins défilent en portant", "musique des années 70", "une robe à fleurs.", "une robe à fleurs", "un défilé dans une abbaye", ""]).dits')), ["une robe à fleurs", "un défilé dans une abbaye"]);
  assert.deepEqual(erreurs, []); await b.close(); console.log("OK : 12 exemples, 12 métiers, " + nb + " thèmes, titre et image d'accord");
})().catch(e => { console.error("ÉCHEC :", e); process.exit(1) });
