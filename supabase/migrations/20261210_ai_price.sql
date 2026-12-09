-- 가격 찾기(price 함수, 제미나이 + 구글 검색) 하루 사용량과 찾은 가격 캐시. 서버 함수(service role)만 씀
create table if not exists public.ai_price_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  n int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_price_usage enable row level security;

-- 같은 상품은 여러 사람이 찾아도 한 번만 검색(7일 동안). price 0 = 못 찾음(하루만 기억)
create table if not exists public.price_cache (
  key text primary key,
  price int not null default 0,
  src text not null default '',
  at timestamptz not null default now()
);
alter table public.price_cache enable row level security;

create or replace function public.ai_price_take(p_user uuid, p_limit int, p_delta int default 1)
returns int language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Seoul')::date; v int;
begin
  if p_delta < 0 then
    update ai_price_usage set n = greatest(0, n + p_delta) where user_id = p_user and day = d returning n into v;
    return coalesce(v, 0);
  end if;
  insert into ai_price_usage(user_id, day, n) values (p_user, d, 1)
  on conflict (user_id, day) do update set n = ai_price_usage.n + 1 where ai_price_usage.n < p_limit
  returning n into v;
  return coalesce(v, -1);
end $$;
revoke all on function public.ai_price_take(uuid, int, int) from public, anon, authenticated;
grant execute on function public.ai_price_take(uuid, int, int) to service_role;
