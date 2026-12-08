// 상품 가격 찾기: GET /functions/v1/price?brand=<브랜드>&name=<상품명> → { price, n }
// 네이버 쇼핑 검색(openapi.naver.com)으로 '브랜드 상품명 기프티콘'을 찾아 비슷한 상품들의 가운데 가격을 돌려줌.
// 네이버 검색 키는 Supabase 함수 비밀값 NAVER_CLIENT_ID / NAVER_CLIENT_SECRET 에만 있음(앱·저장소에는 없음).
const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info",
  "access-control-allow-methods": "GET, OPTIONS",
};
const json = (b: unknown, status = 200) =>
  new Response(JSON.stringify(b), { status, headers: { ...CORS, "content-type": "application/json; charset=utf-8", "cache-control": status === 200 ? "public, max-age=86400" : "no-store" } });

const cache = new Map<string, { at: number; body: unknown }>();
const DAY = 86400_000;

// 비교용: 띄어쓰기·기호 없애고 소문자로, (ICE)·(HOT) 괄호 차이도 줄임
const norm = (s: string) => s.toLowerCase().replace(/<[^>]+>/g, "").replace(/\((ice|hot|아이스|핫)\)/g, "$1").replace(/[^0-9a-z가-힣]/g, "");
const median = (a: number[]) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url);
  const brand = (url.searchParams.get("brand") || "").trim().slice(0, 40);
  const name = (url.searchParams.get("name") || "").trim().slice(0, 60);
  if (!name || name.length < 2) return json({ error: "no_name" }, 400);
  const id = Deno.env.get("NAVER_CLIENT_ID"), secret = Deno.env.get("NAVER_CLIENT_SECRET");
  if (!id || !secret) return json({ error: "no_key" }, 503);

  const key = norm(brand) + "|" + norm(name);
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < DAY) return json(hit.body);

  const q = `${brand} ${name} 기프티콘`.trim();
  const r = await fetch(`https://openapi.naver.com/v1/search/shop.json?display=40&sort=sim&query=${encodeURIComponent(q)}`, {
    headers: { "X-Naver-Client-Id": id, "X-Naver-Client-Secret": secret },
  });
  if (!r.ok) return json({ error: "naver_" + r.status }, 502);
  const data = await r.json() as { items?: { title: string; lprice: string }[] };
  const items = (data.items || []).map(i => ({ t: norm(i.title), p: Number(i.lprice) || 0 })).filter(i => i.p >= 500 && i.p <= 1_000_000);

  // 상품명 낱말(2글자 이상)이 제목에 거의 다 들어 있는 것만 → 그중 가운데 가격
  const words = name.split(/[\s()\[\]+,/]+/).map(norm).filter(w => w.length >= 2);
  const b = norm(brand).slice(0, 3);
  const score = (t: string) => words.length ? words.filter(w => t.includes(w)).length / words.length : 0;
  let pool = items.filter(i => score(i.t) >= 0.99 && (!b || i.t.includes(b)));
  if (pool.length < 2) pool = items.filter(i => score(i.t) >= 0.6 && (!b || i.t.includes(b)));
  if (!pool.length) { const body = { price: null, n: 0 }; cache.set(key, { at: Date.now(), body }); return json(body); }
  // 묶음(2개·세트 등)처럼 동떨어진 값은 빼고 가운데 가격
  const m0 = median(pool.map(i => i.p));
  const near = pool.filter(i => i.p >= m0 * 0.6 && i.p <= m0 * 1.6);
  const price = Math.round(median(near.map(i => i.p)) / 10) * 10;
  const body = { price, n: near.length };
  cache.set(key, { at: Date.now(), body });
  return json(body);
});
