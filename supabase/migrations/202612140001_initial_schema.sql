-- GDFA Badminton Club: profiles, monthly dues, expense approvals and security.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '', phone text not null default '',
  role text not null default 'member' check (role in ('member','admin','main_admin')),
  membership_status text not null default 'pending' check (membership_status in ('pending','active','inactive')),
  joined_at timestamptz not null default now(), created_at timestamptz not null default now()
);

create table if not exists public.monthly_dues (
  id uuid primary key default gen_random_uuid(), member_id uuid not null references public.profiles(id) on delete cascade,
  month date not null, amount integer not null default 500 check (amount > 0),
  status text not null default 'due' check (status in ('due','pending','paid','rejected')),
  payment_method text, transaction_reference text, member_note text,
  paid_at timestamptz, verified_by uuid references public.profiles(id) on delete set null,
  verified_at timestamptz, created_at timestamptz not null default now(), unique (member_id, month)
);

create table if not exists public.expense_requests (
  id uuid primary key default gen_random_uuid(), item text not null check (length(trim(item)) between 2 and 160),
  amount integer not null check (amount > 0), category text not null default 'খেলার সরঞ্জাম', details text not null default '',
  occurred_on date not null default current_date, receipt_path text,
  requested_by uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  decided_by uuid references public.profiles(id) on delete set null, decided_at timestamptz, decision_note text,
  created_at timestamptz not null default now()
);

create table if not exists public.club_settings (
  id boolean primary key default true check (id), monthly_fee integer not null default 500 check (monthly_fee > 0),
  due_day integer not null default 5 check (due_day between 1 and 28), bkash_number text not null default '',
  nagad_number text not null default '', rocket_number text not null default '', reminder_enabled boolean not null default true,
  updated_by uuid references public.profiles(id) on delete set null, updated_at timestamptz not null default now()
);
insert into public.club_settings (id) values (true) on conflict (id) do nothing;

create table if not exists public.audit_log (
  id bigint generated always as identity primary key, actor_id uuid references public.profiles(id) on delete set null,
  action text not null, table_name text not null, record_id text not null, old_data jsonb, new_data jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.is_active_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and membership_status = 'active' and role in ('admin','main_admin')) $$;
create or replace function public.is_main_admin() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and membership_status = 'active' and role = 'main_admin') $$;
create or replace function public.is_active_member() returns boolean
language sql stable security definer set search_path = public
as $$ select exists (select 1 from public.profiles where id = auth.uid() and membership_status = 'active') $$;

create or replace function public.create_profile_for_new_user() returns trigger
language plpgsql security definer set search_path = public
as $$ begin
  insert into public.profiles (id, full_name, phone)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name',''), coalesce(new.raw_user_meta_data ->> 'phone',''))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile after insert on auth.users for each row execute function public.create_profile_for_new_user();

create or replace function public.log_sensitive_change() returns trigger
language plpgsql security definer set search_path = public
as $$ declare old_value jsonb; new_value jsonb; id_value text;
begin
  if tg_op = 'INSERT' then old_value := null; new_value := to_jsonb(new); id_value := coalesce(to_jsonb(new)->>'id',to_jsonb(new)->>'member_id');
  elsif tg_op = 'UPDATE' then old_value := to_jsonb(old); new_value := to_jsonb(new); id_value := coalesce(to_jsonb(new)->>'id',to_jsonb(new)->>'member_id');
  else old_value := to_jsonb(old); new_value := null; id_value := coalesce(to_jsonb(old)->>'id',to_jsonb(old)->>'member_id'); end if;
  insert into public.audit_log(actor_id,action,table_name,record_id,old_data,new_data)
  values(auth.uid(),lower(tg_op),tg_table_name,id_value,old_value,new_value);
  if tg_op = 'DELETE' then return old; else return new; end if;
end $$;
create trigger audit_expense_changes after insert or update or delete on public.expense_requests for each row execute function public.log_sensitive_change();
create trigger audit_dues_changes after insert or update or delete on public.monthly_dues for each row execute function public.log_sensitive_change();
create trigger audit_profile_changes after insert or update or delete on public.profiles for each row execute function public.log_sensitive_change();

create or replace function public.protect_profile_privileges() returns trigger
language plpgsql security definer set search_path = public
as $$ begin
  if not public.is_main_admin() and (new.role is distinct from old.role or new.membership_status is distinct from old.membership_status) then
    raise exception 'only the main admin can change roles or membership status';
  end if;
  return new;
end $$;
create trigger protect_profile_privileges before update on public.profiles for each row execute function public.protect_profile_privileges();

create or replace function public.protect_dues_submission() returns trigger
language plpgsql security definer set search_path = public
as $$ begin
  if not public.is_active_admin() and auth.uid() is not null then
    if new.member_id is distinct from old.member_id or new.month is distinct from old.month or new.amount is distinct from old.amount
      or new.status <> 'pending' or old.status not in ('due','rejected') then
      raise exception 'members may only submit a pending payment for their own dues';
    end if;
    new.paid_at := null; new.verified_by := null; new.verified_at := null;
  end if;
  return new;
end $$;
create trigger protect_dues_submission before update on public.monthly_dues for each row execute function public.protect_dues_submission();

create or replace function public.generate_monthly_dues(p_month date default date_trunc('month',now())::date) returns integer
language plpgsql security definer set search_path = public
as $$ declare added integer;
begin
  if not public.is_active_admin() then raise exception 'admin access required'; end if;
  insert into public.monthly_dues(member_id,month,amount)
  select id,date_trunc('month',p_month)::date,(select monthly_fee from public.club_settings where id=true)
  from public.profiles where membership_status='active' on conflict(member_id,month) do nothing;
  get diagnostics added = row_count; return added;
end $$;

create or replace function public.submit_dues_payment(p_dues_id uuid,p_method text,p_reference text default '',p_note text default '') returns void
language plpgsql security definer set search_path = public
as $$ begin
  update public.monthly_dues set status='pending', payment_method=nullif(trim(p_method),''),
    transaction_reference=nullif(trim(p_reference),''), member_note=nullif(trim(p_note),'')
  where id=p_dues_id and member_id=auth.uid() and status in ('due','rejected') and exists(select 1 from public.profiles where id=auth.uid() and membership_status='active');
  if not found then raise exception 'dues item not found or cannot be submitted'; end if;
end $$;

create or replace function public.decide_dues_payment(p_dues_id uuid,p_approve boolean) returns void
language plpgsql security definer set search_path = public
as $$ begin
  if not public.is_active_admin() then raise exception 'admin access required'; end if;
  update public.monthly_dues set status=case when p_approve then 'paid' else 'rejected' end,
    paid_at=case when p_approve then now() else null end, verified_by=auth.uid(), verified_at=now()
  where id=p_dues_id and status='pending';
  if not found then raise exception 'payment is not pending'; end if;
end $$;

create or replace function public.decide_expense(p_expense_id uuid,p_status text,p_note text default '') returns void
language plpgsql security definer set search_path = public
as $$ begin
  if not public.is_active_admin() then raise exception 'admin access required'; end if;
  if p_status not in ('approved','rejected') then raise exception 'invalid decision'; end if;
  update public.expense_requests set status=p_status, decided_by=auth.uid(), decided_at=now(), decision_note=nullif(trim(p_note),'')
  where id=p_expense_id and status='pending';
  if not found then raise exception 'expense request is not pending'; end if;
end $$;

alter table public.profiles enable row level security;
alter table public.monthly_dues enable row level security;
alter table public.expense_requests enable row level security;
alter table public.club_settings enable row level security;
alter table public.audit_log enable row level security;
create policy "profiles visible to self and admins" on public.profiles for select to authenticated using(id=auth.uid() or public.is_active_admin());
create policy "active members see the club directory" on public.profiles for select to authenticated using(membership_status='active' and public.is_active_member());
create policy "members update own basic profile" on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid());
create policy "main admin manages profiles" on public.profiles for update to authenticated using(public.is_main_admin()) with check(public.is_main_admin());
create policy "members and admins read dues" on public.monthly_dues for select to authenticated using(member_id=auth.uid() or public.is_active_admin());
create policy "members submit payment" on public.monthly_dues for update to authenticated using(member_id=auth.uid() and status in ('due','rejected') and public.is_active_member()) with check(member_id=auth.uid() and status='pending' and public.is_active_member());
create policy "owners and admins read expenses" on public.expense_requests for select to authenticated using(requested_by=auth.uid() or public.is_active_admin());
create policy "active members read the club ledger" on public.expense_requests for select to authenticated using(public.is_active_member());
create policy "active members submit expense" on public.expense_requests for insert to authenticated with check(requested_by=auth.uid() and status='pending' and decided_by is null and exists(select 1 from public.profiles where id=auth.uid() and membership_status='active'));
create policy "signed in read settings" on public.club_settings for select to authenticated using(true);
create policy "main admin updates settings" on public.club_settings for update to authenticated using(public.is_main_admin()) with check(public.is_main_admin());
create policy "main admin reads audit" on public.audit_log for select to authenticated using(public.is_main_admin());

revoke all on function public.generate_monthly_dues(date) from public,anon;
revoke all on function public.submit_dues_payment(uuid,text,text,text) from public,anon;
revoke all on function public.decide_dues_payment(uuid,boolean) from public,anon;
revoke all on function public.decide_expense(uuid,text,text) from public,anon;
grant execute on function public.generate_monthly_dues(date) to authenticated;
grant execute on function public.submit_dues_payment(uuid,text,text,text) to authenticated;
grant execute on function public.decide_dues_payment(uuid,boolean) to authenticated;
grant execute on function public.decide_expense(uuid,text,text) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('club-receipts','club-receipts',false,5242880,array['image/jpeg','image/png','application/pdf'])
on conflict(id) do update set public=false,file_size_limit=5242880;
create policy "members upload receipts to own folder" on storage.objects for insert to authenticated
with check(bucket_id='club-receipts' and (storage.foldername(name))[1]=auth.uid()::text and public.is_active_member());
create policy "owners and admins view receipts" on storage.objects for select to authenticated
using(bucket_id='club-receipts' and ((storage.foldername(name))[1]=auth.uid()::text or public.is_active_admin()));
