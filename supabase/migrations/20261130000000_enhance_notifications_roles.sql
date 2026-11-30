-- ============================================================================
-- NOTARIX — Role-Based Notification Enhancements
-- Adds metadata columns for audit/actor tracking & event context
-- ============================================================================

-- 1. Add extra columns to notifications if they don't already exist
alter table public.notifications
  add column if not exists recipient_role text default null,
  add column if not exists actor_user_id uuid default null,
  add column if not exists actor_name text default null,
  add column if not exists actor_role text default null,
  add column if not exists event_details jsonb default null;

-- 2. Enhanced create_client_notification RPC
create or replace function public.create_client_notification(
  p_user_id uuid,
  p_title text,
  p_message text,
  p_type text,
  p_appointment_id bigint default null,
  p_document_request_id bigint default null,
  p_recipient_role text default null,
  p_actor_user_id uuid default null,
  p_actor_name text default null,
  p_actor_role text default null,
  p_event_details jsonb default null
)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id bigint;
begin
  insert into public.notifications (
    user_id,
    title,
    message,
    notification_type,
    related_appointment_id,
    related_document_request_id,
    is_read,
    recipient_role,
    actor_user_id,
    actor_name,
    actor_role,
    event_details,
    created_at
  ) values (
    p_user_id,
    p_title,
    p_message,
    p_type,
    p_appointment_id,
    p_document_request_id,
    false,
    p_recipient_role,
    p_actor_user_id,
    p_actor_name,
    p_actor_role,
    p_event_details,
    now()
  ) returning id into v_id;

  return v_id;
end;
$$;
