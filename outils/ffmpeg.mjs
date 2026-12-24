// Fil séparé : FFmpeg (@ffmpeg/core 0.13.0, GPL-2.0-or-later, https://github.com/ffmpegwasm/ffmpeg.wasm), chargé à la première utilisation.
const BASE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.13.0/dist/esm/";
const SRI = {js: "sha384-ZaPXji+KravuFtbkQPsIWfGj1DlL+LqUSabJ1c4ErIlo54RfeGJFq+ERBMzki3W4", wasm: "sha384-cj5YYytQGVP1I5dy9rEeZDgb/A8/DtqCwdxNsWXVtWLXUdGvd+VjJs/AiPHTcpTd"};
const X264 = ["-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-movflags", "+faststart"];
const FORMATS = {
  mp4: {f: "s.mp4", t: "video/mp4", a: ["-r", "30", "-crf", "23", ...X264, "-c:a", "aac", "-b:a", "160k"]},
  leger: {f: "s.mp4", t: "video/mp4", a: ["-vf", "scale=480:-2", "-r", "25", "-crf", "28", ...X264, "-maxrate", "900k", "-bufsize", "1800k", "-c:a", "aac", "-b:a", "96k"]},
  mp3: {f: "s.mp3", t: "audio/mpeg", a: ["-vn", "-c:a", "libmp3lame", "-b:a", "192k"]}
};
let pret = null;
async function bloc(n, h, t){ const r = await fetch(BASE + n, {integrity: h}); if (!r.ok) throw new Error("dl"); return URL.createObjectURL(new Blob([await r.arrayBuffer()], {type: t})) }
function charger(){
  return pret || (pret = (async () => {
    const [js, wasm] = await Promise.all([bloc("ffmpeg-core.js", SRI.js, "text/javascript"), bloc("ffmpeg-core.wasm", SRI.wasm, "application/wasm")]);
    return (await import(js)).default({mainScriptUrlOrBlob: js + "#" + btoa(JSON.stringify({wasmURL: wasm}))});
  })().catch(e => { pret = null; throw e }));
}
onmessage = async ({data: m}) => {
  try {
    const c = await charger(), o = FORMATS[m.op]; let journal = ""; c.reset();
    c.setLogger(l => { journal = (journal + l.message + "\n").slice(-1500); const t = /time=(\d+):(\d+):([\d.]+)/.exec(l.message); if (t && m.duree) postMessage({id: m.id, pc: Math.min(99, Math.round((+t[1] * 3600 + +t[2] * 60 + +t[3]) / m.duree * 100))}) });
    c.FS.writeFile("e", new Uint8Array(m.film)); let code;
    try { code = await c.exec("-i", "e", ...o.a, o.f) } finally { c.FS.unlink("e") }
    if (code){ console.warn(journal); throw new Error("calcul") }
    const d = c.FS.readFile(o.f); c.FS.unlink(o.f); const r = new Blob([d], {type: o.t}); postMessage({id: m.id, r});
  } catch(e){ console.warn("ffmpeg", e); const err = pret ? "calcul" : "dl"; pret = null; postMessage({id: m.id, err}) }
};
