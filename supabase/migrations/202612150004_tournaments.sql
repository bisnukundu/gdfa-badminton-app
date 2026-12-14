-- Tournament calendar and player registration for active club members.
create table if not exists public.club_tournaments (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(trim(title)) between 3 and 120),
  division text not null default 'Open' check (length(trim(division)) between 2 and 80),
  format text not null check (format in ('singles', 'doubles')),
  tournament_date date not null,
  starts_at time not null,
  venue text not null check (length(trim(venue)) between 2 and 140),
  max_entries integer check (max_entries is null or max_entries between 2 and 256),
  details text not null default '',
  status text not null default 'registration_open' check (status in ('registration_open','registration_closed','ongoing','completed','cancelled')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists club_tournaments_date_idx on public.club_tournaments(tournament_date, starts_at);

create table if not exists public.club_tournament_entries (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.club_tournaments(id) on delete cascade,
  player_id uuid not null references public.profiles(id) on delete cascade,
  partner_id uuid references public.profiles(id) on delete set null,
  registered_at timestamptz not null default now(),
  unique (tournament_id, player_id),
  check (partner_id is null or partner_id <> player_id)
);
create index if not exists club_tournament_entries_event_idx on public.club_tournament_entries(tournament_id);

create or replace function public.validate_tournament_entry() returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare event_format text; event_status text; entry_limit integer; current_entries integer;
begin
  perform pg_advisory_xact_lock(hashtext(new.tournament_id::text));
  select format, status, max_entries into event_format, event_status, entry_limit
    from public.club_tournaments where id = new.tournament_id;
  if not found then raise exception 'Tournament not found'; end if;
  if event_format = 'singles' and new.partner_id is not null then raise exception 'Singles entries cannot have a partner'; end if;
  if event_format = 'doubles' and new.partner_id is null then raise exception 'Doubles entries require a partner'; end if;
  if tg_op = 'INSERT' then
    if event_status <> 'registration_open' then raise exception 'Registration is closed'; end if;
    if entry_limit is not null then
      select count(*) into current_entries from public.club_tournament_entries where tournament_id = new.tournament_id;
      if current_entries >= entry_limit then raise exception 'Tournament is full'; end if;
    end if;
  end if;
  return new;
end;
$$;
create trigger validate_tournament_entry before insert or update on public.club_tournament_entries
  for each row execute function public.validate_tournament_entry();

alter table public.club_tournaments enable row level security;
alter table public.club_tournament_entries enable row level security;

create policy "active members read tournaments" on public.club_tournaments
  for select to authenticated using (public.is_active_member());
create policy "admins create tournaments" on public.club_tournaments
  for insert to authenticated with check (public.is_active_admin() and created_by = auth.uid());
create policy "admins update tournaments" on public.club_tournaments
  for update to authenticated using (public.is_active_admin()) with check (public.is_active_admin());
create policy "admins delete tournaments" on public.club_tournaments
  for delete to authenticated using (public.is_active_admin());

create policy "active members read tournament players" on public.club_tournament_entries
  for select to authenticated using (public.is_active_member());
create policy "active members register themselves" on public.club_tournament_entries
  for insert to authenticated with check (
    player_id = auth.uid() and public.is_active_member()
    and exists (select 1 from public.club_tournaments t where t.id = tournament_id and t.status = 'registration_open')
    and (partner_id is null or exists (select 1 from public.profiles p where p.id = partner_id and p.membership_status = 'active'))
  );
create policy "players or admins update tournament entry" on public.club_tournament_entries
  for update to authenticated using (player_id = auth.uid() or public.is_active_admin())
  with check ((player_id = auth.uid() or public.is_active_admin()) and (partner_id is null or exists (select 1 from public.profiles p where p.id = partner_id and p.membership_status = 'active')));
create policy "players or admins remove tournament entry" on public.club_tournament_entries
  for delete to authenticated using (player_id = auth.uid() or public.is_active_admin());
