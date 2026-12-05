// วาดเก่ง — แปลงภาพตัวอย่างเป็นขั้นตอนการวาดด้วย Gemini
// ตั้งค่า Environment variable ใน Netlify: GEMINI_API_KEY (และ GEMINI_MODEL ถ้าต้องการเปลี่ยนรุ่น)

const LEVELS = {
  easy:   { n: 5,  detail: "Keep it simple: only the main shapes and the most important details. Max 40 paths total." },
  normal: { n: 7,  detail: "Moderate detail. Max 70 paths total." },
  detail: { n: 10, detail: "More details and texture, but still traceable by a child. Max 110 paths total." },
};

function buildPrompt(level, hint) {
  const L = LEVELS[level] || LEVELS.normal;
  return `You are a friendly drawing teacher for an 11-year-old Thai child.
The image is exactly 1000 x 750 pixels (origin top-left). Create a step-by-step drawing lesson that TRACES THIS PICTURE:
every line must lie exactly on the subject's real contours/features in the image so the child can trace over it.
${hint ? `The subject is probably: ${hint}.` : ""}
Make exactly ${L.n} steps that follow a real drawing method:
- Step 1: light construction — simple shapes (circles, ovals, boxes) for the main masses + 1-3 guide lines for proportion/direction.
- Middle steps: main outlines part by part (big parts first, then smaller parts).
- Later steps: details (eyes, patterns, textures).
- Last step: a few simple shading/hatching lines on the shadow side.
${L.detail}
Each step has 1-14 paths. Each path is an SVG path "d" string using ONLY absolute commands M, L, Q, C, Z with integer coordinates inside 0..1000 x 0..750.
Use smooth curves (Q/C) for organic shapes. One continuous stroke per path (draw it in the order a person would draw it). Ignore the background unless it is part of the subject.
Write in Thai: "name" (short subject name), and for each step "title" (max 25 characters) and "text" (1-2 short sentences: what to draw now and a technique tip / why, friendly for an 11-year-old).
Return ONLY JSON: {"name":"...","steps":[{"title":"...","text":"...","paths":["M 100 200 Q 150 120 200 200"]}]}`;
}

const DEFAULT_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-2.5-flash"];

async function callGemini(key, image, level, hint) {
  const env = Netlify.env.get("GEMINI_MODEL");
  const models = [...new Set([env, ...DEFAULT_MODELS].filter(Boolean))];
  const body = {
    contents: [{ parts: [{ inline_data: { mime_type: "image/jpeg", data: image } }, { text: buildPrompt(level, hint) }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.4 },
  };
  let lastErr = "";
  for (const m of models) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify(body),
    });
    if (r.status === 404) { lastErr = `model ${m} not found`; continue; }
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error?.message || `Gemini HTTP ${r.status}`);
    const txt = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("");
    const clean = txt.replace(/^```(json)?/i, "").replace(/```\s*$/, "").trim();
    const data = JSON.parse(clean);
    return { ...data, model: m };
  }
  throw new Error(lastErr || "no model available");
}

export default async (req) => {
  if (req.method !== "POST") return new Response("POST only", { status: 405 });
  const key = Netlify.env.get("GEMINI_API_KEY");
  let input;
  try { input = await req.json(); } catch { return new Response(JSON.stringify({ ok: false, error: "bad json" }), { status: 400 }); }
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(ctrl) {
      ctrl.enqueue(enc.encode(" "));                       // ส่ง header ทันที กัน timeout 40 วินาที
      const ka = setInterval(() => ctrl.enqueue(enc.encode(" ")), 5000);
      try {
        if (!key) throw new Error("ยังไม่ได้ตั้ง GEMINI_API_KEY ใน Netlify");
        if (!input.image || input.image.length > 4_000_000) throw new Error("ภาพไม่ถูกต้องหรือใหญ่เกินไป");
        const out = await callGemini(key, input.image, input.level, String(input.hint || "").slice(0, 60));
        ctrl.enqueue(enc.encode(JSON.stringify({ ok: true, ...out })));
      } catch (e) {
        ctrl.enqueue(enc.encode(JSON.stringify({ ok: false, error: String(e.message || e) })));
      }
      clearInterval(ka);
      ctrl.close();
    },
  });
  return new Response(stream, { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
};

export const config = { path: "/api/steps" };
