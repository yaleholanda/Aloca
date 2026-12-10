-- ============================================================================
-- Aloca v0.2.1 - Corrige permissão EXECUTE das funções auxiliares de RLS no schema private
-- O schema private não é exposto via PostgREST, mas o PostgreSQL avalia expressões
-- de RLS com o papel `authenticated`, exigindo USAGE no schema e EXECUTE nas funções.
-- ============================================================================

revoke all on schema private from PUBLIC, anon;
grant usage on schema private to authenticated;

grant execute on function private.is_company_member(uuid) to authenticated;
grant execute on function private.has_company_role(uuid, text[]) to authenticated;
grant execute on function private.is_any_manager() to authenticated;
grant execute on function private.has_active_loan_access(uuid) to authenticated;
