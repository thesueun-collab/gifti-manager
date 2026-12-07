-- 웹 푸시: 앱을 안 열어도 유효기간 알림이 오게. 휴대폰마다 '받는 주소'(구독)를 저장하고,
-- 한 시간마다 서버가 알림 보낼 기프티콘을 골라 보냄(Edge Function 'push').
create extension if not exists pg_cron;
create extension if not exists pg_net schema extensions;

-- 휴대폰(브라우저)마다 하나. 알림 시점·시각·시간대도 그 휴대폰 설정을 따름
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  days int[] not null default '{7,1,0}',
  hour int not null default 9 check (hour between 0 and 23),
  tz text not null default 'Asia/Seoul',
  updated_at timestamptz not null default now()
);
create index if not exists push_subs_user on public.push_subs (user_id);

-- 보낸 기록: 같은 휴대폰에 같은 기프티콘 'D-n' 알림은 한 번만
create table if not exists public.push_log (
  endpoint text not null references public.push_subs (endpoint) on delete cascade,
  item_id text not null,
  dl int not null,
  sent_at timestamptz not null default now(),
  primary key (endpoint, item_id, dl)
);

alter table public.push_subs enable row level security;
alter table public.push_log enable row level security;
-- 정책 없음: 앱은 아래 함수로만 다룸, 서버(service_role)는 RLS를 안 받음
revoke all on public.push_subs, public.push_log from anon, authenticated;

-- 이 휴대폰을 내 계정 알림 받는 곳으로 등록(같은 휴대폰에서 다른 계정으로 로그인하면 그 계정으로 바뀜)
create or replace function public.push_subscribe(p_endpoint text, p_p256dh text, p_auth text, p_days int[], p_hour int, p_tz text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  if p_endpoint !~ '^https://' then raise exception 'bad_endpoint'; end if;
  insert into public.push_subs (endpoint, user_id, p256dh, auth, days, hour, tz, updated_at)
  values (p_endpoint, auth.uid(), p_p256dh, p_auth, coalesce(p_days, '{7,1,0}'), coalesce(p_hour, 9), coalesce(nullif(p_tz, ''), 'Asia/Seoul'), now())
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth,
    days = excluded.days, hour = excluded.hour, tz = excluded.tz, updated_at = now();
end $$;

create or replace function public.push_unsubscribe(p_endpoint text)
returns void language sql security definer set search_path = '' as $$
  delete from public.push_subs where endpoint = p_endpoint and user_id = auth.uid();
$$;

-- 지금 보낼 알림 목록(서버 전용). 휴대폰 시간대로 '알림 시각'인 곳만, p_any_hour면 시각 무시
create or replace function public.push_due(p_any_hour boolean default false, p_user uuid default null)
returns table (endpoint text, p256dh text, auth text, item_id text, dl int, data jsonb)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth, i.id, d.dl, i.data
  from public.push_subs s
  cross join lateral (select (now() at time zone s.tz) as lt) t
  join public.user_items i on i.user_id = s.user_id and not i.deleted
    and coalesce(i.data->>'used', 'false') <> 'true'
    and i.data->>'expiry' ~ '^\d{4}-\d{2}-\d{2}$'
  cross join lateral (select ((i.data->>'expiry')::date - t.lt::date) as dl) d
  where (p_any_hour or extract(hour from t.lt) = s.hour)
    and (p_user is null or s.user_id = p_user)
    and d.dl >= 0 and d.dl = any (s.days)
    and not exists (select 1 from public.push_log l where l.endpoint = s.endpoint and l.item_id = i.id and l.dl = d.dl);
$$;

-- 서버 함수가 쓰는 비밀 값(VAPID 키, 예약 실행 확인용 값)은 Vault에 보관
create or replace function public.push_config()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(name, decrypted_secret) from vault.decrypted_secrets
  where name in ('vapid_public', 'vapid_private', 'push_cron_secret');
$$;

revoke all on function public.push_subscribe(text, text, text, int[], int, text) from public, anon;
revoke all on function public.push_unsubscribe(text) from public, anon;
revoke all on function public.push_due(boolean, uuid) from public, anon, authenticated;
revoke all on function public.push_config() from public, anon, authenticated;
grant execute on function public.push_subscribe(text, text, text, int[], int, text) to authenticated;
grant execute on function public.push_unsubscribe(text) to authenticated;
grant execute on function public.push_due(boolean, uuid) to service_role;
grant execute on function public.push_config() to service_role;

-- 매시 정각에 Edge Function 'push' 부르기 (휴대폰마다 정한 시각에 맞는 곳만 보냄)
select cron.unschedule('gifti-push') where exists (select 1 from cron.job where jobname = 'gifti-push');
select cron.schedule('gifti-push', '0 * * * *', $$
  select net.http_post(
    url := 'https://ibroioibsjfzwfmryfue.supabase.co/functions/v1/push',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 20000);
$$);
