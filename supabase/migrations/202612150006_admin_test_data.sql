-- Reversible, visibly marked test fixtures for the Main Admin dashboard.
alter table public.monthly_dues add column if not exists is_test_data boolean not null default false;
alter table public.expense_requests add column if not exists is_test_data boolean not null default false;
alter table public.play_schedule_proposals add column if not exists is_test_data boolean not null default false;
alter table public.club_tournaments add column if not exists is_test_data boolean not null default false;
alter table public.club_tournament_entries add column if not exists is_test_data boolean not null default false;
alter table public.club_tournament_payments add column if not exists is_test_data boolean not null default false;

-- Normal user actions can never mark real records as test fixtures.
create or replace function public.guard_test_data_marker() returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' and new.is_test_data and current_setting('gdfa.seed_test_data', true) is distinct from 'on' then
    raise exception 'Only the Main Admin test-data tools can create test records';
  end if;
  if tg_op = 'UPDATE' and new.is_test_data is distinct from old.is_test_data
     and current_setting('gdfa.seed_test_data', true) is distinct from 'on' then
    raise exception 'Test-data marker is managed by the Main Admin tools';
  end if;
  return new;
end;
$$;
drop trigger if exists guard_test_monthly_dues on public.monthly_dues;
drop trigger if exists guard_test_expenses on public.expense_requests;
drop trigger if exists guard_test_schedule on public.play_schedule_proposals;
drop trigger if exists guard_test_tournaments on public.club_tournaments;
drop trigger if exists guard_test_tournament_entries on public.club_tournament_entries;
drop trigger if exists guard_test_tournament_payments on public.club_tournament_payments;
create trigger guard_test_monthly_dues before insert or update on public.monthly_dues for each row execute function public.guard_test_data_marker();
create trigger guard_test_expenses before insert or update on public.expense_requests for each row execute function public.guard_test_data_marker();
create trigger guard_test_schedule before insert or update on public.play_schedule_proposals for each row execute function public.guard_test_data_marker();
create trigger guard_test_tournaments before insert or update on public.club_tournaments for each row execute function public.guard_test_data_marker();
create trigger guard_test_tournament_entries before insert or update on public.club_tournament_entries for each row execute function public.guard_test_data_marker();
create trigger guard_test_tournament_payments before insert or update on public.club_tournament_payments for each row execute function public.guard_test_data_marker();

-- Keep test-only dues and expense mutations out of the permanent audit trail.
create or replace function public.log_sensitive_change() returns trigger
language plpgsql security definer set search_path = public
as $$ declare old_value jsonb; new_value jsonb; id_value text; is_test boolean;
begin
  if tg_op = 'INSERT' then is_test := coalesce((to_jsonb(new)->>'is_test_data')::boolean,false);
  elsif tg_op = 'UPDATE' then is_test := coalesce((to_jsonb(new)->>'is_test_data')::boolean,false) or coalesce((to_jsonb(old)->>'is_test_data')::boolean,false);
  else is_test := coalesce((to_jsonb(old)->>'is_test_data')::boolean,false); end if;
  if is_test then if tg_op = 'DELETE' then return old; else return new; end if; end if;
  if tg_op = 'INSERT' then old_value := null; new_value := to_jsonb(new); id_value := coalesce(to_jsonb(new)->>'id',to_jsonb(new)->>'member_id');
  elsif tg_op = 'UPDATE' then old_value := to_jsonb(old); new_value := to_jsonb(new); id_value := coalesce(to_jsonb(new)->>'id',to_jsonb(new)->>'member_id');
  else old_value := to_jsonb(old); new_value := null; id_value := coalesce(to_jsonb(old)->>'id',to_jsonb(old)->>'member_id'); end if;
  insert into public.audit_log(actor_id,action,table_name,record_id,old_data,new_data)
  values(auth.uid(),lower(tg_op),tg_table_name,id_value,old_value,new_value);
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;

create or replace function public.get_admin_test_data_status() returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_main_admin() then raise exception 'Main admin access required'; end if;
  return jsonb_build_object(
    'active', exists(select 1 from public.monthly_dues where is_test_data)
      or exists(select 1 from public.expense_requests where is_test_data)
      or exists(select 1 from public.play_schedule_proposals where is_test_data)
      or exists(select 1 from public.club_tournaments where is_test_data),
    'dues', (select count(*) from public.monthly_dues where is_test_data),
    'expenses', (select count(*) from public.expense_requests where is_test_data),
    'schedules', (select count(*) from public.play_schedule_proposals where is_test_data),
    'tournaments', (select count(*) from public.club_tournaments where is_test_data)
  );
end;
$$;

create or replace function public.clear_admin_test_data() returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_main_admin() then raise exception 'Main admin access required'; end if;
  perform set_config('gdfa.seed_test_data','on',true);
  delete from public.club_tournaments where is_test_data;
  delete from public.play_schedule_proposals where is_test_data;
  delete from public.expense_requests where is_test_data;
  delete from public.monthly_dues where is_test_data;
  return public.get_admin_test_data_status();
end;
$$;

create or replace function public.seed_admin_test_data() returns jsonb
language plpgsql security definer set search_path = public
as $$
declare admin_id uuid := auth.uid(); current_month date := date_trunc('month', current_date)::date; player_count integer; demo_event_id uuid; payment_event_id uuid; schedule_id uuid;
begin
  if not public.is_main_admin() then raise exception 'Main admin access required'; end if;
  perform set_config('gdfa.seed_test_data','on',true);
  perform public.clear_admin_test_data();

  insert into public.monthly_dues(member_id,month,amount,status,payment_method,transaction_reference,paid_at,verified_by,verified_at,is_test_data)
  select admin_id, period::date, coalesce((select monthly_fee from public.club_settings where id=true),500),
    case when period::date = current_month then 'pending' else 'paid' end,
    case when period::date = current_month then 'bKash' else 'নগদ' end,
    'TEST-DUES-' || to_char(period,'YYYYMM'),
    case when period::date = current_month then null else now() - interval '2 days' end,
    case when period::date = current_month then null else admin_id end,
    case when period::date = current_month then null else now() - interval '2 days' end,
    true
  from generate_series(current_month - interval '2 months', current_month, interval '1 month') as periods(period)
  where not exists(select 1 from public.monthly_dues d where d.member_id=admin_id and d.month=period::date)
  on conflict(member_id,month) do nothing;

  insert into public.expense_requests(item,amount,category,details,occurred_on,requested_by,status,decided_by,decided_at,is_test_data) values
    ('[TEST] শাটলকক কেনা',850,'খেলার সরঞ্জাম','ডেমো অনুমোদিত খরচ — আসল কেনাকাটা নয়',current_date-2,admin_id,'approved',admin_id,now(),true),
    ('[TEST] র‍্যাকেট গ্রিপ',320,'খেলার সরঞ্জাম','ডেমো অনুমোদিত খরচ — আসল কেনাকাটা নয়',current_date-1,admin_id,'approved',admin_id,now(),true),
    ('[TEST] কোর্ট মেরামত',600,'মেরামত','ডেমো অপেক্ষমাণ অনুরোধ',current_date,admin_id,'pending',null,null,true);

  insert into public.play_schedule_proposals(play_date,starts_at,location,created_by,is_test_data)
  values(current_date+1,'19:00','[TEST] জুবিলী মাঠ, দিনাজপুর',admin_id,true) returning id into schedule_id;
  insert into public.play_schedule_votes(proposal_id,member_id,going) values(schedule_id,admin_id,true);

  insert into public.club_tournaments(title,division,format,tournament_date,starts_at,venue,entry_fee,max_entries,details,status,created_by,is_test_data)
  values('[TEST] লটারি টুর্নামেন্ট','Open','doubles',current_date+7,'19:00','[TEST] GDFA Court',200,32,'ডেমো ডেটা — বাস্তব প্রতিযোগিতা নয়','registration_closed',admin_id,true)
  returning id into demo_event_id;
  select count(*) into player_count from public.profiles where membership_status='active';
  insert into public.club_tournament_entries(tournament_id,player_id,payment_status,is_test_data)
  select demo_event_id,p.id,'paid',true from public.profiles p where p.membership_status='active' order by p.joined_at limit 32;
  insert into public.club_tournament_payments(entry_id,member_id,payment_method,transaction_reference,status,verified_by,verified_at,is_test_data)
  select e.id,e.player_id,'bKash','TEST-LOTTERY-' || left(e.id::text,8),'paid',admin_id,now(),true
  from public.club_tournament_entries e where e.tournament_id=demo_event_id;

  insert into public.club_tournaments(title,division,format,tournament_date,starts_at,venue,entry_fee,max_entries,details,status,created_by,is_test_data)
  values('[TEST] পেমেন্ট যাচাই অনুশীলন','Open','singles',current_date+10,'20:00','[TEST] GDFA Court',150,32,'ডেমো ডেটা — বাস্তব প্রতিযোগিতা নয়','registration_open',admin_id,true)
  returning id into payment_event_id;
  insert into public.club_tournament_entries(tournament_id,player_id,payment_status,is_test_data)
  values(payment_event_id,admin_id,'pending',true);
  insert into public.club_tournament_payments(entry_id,member_id,payment_method,transaction_reference,status,is_test_data)
  select e.id,admin_id,'নগদ','TEST-VERIFY-' || left(e.id::text,8),'pending',true
  from public.club_tournament_entries e where e.tournament_id=payment_event_id;

  return jsonb_build_object('active',true,'dues',(select count(*) from public.monthly_dues where is_test_data),'expenses',(select count(*) from public.expense_requests where is_test_data),'schedules',(select count(*) from public.play_schedule_proposals where is_test_data),'tournaments',(select count(*) from public.club_tournaments where is_test_data),'active_players',player_count,'lottery_ready',player_count>=2);
end;
$$;

revoke all on function public.get_admin_test_data_status() from public,anon;
revoke all on function public.seed_admin_test_data() from public,anon;
revoke all on function public.clear_admin_test_data() from public,anon;
grant execute on function public.get_admin_test_data_status() to authenticated;
grant execute on function public.seed_admin_test_data() to authenticated;
grant execute on function public.clear_admin_test_data() to authenticated;

-- Keep test fixtures out of every non-main-admin read path.
drop policy if exists "members and admins read dues" on public.monthly_dues;
create policy "members and admins read dues" on public.monthly_dues for select to authenticated
  using ((member_id=auth.uid() or public.is_active_admin()) and (not is_test_data or public.is_main_admin()));
drop policy if exists "owners and admins read expenses" on public.expense_requests;
drop policy if exists "active members read the club ledger" on public.expense_requests;
create policy "members read real expenses and main admin sees test fixtures" on public.expense_requests
  for select to authenticated using ((requested_by=auth.uid() or public.is_active_admin() or public.is_active_member()) and (not is_test_data or public.is_main_admin()));
drop policy if exists "active members read tournaments" on public.club_tournaments;
create policy "active members read tournaments" on public.club_tournaments for select to authenticated
  using (public.is_active_member() and (not is_test_data or public.is_main_admin()));
drop policy if exists "active members read tournament players" on public.club_tournament_entries;
create policy "active members read tournament players" on public.club_tournament_entries for select to authenticated
  using (public.is_active_member() and (not is_test_data or public.is_main_admin()));
drop policy if exists "members see own tournament payment and main admins see all" on public.club_tournament_payments;
create policy "members see real tournament payments and main admin sees all" on public.club_tournament_payments
  for select to authenticated using ((member_id=auth.uid() or public.is_main_admin()) and (not is_test_data or public.is_main_admin()));
drop policy if exists "active members read play proposals" on public.play_schedule_proposals;
create policy "active members read play proposals" on public.play_schedule_proposals for select to authenticated
  using (public.is_active_member() and (not is_test_data or public.is_main_admin()));
drop policy if exists "active members read play votes" on public.play_schedule_votes;
create policy "active members read play votes" on public.play_schedule_votes for select to authenticated
  using (public.is_active_member() and exists(select 1 from public.play_schedule_proposals p where p.id=proposal_id and (not p.is_test_data or public.is_main_admin())));

-- Main Admin can preview fixtures in the app; everyone else gets live-only totals.
create or replace function public.get_club_dashboard_summary(p_month date default date_trunc('month', now())::date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare result jsonb;
begin
  if not public.is_active_member() then raise exception 'Active membership required'; end if;
  select jsonb_build_object(
    'active_members',(select count(*) from profiles where membership_status='active'),
    'paid_count',(select count(*) from monthly_dues where month=date_trunc('month',p_month)::date and status='paid' and (not is_test_data or public.is_main_admin())),
    'paid_total',coalesce((select sum(amount) from monthly_dues where month=date_trunc('month',p_month)::date and status='paid' and (not is_test_data or public.is_main_admin())),0),
    'due_count',(select count(*) from profiles p left join monthly_dues d on d.member_id=p.id and d.month=date_trunc('month',p_month)::date and (not d.is_test_data or public.is_main_admin()) where p.membership_status='active' and coalesce(d.status,'due')<>'paid'),
    'pending_expenses',(select count(*) from expense_requests where status='pending' and (not is_test_data or public.is_main_admin())),
    'pending_dues',(select count(*) from monthly_dues where month=date_trunc('month',p_month)::date and status='pending' and public.is_active_admin() and (not is_test_data or public.is_main_admin())),
    'pending_members',(select count(*) from profiles where membership_status='pending' and public.is_active_admin()),
    'monthly_fee',(select monthly_fee from club_settings where id=true),
    'total_collected',coalesce((select sum(amount) from monthly_dues where status='paid' and (not is_test_data or public.is_main_admin())),0),
    'approved_spend',coalesce((select sum(amount) from expense_requests where status='approved' and (not is_test_data or public.is_main_admin())),0),
    'fund_balance',coalesce((select sum(amount) from monthly_dues where status='paid' and (not is_test_data or public.is_main_admin())),0)-coalesce((select sum(amount) from expense_requests where status='approved' and (not is_test_data or public.is_main_admin())),0)
  ) into result;
  return result;
end $$;

create or replace function public.get_club_finance_details(p_month date default date_trunc('month',now())::date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare result jsonb;
begin
  if not public.is_active_member() then raise exception 'Active membership required'; end if;
  select jsonb_build_object(
    'month',date_trunc('month',p_month)::date,
    'monthly_fee',(select monthly_fee from club_settings where id=true),
    'paid_members',coalesce((select jsonb_agg(jsonb_build_object('name',p.full_name,'amount',d.amount,'paid_at',coalesce(d.paid_at,d.created_at),'is_test_data',d.is_test_data) order by p.full_name) from monthly_dues d join profiles p on p.id=d.member_id where d.month=date_trunc('month',p_month)::date and d.status='paid' and (not d.is_test_data or public.is_main_admin())),'[]'::jsonb),
    'unpaid_members',coalesce((select jsonb_agg(jsonb_build_object('name',p.full_name,'amount',coalesce(d.amount,s.monthly_fee,500),'status',coalesce(d.status,'due'),'is_test_data',coalesce(d.is_test_data,false)) order by p.full_name) from profiles p left join monthly_dues d on d.member_id=p.id and d.month=date_trunc('month',p_month)::date and (not d.is_test_data or public.is_main_admin()) cross join (select monthly_fee from club_settings where id=true) s where p.membership_status='active' and coalesce(d.status,'due')<>'paid'),'[]'::jsonb),
    'total_collected',coalesce((select sum(amount) from monthly_dues where status='paid' and (not is_test_data or public.is_main_admin())),0),
    'approved_spend',coalesce((select sum(amount) from expense_requests where status='approved' and (not is_test_data or public.is_main_admin())),0),
    'fund_balance',coalesce((select sum(amount) from monthly_dues where status='paid' and (not is_test_data or public.is_main_admin())),0)-coalesce((select sum(amount) from expense_requests where status='approved' and (not is_test_data or public.is_main_admin())),0),
    'approved_expenses',coalesce((select jsonb_agg(jsonb_build_object('item',e.item,'category',e.category,'details',e.details,'amount',e.amount,'date',e.occurred_on,'person',p.full_name,'is_test_data',e.is_test_data) order by e.occurred_on desc,e.created_at desc) from expense_requests e join profiles p on p.id=e.requested_by where e.status='approved' and (not e.is_test_data or public.is_main_admin())),'[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function public.get_club_dashboard_summary(date) from public,anon;
revoke all on function public.get_club_finance_details(date) from public,anon;
grant execute on function public.get_club_dashboard_summary(date) to authenticated;
grant execute on function public.get_club_finance_details(date) to authenticated;

create or replace function public.get_club_recent_activity(p_limit integer default 5)
returns table (id text,kind text,description text,person text,amount integer,status text,happened_at timestamptz)
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_member() then raise exception 'Active membership required'; end if;
  return query
  select ledger.id,ledger.kind,ledger.description,ledger.person,ledger.amount,ledger.status,ledger.happened_at
  from (
    select d.id::text as id,'income'::text as kind,
      (case when d.is_test_data then '🧪 [TEST] ' else '' end || 'মাসিক চাঁদা · ' || to_char(d.month,'TMMonth YYYY')) as description,
      p.full_name as person,d.amount,'পরিশোধিত'::text as status,coalesce(d.paid_at,d.created_at) as happened_at
    from monthly_dues d join profiles p on p.id=d.member_id
    where d.status='paid' and (not d.is_test_data or public.is_main_admin())
    union all
    select e.id::text,'expense'::text,e.item,p.full_name,e.amount,
      case when e.status='approved' then 'অনুমোদিত' else 'যাচাই বাকি' end::text,coalesce(e.decided_at,e.created_at)
    from expense_requests e join profiles p on p.id=e.requested_by
    where e.status in ('approved','pending') and (not e.is_test_data or public.is_main_admin())
  ) ledger order by ledger.happened_at desc limit greatest(1,least(coalesce(p_limit,5),10));
end $$;
revoke all on function public.get_club_recent_activity(integer) from public,anon;
grant execute on function public.get_club_recent_activity(integer) to authenticated;

create or replace function public.decide_dues_payment(p_dues_id uuid,p_approve boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_admin() then raise exception 'admin access required'; end if;
  if exists(select 1 from public.monthly_dues where id=p_dues_id and is_test_data) and not public.is_main_admin() then
    raise exception 'Only the Main Admin can review test dues';
  end if;
  update public.monthly_dues set status=case when p_approve then 'paid' else 'rejected' end,
    paid_at=case when p_approve then now() else null end,verified_by=auth.uid(),verified_at=now()
  where id=p_dues_id and status='pending';
  if not found then raise exception 'payment is not pending'; end if;
end $$;
revoke all on function public.decide_dues_payment(uuid,boolean) from public,anon;
grant execute on function public.decide_dues_payment(uuid,boolean) to authenticated;

create or replace function public.decide_expense(p_expense_id uuid,p_status text,p_note text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_active_admin() then raise exception 'admin access required'; end if;
  if p_status not in ('approved','rejected') then raise exception 'invalid decision'; end if;
  if exists(select 1 from public.expense_requests where id=p_expense_id and is_test_data) and not public.is_main_admin() then
    raise exception 'Only the Main Admin can review test expenses';
  end if;
  update public.expense_requests set status=p_status,decided_by=auth.uid(),decided_at=now(),decision_note=nullif(trim(p_note),'')
  where id=p_expense_id and status='pending';
  if not found then raise exception 'expense request is not pending'; end if;
end $$;
revoke all on function public.decide_expense(uuid,text,text) from public,anon;
grant execute on function public.decide_expense(uuid,text,text) to authenticated;

create or replace function public.get_tournament_lottery(p_tournament_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare draw_row public.club_tournament_draws%rowtype; result jsonb;
begin
  if not public.is_active_member() then raise exception 'Active membership required'; end if;
  if exists(select 1 from public.club_tournaments where id=p_tournament_id and is_test_data) and not public.is_main_admin() then return null; end if;
  select * into draw_row from public.club_tournament_draws where tournament_id=p_tournament_id;
  if not found then return null; end if;
  select jsonb_build_object(
    'drawn_at',draw_row.drawn_at,
    'pool_a',coalesce((select jsonb_agg(jsonb_build_object('name',p.full_name,'id',e.id) order by de.pool_order) from public.club_tournament_draw_entries de join public.club_tournament_entries e on e.id=de.entry_id join public.profiles p on p.id=e.player_id where de.draw_id=draw_row.id and de.pool='A'),'[]'::jsonb),
    'pool_b',coalesce((select jsonb_agg(jsonb_build_object('name',p.full_name,'id',e.id) order by de.pool_order) from public.club_tournament_draw_entries de join public.club_tournament_entries e on e.id=de.entry_id join public.profiles p on p.id=e.player_id where de.draw_id=draw_row.id and de.pool='B'),'[]'::jsonb),
    'pairs',coalesce((select jsonb_agg(jsonb_build_object('number',cp.pair_number,'side_a',pa.full_name,'side_b',pb.full_name,'side_a_entry_id',cp.side_a_entry_id,'side_b_entry_id',cp.side_b_entry_id) order by cp.pair_number) from public.club_tournament_pairs cp join public.club_tournament_entries ea on ea.id=cp.side_a_entry_id join public.profiles pa on pa.id=ea.player_id left join public.club_tournament_entries eb on eb.id=cp.side_b_entry_id left join public.profiles pb on pb.id=eb.player_id where cp.draw_id=draw_row.id),'[]'::jsonb)
  ) into result;
  return result;
end $$;
revoke all on function public.get_tournament_lottery(uuid) from public,anon;
grant execute on function public.get_tournament_lottery(uuid) to authenticated;
