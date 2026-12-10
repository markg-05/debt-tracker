-- The Tab: database for syncing a shared tab between two people.
--
-- Run this once in the SQL editor of a new Supabase project, then add the two
-- of you to tab.members (last statement in this file).
--
-- Data lives in a `tab` schema the Data API doesn't expose. The app reaches it
-- only through public.tab_sync, which needs a signed-in account that holds a
-- seat, and the keep-alive job calls public.tab_ping, which returns nothing
-- about the tab.
--
-- Upgrading a project set up with the older, passcode version? Run
-- migrations/001-accounts.sql instead.

create schema if not exists tab;
revoke all on schema tab from public, anon, authenticated;

-- One row per entry. The two people are seats 'a' and 'b'; their names live
-- on each phone, not here.
create table tab.entries (
  id text primary key check (char_length(id) between 1 and 40),
  kind text not null check (kind in ('debt', 'payout')),
  from_seat text not null check (from_seat in ('a', 'b')),  -- who owes, or who paid
  amount integer not null check (amount > 0),               -- in cents
  tag text check (char_length(tag) <= 20),                  -- debts: a tag id from config.js
  method text check (char_length(method) <= 20),            -- payments: a method id from config.js
  note text not null default '' check (char_length(note) <= 80),
  ts bigint not null,                                       -- ms since epoch, set by the phone

  -- Each entry needs both people's OK. `by_seat` added it (that's one OK);
  -- `approved` is set when the other person approves. Only approved entries count.
  by_seat text check (by_seat in ('a', 'b')),
  approved bigint,

  -- Deleting an approved entry also needs the other person's OK. A request is
  -- open while delete_asked is newer than delete_refused; `deleted` is set when
  -- it's approved. Rows are never hard-deleted, so deletions reach both phones.
  delete_asked bigint,
  delete_by text check (delete_by in ('a', 'b')),
  delete_refused bigint,
  deleted bigint,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table tab.entries enable row level security;
revoke all on tab.entries from public, anon, authenticated;

-- Who may use the tab: one row per seat, matched to the email you sign in with.
create table tab.members (
  seat text primary key check (seat in ('a', 'b')),
  email text not null unique check (email = lower(btrim(email)) and email like '_%@_%'),
  created_at timestamptz not null default now()
);
alter table tab.members enable row level security;
revoke all on tab.members from public, anon, authenticated;

-- The caller's seat, or null. Only a confirmed, non-anonymous, non-banned
-- account whose email is in tab.members has one.
create or replace function tab.current_seat()
returns text
language sql
stable
set search_path = ''
as $$
  select m.seat
  from auth.users u
  join tab.members m on m.email = lower(u.email)
  where u.id = (select auth.uid())
    and u.email_confirmed_at is not null
    and not u.is_anonymous
    and u.deleted_at is null
    and (u.banned_until is null or u.banned_until <= now());
$$;
revoke all on function tab.current_seat() from public, anon, authenticated;

-- Merge in what the phone sends and return every entry, plus the caller's seat.
-- Each change is accepted only from the person allowed to make it:
--   - you add entries as yourself, and they start unapproved;
--   - only the other person approves an entry;
--   - an unapproved entry can be deleted by either of you (withdraw or reject);
--   - an approved entry is deleted only by the other person, answering your request;
--   - you ask to delete as yourself; either of you can close a request.
-- Anything else is ignored, and the phone takes the server's version back.
create or replace function public.tab_sync(p_entries jsonb default '[]'::jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  me text := tab.current_seat();
begin
  if me is null then
    raise exception 'this account has no seat on the tab' using errcode = '42501';
  end if;

  if jsonb_typeof(p_entries) is distinct from 'array' or jsonb_array_length(p_entries) > 5000 then
    raise exception 'bad entries' using errcode = '22023';
  end if;

  -- two phones syncing at once take turns, so each sees the other's changes
  lock table tab.entries in share row exclusive mode;

  insert into tab.entries (id, kind, from_seat, amount, tag, method, note, ts, by_seat, deleted)
  select e.id, e.kind, e."from", e.amount, e.tag, e.method, coalesce(e.note, ''), e.ts, me, e.deleted
  from jsonb_to_recordset(p_entries) as e(
    id text, kind text, "from" text, amount integer, tag text, method text, note text, ts bigint,
    deleted bigint, "by" text, approved bigint
  )
  where e."by" = me and e.approved is null
  on conflict (id) do nothing;

  with incoming as (
    select distinct on (e.id) e.*
    from jsonb_to_recordset(p_entries) as e(
      id text, deleted bigint, approved bigint, "delAsked" bigint, "delBy" text, "delRefused" bigint
    )
    order by e.id
  ),
  decided as (
    select i.*,
      (cur.approved is null and i.approved is not null and cur.by_seat is distinct from me) as approve,
      (cur.deleted is null and i.deleted is not null and (
        cur.approved is null
        or (cur.delete_by is distinct from me and cur.delete_by is not null
            and cur.delete_asked > coalesce(cur.delete_refused, 0))
      )) as remove,
      (i."delBy" = me and i."delAsked" > coalesce(cur.delete_asked, 0)) as ask,
      (i."delRefused" > coalesce(cur.delete_refused, 0)) as refuse
    from incoming i
    join tab.entries cur on cur.id = i.id
  )
  update tab.entries as cur
  set approved = case when d.approve then d.approved else cur.approved end,
      deleted = case when d.remove then d.deleted else cur.deleted end,
      delete_asked = case when d.ask then d."delAsked" else cur.delete_asked end,
      delete_by = case when d.ask then me else cur.delete_by end,
      delete_refused = case when d.refuse then d."delRefused" else cur.delete_refused end,
      updated_at = now()
  from decided d
  where cur.id = d.id and (d.approve or d.remove or d.ask or d.refuse);

  return jsonb_build_object(
    'seat', me,
    'entries', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', id, 'kind', kind, 'from', from_seat, 'amount', amount, 'tag', tag,
        'method', method, 'note', note, 'ts', ts, 'deleted', deleted,
        'by', by_seat, 'approved', approved,
        'delAsked', delete_asked, 'delBy', delete_by, 'delRefused', delete_refused
      )) order by ts)
      from tab.entries
    ), '[]'::jsonb)
  );
end;
$$;

revoke all on function public.tab_sync(jsonb) from public, anon, authenticated;
grant execute on function public.tab_sync(jsonb) to authenticated;

-- Sign-up gate (Authentication → Auth Hooks → Before User Created → Postgres,
-- schema tab, function allow_signup): only emails in tab.members can create an
-- account. Without it, anyone can sign up but gets no seat and sees nothing.
create or replace function tab.allow_signup(event jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case
    when exists (select 1 from tab.members where email = lower(btrim(event -> 'user' ->> 'email')))
      then '{}'::jsonb
    else jsonb_build_object('error', jsonb_build_object(
      'http_code', 403,
      'message', 'This email isn''t on the tab'))
  end;
$$;

grant usage on schema tab to supabase_auth_admin;
grant select on tab.members to supabase_auth_admin;
create policy "Auth checks sign-ups against members" on tab.members
  for select to supabase_auth_admin using (true);
revoke all on function tab.allow_signup(jsonb) from public, anon, authenticated;
grant execute on function tab.allow_signup(jsonb) to supabase_auth_admin;

-- Keep-alive: Supabase pauses Free projects after a week without enough
-- database activity. .github/workflows/keepalive.yml calls this every couple
-- of days. It runs a real query but returns nothing about the tab, so it needs
-- no sign-in.
create or replace function public.tab_ping()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform count(*) from tab.entries;
  return 'ok';
end;
$$;

revoke all on function public.tab_ping() from public, anon, authenticated;
grant execute on function public.tab_ping() to anon;

-- Finally, give each of you a seat (a is the first name in config.js, b the second):
-- insert into tab.members (seat, email) values ('a', 'you@example.com'), ('b', 'friend@example.com');
