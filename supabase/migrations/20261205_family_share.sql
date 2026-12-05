-- 가족 공유 보관함 (Supabase 프로젝트 gifti-manager, ref ibroioibsjfzwfmryfue, 서울)
-- 2026-12-05 적용. 초대 코드(12자리)를 아는 사람만 아래 gm_* 함수로 읽고 씀.
-- 표는 RLS를 켜고 정책을 두지 않아서 앱(공개 키)에서 직접 읽을 수 없음.
-- 보안 점검(advisors)의 "anon이 SECURITY DEFINER 함수 실행 가능" 경고는 이 설계상 의도한 것.

create extension if not exists pgcrypto with schema extensions;

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  name text not null check (char_length(name) between 1 and 40),
  created_at timestamptz not null default now()
);
create table public.members (
  group_id uuid not null references public.groups(id) on delete cascade,
  member_id text not null check (char_length(member_id) between 8 and 64),
  nick text not null check (char_length(nick) between 1 and 20),
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now(),
  primary key (group_id, member_id)
);
create table public.shared_items (
  group_id uuid not null references public.groups(id) on delete cascade,
  id text not null check (char_length(id) between 4 and 64),
  data jsonb not null check (pg_column_size(data) < 20000),
  image text check (image is null or char_length(image) < 1500000),
  image_at timestamptz,
  updated_at timestamptz not null default now(),
  updated_by text,
  deleted boolean not null default false,
  primary key (group_id, id)
);
create index shared_items_sync on public.shared_items (group_id, updated_at);
alter table public.groups enable row level security;
alter table public.members enable row level security;
alter table public.shared_items enable row level security;

create or replace function public._gm_group(p_code text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from public.groups
  where code_hash = encode(extensions.digest(upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g')), 'sha256'), 'hex')
$$;

create or replace function public.gm_create_group(p_name text, p_member text, p_nick text) returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  alphabet text := '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  code text := '';
  b bytea := extensions.gen_random_bytes(12);
  g uuid;
begin
  for i in 0..11 loop
    code := code || substr(alphabet, (get_byte(b, i) % 32) + 1, 1);
  end loop;
  insert into public.groups (code_hash, name) values (encode(extensions.digest(code, 'sha256'), 'hex'), left(trim(p_name), 40)) returning id into g;
  insert into public.members (group_id, member_id, nick) values (g, p_member, left(trim(p_nick), 20));
  return code;
end $$;

create or replace function public.gm_join(p_code text, p_member text, p_nick text) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare g uuid := public._gm_group(p_code);
begin
  if g is null then raise exception 'invalid_code' using errcode = 'P0002'; end if;
  insert into public.members (group_id, member_id, nick) values (g, p_member, left(trim(p_nick), 20))
  on conflict (group_id, member_id) do update set nick = excluded.nick, seen_at = now();
  return public.gm_info(p_code);
end $$;

create or replace function public.gm_info(p_code text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g uuid := public._gm_group(p_code);
begin
  if g is null then raise exception 'invalid_code' using errcode = 'P0002'; end if;
  return (select jsonb_build_object('name', gr.name,
    'members', coalesce((select jsonb_agg(jsonb_build_object('id', m.member_id, 'nick', m.nick) order by m.joined_at) from public.members m where m.group_id = g), '[]'::jsonb))
    from public.groups gr where gr.id = g);
end $$;

create or replace function public.gm_leave(p_code text, p_member text) returns void
language plpgsql volatile security definer set search_path = '' as $$
declare g uuid := public._gm_group(p_code);
begin
  if g is null then return; end if;
  delete from public.members where group_id = g and member_id = p_member;
  -- 마지막 사람이 나가면 보관함과 사진을 모두 지움
  if not exists (select 1 from public.members where group_id = g) then delete from public.groups where id = g; end if;
end $$;

create or replace function public.gm_push(p_code text, p_member text, p_id text, p_data jsonb, p_image text, p_image_set boolean, p_deleted boolean default false) returns timestamptz
language plpgsql volatile security definer set search_path = '' as $$
declare g uuid := public._gm_group(p_code); t timestamptz := clock_timestamp();
begin
  if g is null then raise exception 'invalid_code' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.members where group_id = g and member_id = p_member) then raise exception 'not_member' using errcode = 'P0003'; end if;
  insert into public.shared_items as s (group_id, id, data, image, image_at, updated_at, updated_by, deleted)
  values (g, p_id, coalesce(p_data, '{}'::jsonb), case when p_image_set then p_image end, case when p_image_set then t end, t, p_member, coalesce(p_deleted, false))
  on conflict (group_id, id) do update set
    data = excluded.data,
    image = case when p_image_set then excluded.image when coalesce(p_deleted, false) then null else s.image end,
    image_at = case when p_image_set or coalesce(p_deleted, false) then t else s.image_at end,
    updated_at = t, updated_by = p_member, deleted = coalesce(p_deleted, false);
  update public.members set seen_at = now() where group_id = g and member_id = p_member;
  return t;
end $$;

create or replace function public.gm_pull(p_code text, p_since timestamptz) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare g uuid := public._gm_group(p_code);
begin
  if g is null then raise exception 'invalid_code' using errcode = 'P0002'; end if;
  return jsonb_build_object('now', clock_timestamp(), 'items', coalesce((
    select jsonb_agg(jsonb_build_object('id', s.id, 'data', s.data, 'deleted', s.deleted, 'updated_at', s.updated_at, 'updated_by', s.updated_by,
      'image', case when p_since is null or s.image_at > p_since then s.image end,
      'image_changed', p_since is null or coalesce(s.image_at > p_since, false)) order by s.updated_at)
    from public.shared_items s where s.group_id = g and (p_since is null or s.updated_at > p_since)), '[]'::jsonb));
end $$;

revoke all on function public._gm_group(text) from public, anon, authenticated;
revoke all on function public.gm_create_group(text, text, text), public.gm_join(text, text, text), public.gm_info(text), public.gm_leave(text, text),
  public.gm_push(text, text, text, jsonb, text, boolean, boolean), public.gm_pull(text, timestamptz) from public;
grant execute on function public.gm_create_group(text, text, text), public.gm_join(text, text, text), public.gm_info(text), public.gm_leave(text, text),
  public.gm_push(text, text, text, jsonb, text, boolean, boolean), public.gm_pull(text, timestamptz) to anon, authenticated;
