-- ============================================================================
-- Aloca v0.2.1 - Bootstrap do Administrador Inicial (yale.brasileiro@gmail.com)
-- ============================================================================

do $$
declare
  v_company_id uuid;
  v_existing_uid uuid;
begin
  -- Localiza ou cria a empresa inicial
  select id into v_company_id
  from public.companies
  order by created_at asc
  limit 1;

  if v_company_id is null then
    insert into public.companies (name)
    values ('Aloca Matriz')
    returning id into v_company_id;
  end if;

  -- Garante o local de estoque padrão
  insert into public.stock_locations (company_id, name, description)
  values (v_company_id, 'Depósito Central', 'Local de estoque padrão da empresa')
  on conflict (company_id, name) do nothing;

  -- Verifica se o usuário já existe no auth.users
  select id into v_existing_uid
  from auth.users
  where lower(email) = 'yale.brasileiro@gmail.com'
  limit 1;

  -- Cadastra ou promove yale.brasileiro@gmail.com como Administrador
  insert into public.company_members (
    company_id,
    user_id,
    email,
    full_name,
    role,
    status
  )
  values (
    v_company_id,
    v_existing_uid,
    'yale.brasileiro@gmail.com',
    'Yale Holanda',
    'admin',
    case when v_existing_uid is not null then 'active' else 'invited' end
  )
  on conflict (company_id, email) do update
    set role = 'admin',
        user_id = coalesce(public.company_members.user_id, excluded.user_id),
        status = case
          when coalesce(public.company_members.user_id, excluded.user_id) is not null then 'active'
          else 'invited'
        end;
end;
$$;
