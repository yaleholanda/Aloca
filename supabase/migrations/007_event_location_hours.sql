-- ============================================================================
-- Aloca v0.2.2 - Horários específicos de funcionamento nos locais de eventos
-- ============================================================================

alter table public.event_locations
  add column if not exists operating_start_time text,
  add column if not exists operating_end_time text,
  add column if not exists operating_hours_notes text;

alter table public.event_locations
  drop constraint if exists event_locations_operating_start_time_check;
alter table public.event_locations
  add constraint event_locations_operating_start_time_check check (
    operating_start_time is null
    or operating_start_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  );

alter table public.event_locations
  drop constraint if exists event_locations_operating_end_time_check;
alter table public.event_locations
  add constraint event_locations_operating_end_time_check check (
    operating_end_time is null
    or operating_end_time ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  );
