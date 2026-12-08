// 기프티콘·종이 쿠폰 사진 읽기(제미나이)
// POST /functions/v1/read-gifticon  (Authorization: 로그인한 사람 토큰)  { image: <base64 jpeg>, mime }
//  → { brand, name, expiry, isAmount, amount, extendable, kind, left }
// - 사진은 앱에서 바코드 막대·번호 줄을 검게 가린 뒤 보냄(바코드 번호는 앱이 직접 해독)
// - 로그인한 사람만, 한 사람 하루 LIMIT 장(한국 날짜 기준, ai_take 함수로 셈)
// - 제미나이가 바쁘면(429·503) 다른 모델로 한 번 더, 그래도 안 되면 앱이 휴대폰 글자 인식으로 대신 읽음
// 제미나이 키는 Supabase 함수 비밀값 GEMINI_API_KEY 에만 있음(앱·저장소에는 없음).
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "POST, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

const LIMIT = 30;
const API = "https://generativelanguage.googleapis.com/v1beta";
const MODELS = ["gemini-flash-lite-latest", "gemini-3.5-flash-lite", "gemini-flash-latest"];
// 오늘 날짜(한국) — 종이 쿠폰에 '~3/31'처럼 연도가 없을 때 앞으로 올 날짜로 정하려고
const TODAY = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const prompt = () => `이 사진은 한국의 모바일 기프티콘(교환권) 화면이거나, 가게에서 받은 종이 쿠폰·할인권·교환권을 찍은 사진이에요. 바코드 부분은 검게 가려져 있을 수 있어요.
사진에 실제로 적힌 글자만 보고 아래 값을 채워 주세요. 보이지 않는 내용은 추측해서 지어내지 말고 빈 값으로 두세요.
- kind: 모바일 기프티콘 화면이면 "gifticon", 종이 쿠폰·할인권을 찍은 사진이면 "paper"
- brand: 사용할 수 있는 브랜드·가게 이름 (예: 스타벅스, CU, GS25, 배스킨라빈스, 메가MGC커피, OO식당). 없으면 빈 문자열
- name: 기프티콘이면 상품명을 사진에 적힌 그대로 전부(여러 줄이면 이어서 한 줄로, 사이즈 T·용량·괄호도 그대로, 앞에 브랜드 이름은 붙이지 않음).
        종이 쿠폰이면 쿠폰 혜택을 짧게 (예: "아메리카노 1잔 무료", "전 메뉴 10% 할인", "5,000원 할인").
- expiry: 유효기간(사용기한)의 마지막 날짜를 YYYY-MM-DD 로. 연도가 안 적혀 있으면 오늘(${TODAY()}) 이후로 가장 가까운 그 날짜로. 없으면 빈 문자열
- isAmount: 정해진 금액을 나눠 쓰는 금액권·상품권이면 true, 아니면 false (할인 쿠폰은 false)
- amount: 금액권이면 액면 금액(원, 숫자만). 아니면 0
- extendable: '카카오톡 선물하기' 교환권이거나 유효기간 '연장' 안내가 보이면 true, 아니면 false`;
const SCHEMA = {
  type: "OBJECT",
  properties: {
    kind: { type: "STRING", enum: ["gifticon", "paper"] },
    brand: { type: "STRING" }, name: { type: "STRING" }, expiry: { type: "STRING" },
    isAmount: { type: "BOOLEAN" }, amount: { type: "INTEGER" }, extendable: { type: "BOOLEAN" },
  },
  required: ["kind", "brand", "name", "expiry", "isAmount", "amount", "extendable"],
};

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return json({ error: "no_key" }, 503);

  // 로그인 확인
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = tok ? await sb.auth.getUser(tok) : { data: null };
  const uid = u?.user?.id;
  if (!uid) return json({ error: "signin" }, 401);

  let body: { image?: string; mime?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const image = (body.image || "").replace(/^data:[^,]+,/, "");
  if (!image || image.length > 3_000_000) return json({ error: "bad_image" }, 400);
  const mime = /^image\/(jpeg|png|webp)$/.test(body.mime || "") ? body.mime! : "image/jpeg";

  // 하루 사용량 하나 가져가기(넘으면 거절)
  const { data: n, error: e1 } = await sb.rpc("ai_take", { p_user: uid, p_limit: LIMIT, p_delta: 1 });
  if (e1) return json({ error: "usage" }, 500);
  if (n === -1) return json({ error: "limit", limit: LIMIT }, 429);

  const t0 = Date.now();
  let last = "";
  for (const model of MODELS) {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(`${API}/models/${model}:generateContent`, {
        method: "POST", signal: ctl.signal,
        headers: { "x-goog-api-key": key, "content-type": "application/json" },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ inline_data: { mime_type: mime, data: image } }, { text: prompt() }] }],
          generationConfig: { temperature: 0, responseMimeType: "application/json", responseSchema: SCHEMA, thinkingConfig: { thinkingLevel: "minimal" } },
        }),
      });
      const t = await r.text();
      if (!r.ok) { last = `${model}:${r.status}`; if ([429, 500, 503, 504].includes(r.status)) continue; break; }
      const d = JSON.parse(t);
      const out = JSON.parse(d.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || "").join("") || "{}");
      const clean = (s: unknown, len: number) => typeof s === "string" ? s.replace(/\s+/g, " ").trim().slice(0, len) : "";
      const expiry = /^\d{4}-\d{2}-\d{2}$/.test(out.expiry || "") ? out.expiry : "";
      const amount = Number.isFinite(+out.amount) && +out.amount > 0 && +out.amount < 10_000_000 ? Math.round(+out.amount) : 0;
      return json({
        kind: out.kind === "paper" ? "paper" : "gifticon",
        brand: clean(out.brand, 30), name: clean(out.name, 60), expiry, isAmount: !!out.isAmount, amount, extendable: !!out.extendable,
        left: LIMIT - (n as number), model, ms: Date.now() - t0,
      });
    } catch (e) {
      last = `${model}:${(e as Error).name}`;
    } finally { clearTimeout(tm); }
  }
  // 모두 실패: 오늘 사용량 되돌림
  await sb.rpc("ai_take", { p_user: uid, p_limit: LIMIT, p_delta: -1 });
  return json({ error: "busy", detail: last }, 503);
});
