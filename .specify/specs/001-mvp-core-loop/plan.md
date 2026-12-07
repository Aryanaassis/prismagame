# 001 — MVP: Ciclo de Ação Central — Plano Técnico

> **Spec:** [`spec.md`](spec.md) · **Dono:** Arquiteto de Sistemas · **Revisão:** 2026-12-06 · **Status:** IN_PROGRESS
> Arquitetura: [`docs/central-system.md`](../../../docs/central-system.md) · Decisões: DEC-04..DEC-10.

## Estratégia

Construir o servidor autoritativo **de dentro para fora** (Clean Architecture), cada camada em TDD:

1. **Domínio** puro e determinístico (regras do Cap. II), sem I/O.
2. **Aplicação**: casos de uso + portas. Provados primeiro com o adaptador em memória.
3. **Adaptadores**: PostgreSQL (passando na **mesma suíte de contrato** do adaptador em memória), Redis, HTTP, WebSocket.
4. **Main**: composição e processos (`api`, `worker`), Docker Compose.
5. **Cliente**: substituir o estado local do protótipo por chamadas ao servidor, preservando a UX.

O cliente atual não é tocado até o servidor expor a API, para não quebrar os 226 testes existentes.

## Arquivos Tocados (escopo declarado)

| Arquivo | Ação | O que muda |
|---|---|---|
| `server/src/domain/*` | criar | hex, skills, random, content, gather, action-job (+ auth, movement) |
| `server/src/application/*` | criar | portas; start-gather, resolve-job, reconcile-jobs (+ conta, personagem, movimento, consultas, trava de skill) |
| `server/src/adapters/memory/*` | criar | adaptador em memória transacional |
| `server/src/adapters/postgres/*` | criar | migrações, executor, GameStore SQL |
| `server/src/adapters/{redis,http,ws}/*` | criar | fila, API, tempo real |
| `server/migrations/*.sql` | criar | esquema canônico + extensões declaradas |
| `server/test/**` | criar | unidade, aplicação, contrato, integração |
| `.github/workflows/ci.yml` | criar | portões + PostgreSQL 16 real |
| `src/app/api/*`, `src/lib/api-guards.ts` | editar/criar | correções de segurança (Fase 0) |

## Contratos

- [x] Porta `UnitOfWork`/`GameStore` (`server/src/application/ports.ts`) — suíte de contrato `server/test/contract/game-store.contract.ts`
- [x] Porta `JobScheduler` — tolerante a perda (reconciliador)
- [ ] API HTTP de comandos/consultas (OpenAPI) — T-301
- [ ] Protocolo WebSocket de eventos — T-303

## Dados

- [x] Migração `001_core_schema.sql` (esquema canônico + `action_jobs`, `event_outbox`, `resource_definitions`)
- [ ] Migração de sessões e papéis (admin) — T-201
- [ ] Conteúdo da Alfa (3 biomas, 3 recursos, Machado Primitivo) — T-401

## Verificação

- [x] Suíte do servidor verde com limiares de cobertura (evidência no `tasks.md`)
- [x] Gauntlet PASS sem baseline em `server/`
- [ ] CI verde no GitHub (requer push — pendente do PO)
- [ ] Ponta a ponta: cliente → API → worker → WebSocket
