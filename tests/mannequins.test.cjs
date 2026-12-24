// Lancer (Playwright requis) : node tests/mannequins.test.cjs [dossier du site]
// Mannequins IA : total montré avant de payer, plans payés récupérables sans repayer. Tout est simulé, rien n'est dépensé.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path"), fs = require("node:fs"), http = require("node:http");
const site = path.resolve(process.argv[2] || path.join(__dirname, "..")), dos = process.env.CAPTURES;
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
(async () => {
  const srv = http.createServer((q, r) => { try { const f = q.url.split("?")[0]; let d = fs.readFileSync(path.join(site, path.normalize(f).replace(/^\/$/, "/index.html"))); if (f === "/") d = String(d).replace("const PY = atelier(", "window.__e = c => eval(c); const PY = atelier("); r.end(d) } catch (e) { r.statusCode = 404; r.end() } }).listen(0);
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } }), recus = [], erreurs = []; let panne = false, actif = false, types = null; p.on("pageerror", e => erreurs.push(e.message));
  const png = Buffer.from(await p.evaluate(() => { const c = document.createElement("canvas"); c.width = 72; c.height = 128; c.getContext("2d").fillRect(0, 0, 72, 128); return c.toDataURL("image/jpeg").split(",")[1] }), "base64");
  await p.route(/^https:/, r => {
    const u = r.request().url(), headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" }; if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers });
    if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux }); if (u.includes("klipia-ai") && types) return r.fulfill({ headers, json: { text: JSON.stringify({ images: types.map((type, i) => ({ n: i + 1, type })) }) } }); if (!u.includes("klipia-studio")) return r.abort();
    const d = JSON.parse(r.request().postData()); recus.push(d);
    if (d.op === "etat") return r.fulfill({ headers, json: { actif, modeles: actif ? [{ id: "mannequin", nom: "Mannequin", type: "video", durees: [5] }] : [] } });
    if (d.op === "prix") return r.fulfill({ headers, json: { prix: 30, duree: 5 } }); if (d.op === "lancer") return r.fulfill({ headers, json: { suivi: "a/b/requests/1234567" + recus.filter(x => x.op === "lancer").length } });
    if (d.op === "suivre") return r.fulfill({ headers, json: { fini: true, echec: false } });
    return panne ? r.fulfill({ status: 502, headers, json: { error: "studio_error" } }) : r.fulfill({ headers, contentType: "image/jpeg", body: png });
  });
  const e = f => p.evaluate(x => window.__e(x), f), clic = s => p.evaluate(x => document.querySelector(x).click(), s), dit = t => p.waitForFunction(x => new RegExp(x).test((document.getElementById("mannStat") || {}).textContent), t, { timeout: 30000 }), lances = () => recus.filter(x => x.op === "lancer"), poses = () => e("S.scenes.filter(x => x.mann && media[x.id] && media[x.id].el.naturalWidth === 72).length");
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent)); await p.waitForTimeout(300);
  await e(`(async () => { const c = toile(90, 160); c.getContext("2d").fillRect(0, 0, 90, 160); media[S.scenes[0].id] = {kind: "img", el: await enImage(c)}; vue("resultat") })()`);
  assert.equal(await p.locator("#mannP").isVisible(), false, "rien de visible quand c'est fermé");
  actif = true; await e("etatStudio()"); await p.waitForSelector("#mannP:not([hidden])"); await clic('#mannP [data-n="2"]');
  // Sans l'avis de l'IA, le client choisit lui-même ; un logo ou un vêtement coupé ne part jamais
  await clic('#mannP [data-m="prix"]'); await dit("Touchez d'abord"); types = ["logo"]; await clic('#mannP [data-m="prix"]'); await dit("Aucune image ne montre"); await clic('#mannP [data-v="0"]'); await clic('#mannP [data-m="prix"]'); await dit("montre un logo"); assert.ok(!recus.some(x => x.op === "prix"));
  await e('imagesMann().forEach(x => typesMann.set(x, "seul"))'); types = null; await clic('#mannP [data-m="prix"]'); await p.waitForSelector('#mannP [data-m="payer"]');
  assert.match(await p.textContent("#mannP"), /Payer 0,60/); assert.equal(lances().length, 0, "rien n'est lancé avant l'accord"); if (dos) await p.locator("#mannP").screenshot({ path: path.join(dos, "mannequins.png") });
  panne = true; await clic('#mannP [data-m="payer"]'); await dit("2 non reçu"); assert.equal(lances().length, 2);
  for (const l of lances()) { assert.equal(l.modele, "mannequin"); assert.equal(l.accord, 30); assert.match(l.prompt, /adult.*Image 1/s); assert.match(l.image, /^data:image\/jpeg/) }
  assert.equal(await e("payes().length"), 2, "les plans payés sont gardés"); assert.equal(await e("miens().length"), 1, "la photo du client reste");
  panne = false; await clic('#mannP [data-m="reprendre"]'); await dit("^2 plan"); assert.equal(lances().length, 2, "reprendre ne repaie pas"); await p.waitForTimeout(300); assert.ok(await poses() >= 2); assert.equal(await e("new Set(S.scenes.filter(x => x.mann).map(x => x.mann)).size"), 2); assert.ok(await e("!!S.scenes.find(x => !x.kind).mann"), "la vidéo s'ouvre sur le mannequin");
  assert.ok(await p.locator('#mannP [data-m="prix"]').count(), "le prix est redemandé la fois suivante"); // Une planche est séparée en vues, la robe seule part chez fal.ai ; une photo simple n'est pas découpée
  const pl = await e(`(() => { const c = toile(900, 1000), g = c.getContext("2d"), bruit = (x, y, w, h) => { for (let i = 0; i < w; i += 9) for (let j = 0; j < h; j += 9){ g.fillStyle = "hsl(" + (i * 7 + j * 13) % 360 + " 70% 45%)"; g.fillRect(x + i, y + j, Math.min(9, w - i), Math.min(9, h - j)) } }; g.fillStyle = "#f3e6d3"; g.fillRect(0, 0, 900, 1000); bruit(6, 6, 400, 988); bruit(412, 6, 482, 480); bruit(412, 492, 482, 502); const s = toile(400, 600); g.drawImage(c, 0, 0); s.getContext("2d").drawImage(c, 10, 10, 390, 590, 0, 0, 400, 600); return [vues(c).map(v => v.width > v.height ? "large" : "haute"), vues(s).length] })()`);
  assert.equal(pl[0].length, 3); assert.equal(pl[0][0], "haute"); assert.equal(pl[1], 0);
  // Musique : l'époque et le genre d'abord, jamais une musique d'horreur
  assert.ok(await e(`noterMusique({titre: "Disco 70's", tags: "dance", dur: 70}, ["disco", "funk"], "70", "")  > noterMusique({titre: "Raising", tags: "disco groovy horror halloween", dur: 78}, ["disco", "funk"], "70", "") + 2`));
  // Marque : demandée si elle manque, puis montrée au début et à la fin
  await e(`(() => { S.marque = ""; S.fidele = "tenue"; majMarq() })()`); assert.equal(await p.locator("#marqP").isVisible(), true); await p.fill("#marqNom", "MIRAYA.STUDIO"); await clic("#marqGo"); assert.equal(await e("S.scenes.at(-1).mise + S.scenes.at(-1).nomP"), "finMIRAYA.STUDIO"); assert.equal(await p.locator("#marqP").isVisible(), false);
  // La voix de l'IA tient dans la durée demandée, sans changer de hauteur ; le nom n'est pas répété à l'ouverture
  const vx = await e(`(() => { ensureAC(); const sr = ac.sampleRate, essai = d => { const b = ac.createBuffer(1, sr * d, sr), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.sin(2 * Math.PI * 200 * i / sr) * .5; S.sec = 30; S.marque = "MIRAYA.STUDIO"; S.scenes = [1, 2, 3, 4, 5, 6].map((_, i) => ({...S.scenes.at(-1), id: "v" + i, mise: "", mann: undefined, nomP: "", gros: i ? "" : "Miraya Studio", poids: 10, duree: 5})); voiceBuf = b; const mot = tenirDuree(true); calerDurees(); poserMarque(); reserveFin = 0; uneMarque(); calerDurees(); const v = voiceBuf.getChannelData(0); let z = 0; for (let i = sr; i < sr * 11; i++) if (v[i] <= 0 && v[i + 1] > 0) z++; return [Math.round(total() * 10) / 10, Math.round(voiceBuf.duration * 10) / 10, Math.round(z / 10), !!mot, S.scenes[0].gros] }; const l = [essai(32.2), essai(20), essai(50)]; voiceBuf = null; return l })()`);
  for (const [i, x] of vx.slice(0, 2).entries()) { assert.ok(Math.abs(x[0] - 30) < .15, "30 secondes demandées : " + x); assert.ok(x[1] <= 27.1); assert.ok(Math.abs(x[2] - 200) <= 4, "hauteur gardée : " + x); assert.equal(x[3], false); assert.equal(x[4], "") } assert.equal(vx[2][3], true, "trop long : c'est dit");
  assert.deepEqual(erreurs, []);
  // Tous les métiers : chaque sujet a sa consigne, le vêtement ne s'invite pas dans un plat ou un logement
  types = null; for (const [ty, oui] of [["plat", /same ingredients/], ["produit", /same shape/], ["lieu", /same layout.*no unseen room/], ["vehicule", /same model, body shape/], ["coiffure", /not the person in Image 1/], ["seul", /wears exactly the garment/]]) {
    const l = await p.evaluate(x => window.__e(`(async () => { const c = document.createElement("canvas"); typesMann.set(c, "${x}"); return consignesMann(4, [c]) })()`), ty); assert.equal(new Set(l).size, 4, ty); l.forEach(x => { assert.match(x, oui); assert.ok(x.length <= 1000); if (ty !== "seul") assert.doesNotMatch(x, /garment|catwalk|fashion/) }) }
  assert.ok(await e('BON.includes("lieu") && !BON.includes("logo") && !!MAUVAIS.etiquette'));
  await b.close(); srv.close(); console.log("OK : mannequins IA, total accepté avant de payer, plans payés récupérables");
})().catch(e => { console.error("ÉCHEC :", e); process.exit(1) });
