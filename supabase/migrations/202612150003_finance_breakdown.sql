-- Public-to-active-members financial breakdown. Payment references stay private.
create or replace function public.get_club_dashboard_summary(p_month date default date_trunc('month', now())::date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare result jsonb;
begin
  if not public.is_active_member() then raise exception 'Active membership required'; end if;

  select jsonb_build_object(
    'active_members', (select count(*) from profiles where membership_status = 'active'),
    'paid_count', (select count(*) from monthly_dues where month = date_trunc('month', p_month)::date and status = 'paid'),
    'paid_total', coalesce((select sum(amount) from monthly_dues where month = date_trunc('month', p_month)::date and status = 'paid'), 0),
    'due_count', (select count(*) from profiles p left join monthly_dues d on d.member_id = p.id and d.month = date_trunc('month', p_month)::date where p.membership_status = 'active' and coalesce(d.status, 'due') <> 'paid'),
    'pending_expenses', (select count(*) from expense_requests where status = 'pending'),
    'pending_dues', (select count(*) from monthly_dues where month = date_trunc('month', p_month)::date and status = 'pending' and public.is_active_admin()),
    'pending_members', (select count(*) from profiles where membership_status = 'pending' and public.is_active_admin()),
    'monthly_fee', (select monthly_fee from club_settings where id = true),
    'total_collected', coalesce((select sum(amount) from monthly_dues where status = 'paid'), 0),
    'approved_spend', coalesce((select sum(amount) from expense_requests where status = 'approved'), 0),
    'fund_balance', coalesce((select sum(amount) from monthly_dues where status = 'paid'), 0) - coalesce((select sum(amount) from expense_requests where status = 'approved'), 0)
  ) into result;
  return result;
end;
$$;

create or replace function public.get_club_finance_details(p_month date default date_trunc('month', now())::date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare result jsonb;
begin
  if not public.is_active_member() then raise exception 'Active membership required'; end if;

  select jsonb_build_object(
    'month', date_trunc('month', p_month)::date,
    'monthly_fee', (select monthly_fee from club_settings where id = true),
    'paid_members', coalesce((
      select jsonb_agg(jsonb_build_object('name', p.full_name, 'amount', d.amount, 'paid_at', coalesce(d.paid_at, d.created_at)) order by p.full_name)
      from monthly_dues d join profiles p on p.id = d.member_id
      where d.month = date_trunc('month', p_month)::date and d.status = 'paid'
    ), '[]'::jsonb),
    'unpaid_members', coalesce((
      select jsonb_agg(jsonb_build_object('name', p.full_name, 'amount', coalesce(d.amount, s.monthly_fee, 500), 'status', coalesce(d.status, 'due')) order by p.full_name)
      from profiles p left join monthly_dues d on d.member_id = p.id and d.month = date_trunc('month', p_month)::date
      cross join (select monthly_fee from club_settings where id = true) s
      where p.membership_status = 'active' and coalesce(d.status, 'due') <> 'paid'
    ), '[]'::jsonb),
    'total_collected', coalesce((select sum(amount) from monthly_dues where status = 'paid'), 0),
    'approved_spend', coalesce((select sum(amount) from expense_requests where status = 'approved'), 0),
    'fund_balance', coalesce((select sum(amount) from monthly_dues where status = 'paid'), 0) - coalesce((select sum(amount) from expense_requests where status = 'approved'), 0),
    'approved_expenses', coalesce((
      select jsonb_agg(jsonb_build_object('item', e.item, 'category', e.category, 'details', e.details, 'amount', e.amount, 'date', e.occurred_on, 'person', p.full_name) order by e.occurred_on desc, e.created_at desc)
      from expense_requests e join profiles p on p.id = e.requested_by where e.status = 'approved'
    ), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

revoke all on function public.get_club_dashboard_summary(date) from public, anon;
revoke all on function public.get_club_finance_details(date) from public, anon;
grant execute on function public.get_club_dashboard_summary(date) to authenticated;
grant execute on function public.get_club_finance_details(date) to authenticated;
