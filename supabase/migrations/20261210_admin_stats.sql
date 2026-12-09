-- 관리자(앱 주인)만 보는 가입자 수 등 통계. 관리자는 app_admins 표에 있는 계정(대시보드 SQL로만 넣음)
create table if not exists public.app_admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.app_admins enable row level security; -- 정책 없음: 앱에서 직접 못 읽고 못 씀

-- 관리자가 아니면 null. 개인 정보(이메일 등)는 돌려주지 않고 숫자만
create or replace function public.admin_stats()
returns json language plpgsql stable security definer set search_path = public, auth as $$
declare today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if not exists (select 1 from app_admins where user_id = auth.uid()) then return null; end if;
  return json_build_object(
    'total',     (select count(*) from auth.users),
    'confirmed', (select count(*) from auth.users where email_confirmed_at is not null),
    'today',     (select count(*) from auth.users where (created_at at time zone 'Asia/Seoul')::date = today),
    'week',      (select count(*) from auth.users where created_at >= now() - interval '7 days'),
    'active7',   (select count(*) from auth.users where last_sign_in_at >= now() - interval '7 days'),
    'aiToday',   (select coalesce(sum(n), 0) from ai_usage where day = today),
    'aiUsers',   (select count(*) from ai_usage where day = today)
  );
end $$;
revoke all on function public.admin_stats() from public, anon;
grant execute on function public.admin_stats() to authenticated;
