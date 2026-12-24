// Lancer (Playwright requis) : node tests/photos.test.cjs [chemin/index.html]
// Les photos du client restent dans la vidéo, et deux demandes ne se mélangent pas. Aucun vrai service n'est appelé.
const { chromium } = require("playwright"), assert = require("node:assert/strict"), path = require("node:path");
const page0 = "file://" + path.resolve(process.argv[2] || path.join(__dirname, "../index.html"));
const faux = `window.supabase = { createClient: () => { const u = { id: "u1", email: "a@b.fr", user_metadata: {} }, q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: { id: "u1" } }), upsert: async () => ({}), insert: async () => ({}) };
  return { auth: { onAuthStateChange() {}, getSession: async () => ({ data: { session: { user: u, access_token: "t" } } }) }, from: () => q } } }`;
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const photos = n => Array.from({ length: n }, (_, i) => ({ name: i + ".png", mimeType: "image/png", buffer: png }));
(async () => {
  const b = await chromium.launch(), prompts = [], erreurs = [], recherches = [];
  let reponse, delai = 0;
  const ouvrir = async () => {
    const p = await b.newPage({ viewport: { width: 390, height: 844 } });
    p.on("pageerror", e => erreurs.push(e.message));
    await p.route(/^https?:/, async r => {
      const u = r.request().url(), cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "*" };
      if (r.request().method() === "OPTIONS") return r.fulfill({ status: 200, headers: cors });
      if (u.includes("supabase-js")) return r.fulfill({ contentType: "text/javascript", body: faux });
      if (u.includes("/klipia-ai") && /correcteur professionnel/.test(r.request().postData())) return r.fulfill({ headers: cors, json: { text: "{\"textes\":{}}" } });
      if (u.includes("/klipia-ai")) { prompts.push(JSON.parse(r.request().postData()).prompt); await new Promise(f => setTimeout(f, delai)); return r.fulfill({ headers: cors, json: { text: JSON.stringify(reponse) } }) }
      if (u.includes("proxy=")) return r.fulfill({ headers: cors, contentType: "image/png", body: png });
      if (u.includes("/klipia-media")) { const q = new URL(u).searchParams; recherches.push(q.get("q")); return r.fulfill({ headers: cors, json: { items: q.get("type") === "photos" ? [{ id: "memeAuteur" + recherches.length, url: `https://cdn.pixabay.com/meme${recherches.length}.png`, source: "Pixabay", auteur: "Léa", score: 1 }, { id: "s" + recherches.length, url: `https://cdn.pixabay.com/${recherches.length}.png`, source: "Pixabay", auteur: "a" + recherches.length, score: 1 }] : [] } }) }
      return r.abort();
    });
    await p.goto(page0); await p.waitForFunction(() => /Connecté/.test(document.getElementById("aiState").textContent));
    await p.evaluate(() => { document.getElementById("voixOn").checked = false });
    return p;
  };
  const ecrire = (p, id, t) => p.evaluate(([i, v]) => { document.getElementById(i).value = v }, [id, t]);
  const clic = (p, id) => p.evaluate(i => document.getElementById(i).click(), id);
  const fini = p => p.waitForFunction(() => !document.getElementById("gen").disabled && !document.getElementById("askGo").disabled, null, { timeout: 40000 });
  const etat = p => p.evaluate(() => [...document.querySelectorAll(".hd span")].map(x => x.textContent.trim()).filter(t => /^Scène \d/.test(t)).map(t => /votre média/.test(t) ? "client" : /photo réelle|clip filmé/.test(t) ? "banque" : "rien"));
  const scenes = (n, k = -1) => Array.from({ length: n }, (_, i) => ({ n: k < 0 ? -1 : i, texte: "Scène " + i, duree: 3, visuel: "istanbul mosque " + i }));

  const p = await ouvrir();
  // Photos ajoutées, puis « Créer » : elles sont réparties dans le montage, entre les images des banques
  reponse = { titre: "Istanbul", sujet: "Istanbul", reponse: "Voilà", scenes: scenes(5) };
  await p.setInputFiles("#medMulti", photos(2)); await ecrire(p, "sujet", "Istanbul"); await clic(p, "gen"); await fini(p);
  assert.deepEqual(await etat(p), ["client", "banque", "client", "banque", "banque"]);
  assert.ok((await p.textContent("#credits")).split("Léa").length <= 2, "un même auteur n'est pas repris s'il y a d'autres choix");
  assert.match(prompts.at(-1), /ajoute 2 photo/); assert.match(await p.textContent("#genPlus"), /vos 2 photo/);
  // Seconde génération, puis demande qui réécrit tout et réclame des clips partout : les photos restent
  await clic(p, "gen"); await fini(p); assert.equal((await etat(p)).filter(x => x === "client").length, 2);
  reponse = { ...reponse, clips: [0, 1, 2, 3, 4].map(scene => ({ scene, recherche: "istanbul" })) };
  await ecrire(p, "askQ", "Rends la vidéo plus dynamique"); await clic(p, "askGo"); await fini(p);
  assert.equal((await etat(p)).filter(x => x === "client").length, 2);
  // Plus de photos que de scènes : aucune n'est perdue
  await p.setInputFiles("#plusIn", photos(6)); await clic(p, "gen"); await fini(p);
  assert.equal((await etat(p)).filter(x => x === "client").length, 8);
  // Demande explicite de retrait : elles partent
  reponse = { sujet: "Istanbul", reponse: "Voilà", scenes: scenes(3) };
  await ecrire(p, "askQ", "Enlève mes photos"); await clic(p, "askGo"); await fini(p);
  assert.equal((await etat(p)).filter(x => x === "client").length, 0);

  // Deux demandes en même temps : la seconde est refusée tant que la première travaille
  delai = 600; const n = prompts.length; await ecrire(p, "sujet", "Vêtements"); await ecrire(p, "askQ", "Défilé disco"); await clic(p, "askGo"); await clic(p, "gen");
  assert.ok(await p.evaluate(() => document.getElementById("gen").disabled)); await fini(p); assert.equal(prompts.length, n + 1); delai = 0;
  // Un exemple touché ne reprend pas les photos de l'ancienne vidéo
  await p.setInputFiles("#medMulti", photos(1)); await clic(p, "gen"); await fini(p); assert.equal((await etat(p))[0], "client");
  await p.evaluate(() => document.querySelector("#idM button").click()); await p.evaluate(() => document.querySelector("#tl button").click()); await fini(p);
  assert.ok(!(await etat(p)).includes("client"));
  assert.deepEqual(erreurs, []);
  console.log("OK : les photos du client restent, une seule demande à la fois"); await b.close();
})().catch(e => { console.error("ÉCHEC :", e.stack); process.exit(1) });
