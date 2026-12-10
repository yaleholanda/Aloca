-- ============================================================================
-- Aloca v0.2.2 - Proteção de Usuário Super (yale.brasileiro@gmail.com)
-- Impede exclusão, inativação, troca de e-mail ou alteração de perfil no banco.
-- ============================================================================

create or replace function public.protect_super_admin_member()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if lower(old.email) = 'yale.brasileiro@gmail.com' then
      raise exception 'O usuário Super (yale.brasileiro@gmail.com) não pode ser excluído.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' then
    if lower(old.email) = 'yale.brasileiro@gmail.com' then
      if lower(new.email) <> 'yale.brasileiro@gmail.com' then
        raise exception 'O e-mail do usuário Super não pode ser alterado.';
      end if;
      if new.role <> 'admin' then
        raise exception 'O nível de acesso do usuário Super (yale.brasileiro@gmail.com) não pode ser alterado.';
      end if;
      if new.status = 'inactive' then
        raise exception 'O usuário Super (yale.brasileiro@gmail.com) não pode ser inativado.';
      end if;
    end if;
    return new;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_protect_super_admin_member on public.company_members;
create trigger trg_protect_super_admin_member
  before update or delete on public.company_members
  for each row execute function public.protect_super_admin_member();
