-- AI 사진 읽기(read-gifticon) 하루 사용량(사람마다, 한국 날짜 기준). 서버 함수(service role)만 씀
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null,
  n int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;

-- p_delta=1: 한도 안이면 1 늘리고 새 값, 넘으면 -1 / p_delta=-1: 실패했을 때 되돌림
create or replace function public.ai_take(p_user uuid, p_limit int, p_delta int default 1)
returns int language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Seoul')::date; v int;
begin
  if p_delta < 0 then
    update ai_usage set n = greatest(0, n + p_delta) where user_id = p_user and day = d returning n into v;
    return coalesce(v, 0);
  end if;
  insert into ai_usage(user_id, day, n) values (p_user, d, 1)
  on conflict (user_id, day) do update set n = ai_usage.n + 1 where ai_usage.n < p_limit
  returning n into v;
  return coalesce(v, -1);
end $$;
revoke all on function public.ai_take(uuid, int, int) from public, anon, authenticated;
grant execute on function public.ai_take(uuid, int, int) to service_role;
