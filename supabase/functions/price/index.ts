// 상품 가격 찾기: POST /functions/v1/price  (Authorization: 로그인한 사람 토큰)  { brand, name } → { price, src, grounded, cached }
// 제미나이에 구글 검색(google_search)을 켜서 그 상품의 공식 소비자가(정가)를 찾음.
// - 중고·할인가는 빼고, 확실하지 않으면 price 0(지어내지 않음). 앱은 '참고용'으로만 채우고 사람이 고칠 수 있음
// - 가벼운 모델은 검색을 건너뛸 때가 있어서 최대 두 번 물음. 검색 근거가 있으면 grounded=true(출처=검색된 사이트),
//   두 번 다 검색 안 하고 답하면 grounded=false(AI 추정, 앱에 다르게 표시). 긴 규칙 문장을 붙이면 오히려 검색을 안 해서 지시문은 짧게
// - 로그인한 사람만, 한 사람 하루 LIMIT 번(ai_price_take). 찾은 값은 price_cache 에 7일(추정·못 찾음은 1일) 저장 → 캐시로 답하면 횟수 안 셈
// - 보내는 건 브랜드·상품명 글자뿐(사진·바코드 없음)
// 제미나이 키는 Supabase 함수 비밀값 GEMINI_API_KEY 에만 있음.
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
const LITE = "gemini-flash-lite-latest", BACKUP = "gemini-flash-latest";
const DAY = 86400_000;
const norm = (s: string) => s.toLowerCase().replace(/[^0-9a-z가-힣]/g, "");
// 상품 칸 글자에 따옴표·줄바꿈이 끼어 지시처럼 보이지 않게 정리
const q = (s: string) => s.replace(/["\n\r{}]/g, " ");
const PROMPTS = [
  (b: string, n: string) => `${q(b)} "${q(n)}" 정가를 구글에서 검색해서 알려줘.\n할인가·중고가 말고 정가만. 검색 결과에서 같은 상품 가격을 확인 못 하면 0.\nJSON {"price":숫자}`,
  (b: string, n: string) => `구글 검색: ${q(b)} ${q(n)} 가격\n검색 결과에 나온 정가(할인가 아님)를 JSON {"price":숫자} 로. 같은 상품 가격이 없으면 0.`,
];
type Ans = { price: number; grounded: boolean; src: string; model: string };

async function ask(key: string, model: string, text: string): Promise<Ans | number> {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
  try {
    const r = await fetch(`${API}/models/${model}:generateContent`, {
      method: "POST", signal: ctl.signal,
      headers: { "x-goog-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0 } }),
    });
    if (!r.ok) return r.status;
    const d = await r.json();
    const gm = d.candidates?.[0]?.groundingMetadata;
    const out = (d.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
    const m = out.match(/"price"\s*:\s*"?([\d,]+)/);
    const p = m ? Number(m[1].replace(/,/g, "")) : 0;
    const price = p >= 300 && p <= 2_000_000 ? Math.round(p / 10) * 10 : 0;
    const chunks: { web?: { title?: string } }[] = gm?.groundingChunks || [];
    const grounded = !!(gm?.webSearchQueries?.length && chunks.length);
    return { price, grounded, src: grounded && price ? String(chunks.find(c => c.web?.title)?.web?.title || "").slice(0, 40) : "", model };
  } catch { return 0; } finally { clearTimeout(tm); }
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return json({ error: "no_key" }, 503);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = tok ? await sb.auth.getUser(tok) : { data: null };
  const uid = u?.user?.id;
  if (!uid) return json({ error: "signin" }, 401);

  let body: { brand?: string; name?: string };
  try { body = await req.json(); } catch { return json({ error: "bad_json" }, 400); }
  const brand = String(body.brand || "").replace(/\s+/g, " ").trim().slice(0, 30);
  const name = String(body.name || "").replace(/\s+/g, " ").trim().slice(0, 60);
  if (norm(name).length < 2) return json({ error: "no_name" }, 400);

  // 캐시(다른 사람이 찾은 것도 같이 씀). src 가 있으면 검색 근거 있는 값
  const ck = norm(brand) + "|" + norm(name);
  const { data: c } = await sb.from("price_cache").select("price, src, at").eq("key", ck).maybeSingle();
  if (c && Date.now() - new Date(c.at).getTime() < (c.price && c.src ? 7 * DAY : DAY))
    return json({ price: c.price || null, src: c.src, grounded: !!c.src, cached: true });

  const { data: n, error: e1 } = await sb.rpc("ai_price_take", { p_user: uid, p_limit: LIMIT, p_delta: 1 });
  if (e1) return json({ error: "usage" }, 500);
  if (n === -1) return json({ error: "limit", limit: LIMIT }, 429);

  const t0 = Date.now();
  let best: Ans | null = null, last = "";
  for (const [model, pf] of [[LITE, PROMPTS[0]], [LITE, PROMPTS[1]], [BACKUP, PROMPTS[0]]] as const) {
    if (best && model === BACKUP) break;            // 가벼운 모델이 답은 했으면(추정이라도) 더 안 물음
    const a = await ask(key, model, pf(brand, name));
    if (typeof a === "number") { last = `${model}:${a}`; continue; }
    if (a.grounded) { best = a; break; }
    if (!best || (!best.price && a.price)) best = a;
  }
  if (!best) {
    await sb.rpc("ai_price_take", { p_user: uid, p_limit: LIMIT, p_delta: -1 });
    return json({ error: "busy", detail: last }, 503);
  }
  const price = best.price, src = best.grounded ? best.src : "";
  await sb.from("price_cache").upsert({ key: ck, price, src, at: new Date().toISOString() });
  return json({ price: price || null, src, grounded: best.grounded && !!price, left: LIMIT - (n as number), model: best.model, ms: Date.now() - t0 });
});
