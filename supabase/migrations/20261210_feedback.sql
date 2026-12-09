-- 설정 탭 '개발자한테 부탁하겠어' 의견. 익명: 글과 보낸 시각만 저장(누가 보냈는지 저장 안 함)
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);
alter table public.feedback enable row level security;
-- 누구나(로그인 안 해도) 쓰기만 됨. 읽기·고치기·지우기 정책 없음 → 앱에서는 못 읽음
drop policy if exists feedback_insert on public.feedback;
create policy feedback_insert on public.feedback for insert to anon, authenticated
  with check (char_length(btrim(body)) between 1 and 1000);
revoke all on public.feedback from anon, authenticated;
grant insert (body) on public.feedback to anon, authenticated;

-- 도배 막기: 1분에 전체 20개가 넘으면 거절
create or replace function public.feedback_flood() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from feedback where created_at > now() - interval '1 minute') >= 20 then
    raise exception 'too many' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists feedback_flood on public.feedback;
create trigger feedback_flood before insert on public.feedback for each row execute function public.feedback_flood();

-- 관리자만 최근 의견 읽기(app_admins)
create or replace function public.admin_feedback(p_limit int default 50)
returns table (id bigint, body text, created_at timestamptz) language sql stable security definer set search_path = public as $$
  select f.id, f.body, f.created_at from feedback f
  where exists (select 1 from app_admins where user_id = auth.uid())
  order by f.created_at desc limit least(greatest(p_limit, 1), 200);
$$;
revoke all on function public.admin_feedback(int) from public, anon;
grant execute on function public.admin_feedback(int) to authenticated;
