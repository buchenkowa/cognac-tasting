-- Cognac Tasting Club: run this entire file in Supabase SQL Editor.
-- Replace the three token placeholders below with long random secrets (32+ bytes).
create extension if not exists pgcrypto;

create table if not exists public.tasters (
  id smallint primary key check (id between 1 and 3),
  name text not null,
  token_hash text not null unique
);

create table if not exists public.cognacs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  producer text,
  category text,
  origin text,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.ratings (
  id uuid primary key default gen_random_uuid(),
  cognac_id uuid not null references public.cognacs(id) on delete cascade,
  taster_id smallint not null references public.tasters(id) on delete cascade,
  score smallint not null check (score between 1 and 10),
  comment text check (char_length(comment) <= 1200),
  updated_at timestamptz not null default now(),
  unique (cognac_id, taster_id)
);

create table if not exists public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);

alter table public.tasters enable row level security;
alter table public.cognacs enable row level security;
alter table public.ratings enable row level security;
alter table public.admins enable row level security;

-- No direct anonymous access to any table. All taster access goes through the RPCs.
revoke all on public.tasters, public.cognacs, public.ratings, public.admins from anon, authenticated;
grant select, insert, update, delete on public.cognacs to authenticated;

drop policy if exists "Admins manage cognacs" on public.cognacs;
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

create policy "Admins manage cognacs" on public.cognacs
for all to authenticated
using (public.is_admin())
with check (public.is_admin());

create or replace function public.taster_dashboard(p_token text)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  v_taster public.tasters%rowtype;
  v_result jsonb;
begin
  if p_token is null or length(p_token) < 32 then
    raise exception 'Invalid personal link';
  end if;
  select * into v_taster from public.tasters
  where token_hash = encode(digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  if not found then raise exception 'Invalid personal link'; end if;

  select jsonb_build_object(
    'taster', jsonb_build_object('id', v_taster.id, 'name', v_taster.name),
    'cognacs', coalesce(jsonb_agg(
      jsonb_build_object(
        'id', c.id, 'name', c.name, 'producer', c.producer, 'category', c.category,
        'origin', c.origin, 'notes', c.notes, 'created_at', c.created_at,
        'count', case when own.id is not null then coalesce(rstats.cnt, 0) else null end,
        'average', case when own.id is not null then rstats.avg_score else null end,
        'myRating', case when own.id is null then null else jsonb_build_object(
          'cognac_id', own.cognac_id, 'taster_id', own.taster_id, 'taster_name', v_taster.name,
          'score', own.score, 'comment', own.comment, 'updated_at', own.updated_at
        ) end,
        'ratings', case when own.id is null then '[]'::jsonb else coalesce(all_ratings.items, '[]'::jsonb) end
      ) order by c.created_at desc
    ), '[]'::jsonb)
  ) into v_result
  from public.cognacs c
  left join public.ratings own on own.cognac_id = c.id and own.taster_id = v_taster.id
  left join lateral (
    select count(*)::int cnt, round(avg(score)::numeric, 2) avg_score
    from public.ratings where cognac_id = c.id
  ) rstats on true
  left join lateral (
    select jsonb_agg(jsonb_build_object(
      'cognac_id', r.cognac_id, 'taster_id', r.taster_id, 'taster_name', t.name,
      'score', r.score, 'comment', r.comment, 'updated_at', r.updated_at
    ) order by r.taster_id) items
    from public.ratings r join public.tasters t on t.id = r.taster_id
    where r.cognac_id = c.id
  ) all_ratings on true;
  return v_result;
end;
$$;

create or replace function public.save_taster_rating(
  p_token text, p_cognac_id uuid, p_score smallint, p_comment text default null
)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare v_taster_id smallint;
begin
  if p_token is null or length(p_token) < 32 then raise exception 'Invalid personal link'; end if;
  if p_score < 1 or p_score > 10 then raise exception 'Score must be from 1 to 10'; end if;
  if p_comment is not null and char_length(p_comment) > 1200 then raise exception 'Comment is too long'; end if;
  select id into v_taster_id from public.tasters
  where token_hash = encode(digest(convert_to(p_token, 'UTF8'), 'sha256'), 'hex');
  if v_taster_id is null then raise exception 'Invalid personal link'; end if;
  if not exists (select 1 from public.cognacs where id = p_cognac_id) then raise exception 'Cognac not found'; end if;
  insert into public.ratings(cognac_id, taster_id, score, comment, updated_at)
  values (p_cognac_id, v_taster_id, p_score, nullif(trim(p_comment), ''), now())
  on conflict (cognac_id, taster_id)
  do update set score = excluded.score, comment = excluded.comment, updated_at = now();
end;
$$;

revoke all on function public.taster_dashboard(text) from public;
revoke all on function public.save_taster_rating(text, uuid, smallint, text) from public;
grant execute on function public.taster_dashboard(text) to anon, authenticated;
grant execute on function public.save_taster_rating(text, uuid, smallint, text) to anon, authenticated;

-- Add your three tasters. Replace names and secrets; keep the secrets private.
-- Generate each secret locally with: openssl rand -hex 32
-- Store only the SHA-256 hash in this table.
insert into public.tasters(id, name, token_hash) values
  (1, 'Дегустатор 1', encode(digest(convert_to('REPLACE_WITH_SECRET_1', 'UTF8'), 'sha256'), 'hex')),
  (2, 'Дегустатор 2', encode(digest(convert_to('REPLACE_WITH_SECRET_2', 'UTF8'), 'sha256'), 'hex')),
  (3, 'Дегустатор 3', encode(digest(convert_to('REPLACE_WITH_SECRET_3', 'UTF8'), 'sha256'), 'hex'));

-- Create an admin user in Supabase Authentication first, then add its UUID:
-- insert into public.admins(user_id) values ('YOUR_AUTH_USER_UUID');
