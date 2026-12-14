-- Safe aggregate dashboard data for active members. Individual dues and payment
-- references remain protected by the existing row-level security policies.
create or replace function public.get_club_dashboard_summary(p_month date default date_trunc('month', now())::date)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  result jsonb;
begin
  if not public.is_active_member() then
    raise exception 'Active membership required';
  end if;

  select jsonb_build_object(
    'active_members', (select count(*) from profiles where membership_status = 'active'),
    'paid_count', (select count(*) from monthly_dues where month = date_trunc('month', p_month)::date and status = 'paid'),
    'paid_total', coalesce((select sum(amount) from monthly_dues where month = date_trunc('month', p_month)::date and status = 'paid'), 0),
    'due_count', (select count(*) from monthly_dues where month = date_trunc('month', p_month)::date and status in ('due','pending','rejected')),
    'pending_expenses', (select count(*) from expense_requests where status = 'pending'),
    'pending_dues', (select count(*) from monthly_dues where month = date_trunc('month', p_month)::date and status = 'pending' and public.is_active_admin()),
    'pending_members', (select count(*) from profiles where membership_status = 'pending' and public.is_active_admin()),
    'monthly_fee', (select monthly_fee from club_settings where id = true),
    'fund_balance',
      coalesce((select sum(amount) from monthly_dues where status = 'paid'), 0)
      - coalesce((select sum(amount) from expense_requests where status = 'approved'), 0)
  ) into result;

  return result;
end;
$$;

revoke all on function public.get_club_dashboard_summary(date) from public, anon;
grant execute on function public.get_club_dashboard_summary(date) to authenticated;
