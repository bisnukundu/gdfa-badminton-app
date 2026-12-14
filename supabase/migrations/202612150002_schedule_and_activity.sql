-- Shared badminton time proposals and member votes, plus a privacy-safe live ledger.
create table if not exists public.play_schedule_proposals (
  id uuid primary key default gen_random_uuid(),
  play_date date not null,
  starts_at time not null,
  location text not null default 'জুবিলী মাঠ, দিনাজপুর' check (length(trim(location)) between 2 and 140),
  created_by uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists play_schedule_proposals_date_idx on public.play_schedule_proposals(play_date, starts_at);

create table if not exists public.play_schedule_votes (
  proposal_id uuid not null references public.play_schedule_proposals(id) on delete cascade,
  member_id uuid not null references public.profiles(id) on delete cascade,
  going boolean not null,
  updated_at timestamptz not null default now(),
  primary key (proposal_id, member_id)
);

alter table public.play_schedule_proposals enable row level security;
alter table public.play_schedule_votes enable row level security;

create policy "active members read play proposals" on public.play_schedule_proposals
  for select to authenticated using (public.is_active_member());
create policy "active members suggest play times" on public.play_schedule_proposals
  for insert to authenticated with check (created_by = auth.uid() and public.is_active_member());
create policy "authors or admins edit play proposals" on public.play_schedule_proposals
  for update to authenticated using (created_by = auth.uid() or public.is_active_admin())
  with check (created_by = auth.uid() or public.is_active_admin());
create policy "authors or admins remove play proposals" on public.play_schedule_proposals
  for delete to authenticated using (created_by = auth.uid() or public.is_active_admin());

create policy "active members read play votes" on public.play_schedule_votes
  for select to authenticated using (public.is_active_member());
create policy "members vote for themselves" on public.play_schedule_votes
  for insert to authenticated with check (member_id = auth.uid() and public.is_active_member());
create policy "members update their own vote" on public.play_schedule_votes
  for update to authenticated using (member_id = auth.uid() and public.is_active_member())
  with check (member_id = auth.uid() and public.is_active_member());
create policy "members remove their own vote" on public.play_schedule_votes
  for delete to authenticated using (member_id = auth.uid() and public.is_active_member());

create or replace function public.get_club_recent_activity(p_limit integer default 5)
returns table (id text, kind text, description text, person text, amount integer, status text, happened_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_active_member() then
    raise exception 'Active membership required';
  end if;

  return query
  select ledger.id, ledger.kind, ledger.description, ledger.person, ledger.amount, ledger.status, ledger.happened_at
  from (
    select d.id::text as id, 'income'::text as kind,
      ('মাসিক চাঁদা · ' || to_char(d.month, 'TMMonth YYYY')) as description,
      p.full_name as person, d.amount, 'পরিশোধিত'::text as status,
      coalesce(d.paid_at, d.created_at) as happened_at
    from monthly_dues d join profiles p on p.id = d.member_id
    where d.status = 'paid'
    union all
    select e.id::text, 'expense'::text, e.item, p.full_name, e.amount,
      case when e.status = 'approved' then 'অনুমোদিত' else 'যাচাই বাকি' end,
      coalesce(e.decided_at, e.created_at)
    from expense_requests e join profiles p on p.id = e.requested_by
    where e.status in ('approved', 'pending')
  ) ledger
  order by ledger.happened_at desc
  limit greatest(1, least(coalesce(p_limit, 5), 10));
end;
$$;

revoke all on function public.get_club_recent_activity(integer) from public, anon;
grant execute on function public.get_club_recent_activity(integer) to authenticated;
