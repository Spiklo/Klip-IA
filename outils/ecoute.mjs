// Fil séparé : Whisper d'OpenAI (modèle « tiny », Apache-2.0) lu par transformers.js, pour écrire les sous-titres sur l'appareil. Environ 65 Mo la première fois.
const LIB = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js", MODELES = "https://cdn.jsdelivr.net/npm/sts-whisper-tiny@1.0.0/models/";
let pret = null;
function charger(){
  return pret || (pret = (async () => {
    const {pipeline, env} = await import(LIB); env.allowLocalModels = false; env.remoteHost = MODELES; env.remotePathTemplate = "{model}/"; const w = env.backends.onnx.wasm; w.numThreads = 1;
    if (w.wasmPaths && w.wasmPaths.wasm) w.wasmPaths = {mjs: w.wasmPaths.mjs.replace(".asyncify", ""), wasm: w.wasmPaths.wasm.replace(".asyncify", "")}; // moteur simple : l'autre bloque Safari
    return pipeline("automatic-speech-recognition", "Xenova/whisper-tiny", {dtype: "q8", device: "wasm"});
  })().catch(e => { pret = null; throw e }));
}
onmessage = async ({data: m}) => {
  try {
    const asr = await charger(), o = await asr(m.son, {language: m.langue || "french", task: "transcribe", return_timestamps: true, chunk_length_s: 30, stride_length_s: 5});
    postMessage({id: m.id, r: (o.chunks || []).map(c => ({t: String(c.text || "").trim(), a: +c.timestamp[0] || 0, b: +c.timestamp[1] || 0})).filter(c => c.t)});
  } catch(e){ console.warn("ecoute", e); postMessage({id: m.id, err: pret ? "calcul" : "dl"}) }
};
