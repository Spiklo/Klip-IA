import { cors, hit, json, member, evt, rendre } from "./common.ts";
const VOICES = ["marin", "coral", "shimmer", "sage", "nova", "cedar", "ash", "onyx", "echo", "verse"];
const clean = (v?: string) => (v || "").trim().replace(/^["']|["']$/g, "").replace(/\s+/g, "");
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors(req) });
  if (req.method !== "POST") return json(req, { error: "method" }, 405);
  const key = clean(Deno.env.get("OPENAI_API_KEY"));
  if (!key) return json(req, { error: "not_configured" }, 503);
  let b: any; try { b = await req.json() } catch { return json(req, { error: "bad_request" }, 400) }
  const text = String(b?.text || "").trim().slice(0, 1500);
  if (!text) return json(req, { error: "bad_request" }, 400);
  const voice = VOICES.includes(b?.voice) ? b.voice : "coral";
  const style = String(b?.style || "").slice(0, 200);
  const w = await member(req);
  if (!w) return json(req, { error: "login_required" }, 401);
  if (!(await hit(w, "voice", 15, 100))) return json(req, { error: "rate_limited" }, 429);
  const call = (model: string) => fetch("https://api.openai.com/v1/audio/speech", {
    method: "POST",
    headers: { Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify(model === "tts-1"
      ? { model, voice: ({ verse: "echo", cedar: "ash", marin: "nova" } as Record<string, string>)[voice] || voice, input: text, response_format: "mp3" }
      : { model, voice, input: text, response_format: "mp3", instructions: "Voix off de vidéo courte pour les réseaux sociaux, naturelle, claire et chaleureuse, dans la langue du texte. " + style }),
  }).catch(() => new Response("{}", { status: 503 }));
  let r = await call("gpt-4o-mini-tts");
  if (!r.ok && (r.status === 400 || r.status === 404)) r = await call("tts-1");
  if (!r.ok) {
    await rendre(w, ["voice"]);
    let m = ""; try { m = JSON.stringify(await r.json()).slice(0, 300) } catch { }
    console.log("openai_error", r.status, m, "keylen=" + key.length);
    if (r.status === 429) {
      const nc = /quota|billing|credit/i.test(m);
      if (nc) await evt("voice_no_credit", m);
      return json(req, { error: nc ? "no_credit" : "rate_limited" }, 429);
    }
    if (r.status === 401) await evt("voice_bad_key", m);
    return json(req, { error: r.status === 401 ? "bad_key" : "voice_error" }, 502);
  }
  const h = new Headers(cors(req)); h.set("Content-Type", "audio/mpeg");
  return new Response(r.body, { status: 200, headers: h });
});
