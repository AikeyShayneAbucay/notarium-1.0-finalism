-- ============================================================================
-- NOTARIX: AUTOMATIC REAL-TIME APPOINTMENT NOTIFICATIONS FOR ADMIN & STAFF
-- Migration: 20261130020000_appointment_notifications_trigger.sql
-- Description:
--   Guarantees that whenever an appointment is created or cancelled by a client,
--   both Admin and Staff profiles immediately receive a persistent notification
--   in public.notifications, triggering Supabase Realtime in 0ms.
-- ============================================================================

-- 1. TRIGGER FUNCTION FOR NEW APPOINTMENT NOTIFICATIONS
create or replace function public.handle_appointment_inserted_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_title text := 'New Appointment Request';
  v_msg text;
  v_time_12h text;
  v_hour int;
  v_min int;
  v_ampm text;
begin
  -- Format 12-hour human readable time
  v_hour := extract(hour from new.appointment_time)::int;
  v_min := extract(minute from new.appointment_time)::int;
  if v_hour >= 12 then
    v_ampm := 'PM';
    if v_hour > 12 then v_hour := v_hour - 12; end if;
  else
    v_ampm := 'AM';
    if v_hour = 0 then v_hour := 12; end if;
  end if;
  v_time_12h := v_hour || ':' || lpad(v_min::text, 2, '0') || ' ' || v_ampm;

  v_msg := 'New appointment request from ' || coalesce(new.client_name, 'Client') || ' (' || coalesce(new.reference_no, 'Ref') || ') for ' || coalesce(new.document_type, 'Notarial Service') || ' on ' || to_char(new.appointment_date, 'Mon DD, YYYY') || ' at ' || v_time_12h || '. Contact: ' || coalesce(new.contact_number, 'N/A') || '.';

  -- Notify every Admin and Staff user profile
  for r in (
    select auth_user_id, role
    from public.profiles
    where auth_user_id is not null
      and lower(coalesce(role, '')) in ('admin', 'staff', 'secretary')
  ) loop
    -- Deduplication: prevent duplicate record if frontend or client already created it
    if not exists (
      select 1 from public.notifications
      where user_id = r.auth_user_id
        and related_appointment_id = new.id
        and notification_type = 'appointment_submitted'
    ) then
      insert into public.notifications (
        user_id,
        title,
        message,
        notification_type,
        related_appointment_id,
        is_read,
        created_at
      ) values (
        r.auth_user_id,
        v_title,
        v_msg,
        'appointment_submitted',
        new.id,
        false,
        now()
      );
    end if;
  end loop;

  return new;
end;
$$;

-- Drop trigger if already exists and recreate
drop trigger if exists trg_appointment_inserted_notify on public.appointments;
create trigger trg_appointment_inserted_notify
  after insert on public.appointments
  for each row
  execute function public.handle_appointment_inserted_notify();


-- 2. TRIGGER FUNCTION FOR APPOINTMENT CANCELLATION NOTIFICATIONS
create or replace function public.handle_appointment_cancelled_notify()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  v_title text := 'Appointment Cancelled by Client';
  v_msg text;
begin
  if new.status = 'Cancelled' and (old.status is distinct from 'Cancelled') then
    v_msg := 'Client ' || coalesce(new.client_name, 'Client') || ' has cancelled appointment ' || coalesce(new.reference_no, '') || '.' || case when coalesce(new.remarks, '') <> '' then ' Reason: ' || new.remarks else '' end;
    
    for r in (
      select auth_user_id, role
      from public.profiles
      where auth_user_id is not null
        and lower(coalesce(role, '')) in ('admin', 'staff', 'secretary')
    ) loop
      if not exists (
        select 1 from public.notifications
        where user_id = r.auth_user_id
          and related_appointment_id = new.id
          and notification_type = 'appointment_cancelled'
      ) then
        insert into public.notifications (
          user_id,
          title,
          message,
          notification_type,
          related_appointment_id,
          is_read,
          created_at
        ) values (
          r.auth_user_id,
          v_title,
          v_msg,
          'appointment_cancelled',
          new.id,
          false,
          now()
        );
      end if;
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_appointment_cancelled_notify on public.appointments;
create trigger trg_appointment_cancelled_notify
  after update on public.appointments
  for each row
  execute function public.handle_appointment_cancelled_notify();
