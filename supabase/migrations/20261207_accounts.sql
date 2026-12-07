-- 계정(이메일 로그인)별 내 보관함. 로그인한 사람만 자기 줄을 읽고 쓸 수 있음(RLS)
create table if not exists public.user_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  data jsonb not null default '{}'::jsonb,
  image text,                       -- 사진(JPEG data URL, 폭 720px)
  image_at timestamptz,             -- 사진이 바뀐 때 (받을 때 사진을 다시 내려받을지 판단)
  deleted boolean not null default false,
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);
create index if not exists user_items_user_updated on public.user_items (user_id, updated_at);

-- 계정별 설정: 공유서랍 목록, 공유서랍용 멤버 id, 이름
create table if not exists public.user_meta (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  member_id text,
  folders jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.user_items enable row level security;
alter table public.user_meta enable row level security;

drop policy if exists "own items" on public.user_items;
create policy "own items" on public.user_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "own meta" on public.user_meta;
create policy "own meta" on public.user_meta for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.user_items, public.user_meta from anon;
grant select, insert, update, delete on public.user_items, public.user_meta to authenticated;

-- 기프티콘 하나 올리기(사진은 바뀌었을 때만). 서버 시각을 돌려줌
create or replace function public.me_push(p_id text, p_data jsonb, p_image text, p_image_set boolean, p_deleted boolean default false)
returns timestamptz language plpgsql security invoker set search_path = '' as $$
declare t timestamptz := clock_timestamp();
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  insert into public.user_items as u (user_id, id, data, image, image_at, deleted, updated_at)
  values (auth.uid(), p_id, coalesce(p_data, '{}'::jsonb), case when p_image_set then p_image end,
          case when p_image_set then t end, p_deleted, t)
  on conflict (user_id, id) do update set
    data = excluded.data,
    image = case when p_deleted then null when p_image_set then excluded.image else u.image end,
    image_at = case when p_image_set or p_deleted then t else u.image_at end,
    deleted = excluded.deleted,
    updated_at = t;
  return t;
end $$;

-- 마지막으로 받은 뒤 바뀐 것만 받기. 사진은 그 뒤에 바뀐 것만 같이 보냄
create or replace function public.me_pull(p_since timestamptz)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'now', clock_timestamp(),
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'id', u.id, 'data', u.data, 'deleted', u.deleted, 'updated_at', u.updated_at,
      'image_changed', (p_since is null or u.image_at > p_since),
      'image', case when (p_since is null or u.image_at > p_since) then u.image end)), '[]'::jsonb))
  from public.user_items u
  where u.user_id = auth.uid() and (p_since is null or u.updated_at > p_since);
$$;

-- 계정 지우기: 내 계정과 내 보관함(위 표는 on delete cascade로 함께) 삭제
create or replace function public.me_delete_account()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_signed_in'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.me_push(text, jsonb, text, boolean, boolean) from public, anon;
revoke all on function public.me_pull(timestamptz) from public, anon;
revoke all on function public.me_delete_account() from public, anon;
grant execute on function public.me_push(text, jsonb, text, boolean, boolean) to authenticated;
grant execute on function public.me_pull(timestamptz) to authenticated;
grant execute on function public.me_delete_account() to authenticated;
