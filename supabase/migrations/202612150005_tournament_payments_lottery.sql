-- Tournament fees are privately verified by the main admin. Only paid entries
-- can enter the server-side A/B lottery. The draw is stored and visible to all
-- active members; payment transaction references are never exposed in the roster.
alter table public.club_tournaments
  add column if not exists entry_fee integer not null default 0 check (entry_fee >= 0);
alter table public.club_tournament_entries
  add column if not exists payment_status text not null default 'pending' check (payment_status in ('pending','paid','rejected'));

drop trigger if exists validate_tournament_entry on public.club_tournament_entries;
drop function if exists public.validate_tournament_entry();

drop policy if exists "admins create tournaments" on public.club_tournaments;
drop policy if exists "admins update tournaments" on public.club_tournaments;
drop policy if exists "admins delete tournaments" on public.club_tournaments;
create table if not exists public.club_tournament_draws (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null unique references public.club_tournaments(id) on delete cascade,
  drawn_by uuid not null references public.profiles(id) on delete restrict,
  drawn_at timestamptz not null default now()
);
create or replace function public.lock_drawn_tournament() returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.club_tournament_draws d where d.tournament_id = old.id) then
    if new.status = 'registration_open' then raise exception 'Registration cannot reopen after the lottery'; end if;
    if new.entry_fee is distinct from old.entry_fee or new.format is distinct from old.format then
      raise exception 'Entry fee and format cannot change after the lottery';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists lock_drawn_tournament on public.club_tournaments;
create trigger lock_drawn_tournament before update on public.club_tournaments
  for each row execute function public.lock_drawn_tournament();
create policy "main admins create tournaments" on public.club_tournaments
  for insert to authenticated with check (public.is_main_admin() and created_by = auth.uid());
create policy "main admins update tournaments" on public.club_tournaments
  for update to authenticated using (public.is_main_admin()) with check (public.is_main_admin());
create policy "main admins delete tournaments" on public.club_tournaments
  for delete to authenticated using (public.is_main_admin());

drop policy if exists "active members register themselves" on public.club_tournament_entries;
drop policy if exists "players or admins update tournament entry" on public.club_tournament_entries;
drop policy if exists "players or admins remove tournament entry" on public.club_tournament_entries;
create policy "players withdraw before the lottery" on public.club_tournament_entries
  for delete to authenticated using (
    public.is_active_member()
    and not exists (select 1 from public.club_tournament_draws d where d.tournament_id = club_tournament_entries.tournament_id)
    and exists (select 1 from public.club_tournaments t where t.id = club_tournament_entries.tournament_id and t.status in ('registration_open','registration_closed'))
    and (player_id = auth.uid() or public.is_main_admin())
  );

create table if not exists public.club_tournament_payments (
  entry_id uuid primary key references public.club_tournament_entries(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  payment_method text not null check (payment_method in ('bKash','নগদ','রকেট')),
  transaction_reference text not null check (length(trim(transaction_reference)) between 4 and 100),
  status text not null default 'pending' check (status in ('pending','paid','rejected')),
  submitted_at timestamptz not null default now(),
  verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz
);
alter table public.club_tournament_payments enable row level security;
create policy "members see own tournament payment and main admins see all" on public.club_tournament_payments
  for select to authenticated using (member_id = auth.uid() or public.is_main_admin());
create policy "main admins verify tournament payments" on public.club_tournament_payments
  for update to authenticated using (public.is_main_admin()) with check (public.is_main_admin());

create or replace function public.register_for_tournament(p_tournament_id uuid, p_payment_method text default null, p_transaction_reference text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare current_user_id uuid := auth.uid(); event_fee integer; event_status text; entry_limit integer; v_entry_id uuid; current_status text; active_entries integer;
begin
  if current_user_id is null or not public.is_active_member() then raise exception 'Active membership required'; end if;
  select entry_fee, status, max_entries into event_fee, event_status, entry_limit
    from public.club_tournaments where id = p_tournament_id for update;
  if not found then raise exception 'Tournament not found'; end if;
  if event_status <> 'registration_open' then raise exception 'Registration is closed'; end if;
  if event_fee > 0 and (coalesce(p_payment_method,'') not in ('bKash','নগদ','রকেট') or length(trim(coalesce(p_transaction_reference,''))) < 4) then
    raise exception 'Tournament fee payment details are required';
  end if;

  select id, payment_status into v_entry_id, current_status from public.club_tournament_entries
    where tournament_id = p_tournament_id and player_id = current_user_id for update;
  if found and current_status <> 'rejected' then raise exception 'Already registered'; end if;
  if entry_limit is not null then
    select count(*) into active_entries from public.club_tournament_entries
      where tournament_id = p_tournament_id and payment_status <> 'rejected' and id is distinct from v_entry_id;
    if active_entries >= entry_limit then raise exception 'Tournament is full'; end if;
  end if;

  if v_entry_id is null then
    insert into public.club_tournament_entries(tournament_id, player_id, payment_status)
      values(p_tournament_id, current_user_id, case when event_fee = 0 then 'paid' else 'pending' end)
      returning id into v_entry_id;
  else
    update public.club_tournament_entries set payment_status = case when event_fee = 0 then 'paid' else 'pending' end
      where id = v_entry_id;
  end if;

  if event_fee > 0 then
    insert into public.club_tournament_payments(entry_id, member_id, payment_method, transaction_reference, status, submitted_at, verified_by, verified_at)
      values(v_entry_id, current_user_id, p_payment_method, trim(p_transaction_reference), 'pending', now(), null, null)
      on conflict(entry_id) do update set payment_method=excluded.payment_method, transaction_reference=excluded.transaction_reference,
        status='pending', submitted_at=now(), verified_by=null, verified_at=null;
  else
    delete from public.club_tournament_payments where club_tournament_payments.entry_id = v_entry_id;
  end if;
  return v_entry_id;
end;
$$;

create or replace function public.decide_tournament_payment(p_entry_id uuid, p_approve boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare next_status text := case when p_approve then 'paid' else 'rejected' end; owner_id uuid;
begin
  if not public.is_main_admin() then raise exception 'Main admin access required'; end if;
  if exists (
    select 1 from public.club_tournament_entries e
    join public.club_tournament_draws d on d.tournament_id = e.tournament_id
    where e.id = p_entry_id
  ) then raise exception 'Lottery is already final; payment decisions are locked'; end if;
  select member_id into owner_id from public.club_tournament_payments where entry_id = p_entry_id for update;
  if not found then raise exception 'Pending tournament payment not found'; end if;
  update public.club_tournament_payments set status=next_status, verified_by=auth.uid(), verified_at=now() where entry_id=p_entry_id;
  update public.club_tournament_entries set payment_status=next_status where id=p_entry_id;
end;
$$;

create table if not exists public.club_tournament_draw_entries (
  draw_id uuid not null references public.club_tournament_draws(id) on delete cascade,
  entry_id uuid not null references public.club_tournament_entries(id) on delete cascade,
  pool text not null check (pool in ('A','B')),
  pool_order integer not null,
  primary key(draw_id, entry_id),
  unique(draw_id, pool, pool_order)
);
create table if not exists public.club_tournament_pairs (
  draw_id uuid not null references public.club_tournament_draws(id) on delete cascade,
  pair_number integer not null,
  side_a_entry_id uuid not null references public.club_tournament_entries(id) on delete cascade,
  side_b_entry_id uuid references public.club_tournament_entries(id) on delete cascade,
  primary key(draw_id, pair_number),
  unique(draw_id, side_a_entry_id),
  unique(draw_id, side_b_entry_id)
);
alter table public.club_tournament_draws enable row level security;
alter table public.club_tournament_draw_entries enable row level security;
alter table public.club_tournament_pairs enable row level security;
create policy "active members read tournament draws" on public.club_tournament_draws
  for select to authenticated using (public.is_active_member());
create policy "active members read lottery lists" on public.club_tournament_draw_entries
  for select to authenticated using (public.is_active_member());
create policy "active members read lottery pairs" on public.club_tournament_pairs
  for select to authenticated using (public.is_active_member());

create or replace function public.draw_tournament_lottery(p_tournament_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare event_status text; v_draw_id uuid; paid_entries integer;
begin
  if not public.is_main_admin() then raise exception 'Main admin access required'; end if;
  select status into event_status from public.club_tournaments where id=p_tournament_id for update;
  if not found then raise exception 'Tournament not found'; end if;
  if event_status <> 'registration_closed' then raise exception 'Close registration before drawing'; end if;
  if exists(select 1 from public.club_tournament_draws where tournament_id=p_tournament_id) then raise exception 'Lottery has already been drawn'; end if;
  select count(*) into paid_entries from public.club_tournament_entries where tournament_id=p_tournament_id and payment_status='paid';
  if paid_entries < 2 then raise exception 'At least two paid players are required'; end if;

  insert into public.club_tournament_draws(tournament_id, drawn_by) values(p_tournament_id, auth.uid()) returning id into v_draw_id;
  insert into public.club_tournament_draw_entries(draw_id, entry_id, pool, pool_order)
  with shuffled as (
    select id, row_number() over(order by gen_random_uuid()) as draw_position
    from public.club_tournament_entries where tournament_id=p_tournament_id and payment_status='paid'
  ), divided as (
    select id, case when draw_position % 2 = 1 then 'A' else 'B' end as pool, draw_position
    from shuffled
  )
  select v_draw_id, id, pool, row_number() over(partition by pool order by draw_position)
  from divided;

  insert into public.club_tournament_pairs(draw_id, pair_number, side_a_entry_id, side_b_entry_id)
  with pool_a as (
    select de.entry_id, row_number() over(order by de.pool_order) as pair_no from public.club_tournament_draw_entries de where de.draw_id=v_draw_id and de.pool='A'
  ), pool_b as (
    select de.entry_id, row_number() over(order by de.pool_order) as pair_no from public.club_tournament_draw_entries de where de.draw_id=v_draw_id and de.pool='B'
  )
  select v_draw_id, coalesce(a.pair_no,b.pair_no), a.entry_id, b.entry_id
  from pool_a a full outer join pool_b b on a.pair_no=b.pair_no;
  return v_draw_id;
end;
$$;

create or replace function public.get_tournament_lottery(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare draw_row public.club_tournament_draws%rowtype; result jsonb;
begin
  if not public.is_active_member() then raise exception 'Active membership required'; end if;
  select * into draw_row from public.club_tournament_draws where tournament_id=p_tournament_id;
  if not found then return null; end if;
  select jsonb_build_object(
    'drawn_at', draw_row.drawn_at,
    'pool_a', coalesce((select jsonb_agg(jsonb_build_object('name',p.full_name,'entry_id',e.id) order by de.pool_order) from public.club_tournament_draw_entries de join public.club_tournament_entries e on e.id=de.entry_id join public.profiles p on p.id=e.player_id where de.draw_id=draw_row.id and de.pool='A'),'[]'::jsonb),
    'pool_b', coalesce((select jsonb_agg(jsonb_build_object('name',p.full_name,'entry_id',e.id) order by de.pool_order) from public.club_tournament_draw_entries de join public.club_tournament_entries e on e.id=de.entry_id join public.profiles p on p.id=e.player_id where de.draw_id=draw_row.id and de.pool='B'),'[]'::jsonb),
    'pairs', coalesce((select jsonb_agg(jsonb_build_object('number',cp.pair_number,'side_a',pa.full_name,'side_b',pb.full_name,'side_a_entry_id',cp.side_a_entry_id,'side_b_entry_id',cp.side_b_entry_id) order by cp.pair_number) from public.club_tournament_pairs cp join public.club_tournament_entries ea on ea.id=cp.side_a_entry_id join public.profiles pa on pa.id=ea.player_id left join public.club_tournament_entries eb on eb.id=cp.side_b_entry_id left join public.profiles pb on pb.id=eb.player_id where cp.draw_id=draw_row.id),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function public.register_for_tournament(uuid,text,text) from public, anon;
revoke all on function public.decide_tournament_payment(uuid,boolean) from public, anon;
revoke all on function public.draw_tournament_lottery(uuid) from public, anon;
revoke all on function public.get_tournament_lottery(uuid) from public, anon;
grant execute on function public.register_for_tournament(uuid,text,text) to authenticated;
grant execute on function public.decide_tournament_payment(uuid,boolean) to authenticated;
grant execute on function public.draw_tournament_lottery(uuid) to authenticated;
grant execute on function public.get_tournament_lottery(uuid) to authenticated;
