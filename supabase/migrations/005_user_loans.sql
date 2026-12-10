-- ============================================================================
-- Aloca v0.2.2 - Suporte a Empréstimo de Equipamentos para Usuários e Empresas
-- ============================================================================

alter table public.equipment_loans
  add column if not exists borrower_type text not null default 'company'
    check (borrower_type in ('company', 'user')),
  add column if not exists borrower_member_id uuid
    references public.company_members(id) on delete set null,
  add column if not exists borrower_user_name text,
  add column if not exists borrower_user_email text;

alter table public.equipment_loans
  alter column borrower_company_id drop not null;

alter table public.equipment_loans
  drop constraint if exists equipment_loans_diff_companies;

alter table public.equipment_loans
  drop constraint if exists equipment_loans_borrower_check;

alter table public.equipment_loans
  add constraint equipment_loans_borrower_check check (
    (
      borrower_type = 'company'
      and borrower_company_id is not null
      and borrower_company_id <> owner_company_id
    )
    or
    (
      borrower_type = 'user'
      and borrower_company_id is null
      and nullif(trim(coalesce(borrower_user_name, '')), '') is not null
    )
  );

create index if not exists idx_equipment_loans_borrower_member
  on public.equipment_loans (borrower_member_id);

-- Atualiza políticas RLS de equipment_loans para lidar com borrower_company_id nulo
drop policy if exists "equipment_loans_select" on public.equipment_loans;
create policy "equipment_loans_select" on public.equipment_loans
  for select to authenticated
  using (
    (select private.is_company_member(owner_company_id))
    or (
      borrower_company_id is not null
      and (select private.is_company_member(borrower_company_id))
    )
  );

drop policy if exists "equipment_loans_update" on public.equipment_loans;
create policy "equipment_loans_update" on public.equipment_loans
  for update to authenticated
  using (
    (select private.has_company_role(owner_company_id, array['admin', 'supervisor']))
    or (
      borrower_company_id is not null
      and (select private.has_company_role(borrower_company_id, array['admin', 'supervisor']))
    )
  )
  with check (
    (select private.has_company_role(owner_company_id, array['admin', 'supervisor']))
    or (
      borrower_company_id is not null
      and (select private.has_company_role(borrower_company_id, array['admin', 'supervisor']))
    )
  );
