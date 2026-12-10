-- ============================================================================
-- Aloca v0.1.0 - Schema Inicial (PostgreSQL / Supabase)
-- Controle de Equipamentos em Eventos com Rastreamento Multi-Local
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. Equipamentos (Modelo Híbrido: Único por patrimônio/série ou Lote)
-- ----------------------------------------------------------------------------
create table if not exists public.equipments (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  category text not null default 'Outros',
  tracking_type text not null check (tracking_type in ('unique', 'bulk')),
  serial_number text,
  total_quantity integer not null default 1 check (total_quantity >= 1),
  status text not null default 'available' check (status in ('available', 'maintenance', 'retired')),
  brand text,
  model text,
  base_location text not null default 'Depósito Central',
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint equipments_unique_qty_check check (
    (tracking_type = 'unique' and total_quantity = 1) or
    (tracking_type = 'bulk' and total_quantity >= 1)
  )
);

create index if not exists idx_equipments_status on public.equipments (status);
create index if not exists idx_equipments_category on public.equipments (category);
create index if not exists idx_equipments_tracking_type on public.equipments (tracking_type);

-- ----------------------------------------------------------------------------
-- 2. Eventos
-- ----------------------------------------------------------------------------
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  client_name text,
  venue_name text not null,
  start_date timestamptz not null,
  end_date timestamptz not null,
  status text not null default 'planned' check (status in ('planned', 'active', 'completed', 'cancelled')),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint events_date_range_check check (end_date >= start_date)
);

create index if not exists idx_events_status on public.events (status);
create index if not exists idx_events_dates on public.events (start_date, end_date);

-- ----------------------------------------------------------------------------
-- 3. Locais / Setores dentro de cada Evento
-- ----------------------------------------------------------------------------
create table if not exists public.event_locations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null,
  description text,
  responsible_person text,
  created_at timestamptz not null default now(),
  constraint event_locations_unique_name_per_event unique (event_id, name)
);

create index if not exists idx_event_locations_event_id on public.event_locations (event_id);

-- ----------------------------------------------------------------------------
-- 4. Alocações Ativas e Devolvidas de Equipamentos em Eventos e Locais
-- ----------------------------------------------------------------------------
create table if not exists public.allocations (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipments(id) on delete restrict,
  event_id uuid not null references public.events(id) on delete cascade,
  current_location_id uuid not null references public.event_locations(id) on delete restrict,
  quantity integer not null default 1 check (quantity >= 1),
  status text not null default 'allocated' check (status in ('allocated', 'returned')),
  assigned_by text,
  notes text,
  allocated_at timestamptz not null default now(),
  returned_at timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists idx_allocations_equipment_status on public.allocations (equipment_id, status);
create index if not exists idx_allocations_event_status on public.allocations (event_id, status);
create index if not exists idx_allocations_location_status on public.allocations (current_location_id, status);

-- ----------------------------------------------------------------------------
-- 5. Histórico Imutável de Movimentações (Auditoria & Rastreabilidade)
-- ----------------------------------------------------------------------------
create table if not exists public.movement_logs (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipments(id) on delete cascade,
  action text not null check (action in ('allocate', 'move_location', 'transfer_event', 'return', 'status_change')),
  quantity integer not null default 1 check (quantity >= 1),
  from_event_id uuid references public.events(id) on delete set null,
  from_location_id uuid references public.event_locations(id) on delete set null,
  to_event_id uuid references public.events(id) on delete set null,
  to_location_id uuid references public.event_locations(id) on delete set null,
  performed_by text not null default 'Operador',
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists idx_movement_logs_equipment on public.movement_logs (equipment_id, created_at desc);
create index if not exists idx_movement_logs_created_at on public.movement_logs (created_at desc);
create index if not exists idx_movement_logs_to_event on public.movement_logs (to_event_id);
create index if not exists idx_movement_logs_from_event on public.movement_logs (from_event_id);
create index if not exists idx_movement_logs_to_location on public.movement_logs (to_location_id);
create index if not exists idx_movement_logs_from_location on public.movement_logs (from_location_id);

-- ----------------------------------------------------------------------------
-- 6. Trigger para updated_at automático (com search_path fixo por segurança)
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_equipments_updated_at on public.equipments;
create trigger trg_equipments_updated_at
  before update on public.equipments
  for each row execute function public.set_updated_at();

drop trigger if exists trg_events_updated_at on public.events;
create trigger trg_events_updated_at
  before update on public.events
  for each row execute function public.set_updated_at();

drop trigger if exists trg_allocations_updated_at on public.allocations;
create trigger trg_allocations_updated_at
  before update on public.allocations
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 7. Permissões de Data API & Row Level Security (RLS)
-- Para operação inicial sem login (quando adicionar Auth, restringir a TO authenticated).
-- ----------------------------------------------------------------------------
grant select, insert, update, delete on table
  public.equipments,
  public.events,
  public.event_locations,
  public.allocations,
  public.movement_logs
to anon, authenticated;

alter table public.equipments enable row level security;
alter table public.events enable row level security;
alter table public.event_locations enable row level security;
alter table public.allocations enable row level security;
alter table public.movement_logs enable row level security;

drop policy if exists "aloca_full_access_equipments" on public.equipments;
create policy "aloca_full_access_equipments"
  on public.equipments for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "aloca_full_access_events" on public.events;
create policy "aloca_full_access_events"
  on public.events for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "aloca_full_access_event_locations" on public.event_locations;
create policy "aloca_full_access_event_locations"
  on public.event_locations for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "aloca_full_access_allocations" on public.allocations;
create policy "aloca_full_access_allocations"
  on public.allocations for all to anon, authenticated
  using (true) with check (true);

drop policy if exists "aloca_full_access_movement_logs" on public.movement_logs;
create policy "aloca_full_access_movement_logs"
  on public.movement_logs for all to anon, authenticated
  using (true) with check (true);
