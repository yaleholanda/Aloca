# Aloca — Controle de Equipamentos em Eventos

Aplicação web full-stack responsiva para cadastrar equipamentos, gerenciar eventos com múltiplos setores internos, alocar equipamentos entre eventos e rastrear cada deslocamento em tempo real.

## Principais Recursos

- **Inventário Híbrido**: controle de equipamentos **únicos** (patrimônio + nº de série) e **em lote** (controle por quantidade, como cabos, rádios e acessórios).
- **Eventos com Múltiplos Locais**: cada evento possui seus próprios setores internos (ex: *Base/Check-in*, *Palco Principal*, *Backstage*, *Credenciamento*, *Sala VIP*).
- **Movimentação Multi-Local**: mova um item único ou parte de um lote entre os setores do mesmo evento com um clique.
- **Transferência Direta entre Eventos**: envie equipamentos de um evento diretamente para outro, preservando todo o histórico.
- **Rastreabilidade Completa**: linha do tempo imutável de todas as alocações, trocas de local, transferências e devoluções, com exportação para CSV.
- **Banco na Nuvem (Supabase / PostgreSQL)**: sincronização em tempo real entre todos os computadores e celulares da equipe, com **fallback local automático** para testes imediatos sem configuração prévia.

---

## Stack Técnica

- **Frontend & API**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS v4
- **Validação**: Zod
- **Banco de Dados**: Supabase (PostgreSQL) com fallback local em `.data/aloca.json`
- **Testes**: Vitest

---

## Como Rodar em Outro Computador

### 1. Clonar o repositório e instalar dependências

```bash
git clone <URL_DO_SEU_REPOSITORIO_GIT>
cd Aloca
npm install
```

### 2. Configurar o Supabase (PostgreSQL na nuvem)

1. Crie um projeto em [supabase.com](https://supabase.com).
2. Abra o **SQL Editor** no painel do Supabase e execute o arquivo [`supabase/migrations/001_initial_schema.sql`](supabase/migrations/001_initial_schema.sql).
3. Copie `.env.example` para `.env.local` e preencha suas chaves:

```env
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sua-chave-anon
```

> **Modo Local automático:** se `.env.local` não estiver preenchido, o Aloca inicia automaticamente em **Modo Local** (`.data/aloca.json`, já com dados de demonstração), permitindo testar toda a aplicação imediatamente.

### 3. Executar a aplicação

```bash
npm run dev
```

Acesse `http://localhost:3000`.

---

## Scripts Disponíveis

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia o servidor de desenvolvimento |
| `npm run build` | Compila a versão de produção |
| `npm run start` | Executa o build de produção |
| `npm run typecheck` | Verifica tipagem TypeScript (`tsc --noEmit`) |
| `npm run test` | Executa a suíte de testes automatizados (Vitest) |

---

## Sincronização Git e Versionamento

O projeto utiliza **Semantic Versioning (SemVer)** (`MAJOR.MINOR.PATCH`), **Conventional Commits** (`feat:`, `fix:`, `docs:`, `chore:`) e histórico documentado em [`CHANGELOG.md`](CHANGELOG.md).

### Conectar ao repositório remoto (GitHub / GitLab)

```bash
git remote add origin https://github.com/SEU_USUARIO/aloca.git
git push -u origin main --tags
```

### Fluxo diário entre computadores

```bash
# Ao começar em outro computador:
git pull origin main

# Ao finalizar uma melhoria:
git add .
git commit -m "feat: descrição objetiva da melhoria"
git push origin main
```

### Criar uma nova versão (tag)

```bash
# Atualize a versão em package.json, src/lib/format.ts e CHANGELOG.md
git commit -am "chore(release): v0.2.0"
git tag -a v0.2.0 -m "Release v0.2.0"
git push origin main --tags
```
