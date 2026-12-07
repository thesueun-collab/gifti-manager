// 웹 푸시 보내기
// - 매시 정각(pg_cron, x-cron-secret 헤더): 휴대폰마다 정한 알림 시각이 된 곳에 유효기간 알림 보내기
// - 로그인한 사람이 앱에서 '알림 시험'을 누르면(Authorization: 그 사람 토큰): 그 사람 휴대폰에 지금 보내기
//   (알림 받을 날인 기프티콘이 있으면 그 알림, 없으면 시험 알림)
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { ...CORS, "Content-Type": "application/json" } });

type Due = { endpoint: string; p256dh: string; auth: string; item_id: string; dl: number; data: Record<string, unknown> };

const won = (n: unknown) => Number(n).toLocaleString("ko-KR");
function message(d: Due) {
  const it = d.data;
  const label = [it.brand, it.name].filter(Boolean).join(" ") || "기프티콘";
  const expiry = String(it.expiry || "").replace(/-/g, ".");
  const title = d.dl === 0 ? `오늘 마감: ${label}` : `D-${d.dl} ${label}`;
  const body = (d.dl === 0 ? "오늘까지 사용해야 해요!" : `유효기간 ${expiry}까지 · ${d.dl}일 남았어요`)
    + (it.isAmount && Number(it.balance) > 0 ? ` · ${won(it.balance)}원 남음` : "")
    + (it.extendable ? " · 못 쓸 것 같으면 지금 연장하세요" : "");
  return { title, body, tag: d.item_id, id: d.item_id, dl: d.dl };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data: cfg, error: cfgErr } = await sb.rpc("push_config");
  if (cfgErr || !cfg?.vapid_private) return json({ error: "config" }, 500);

  // 누가 불렀는지: 예약 실행이거나, 로그인한 사람
  let user: string | null = null;
  const cron = req.headers.get("x-cron-secret");
  if (cron) {
    if (cron !== cfg.push_cron_secret) return json({ error: "forbidden" }, 403);
  } else {
    const tok = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = tok ? await sb.auth.getUser(tok) : { data: null };
    if (!u?.user) return json({ error: "unauthorized" }, 401);
    user = u.user.id;
  }

  webpush.setVapidDetails("https://gifti-manager.vercel.app", cfg.vapid_public, cfg.vapid_private);
  const { data: due, error } = await sb.rpc("push_due", { p_any_hour: !!user, p_user: user });
  if (error) return json({ error: error.message }, 500);
  const list = (due || []) as Due[];

  // 시험: 보낼 게 없으면 그 사람 휴대폰마다 시험 알림 하나
  const extra: { endpoint: string; p256dh: string; auth: string; msg: Record<string, unknown> }[] = [];
  if (user) {
    const { data: subs } = await sb.from("push_subs").select("endpoint,p256dh,auth").eq("user_id", user);
    for (const s of subs || []) {
      if (!list.some((d) => d.endpoint === s.endpoint)) {
        extra.push({ ...s, msg: { title: "🔔 알림이 잘 와요", body: "유효기간이 다가오면 이렇게 알려드릴게요", tag: "test", id: null } });
      }
    }
  }

  const gone = new Set<string>();
  let sent = 0, failed = 0;
  const send = async (s: { endpoint: string; p256dh: string; auth: string }, msg: Record<string, unknown>) => {
    if (gone.has(s.endpoint)) return false;
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 6 * 3600, urgency: "normal" });
      sent++; return true;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.add(s.endpoint); // 휴대폰에서 알림을 끄거나 앱을 지움
      failed++; console.log("push fail", code, (e as Error).message);
      return false;
    }
  };

  for (const d of list) {
    if (await send(d, message(d))) await sb.from("push_log").upsert({ endpoint: d.endpoint, item_id: d.item_id, dl: d.dl });
  }
  for (const x of extra) await send(x, x.msg);
  if (gone.size) await sb.from("push_subs").delete().in("endpoint", [...gone]);
  return json({ due: list.length, sent, failed, removed: gone.size, test: extra.length });
});
