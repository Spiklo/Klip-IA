// Filtres de visage et de fond : MediaPipe Tasks Vision de Google (Apache-2.0), sur l'appareil, image par image.
const BASE = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.5.0/", SRI = {
  lib: "sha384-dJBGhpC3UO52ZM5cjrvcEmAQNY3y30Ay1ZytbLAGtocGNxM8sBujvxpTxAG8iTTK",
  js: "sha384-1htDoe0DSURKIKXZUzvs/M0J1waXG5mPy6xzjnWy/ePkBOGAzG1WL5oRnc1Mvxmt",
  wasm: "sha384-91ZwdQ513oxh14wrzNxsT6Sdy7K+AL5uw4wabSZTqM/UaRipfuujVW7j2XBjq1yi"
};
const OVALE = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
const LEVRES = [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185], BOUCHE = [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308, 415, 310, 311, 312, 13, 82, 81, 80, 191];
const OEILS = [[33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466]];
const SOURCILS = [[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], [300, 293, 334, 296, 336, 285, 295, 282, 283, 276]];
const FONDS = new Set(["flou", "gris", "couleur"]);
const toile = (w, h) => { const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c };
const bloc = async (u, h, t) => { const r = await fetch(u, {integrity: h}); if (!r.ok) throw {code: "dl"}; return URL.createObjectURL(new Blob([await r.arrayBuffer()], {type: t})) };
let base = null, horloge = 0; const outils = {};
const noyau = () => base || (base = Promise.all([bloc(BASE + "vision_bundle.mjs", SRI.lib, "text/javascript"), bloc(BASE + "wasm/vision_wasm_internal.js", SRI.js, "text/javascript"), bloc(BASE + "wasm/vision_wasm_internal.wasm", SRI.wasm, "application/wasm")])
  .then(async ([lib, wasmLoaderPath, wasmBinaryPath]) => ({v: await import(lib), f: {wasmLoaderPath, wasmBinaryPath}})).catch(e => { base = null; throw e }));
// Charge seulement ce que l'effet demande : le visage, ou la silhouette
export function preparer(effet){
  const k = FONDS.has(effet) ? "fond" : "visage"; return outils[k] || (outils[k] = {p: noyau().then(({v, f}) => {
    // Canvas de la page : certains Safari n'ont pas WebGL dans un canvas hors écran
    const modele = n => ({modelAssetPath: new URL("../modeles/" + n, import.meta.url).href, delegate: "CPU"});
    return k === "fond" ? v.ImageSegmenter.createFromOptions(f, {baseOptions: modele("selfie_segmenter.tflite"), runningMode: "VIDEO", canvas: toile(1, 1), outputConfidenceMasks: true, outputCategoryMask: false}) : v.FaceLandmarker.createFromOptions(f, {baseOptions: modele("face_landmarker.task"), runningMode: "VIDEO", canvas: toile(1, 1), numFaces: 3});
  }).then(o => { outils[k].o = o; return o }).catch(e => { delete outils[k]; throw e })}), outils[k].p;
}
const temps = () => horloge = Math.max(horloge + 1, Math.round(performance.now())); // MediaPipe exige une heure qui avance toujours
function petite(c, max){ const z = Math.min(1, max / Math.max(c.width, c.height)), p = toile(c.width * z, c.height * z); p.getContext("2d").drawImage(c, 0, 0, p.width, p.height); return p }
// Flou sans filtre CSS (absent de Safari) : réduire puis agrandir
function flou(c, taille){ const a = petite(c, taille * 3), b = petite(a, taille), d = toile(c.width, c.height), g = d.getContext("2d"), m = toile(a.width, a.height), x = m.getContext("2d"); x.imageSmoothingQuality = g.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, m.width, m.height); g.drawImage(m, 0, 0, d.width, d.height); return d }
function trace(g, p, ids){ ids.forEach((i, k) => k ? g.lineTo(p[i].x, p[i].y) : g.moveTo(p[i].x, p[i].y)); g.closePath() }
function fondPeint(c, effet, couleurs){
  const p = petite(c, 320), r = outils.fond.o.segmentForVideo(p, temps()), m = r.confidenceMasks && r.confidenceMasks[0]; if (!m) return c;
  const v = m.getAsFloat32Array(), k = toile(m.width, m.height), kx = k.getContext("2d"), im = kx.createImageData(k.width, k.height); for (let i = 0; i < v.length; i++) im.data[i * 4 + 3] = Math.max(0, Math.min(1, (v[i] - .3) / .4)) * 255; kx.putImageData(im, 0, 0); r.close();
  const devant = toile(c.width, c.height), g = devant.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(k, 0, 0, c.width, c.height); g.globalCompositeOperation = "source-in"; g.drawImage(c, 0, 0);
  let o = c; if (effet === "flou") o = flou(c, 40); const s = toile(c.width, c.height), x = s.getContext("2d"); x.drawImage(o, 0, 0);
  if (effet === "gris"){ x.globalCompositeOperation = "saturation"; x.fillStyle = "#808080"; x.fillRect(0, 0, s.width, s.height); x.globalCompositeOperation = "source-over" }
  if (effet === "couleur"){ const d = x.createLinearGradient(0, 0, s.width, s.height); d.addColorStop(0, couleurs[0]); d.addColorStop(1, couleurs[1]); x.fillStyle = d; x.fillRect(0, 0, s.width, s.height) }
  x.drawImage(devant, 0, 0); return s;
}
const DESSINS = {
  peau(g, p, c, l){ // lissage léger aux bords fondus ; yeux, sourcils et bouche gardés nets
    const f = flou(c, Math.max(24, Math.round(Math.max(c.width, c.height) / l * 24))), z = Math.min(1, 90 / l), m = toile(c.width * z, c.height * z), x = m.getContext("2d"); x.scale(z, z); x.beginPath(); trace(x, p, OVALE); x.fill(); x.globalCompositeOperation = "destination-out"; x.lineWidth = l * .05; x.lineJoin = "round";
    for (const o of [LEVRES, ...OEILS, ...SOURCILS]){ x.beginPath(); trace(x, p, o); x.fill(); x.stroke() } const n = toile(c.width, c.height), y = n.getContext("2d"); y.imageSmoothingQuality = "high"; y.drawImage(m, 0, 0, n.width, n.height); y.globalCompositeOperation = "source-in"; y.drawImage(f, 0, 0); g.globalAlpha = .55; g.drawImage(n, 0, 0);
  },
  levres(g, p){ g.beginPath(); trace(g, p, LEVRES); trace(g, p, BOUCHE); g.globalCompositeOperation = "multiply"; g.globalAlpha = .6; g.fillStyle = "#d3204f"; g.fill("evenodd") },
  lunettes(g, p, c, l, pose){ pose((p[33].x + p[263].x) / 2, (p[33].y + p[263].y) / 2); const e = Math.hypot(p[263].x - p[33].x, p[263].y - p[33].y), w = e * .62, h = e * .46;
    g.lineWidth = e * .05; g.strokeStyle = "#111"; for (const s of [-1, 1]){ const d = g.createLinearGradient(0, -h / 2, 0, h / 2); d.addColorStop(0, "#111e"); d.addColorStop(1, "#4b3f8fcc"); g.fillStyle = d; g.beginPath(); const x = s * e * .36 - w / 2, y = -h * .42; g.moveTo(x + w * .1, y); g.lineTo(x + w * .9, y); g.quadraticCurveTo(x + w * 1.02, y, x + w, y + h * .35); g.quadraticCurveTo(x + w * .92, y + h, x + w / 2, y + h); g.quadraticCurveTo(x + w * .08, y + h, x, y + h * .35); g.quadraticCurveTo(x - w * .02, y, x + w * .1, y); g.closePath(); g.fill(); g.stroke(); g.beginPath(); g.moveTo(s * (e * .36 + w / 2), y + h * .15); g.lineTo(s * l * .5, y + h * .2); g.stroke() }
    g.beginPath(); g.moveTo(-e * .06, -h * .2); g.quadraticCurveTo(0, -h * .34, e * .06, -h * .2); g.stroke() },
  oreilles(g, p, c, l, pose){ pose(p[10].x, p[10].y); for (const s of [-1, 1]){ g.save(); g.translate(s * l * .3, l * .03); g.scale(s, 1); g.rotate(.18); for (const [k, f] of [[1, "#2b2430"], [.6, "#ff8fb3"]]){ const w = l * .19 * k, h = l * .5 * k; g.fillStyle = f; g.beginPath(); g.moveTo(-w, l * .03); g.quadraticCurveTo(-w * .7, -h * .7, -w * .08, -h * .97); g.quadraticCurveTo(0, -h * 1.02, w * .1, -h * .96); g.quadraticCurveTo(w * .85, -h * .6, w, l * .03); g.closePath(); g.fill() } g.restore() } },
  couronne(g, p, c, l, pose){ pose(p[10].x, p[10].y); const w = l * .42, h = l * .36, y = l * .02, d = g.createLinearGradient(0, -h, 0, y); d.addColorStop(0, "#ffe27a"); d.addColorStop(1, "#d99a1c"); g.fillStyle = d; g.strokeStyle = "#a86f0a"; g.lineWidth = l * .012; g.beginPath(); g.moveTo(-w, y); g.lineTo(-w * 1.08, -h * .8); g.lineTo(-w * .5, -h * .42); g.lineTo(0, -h * 1.1); g.lineTo(w * .5, -h * .42); g.lineTo(w * 1.08, -h * .8); g.lineTo(w, y); g.quadraticCurveTo(0, y + h * .16, -w, y); g.closePath(); g.fill(); g.stroke(); [["#e6335a", -.55], ["#3f7bff", 0], ["#e6335a", .55]].forEach(([f, k]) => { g.fillStyle = f; g.beginPath(); g.arc(w * k, y - h * .14, l * .032, 0, 7); g.fill() }) }
};
function visagePeint(c, effet){
  const r = outils.visage.o.detectForVideo(petite(c, 640), temps()), l = r.faceLandmarks || []; if (!l.length) return c; const s = toile(c.width, c.height), g = s.getContext("2d"); g.drawImage(c, 0, 0);
  for (const f of l){ const p = f.map(q => ({x: q.x * c.width, y: q.y * c.height})), large = Math.hypot(p[454].x - p[234].x, p[454].y - p[234].y), a = Math.atan2(p[263].y - p[33].y, p[263].x - p[33].x); g.save(); DESSINS[effet](g, p, c, large, (x, y) => { g.translate(x, y); g.rotate(a) }); g.restore() }
  return s;
}
// Renvoie l'image avec l'effet, ou null si l'outil n'est pas prêt. Une même image n'est calculée qu'une fois.
export function peindre(el, effet, couleurs, etat){
  const o = outils[FONDS.has(effet) ? "fond" : "visage"]; if (!o || !o.o) return null; const w = el.videoWidth || el.naturalWidth || el.width, h = el.videoHeight || el.naturalHeight || el.height; if (!w || !h) return null;
  const cle = [effet, el.currentTime || 0, couleurs].join(); if (etat.el === el && etat.cle === cle) return etat.c;
  const c = petite2(el, w, h, 1280); etat.el = el; etat.cle = cle; return etat.c = FONDS.has(effet) ? fondPeint(c, effet, couleurs) : visagePeint(c, effet);
}
function petite2(el, w, h, max){ const z = Math.min(1, max / Math.max(w, h)), c = toile(w * z, h * z); c.getContext("2d").drawImage(el, 0, 0, c.width, c.height); return c }
