-- ============================================================================
-- Aloca v0.2.0 - Multi-Empresa, RBAC (Admin/Supervisor/Operador),
-- Locais de Estoque, Reservas, Empréstimos/Transferências entre Empresas,
-- Conferência Pós-Evento e RLS Multi-Tenant
-- ============================================================================

create schema if not exists private;

-- ----------------------------------------------------------------------------
-- 1. Empresas (Multi-Tenant)
-- ----------------------------------------------------------------------------
create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  document text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_companies_updated_at on public.companies;
create trigger trg_companies_updated_at
  before update on public.companies
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Membros / Usuários por Empresa com Perfil (RBAC)
-- ----------------------------------------------------------------------------
create table if not exists public.company_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  email text not null,
  full_name text not null,
  role text not null check (role in ('admin', 'supervisor', 'operator')),
  status text not null default 'invited' check (status in ('active', 'invited', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint company_members_unique_company_email unique (company_id, email)
);

create index if not exists idx_company_members_user_id on public.company_members (user_id);
create index if not exists idx_company_members_company_id on public.company_members (company_id);
create index if not exists idx_company_members_email_lower on public.company_members (lower(email));

drop trigger if exists trg_company_members_updated_at on public.company_members;
create trigger trg_company_members_updated_at
  before update on public.company_members
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 3. Locais de Estoque por Empresa (Cadastro exclusivo do Administrador)
-- ----------------------------------------------------------------------------
create table if not exists public.stock_locations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  address text,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint stock_locations_unique_name_per_company unique (company_id, name)
);

create index if not exists idx_stock_locations_company_id on public.stock_locations (company_id);

drop trigger if exists trg_stock_locations_updated_at on public.stock_locations;
create trigger trg_stock_locations_updated_at
  before update on public.stock_locations
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Evolução das tabelas existentes para Multi-Empresa, Reservas e Conferência
-- ----------------------------------------------------------------------------

-- 4.1 equipments
alter table public.equipments
  add column if not exists company_id uuid not null references public.companies(id) on delete cascade,
  add column if not exists stock_location_id uuid references public.stock_locations(id) on delete set null;

alter table public.equipments drop constraint if exists equipments_code_key;
alter table public.equipments drop constraint if exists equipments_company_code_unique;
alter table public.equipments
  add constraint equipments_company_code_unique unique (company_id, code);

create index if not exists idx_equipments_company_id on public.equipments (company_id);
create index if not exists idx_equipments_stock_location_id on public.equipments (stock_location_id);

-- 4.2 events
alter table public.events
  add column if not exists company_id uuid not null references public.companies(id) on delete cascade;

create index if not exists idx_events_company_id on public.events (company_id);

-- 4.3 event_locations
alter table public.event_locations
  add column if not exists company_id uuid not null references public.companies(id) on delete cascade;

create index if not exists idx_event_locations_company_id on public.event_locations (company_id);

-- 4.4 allocations (Reservas + Alocações + Conferência Pós-Evento)
alter table public.allocations
  add column if not exists company_id uuid not null references public.companies(id) on delete cascade,
  add column if not exists return_condition text check (return_condition in ('ok', 'damaged', 'missing_parts')),
  add column if not exists return_notes text,
  add column if not exists checked_by text,
  add column if not exists checked_at timestamptz;

alter table public.allocations drop constraint if exists allocations_status_check;
alter table public.allocations
  add constraint allocations_status_check check (status in ('reserved', 'allocated', 'returned'));

create index if not exists idx_allocations_company_id on public.allocations (company_id);

-- 4.5 movement_logs (Histórico com transferências/empréstimos entre empresas)
alter table public.movement_logs
  add column if not exists company_id uuid not null references public.companies(id) on delete cascade,
  add column if not exists from_company_id uuid references public.companies(id) on delete set null,
  add column if not exists to_company_id uuid references public.companies(id) on delete set null;

alter table public.movement_logs drop constraint if exists movement_logs_action_check;
alter table public.movement_logs
  add constraint movement_logs_action_check check (
    action in (
      'reserve',
      'allocate',
      'move_location',
      'transfer_event',
      'return',
      'status_change',
      'retire',
      'transfer_company',
      'loan_out',
      'loan_return'
    )
  );

create index if not exists idx_movement_logs_company_id on public.movement_logs (company_id, created_at desc);
create index if not exists idx_movement_logs_from_company_id on public.movement_logs (from_company_id);
create index if not exists idx_movement_logs_to_company_id on public.movement_logs (to_company_id);

-- ----------------------------------------------------------------------------
-- 5. Empréstimos de Equipamentos entre Empresas
-- ----------------------------------------------------------------------------
create table if not exists public.equipment_loans (
  id uuid primary key default gen_random_uuid(),
  equipment_id uuid not null references public.equipments(id) on delete restrict,
  owner_company_id uuid not null references public.companies(id) on delete cascade,
  borrower_company_id uuid not null references public.companies(id) on delete cascade,
  quantity integer not null default 1 check (quantity >= 1),
  status text not null default 'active' check (status in ('active', 'returned')),
  loaned_by text not null default 'Operador',
  expected_return_date timestamptz,
  returned_at timestamptz,
  returned_by text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint equipment_loans_diff_companies check (owner_company_id <> borrower_company_id)
);

create index if not exists idx_equipment_loans_equipment_status on public.equipment_loans (equipment_id, status);
create index if not exists idx_equipment_loans_owner on public.equipment_loans (owner_company_id, status);
create index if not exists idx_equipment_loans_borrower on public.equipment_loans (borrower_company_id, status);

drop trigger if exists trg_equipment_loans_updated_at on public.equipment_loans;
create trigger trg_equipment_loans_updated_at
  before update on public.equipment_loans
  for each row execute function public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 6. Funções Auxiliares de RLS no schema privado (evitam recursão e N+1)
-- ----------------------------------------------------------------------------
create or replace function private.is_company_member(p_company_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.company_id = p_company_id
      and cm.user_id = (select auth.uid())
      and cm.status = 'active'
  );
$$;

create or replace function private.has_company_role(p_company_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.company_id = p_company_id
      and cm.user_id = (select auth.uid())
      and cm.status = 'active'
      and cm.role = any(p_roles)
  );
$$;

create or replace function private.is_any_manager()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.company_members cm
    where cm.user_id = (select auth.uid())
      and cm.status = 'active'
      and cm.role in ('admin', 'supervisor')
  );
$$;

create or replace function private.has_active_loan_access(p_equipment_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.equipment_loans el
    join public.company_members cm on cm.company_id = el.borrower_company_id
    where el.equipment_id = p_equipment_id
      and el.status = 'active'
      and cm.user_id = (select auth.uid())
      and cm.status = 'active'
  );
$$;

revoke execute on function private.is_company_member(uuid) from PUBLIC, anon, authenticated;
revoke execute on function private.has_company_role(uuid, text[]) from PUBLIC, anon, authenticated;
revoke execute on function private.is_any_manager() from PUBLIC, anon, authenticated;
revoke execute on function private.has_active_loan_access(uuid) from PUBLIC, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 7. RPCs Seguras para Onboarding, Vínculo de Convites e Transferência entre Empresas
-- ----------------------------------------------------------------------------

-- 7.1 Vincula convites pendentes pelo e-mail verificado do usuário logado
create or replace function public.claim_pending_memberships()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_name text;
  v_count integer := 0;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select u.email,
         coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', split_part(u.email, '@', 1))
    into v_email, v_name
  from auth.users u
  where u.id = v_uid;

  if v_email is null then
    return 0;
  end if;

  update public.company_members
  set user_id = v_uid,
      status = 'active',
      full_name = case when nullif(trim(full_name), '') is null then v_name else full_name end
  where lower(email) = lower(v_email)
    and (user_id is null or user_id = v_uid)
    and status in ('invited', 'active');

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- 7.2 Cria empresa (permitido no 1º acesso se não existir empresa ou se o usuário já for admin)
create or replace function public.create_company_with_admin(
  p_name text,
  p_document text default null
)
returns public.companies
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_full_name text;
  v_has_any_company boolean;
  v_is_admin boolean;
  v_company public.companies;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if nullif(trim(p_name), '') is null then
    raise exception 'Nome da empresa é obrigatório.';
  end if;

  select exists (select 1 from public.companies) into v_has_any_company;
  select exists (
    select 1 from public.company_members
    where user_id = v_uid and status = 'active' and role = 'admin'
  ) into v_is_admin;

  if v_has_any_company and not v_is_admin then
    raise exception 'Apenas administradores podem cadastrar novas empresas.';
  end if;

  select u.email,
         coalesce(u.raw_user_meta_data->>'full_name', u.raw_user_meta_data->>'name', split_part(u.email, '@', 1))
    into v_email, v_full_name
  from auth.users u
  where u.id = v_uid;

  insert into public.companies (name, document)
  values (trim(p_name), nullif(trim(coalesce(p_document, '')), ''))
  returning * into v_company;

  insert into public.company_members (company_id, user_id, email, full_name, role, status)
  values (v_company.id, v_uid, lower(v_email), v_full_name, 'admin', 'active');

  insert into public.stock_locations (company_id, name, description)
  values (v_company.id, 'Depósito Central', 'Local de estoque padrão da empresa');

  return v_company;
end;
$$;

-- 7.3 Transferência definitiva de equipamento entre empresas (Admin ou Supervisor da origem)
create or replace function public.transfer_equipment_between_companies(
  p_equipment_id uuid,
  p_to_company_id uuid,
  p_quantity integer default 1,
  p_performed_by text default 'Operador',
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_eq public.equipments;
  v_allocated integer;
  v_loaned integer;
  v_available integer;
  v_qty integer;
  v_dest_stock public.stock_locations;
  v_dest_eq public.equipments;
  v_target_eq_id uuid;
  v_new_code text;
begin
  if v_uid is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select * into v_eq from public.equipments where id = p_equipment_id;
  if not found then
    raise exception 'Equipamento não encontrado.';
  end if;

  if not private.has_company_role(v_eq.company_id, array['admin', 'supervisor']) then
    raise exception 'Sem permissão para transferir equipamentos desta empresa.';
  end if;

  if v_eq.company_id = p_to_company_id then
    raise exception 'Selecione uma empresa de destino diferente da atual.';
  end if;

  if not exists (select 1 from public.companies where id = p_to_company_id) then
    raise exception 'Empresa de destino não encontrada.';
  end if;

  if v_eq.status <> 'available' then
    raise exception 'Apenas equipamentos operacionais podem ser transferidos entre empresas.';
  end if;

  select coalesce(sum(quantity), 0) into v_allocated
  from public.allocations
  where equipment_id = v_eq.id and status in ('reserved', 'allocated');

  select coalesce(sum(quantity), 0) into v_loaned
  from public.equipment_loans
  where equipment_id = v_eq.id and status = 'active';

  v_available := v_eq.total_quantity - v_allocated - v_loaned;
  v_qty := case when v_eq.tracking_type = 'unique' then 1 else coalesce(p_quantity, v_available) end;

  if v_qty < 1 or v_qty > v_available then
    raise exception 'Quantidade indisponível para transferência. Disponível livre: %.', v_available;
  end if;

  select * into v_dest_stock
  from public.stock_locations
  where company_id = p_to_company_id
  order by created_at asc
  limit 1;

  if v_eq.tracking_type = 'unique' or v_qty = v_eq.total_quantity then
    -- Garante código único na empresa de destino
    v_new_code := v_eq.code;
    if exists (select 1 from public.equipments where company_id = p_to_company_id and lower(code) = lower(v_new_code)) then
      v_new_code := v_eq.code || '-TR-' || substring(gen_random_uuid()::text from 1 for 4);
    end if;

    update public.equipments
    set company_id = p_to_company_id,
        code = v_new_code,
        stock_location_id = v_dest_stock.id,
        base_location = coalesce(v_dest_stock.name, 'Depósito Central')
    where id = v_eq.id;

    v_target_eq_id := v_eq.id;
  else
    -- Transferência parcial de lote
    update public.equipments
    set total_quantity = total_quantity - v_qty
    where id = v_eq.id;

    select * into v_dest_eq
    from public.equipments
    where company_id = p_to_company_id
      and tracking_type = 'bulk'
      and lower(code) = lower(v_eq.code)
    limit 1;

    if found then
      update public.equipments
      set total_quantity = total_quantity + v_qty
      where id = v_dest_eq.id;
      v_target_eq_id := v_dest_eq.id;
    else
      insert into public.equipments (
        company_id, stock_location_id, code, name, category, tracking_type,
        serial_number, total_quantity, status, brand, model, base_location, notes
      )
      values (
        p_to_company_id, v_dest_stock.id, v_eq.code, v_eq.name, v_eq.category, 'bulk',
        null, v_qty, 'available', v_eq.brand, v_eq.model,
        coalesce(v_dest_stock.name, 'Depósito Central'), v_eq.notes
      )
      returning id into v_target_eq_id;
    end if;
  end if;

  -- Registra auditoria na empresa de origem
  insert into public.movement_logs (
    company_id, equipment_id, action, quantity,
    from_company_id, to_company_id, performed_by, notes
  )
  values (
    v_eq.company_id, v_eq.id, 'transfer_company', v_qty,
    v_eq.company_id, p_to_company_id, coalesce(nullif(trim(p_performed_by), ''), 'Operador'), p_notes
  );

  -- Registra auditoria na empresa de destino
  insert into public.movement_logs (
    company_id, equipment_id, action, quantity,
    from_company_id, to_company_id, performed_by, notes
  )
  values (
    p_to_company_id, v_target_eq_id, 'transfer_company', v_qty,
    v_eq.company_id, p_to_company_id, coalesce(nullif(trim(p_performed_by), ''), 'Operador'), p_notes
  );

  return v_target_eq_id;
end;
$$;

revoke execute on function public.claim_pending_memberships() from PUBLIC, anon;
grant execute on function public.claim_pending_memberships() to authenticated;

revoke execute on function public.create_company_with_admin(text, text) from PUBLIC, anon;
grant execute on function public.create_company_with_admin(text, text) to authenticated;

revoke execute on function public.transfer_equipment_between_companies(uuid, uuid, integer, text, text) from PUBLIC, anon;
grant execute on function public.transfer_equipment_between_companies(uuid, uuid, integer, text, text) to authenticated;

-- ----------------------------------------------------------------------------
-- 8. Grants & Políticas RLS Rigorosas (Somente authenticated + Isolamento por Empresa + RBAC)
-- ----------------------------------------------------------------------------
revoke all on table
  public.companies,
  public.company_members,
  public.stock_locations,
  public.equipments,
  public.events,
  public.event_locations,
  public.allocations,
  public.equipment_loans,
  public.movement_logs
from anon;

grant select, insert, update, delete on table
  public.companies,
  public.company_members,
  public.stock_locations,
  public.equipments,
  public.events,
  public.event_locations,
  public.allocations,
  public.equipment_loans,
  public.movement_logs
to authenticated;

alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.stock_locations enable row level security;
alter table public.equipment_loans enable row level security;

-- Remove políticas permissivas da v0.1.0
drop policy if exists "aloca_full_access_equipments" on public.equipments;
drop policy if exists "aloca_full_access_events" on public.events;
drop policy if exists "aloca_full_access_event_locations" on public.event_locations;
drop policy if exists "aloca_full_access_allocations" on public.allocations;
drop policy if exists "aloca_full_access_movement_logs" on public.movement_logs;

-- COMPANIES
drop policy if exists "companies_select" on public.companies;
create policy "companies_select" on public.companies
  for select to authenticated
  using (
    (select private.is_company_member(id))
    or (select private.is_any_manager())
  );

drop policy if exists "companies_update_admin" on public.companies;
create policy "companies_update_admin" on public.companies
  for update to authenticated
  using ((select private.has_company_role(id, array['admin'])))
  with check ((select private.has_company_role(id, array['admin'])));

drop policy if exists "companies_delete_admin" on public.companies;
create policy "companies_delete_admin" on public.companies
  for delete to authenticated
  using ((select private.has_company_role(id, array['admin'])));

-- COMPANY_MEMBERS
drop policy if exists "company_members_select" on public.company_members;
create policy "company_members_select" on public.company_members
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or (select private.is_company_member(company_id))
  );

drop policy if exists "company_members_insert_admin" on public.company_members;
create policy "company_members_insert_admin" on public.company_members
  for insert to authenticated
  with check ((select private.has_company_role(company_id, array['admin'])));

drop policy if exists "company_members_update_admin" on public.company_members;
create policy "company_members_update_admin" on public.company_members
  for update to authenticated
  using ((select private.has_company_role(company_id, array['admin'])))
  with check ((select private.has_company_role(company_id, array['admin'])));

drop policy if exists "company_members_delete_admin" on public.company_members;
create policy "company_members_delete_admin" on public.company_members
  for delete to authenticated
  using ((select private.has_company_role(company_id, array['admin'])));

-- STOCK_LOCATIONS (Leitura membros; CRUD apenas Admin)
drop policy if exists "stock_locations_select" on public.stock_locations;
create policy "stock_locations_select" on public.stock_locations
  for select to authenticated
  using ((select private.is_company_member(company_id)));

drop policy if exists "stock_locations_insert_admin" on public.stock_locations;
create policy "stock_locations_insert_admin" on public.stock_locations
  for insert to authenticated
  with check ((select private.has_company_role(company_id, array['admin'])));

drop policy if exists "stock_locations_update_admin" on public.stock_locations;
create policy "stock_locations_update_admin" on public.stock_locations
  for update to authenticated
  using ((select private.has_company_role(company_id, array['admin'])))
  with check ((select private.has_company_role(company_id, array['admin'])));

drop policy if exists "stock_locations_delete_admin" on public.stock_locations;
create policy "stock_locations_delete_admin" on public.stock_locations
  for delete to authenticated
  using ((select private.has_company_role(company_id, array['admin'])));

-- EQUIPMENTS (Leitura membros + empresa com empréstimo ativo; Escrita Admin/Supervisor; Baixa/Exclusão apenas Admin)
drop policy if exists "equipments_select" on public.equipments;
create policy "equipments_select" on public.equipments
  for select to authenticated
  using (
    (select private.is_company_member(company_id))
    or (select private.has_active_loan_access(id))
  );

drop policy if exists "equipments_insert" on public.equipments;
create policy "equipments_insert" on public.equipments
  for insert to authenticated
  with check (
    (select private.has_company_role(company_id, array['admin']))
    or (
      (select private.has_company_role(company_id, array['supervisor']))
      and status <> 'retired'
    )
  );

drop policy if exists "equipments_update" on public.equipments;
create policy "equipments_update" on public.equipments
  for update to authenticated
  using ((select private.has_company_role(company_id, array['admin', 'supervisor'])))
  with check (
    (select private.has_company_role(company_id, array['admin']))
    or (
      (select private.has_company_role(company_id, array['supervisor']))
      and status <> 'retired'
    )
  );

drop policy if exists "equipments_delete_admin" on public.equipments;
create policy "equipments_delete_admin" on public.equipments
  for delete to authenticated
  using ((select private.has_company_role(company_id, array['admin'])));

-- EVENTS (Leitura membros; Escrita Admin/Supervisor; Exclusão apenas Admin)
drop policy if exists "events_select" on public.events;
create policy "events_select" on public.events
  for select to authenticated
  using ((select private.is_company_member(company_id)));

drop policy if exists "events_insert" on public.events;
create policy "events_insert" on public.events
  for insert to authenticated
  with check ((select private.has_company_role(company_id, array['admin', 'supervisor'])));

drop policy if exists "events_update" on public.events;
create policy "events_update" on public.events
  for update to authenticated
  using ((select private.has_company_role(company_id, array['admin', 'supervisor'])))
  with check ((select private.has_company_role(company_id, array['admin', 'supervisor'])));

drop policy if exists "events_delete_admin" on public.events;
create policy "events_delete_admin" on public.events
  for delete to authenticated
  using ((select private.has_company_role(company_id, array['admin'])));

-- EVENT_LOCATIONS
drop policy if exists "event_locations_select" on public.event_locations;
create policy "event_locations_select" on public.event_locations
  for select to authenticated
  using ((select private.is_company_member(company_id)));

drop policy if exists "event_locations_insert" on public.event_locations;
create policy "event_locations_insert" on public.event_locations
  for insert to authenticated
  with check ((select private.has_company_role(company_id, array['admin', 'supervisor'])));

drop policy if exists "event_locations_update" on public.event_locations;
create policy "event_locations_update" on public.event_locations
  for update to authenticated
  using ((select private.has_company_role(company_id, array['admin', 'supervisor'])))
  with check ((select private.has_company_role(company_id, array['admin', 'supervisor'])));

drop policy if exists "event_locations_delete_admin" on public.event_locations;
create policy "event_locations_delete_admin" on public.event_locations
  for delete to authenticated
  using ((select private.has_company_role(company_id, array['admin'])));

-- ALLOCATIONS (Operador lê e pode conferir/recolher após evento; Admin/Supervisor gerenciam; Admin exclui)
drop policy if exists "allocations_select" on public.allocations;
create policy "allocations_select" on public.allocations
  for select to authenticated
  using ((select private.is_company_member(company_id)));

drop policy if exists "allocations_insert" on public.allocations;
create policy "allocations_insert" on public.allocations
  for insert to authenticated
  with check ((select private.has_company_role(company_id, array['admin', 'supervisor'])));

drop policy if exists "allocations_update" on public.allocations;
create policy "allocations_update" on public.allocations
  for update to authenticated
  using ((select private.is_company_member(company_id)))
  with check (
    (select private.has_company_role(company_id, array['admin', 'supervisor']))
    or (
      (select private.has_company_role(company_id, array['operator']))
      and status in ('allocated', 'returned')
    )
  );

drop policy if exists "allocations_delete_admin" on public.allocations;
create policy "allocations_delete_admin" on public.allocations
  for delete to authenticated
  using ((select private.has_company_role(company_id, array['admin'])));

-- EQUIPMENT_LOANS
drop policy if exists "equipment_loans_select" on public.equipment_loans;
create policy "equipment_loans_select" on public.equipment_loans
  for select to authenticated
  using (
    (select private.is_company_member(owner_company_id))
    or (select private.is_company_member(borrower_company_id))
  );

drop policy if exists "equipment_loans_insert" on public.equipment_loans;
create policy "equipment_loans_insert" on public.equipment_loans
  for insert to authenticated
  with check ((select private.has_company_role(owner_company_id, array['admin', 'supervisor'])));

drop policy if exists "equipment_loans_update" on public.equipment_loans;
create policy "equipment_loans_update" on public.equipment_loans
  for update to authenticated
  using (
    (select private.has_company_role(owner_company_id, array['admin', 'supervisor']))
    or (select private.has_company_role(borrower_company_id, array['admin', 'supervisor']))
  )
  with check (
    (select private.has_company_role(owner_company_id, array['admin', 'supervisor']))
    or (select private.has_company_role(borrower_company_id, array['admin', 'supervisor']))
  );

drop policy if exists "equipment_loans_delete_admin" on public.equipment_loans;
create policy "equipment_loans_delete_admin" on public.equipment_loans
  for delete to authenticated
  using ((select private.has_company_role(owner_company_id, array['admin'])));

-- MOVEMENT_LOGS (Auditoria imutável: leitura membros; inserção membros conforme ação)
drop policy if exists "movement_logs_select" on public.movement_logs;
create policy "movement_logs_select" on public.movement_logs
  for select to authenticated
  using ((select private.is_company_member(company_id)));

drop policy if exists "movement_logs_insert" on public.movement_logs;
create policy "movement_logs_insert" on public.movement_logs
  for insert to authenticated
  with check (
    (select private.has_company_role(company_id, array['admin', 'supervisor']))
    or (
      (select private.has_company_role(company_id, array['operator']))
      and action = 'return'
    )
  );
