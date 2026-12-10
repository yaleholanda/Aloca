# Changelog

Todas as alterações relevantes do **Aloca** são documentadas neste arquivo.

Este projeto segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e [Semantic Versioning (SemVer)](https://semver.org/lang/pt-BR/).

## [0.2.2] - 2026-12-10

### Adicionado
- **Movimentações Agendadas em Eventos** (`008_scheduled_moves.sql`): agendamento de troca de local dentro de um evento com data/hora, quantidade total ou parcial, exibição inline no card do equipamento e aba **Agendadas** com execução em 1 clique ou cancelamento.
- **Horários Específicos de Funcionamento nos Locais de Eventos** (`007_event_location_hours.sql`): horário de início, término e observação de dias/turnos por setor do evento.
- **Proteção de Usuário Super** (`006_protect_super_admin.sql`): bloqueio em banco (trigger), API e interface impedindo exclusão, inativação ou mudança de nível de acesso de `yale.brasileiro@gmail.com`.
- **Locais de Estoque em Linha Única**: visualização limpa em linha única com links clicáveis condicionais (Reservados, Em Eventos, Emprestados e Cedidos) exibindo os destinos exatos.
- **Separação de Menus Cessão / Empréstimo**: menus distintos para **Cessão** (empresas) e **Empréstimo** (usuários).

## [0.2.1] - 2026-12-10

### Adicionado
- **Empréstimos para Usuários**: suporte completo na tabela `equipment_loans` (`005_user_loans.sql`), API e interface para emprestar equipamentos tanto para **usuários cadastrados na empresa / pessoas externas** quanto para **outras empresas**, com controle de saldo disponível, histórico e devolução.
- **Seed do Administrador Inicial** (`003_initial_admin_seed.sql`) e correção de permissões `EXECUTE` nas funções auxiliares de RLS no schema `private` (`004_fix_private_rls_grants.sql`).

## [0.2.0] - 2026-12-10

### Adicionado
- **Autenticação Google (Google Workspace) e E-mail/Senha** via `@supabase/ssr` com middleware de sessão, callback `/auth/callback` e ativação automática de convites por e-mail.
- **Arquitetura Multi-Empresa (Multi-Tenant)** com isolamento estrito por empresa no aplicativo e nas políticas **RLS do PostgreSQL** (`supabase/migrations/002_multi_tenant_rbac_loans.sql`).
- **Perfis de Acesso (RBAC)**:
  - **Administrador**: controle total (empresas, usuários, locais de estoque, baixas patrimoniais, exclusões, eventos, equipamentos, reservas, alocações, empréstimos, transferências entre empresas e conferência pós-evento).
  - **Supervisor**: cadastra eventos e equipamentos, reserva, aloca, movimenta entre locais, transfere e empresta entre empresas e realiza conferência pós-evento (sem exclusões, baixas, usuários, empresas ou locais de estoque).
  - **Operador**: visualiza itens reservados/alocados da sua empresa e executa conferência/recolhimento pós-evento.
- **Módulos de Gestão**: páginas dedicadas para **Empresas** (`/empresas`), **Locais de Estoque** (`/estoques`), **Usuários e Perfis** (`/usuarios`) e **Empréstimos entre Empresas** (`/emprestimos`).
- **Reservas e Conferência Pós-Evento**: ciclo completo `Reservado` → `Alocado` → `Conferido / Recolhido` (com registro de condição física: *OK*, *Avariado / Manutenção* ou *Faltando acessórios*).
- **Transferência Definitiva e Empréstimos entre Empresas**: suporte a transferência de propriedade (item único ou lote parcial) e empréstimo temporário com uso permitido na empresa tomadora até a devolução.
- **Onboarding do Primeiro Acesso**: criação guiada da primeira empresa com perfil Administrador automático.

## [0.1.0] - 2026-12-09

### Adicionado
- **Arquitetura Full-Stack Responsiva** em Next.js 15 (App Router), React 19, TypeScript e Tailwind CSS.
- **Inventário Híbrido** (itens únicos e lotes), **Eventos com Múltiplos Locais**, **Movimentações** e schema inicial Supabase (`001_initial_schema.sql`).
