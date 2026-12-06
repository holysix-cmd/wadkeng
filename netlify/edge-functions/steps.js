// วาดเก่ง — ให้ Gemini หาตัวแบบและแบ่งส่วนต่าง ๆ ของภาพ (เส้นจริงหาในแอปเอง)
// ตั้งค่า Environment variable ใน Netlify: GEMINI_API_KEY (และ GEMINI_MODEL ถ้าต้องการเปลี่ยนรุ่น)

// ต้องตรงกับ buildPrompt ใน index.html
function buildPrompt(hint, style) {
  return `You are a professional drawing instructor teaching an intermediate-to-advanced Thai student. Analyze this reference for a step-by-step drawing lesson.${hint ? ` The subject is probably: ${hint}.` : ""}${style === "cartoon" ? " This lesson is in CARTOON style (clean bold outlines, simplified shapes, no shading): keep the construction, but write the tips about cartoon technique - simple shapes, exaggeration, appeal, clean confident outlines." : ""}
Find the main subject and split it into the parts an artist would draw, then return ONLY JSON:
{"name":"short Thai name of the subject",
 "overall_tip":"1-2 Thai sentences: pose, weight distribution, proportions in heads, camera angle/perspective",
 "light":{"direction":"top-left|top|top-right|left|right|front|back|bottom","tip":"1-2 Thai sentences: where the light comes from, where the core shadows and cast shadows fall"},
 "subject":{"box_2d":[ymin,xmin,ymax,xmax],"mask":"segmentation mask of the subject inside its box as a base64 PNG (omit if you cannot)"},
 "parts":[{"label":"Thai name of the part","box_2d":[ymin,xmin,ymax,xmax],"tip":"1-2 concise Thai sentences of real technique for this part: underlying shape, angles/tilt, proportion relative to the head, overlaps, line weight, foreshortening"}],
 "construction":{
   "gesture":[[x,y],[x,y],[x,y],[x,y]],
   "head":{"cx":0,"cy":0,"rx":0,"ry":0,"angle":0,"face":"front|left|right|up|down"},
   "bones":[[[x,y],[x,y]],[[x,y],[x,y],[x,y]]],
   "joints":[[x,y]],
   "shapes":[{"label":"Thai name","cx":0,"cy":0,"rx":0,"ry":0,"angle":0}],
   "tips":{"gesture":"Thai sentence","skeleton":"Thai sentence","shapes":"Thai sentence"}}}
Rules: box_2d values are integers normalized 0-1000 relative to the image height/width. Give 5-10 parts in the order of a "how to draw" tutorial, e.g. for an animal/character: head shape, ears/hair, eyes, nose and mouth, body/torso, front legs/arms, back legs, tail/cape/accessories, small details (whiskers, fur lines, patterns). Facial features must be their own parts with their own small tight boxes. Each box must be tight around only that part.
"construction" is the artist's under-drawing, like a drawing teacher on YouTube (gesture -> stick figure -> basic shapes). All its coordinates are integers normalized 0-1000 (x relative to width, y relative to height):
- gesture: 3-6 points of ONE smooth line of action, from the top of the head through the spine to the foot/base that carries the weight (for animals: head through spine to tail).
- head: the head as an ellipse (center, radii, rotation angle in degrees, and which way the face looks).
- bones: stick-figure polylines placed exactly on the subject: neck+spine down to the pelvis, a shoulder line, a hip line, each arm (shoulder-elbow-wrist), each leg (hip-knee-ankle); for animals: spine, each leg, tail. Hidden limbs may be skipped.
- joints: points at shoulders, elbows, wrists, hips, knees, ankles.
- shapes: 4-12 simple volumes as rotated ellipses that fill the body masses (chest/ribcage, pelvis/belly, upper arms, forearms, thighs, shins, hands, feet; for chibi a small body under a big head).
- tips: one concise Thai sentence of real technique for each of the three construction steps.`;
}


function lineArtPrompt(level, style) { // ต้องตรงกับ index.html
  const lv = { easy: "Simplified: big forms and the most important interior lines only.", normal: "Outer contours plus the important interior lines (facial features, clothing folds, overlaps, major planes).", detail: "Full line work: contours, interior structure lines, folds and secondary details." }[level] || "";
  if (style === "cartoon") return `Convert this image into clean CARTOON line art of the main subject, like a coloring-book page drawn by a professional cartoonist.
Keep the subject in EXACTLY the same pose, position, size and proportions in the frame - do not move, crop, zoom or re-compose anything.
Bold, smooth, solid BLACK outlines of even thickness; simplify small details into clear cartoon shapes; closed contours.
No shading, no hatching, no gray, no color, no text, no border. Pure white background (remove the background scenery). ${lv}`;
  return `Convert this image into a professional grayscale graphite line drawing of the main subject, as an art instructor would draw it for an advanced drawing lesson.
Keep the subject in EXACTLY the same pose, position, size and proportions in the frame - do not move, crop, zoom or re-compose anything.
Use expressive LINE WEIGHT in shades of gray: dark, heavier lines for the outer silhouette, overlaps and contours on the shadow side; lighter, thinner lines for interior details and forms facing the light.
Line work only: no hatching, no tonal fills, no color, no text, no border. Pure white background (remove the background scenery). ${lv}`;
}
function constructPrompt(kind) { // ต้องตรงกับ index.html / steps.js
  const head = `You are an expert drawing instructor. Look at this image and plan how an artist would START drawing it from scratch.
Output a NEW image of exactly the same size and framing that shows ONLY the construction lines for this stage, placed exactly over where the subject is in the original (same position, same size, same pose and perspective) - as if traced on tracing paper laid on top.
Thin, clean, even BLACK lines on a pure white background. Do NOT draw the subject itself: no outlines of clothing or hair, no details, no shading, no color, no text, no labels.`;
  if (kind === "forms") return head + `
STAGE 2 - BASIC 3D FORMS: build the subject out of simple volumes: head as a sphere with the jaw/face plane and a cross-contour center line, neck as a cylinder, rib cage as an egg or box, pelvis as a box/bowl, upper and lower limbs as tapered cylinders, joints as small spheres, hands and feet as simple boxes/wedges. Show perspective with a few cross-contour lines across the forms. For animals use spheres/ovals for chest and hips and cylinders for neck, legs and tail; for objects use boxes, cylinders and cones with perspective guide lines.`;
  return head + `
STAGE 1 - GESTURE AND SKELETON: one flowing line of action through the whole pose, the head as a circle/egg with a vertical center line and a horizontal eye line that follow the turn of the head, the spine, the shoulder line and the hip line (showing their tilt), every limb as straight stick lines with small circles at the joints (shoulders, elbows, wrists, hips, knees, ankles), and simple wedges for hands and feet. For animals: line of action, head circle, spine, ribcage and hip circles, legs as stick lines; for objects: the main axis lines and bounding boxes in perspective.`;
}
const IMAGINE_STYLE = { // ต้องตรงกับ index.html
  study: "a finished academic graphite pencil study with clear form shading (light, halftone, core shadow, cast shadow)",
  anime: "a clean anime / manga style pencil illustration with crisp contours and simple cel-like gray shading",
  chibi: "a cute chibi / super-deformed character pencil drawing (big head, small body) with simple gray shading",
  real: "a realistic graphite drawing with accurate anatomy and proportions and full tonal range",
  cartoon: "a cute, simple cartoon illustration with bold clean black outlines and flat bright colors (no gradients)",
};
function imaginePrompt(text, style) {
  return `Create ${IMAGINE_STYLE[style] || IMAGINE_STYLE.study} of: ${text}.
It will be used as the reference image for a step-by-step drawing lesson, so: one clear main subject, fully visible (nothing cropped), centered and filling about 80% of the frame, in a readable pose with clear silhouette.
${style === "cartoon" ? "Pure white background" : "Grayscale graphite on pure white paper, plain white background"} with no scenery, no frame, no text, no signature${style === "cartoon" ? "" : ", no color"}. Single strong light source from the top-left.`;
}
async function callImagine(key, text, style) {
  const env = Netlify.env.get("GEMINI_IMAGE_MODEL");
  const models = [...new Set([env, ...IMAGE_MODELS].filter(Boolean))];
  const body = { contents: [{ parts: [{ text: imaginePrompt(text, style) }] }], generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "4:3" } } };
  let lastErr = "";
  for (const m of models) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body),
    });
    if (r.status === 404) { lastErr = `model ${m} not found`; continue; }
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error?.message || `Gemini HTTP ${r.status}`);
    const part = (j.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData || p.inline_data);
    if (!part) throw new Error("AI ไม่ได้สร้างภาพ (ลองเปลี่ยนคำสั่ง)");
    const d = part.inlineData || part.inline_data;
    return { image: d.data, mime: d.mimeType || d.mime_type || "image/png", model: m };
  }
  throw new Error(lastErr || "no image model available");
}
const IMAGE_MODELS = ["gemini-3.1-flash-image", "gemini-2.5-flash-image"];
async function callLineArt(key, image, level, style) {
  const env = Netlify.env.get("GEMINI_IMAGE_MODEL");
  const models = [...new Set([env, ...IMAGE_MODELS].filter(Boolean))];
  const body = {
    contents: [{ parts: [{ inline_data: { mime_type: "image/jpeg", data: image } }, { text: lineArtPrompt(level, style) }] }],
    generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "4:3" } },
  };
  let lastErr = "";
  for (const m of models) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body),
    });
    if (r.status === 404) { lastErr = `model ${m} not found`; continue; }
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error?.message || `Gemini HTTP ${r.status}`);
    const part = (j.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData || p.inline_data);
    if (!part) throw new Error("AI ไม่ได้ส่งภาพกลับมา (อาจปฏิเสธภาพนี้)");
    const d = part.inlineData || part.inline_data;
    return { image: d.data, mime: d.mimeType || d.mime_type || "image/png", model: m };
  }
  throw new Error(lastErr || "no image model available");
}

function erasePrompt(label, where) { // ต้องตรงกับ index.html
  return `This is a black line drawing on a white background. Erase ONLY the lines that belong to: ${label}${where ? ` (${where})` : ""}.
Every other line must stay EXACTLY the same - same position, same size, same thickness, pixel-identical. Fill the erased area with pure white.
Do not redraw, move, add, simplify or change anything else. Keep the same image size and framing.`;
}
async function callImageEdit(key, image, mime, prompt) {
  const env = Netlify.env.get("GEMINI_IMAGE_MODEL");
  const models = [...new Set([env, ...IMAGE_MODELS].filter(Boolean))];
  const body = {
    contents: [{ parts: [{ inline_data: { mime_type: mime || "image/png", data: image } }, { text: prompt }] }],
    generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "4:3" } },
  };
  let lastErr = "";
  for (const m of models) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: "POST", headers: { "content-type": "application/json", "x-goog-api-key": key }, body: JSON.stringify(body),
    });
    if (r.status === 404) { lastErr = `model ${m} not found`; continue; }
    const j = await r.json();
    if (!r.ok) throw new Error(j?.error?.message || `Gemini HTTP ${r.status}`);
    const part = (j.candidates?.[0]?.content?.parts || []).find((p) => p.inlineData || p.inline_data);
    if (!part) throw new Error("AI ไม่ได้ส่งภาพกลับมา");
    const d = part.inlineData || part.inline_data;
    return { image: d.data, mime: d.mimeType || d.mime_type || "image/png", model: m };
  }
  throw new Error(lastErr || "no image model available");
}

const DEFAULT_MODELS = ["gemini-3.6-flash", "gemini-3.5-flash", "gemini-2.5-flash"];

async function callGemini(key, image, hint, style) {
  const env = Netlify.env.get("GEMINI_MODEL");
  const models = [...new Set([env, ...DEFAULT_MODELS].filter(Boolean))];
  const body = {
    contents: [{ parts: [{ inline_data: { mime_type: "image/jpeg", data: image } }, { text: buildPrompt(hint, style) }] }],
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
        if (input.mode === "imagine") {
          const text = String(input.text || "").trim().slice(0, 400);
          if (!text) throw new Error("ยังไม่ได้พิมพ์คำสั่ง");
          const out = await callImagine(key, text, String(input.style || "study"));
          ctrl.enqueue(enc.encode(JSON.stringify({ ok: true, ...out }))); clearInterval(ka); ctrl.close(); return;
        }
        if (!input.image || input.image.length > 4_000_000) throw new Error("ภาพไม่ถูกต้องหรือใหญ่เกินไป");
        const out = input.mode === "lineart"
          ? await callLineArt(key, input.image, String(input.level || "normal"), String(input.style || "pencil"))
          : input.mode === "construct"
          ? await callImageEdit(key, input.image, input.mime || "image/jpeg", constructPrompt(String(input.kind || "skeleton")))
          : input.mode === "erase"
          ? await callImageEdit(key, input.image, input.mime, erasePrompt(String(input.label || "").slice(0, 80), String(input.where || "").slice(0, 120)))
          : await callGemini(key, input.image, String(input.hint || "").slice(0, 60), String(input.style || "pencil"));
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
