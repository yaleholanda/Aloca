# Changelog

Todas as alterações relevantes do **Aloca** são documentadas neste arquivo.

Este projeto segue [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e [Semantic Versioning (SemVer)](https://semver.org/lang/pt-BR/).

## [0.1.0] - 2026-12-09

### Adicionado
- **Arquitetura Full-Stack Responsiva** em Next.js 15 (App Router), React 19, TypeScript e Tailwind CSS, otimizada para uso em desktop e celular em campo.
- **Inventário Híbrido de Equipamentos**: suporte a itens únicos (código/patrimônio e nº de série) e itens em lote/quantidade (ex: cabos, rádios), com controle de status operacional (`available`, `maintenance`, `retired`) e histórico individual.
- **Gestão de Eventos e Locais Internos**: criação de eventos com múltiplos locais/setores (ex: Base/Check-in, Palco Principal, Backstage, Sala VIP) e visão dedicada de **Mapa por Local**.
- **Rastreamento Multi-Local e Transferência entre Eventos**:
  - Alocação de equipamentos disponíveis ao evento com validação de estoque e detecção de conflitos.
  - Movimentação de equipamentos entre vários locais dentro do mesmo evento (inclusive com divisão/consolidação parcial de lotes).
  - Transferência direta de equipamentos entre eventos distintos.
  - Devolução total ou parcial ao depósito base.
- **Auditoria Imutável (`movement_logs`)**: histórico completo com data/hora, trajeto origem → destino, responsável, observações e exportação CSV.
- **Persistência em Nuvem (Supabase / PostgreSQL)** com schema SQL versionado em `supabase/migrations/001_initial_schema.sql` e fallback local automático (`.data/aloca.json`) enquanto as credenciais não estiverem configuradas.
- **Suíte de Testes Automatizados** (Vitest) cobrindo regras de negócio de alocação, conflitos, split de lote, transferências e integridade operacional.
