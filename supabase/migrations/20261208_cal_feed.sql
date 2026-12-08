-- 캘린더 구독: 사람마다 비밀 주소(token)를 하나 만들어 두고, 캘린더 앱(아이폰·구글·네이버 등)이
-- 그 주소를 주기적으로 읽어 가면 사용 가능한 기프티콘 유효기간이 '기프티콘' 캘린더에 보임.
-- 주소는 Edge Function 'cal'(https://gifti-manager.vercel.app/cal/<token>.ics 로도 열림)
create table if not exists public.cal_feeds (
  user_id uuid primary key references auth.users (id) on delete cascade,
  token text not null unique,
  days int[] not null default '{7,1,0}',
  hour int not null default 9 check (hour between 0 and 23),
  created_at timestamptz not null default now()
);
alter table public.cal_feeds enable row level security;
revoke all on public.cal_feeds from anon, authenticated;

-- 내 구독 주소 받기(없으면 만듦). p_new면 새 주소로 바꿔서 예전 주소는 끊김. 알림 시점·시각도 같이 저장
create or replace function public.cal_token(p_new boolean default false, p_days int[] default null, p_hour int default null)
returns text language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into public.cal_feeds (user_id, token, days, hour)
  values (auth.uid(), encode(extensions.gen_random_bytes(18), 'hex'), coalesce(p_days, '{7,1,0}'), coalesce(p_hour, 9))
  on conflict (user_id) do update set
    token = case when p_new then encode(extensions.gen_random_bytes(18), 'hex') else public.cal_feeds.token end,
    days = coalesce(p_days, public.cal_feeds.days), hour = coalesce(p_hour, public.cal_feeds.hour)
  returning token into t;
  return t;
end $$;

-- 주소로 캘린더 내용 꺼내기(서버 전용): 그 사람의 사용 가능한 기프티콘과 알림 설정
create or replace function public.cal_feed(p_token text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('days', f.days, 'hour', f.hour, 'items', coalesce((
    select jsonb_agg(i.data order by i.data->>'expiry') from public.user_items i
    where i.user_id = f.user_id and not i.deleted
      and coalesce(i.data->>'used', 'false') <> 'true'
      and i.data->>'expiry' ~ '^\d{4}-\d{2}-\d{2}$'
      and (i.data->>'expiry')::date >= (now() at time zone 'Asia/Seoul')::date - 1), '[]'::jsonb))
  from public.cal_feeds f where f.token = p_token and length(p_token) >= 32;
$$;

revoke all on function public.cal_token(boolean, int[], int) from public, anon;
revoke all on function public.cal_feed(text) from public, anon, authenticated;
grant execute on function public.cal_token(boolean, int[], int) to authenticated;
grant execute on function public.cal_feed(text) to service_role;
