// Fil séparé : Python (Pyodide) avec NumPy, Pillow, OpenCV et SciPy, chargés à la première utilisation.
// Les paquets sont contrôlés par Pyodide avec les empreintes de pyodide-lock.json.
const BASE = "https://cdn.jsdelivr.net/pyodide/v314.0.8/full/", SRI = "sha384-VR+eYp8LZKGhhQ7Nql3TONJIMizM0VRxz87k6V7IyuQHElicjy7ULmkOuB2LFR3b";
let pret = null;
const verse = async (u, o, t) => { const r = await fetch(u, o); if (!r.ok) throw new Error("dl"); return t ? r.text() : r.blob() };
function python(){
  return pret || (pret = (async () => {
    const [b, code] = await Promise.all([verse(BASE + "pyodide.mjs", {integrity: SRI}), verse(new URL("atelier.py", import.meta.url), {}, true)]);
    const u = URL.createObjectURL(new Blob([b], {type: "text/javascript"})), {loadPyodide} = await import(u); URL.revokeObjectURL(u);
    const py = await loadPyodide({indexURL: BASE, packages: ["numpy"]}); py.runPython(code); return py;
  })().catch(e => { pret = null; throw e }));
}
let file = Promise.resolve();
onmessage = e => { file = file.then(() => traiter(e.data)) };
async function traiter(m){
  try {
    const py = await python(); await py.loadPackage(m.op === "voix" ? ["scipy"] : m.op === "gif" ? ["pillow"] : ["pillow", "opencv-python"], {messageCallback(){}});
    const f = py.globals.get(m.op === "voix" || m.op === "gif" ? m.op : "photo"); let r;
    if (m.op === "voix"){ const o = f(new Uint8Array(m.son.buffer), m.sr); r = {son: new Float32Array(o.slice().buffer)} }
    else if (m.op === "gif"){ const o = f(new Uint8Array(m.pixels.buffer), m.w, m.h, m.n, m.ms); f.destroy(); return postMessage({id: m.id, r: new Blob([o], {type: "image/gif"})}) }
    else { const [w, h, o] = f(m.op, new Uint8Array(m.pixels.buffer), m.w, m.h); r = {w, h, pixels: new Uint8ClampedArray(o.slice().buffer)} }
    f.destroy(); postMessage({id: m.id, r}, [(r.son || r.pixels).buffer]);
  } catch(err){ console.warn("atelier", err); postMessage({id: m.id, err: pret ? "calcul" : "dl"}) }
}
