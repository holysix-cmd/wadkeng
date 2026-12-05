// วาดเก่ง — ให้ Gemini หาตัวแบบและแบ่งส่วนต่าง ๆ ของภาพ (เส้นจริงหาในแอปเอง)
// ตั้งค่า Environment variable ใน Netlify: GEMINI_API_KEY (และ GEMINI_MODEL ถ้าต้องการเปลี่ยนรุ่น)

// ต้องตรงกับ buildPrompt ใน index.html
function buildPrompt(hint) {
  return `You help an 11-year-old Thai child learn to draw the picture in this image.${hint ? ` The subject is probably: ${hint}.` : ""}
Find the main subject and split it into the parts an artist would draw, then return ONLY JSON:
{"name":"short Thai name of the subject",
 "overall_tip":"1 Thai sentence about proportions/pose of the whole subject",
 "subject":{"box_2d":[ymin,xmin,ymax,xmax],"mask":"segmentation mask of the subject inside its box as a base64 PNG (omit if you cannot)"},
 "parts":[{"label":"Thai name of the part","box_2d":[ymin,xmin,ymax,xmax],"tip":"1 short friendly Thai sentence: how to draw this part (shape to start with, direction, what to notice)"}]}
Rules: box_2d values are integers normalized 0-1000 relative to the image height/width. Give 4-10 parts that cover the subject (e.g. head, body, arms, legs, cape, weapon), listed in the order an artist should draw them: biggest/central parts first, small accessories last. Boxes must be tight around each part.`;
}

const DEFAULT_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-2.5-flash"];

async function callGemini(key, image, hint) {
  const env = Netlify.env.get("GEMINI_MODEL");
  const models = [...new Set([env, ...DEFAULT_MODELS].filter(Boolean))];
  const body = {
    contents: [{ parts: [{ inline_data: { mime_type: "image/jpeg", data: image } }, { text: buildPrompt(hint) }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.3 },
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
        const out = await callGemini(key, input.image, String(input.hint || "").slice(0, 60));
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
