# Aloca — Controle Multi-Empresa de Equipamentos em Eventos

Aplicação web full-stack responsiva para controle de equipamentos em eventos com isolamento multi-empresa, login via **Google (Google Workspace)**, perfis de acesso (**Administrador**, **Supervisor** e **Operador**), reservas, rastreamento multi-local, empréstimos/transferências entre empresas e conferência pós-evento.

## Perfis de Acesso (RBAC)

| Funcionalidade | Administrador | Supervisor | Operador |
| --- | :---: | :---: | :---: |
| Cadastrar / gerir empresas | ✅ | ❌ | ❌ |
| Cadastrar / gerir usuários e perfis | ✅ | ❌ | ❌ |
| Cadastrar / gerir locais de estoque | ✅ | ❌ | ❌ |
| Dar baixa em equipamentos (`retired`) | ✅ | ❌ | ❌ |
| Efetuar exclusões | ✅ | ❌ | ❌ |
| Cadastrar / editar eventos e equipamentos | ✅ | ✅ | ❌ |
| Reservar e alocar equipamentos (multi-local) | ✅ | ✅ | ❌ |
| Transferir e emprestar equipamentos entre empresas | ✅ | ✅ | ❌ |
| Visualizar reservados e alocados da empresa | ✅ | ✅ | ✅ |
| Conferir e recolher equipamentos após eventos | ✅ | ✅ | ✅ |

> **Isolamento Multi-Empresa**: cada usuário acessa exclusivamente a empresa (ou empresas) à qual está vinculado, com inventário, eventos e histórico protegidos por **Row Level Security (RLS)** no PostgreSQL do Supabase.

---

## Como Rodar em Outro Computador

### 1. Clonar e instalar dependências

```bash
git clone https://github.com/yaleholanda/aloca.git
cd Aloca
npm install
```

### 2. Configurar variáveis de ambiente (`.env.local`)

Copie `.env.example` para `.env.local` e preencha com a URL e Publishable/Anon Key do seu projeto Supabase:

```env
NEXT_PUBLIC_SUPABASE_URL=https://SEU-PROJETO.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-publishable
```

### 3. Migrations SQL (Supabase)

Execute as migrations na ordem em `supabase/migrations/`:
1. `001_initial_schema.sql`
2. `002_multi_tenant_rbac_loans.sql`

### 4. Ativar Login com Google (Google Workspace) no Supabase

1. No **Google Cloud Console**, crie um *OAuth Client ID (Web application)* com a Authorized Redirect URI:
   `https://<SEU-PROJECT-REF>.supabase.co/auth/v1/callback`
2. No painel do Supabase, acesse **Authentication → Providers → Google**, ative o provedor e informe *Client ID* e *Client Secret*.
3. Em **Authentication → URL Configuration**, adicione `http://localhost:3000/auth/callback` em *Redirect URLs*.

### 5. Executar

```bash
npm run dev
```

No primeiro login, o sistema exibirá a tela de onboarding para criar sua primeira empresa como **Administrador**. Depois, basta cadastrar novos usuários em **Usuários** informando o e-mail Google de cada colaborador e seu perfil (`Administrador`, `Supervisor` ou `Operador`).
