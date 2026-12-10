-- ============================================================================
-- Aloca v0.2.2 - Movimentações Agendadas de Equipamentos dentro de Eventos
-- ============================================================================

create table if not exists public.scheduled_moves (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  event_id uuid not null references public.events(id) on delete cascade,
  allocation_id uuid references public.allocations(id) on delete set null,
  equipment_id uuid not null references public.equipments(id) on delete cascade,
  from_location_id uuid not null references public.event_locations(id) on delete restrict,
  to_location_id uuid not null references public.event_locations(id) on delete restrict,
  quantity integer not null default 1 check (quantity >= 1),
  scheduled_for timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'executed', 'cancelled')),
  scheduled_by text not null default 'Operador',
  executed_at timestamptz,
  executed_by text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint scheduled_moves_diff_locations check (from_location_id <> to_location_id)
);

create index if not exists idx_scheduled_moves_company_status
  on public.scheduled_moves (company_id, status, scheduled_for asc);
create index if not exists idx_scheduled_moves_event_status
  on public.scheduled_moves (event_id, status, scheduled_for asc);
create index if not exists idx_scheduled_moves_allocation
  on public.scheduled_moves (allocation_id, status);
create index if not exists idx_scheduled_moves_equipment
  on public.scheduled_moves (equipment_id);
create index if not exists idx_scheduled_moves_from_location
  on public.scheduled_moves (from_location_id);
create index if not exists idx_scheduled_moves_to_location
  on public.scheduled_moves (to_location_id);

drop trigger if exists trg_scheduled_moves_updated_at on public.scheduled_moves;
create trigger trg_scheduled_moves_updated_at
  before update on public.scheduled_moves
  for each row execute function public.set_updated_at();

revoke all on table public.scheduled_moves from anon;
grant select, insert, update, delete on table public.scheduled_moves to authenticated;

alter table public.scheduled_moves enable row level security;

drop policy if exists "scheduled_moves_select" on public.scheduled_moves;
create policy "scheduled_moves_select" on public.scheduled_moves
  for select to authenticated
  using ((select private.is_company_member(company_id)));

drop policy if exists "scheduled_moves_insert" on public.scheduled_moves;
create policy "scheduled_moves_insert" on public.scheduled_moves
  for insert to authenticated
  with check ((select private.has_company_role(company_id, array['admin', 'supervisor'])));

drop policy if exists "scheduled_moves_update" on public.scheduled_moves;
create policy "scheduled_moves_update" on public.scheduled_moves
  for update to authenticated
  using ((select private.has_company_role(company_id, array['admin', 'supervisor'])))
  with check ((select private.has_company_role(company_id, array['admin', 'supervisor'])));

drop policy if exists "scheduled_moves_delete_admin" on public.scheduled_moves;
create policy "scheduled_moves_delete_admin" on public.scheduled_moves
  for delete to authenticated
  using ((select private.has_company_role(company_id, array['admin'])));
