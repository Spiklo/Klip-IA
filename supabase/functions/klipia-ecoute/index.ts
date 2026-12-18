import { cors, hit, json, member, evt } from "./common.ts";
// Transcription de la voix (micro) en texte, pour dicter ses demandes à l'IA
const clean = (v?: string) => (v || "").trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method" }, 405);
  const key = clean(Deno.env.get("OPENAI_API_KEY"));
  if (!key) return json(req, { error: "not_configured" }, 503);
  const w = await member(req);
  if (!w) return json(req, { error: "login_required" }, 401);
  if (!(await hit(w, "ecoute", 60, 2000))) return json(req, { error: "rate_limited" }, 429);
  const lang = (new URL(req.url).searchParams.get("lang") || "fr").slice(0, 2);
  const type = req.headers.get("content-type") || "audio/mp4";
  const buf = await req.arrayBuffer();
  if (!buf.byteLength) return json(req, { error: "bad_request" }, 400);
  if (buf.byteLength > 20_000_000) return json(req, { error: "too_big" }, 413);
  const ext = type.includes("webm") ? "webm" : type.includes("ogg") ? "ogg" : type.includes("wav") ? "wav" : type.includes("mpeg") ? "mp3" : "m4a";
  const call = (model: string) => {
    const f = new FormData();
    f.append("file", new File([buf], "voix." + ext, { type }));
    f.append("model", model);
    f.append("language", lang);
    return fetch("https://api.openai.com/v1/audio/transcriptions", { method: "POST", headers: { Authorization: "Bearer " + key }, body: f });
  };
  let r = await call("gpt-4o-mini-transcribe");
  if (!r.ok && (r.status === 400 || r.status === 404)) r = await call("whisper-1");
  if (!r.ok) {
    let m = ""; try { m = JSON.stringify(await r.json()).slice(0, 300) } catch { }
    console.log("openai_error", r.status, m);
    if (r.status === 429 && /quota|billing|credit/i.test(m)) { await evt("voice_no_credit", m); return json(req, { error: "no_credit" }, 429) }
    if (r.status === 401) await evt("voice_bad_key", m);
    return json(req, { error: "ecoute_error" }, 502);
  }
  const d = await r.json();
  return json(req, { text: String(d?.text || "").trim() });
});
