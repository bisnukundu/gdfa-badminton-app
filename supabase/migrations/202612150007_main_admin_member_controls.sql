-- Main Admin may correct a member's basic profile and remove only an
-- unapproved signup with no financial, tournament, or schedule history.
create or replace function public.main_admin_update_member(p_member_id uuid,p_full_name text,p_phone text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_main_admin() then raise exception 'Main admin access required'; end if;
  if p_member_id is null or length(trim(coalesce(p_full_name,''))) not between 2 and 100 then
    raise exception 'Name must contain 2 to 100 characters';
  end if;
  if length(trim(coalesce(p_phone,''))) > 24 then raise exception 'Phone number is too long'; end if;
  update public.profiles set full_name=trim(p_full_name),phone=trim(coalesce(p_phone,'')) where id=p_member_id;
  if not found then raise exception 'Member not found'; end if;
end;
$$;

create or replace function public.main_admin_delete_pending_member(p_member_id uuid)
returns void
language plpgsql security definer set search_path = public
as $$
declare member_state text;
begin
  if not public.is_main_admin() then raise exception 'Main admin access required'; end if;
  if p_member_id is null or p_member_id=auth.uid() then raise exception 'You cannot delete your own account'; end if;
  select membership_status into member_state from public.profiles where id=p_member_id for update;
  if not found then raise exception 'Member not found'; end if;
  if member_state not in ('pending','inactive') then raise exception 'Only pending or inactive members with no history can be deleted; deactivate active members to preserve history'; end if;
  if exists(select 1 from public.monthly_dues where member_id=p_member_id)
     or exists(select 1 from public.expense_requests where requested_by=p_member_id)
     or exists(select 1 from public.club_tournament_entries where player_id=p_member_id)
     or exists(select 1 from public.club_tournaments where created_by=p_member_id)
     or exists(select 1 from public.club_tournament_draws where drawn_by=p_member_id)
     or exists(select 1 from public.play_schedule_proposals where created_by=p_member_id)
     or exists(select 1 from public.play_schedule_votes where member_id=p_member_id) then
    raise exception 'This signup already has club history and cannot be permanently deleted';
  end if;
  -- Removing the Auth user cascades to profiles and invalidates their sessions.
  delete from auth.users where id=p_member_id;
  if not found then raise exception 'Auth account not found'; end if;
  -- Avoid retaining a deleted applicant's personal details in profile audit rows.
  delete from public.audit_log where actor_id=p_member_id or (table_name='profiles' and record_id=p_member_id::text);
end;
$$;

revoke all on function public.main_admin_update_member(uuid,text,text) from public,anon;
revoke all on function public.main_admin_delete_pending_member(uuid) from public,anon;
grant execute on function public.main_admin_update_member(uuid,text,text) to authenticated;
grant execute on function public.main_admin_delete_pending_member(uuid) to authenticated;
