// 캘린더 구독 주소: GET /functions/v1/cal?t=<token> → .ics (사용 가능한 기프티콘 유효기간 + 알람)
// 캘린더 앱(아이폰·구글·네이버·아웃룩 등)이 몇 시간마다 다시 읽어 가서 새로 넣거나 다 쓴 게 반영됨
import { createClient } from "npm:@supabase/supabase-js@2";

const esc = (s: unknown) => String(s).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
function fold(line: string) {
  const out: string[] = []; let cur = ""; let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > 73) { out.push(cur); cur = " "; bytes = 1; }
    cur += ch; bytes += b;
  }
  out.push(cur);
  return out.join("\r\n");
}
function dur(mins: number) {
  if (mins === 0) return "PT0M";
  const sign = mins < 0 ? "-" : ""; const a = Math.abs(mins);
  const D = Math.floor(a / 1440), H = Math.floor((a % 1440) / 60), M = a % 60;
  return `${sign}P${D ? D + "D" : ""}${H || M ? "T" + (H ? H + "H" : "") + (M ? M + "M" : "") : ""}`;
}
const ymd = (s: string) => s.replace(/-/g, "");
function nextDay(s: string) { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); }

type Item = { id: string; brand?: string; name?: string; expiry: string; code?: string; memo?: string; isAmount?: boolean; balance?: number };

function build(items: Item[], days: number[], hour: number) {
  const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//gifticon-box//feed//KO", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "X-WR-CALNAME:기프티콘", "X-WR-CALDESC:기프티콘 매니저 유효기간", "X-WR-TIMEZONE:Asia/Seoul",
    "REFRESH-INTERVAL;VALUE=DURATION:PT3H", "X-PUBLISHED-TTL:PT3H"];
  for (const it of items) {
    const label = [it.brand, it.name].filter(Boolean).join(" ") || "기프티콘";
    const desc = [`${label} 기프티콘 유효기간 마지막 날이에요.`,
      it.isAmount && Number(it.balance) > 0 && `남은 금액: ${Number(it.balance).toLocaleString("ko-KR")}원`,
      it.code && `쿠폰번호: ${it.code}`, it.memo && `메모: ${it.memo}`, "https://gifti-manager.vercel.app/?id=" + encodeURIComponent(it.id)]
      .filter(Boolean).join("\n");
    L.push("BEGIN:VEVENT", `UID:${it.id}@gifticon-feed`, `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${ymd(it.expiry)}`, `DTEND;VALUE=DATE:${ymd(nextDay(it.expiry))}`,
      `SUMMARY:${esc(`🎁 ${label} 유효기간 마감`)}`, `DESCRIPTION:${esc(desc)}`, "TRANSP:TRANSPARENT");
    for (const n of days) {
      L.push("BEGIN:VALARM", "ACTION:DISPLAY",
        `DESCRIPTION:${esc(n === 0 ? `오늘 마감: ${label}` : n === 1 ? `내일 마감: ${label}` : `${n}일 뒤 마감: ${label}`)}`,
        `TRIGGER:${dur(-n * 1440 + hour * 60)}`, "END:VALARM");
    }
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.map(fold).join("\r\n") + "\r\n";
}

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const t = (url.searchParams.get("t") || url.pathname.split("/").pop() || "").replace(/\.ics$/i, "");
  if (!/^[0-9a-f]{32,}$/.test(t)) return new Response("not found", { status: 404 });
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  const { data, error } = await sb.rpc("cal_feed", { p_token: t });
  if (error) return new Response("error", { status: 500 });
  if (!data) return new Response("not found", { status: 404 }); // 주소를 새로 만들어서 끊긴 경우
  const body = build(data.items || [], data.days || [7, 1, 0], data.hour ?? 9);
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="gifticon.ics"',
      "Cache-Control": "private, max-age=600",
      "Access-Control-Allow-Origin": "*",
    },
  });
});
