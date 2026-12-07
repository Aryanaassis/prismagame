# Sistema Central — Arquitetura do Servidor Autoritativo

> **Status:** APPROVED-FOR-MVP (proposta técnica; decisões em `.mom/memory/decisions.json` DEC-05..DEC-09) · **Revisão:** 2026-12-06
> **Fonte canônica:** Manifesto Cap. II (esquema, Fluxo de Ação, stack) e Cap. IV (leis de sistema). Este documento **implementa** o manifesto; não o altera.
> Subsistemas detalhados em [`subsystems/`](subsystems/). Plano de execução em [`implementation-guide.md`](implementation-guide.md).

---

## 1. Princípios não negociáveis

1. **Servidor autoritativo.** O cliente só envia **intenções** (comandos). Todo estado do mundo é decidido e persistido pelo servidor. O cliente pode prever, nunca decidir.
2. **PostgreSQL é a fonte da verdade.** Nenhum efeito de jogo existe fora de uma transação confirmada no banco.
3. **Nenhuma ação perdida, nenhum recurso duplicado** (critério de saída da Alfa, Cap. VI). Garantido por: job persistido na mesma transação que marca o personagem ocupado; resolução idempotente por transição de estado condicional; reconciliador de jobs vencidos.
4. **Regras de jogo puras e determinísticas.** Fórmulas vivem no domínio, sem I/O; aleatoriedade e relógio são injetados. Mesmo input → mesmo output (reprodutível em teste e em auditoria).
5. **Dependências apontam para dentro** (Clean Architecture, portão A1): `domain` ← `application` ← `adapters` ← `main`.

## 2. Contexto (C4 — nível 1)

```
 [Jogador] --HTTPS/WSS--> [Prismma Server] --SQL--> [PostgreSQL]
 [Admin/Designer] --HTTPS--> [Prismma Server] --RESP--> [Redis]
 [Cliente Web Next.js] <--- entrega de UI ---
```

## 3. Containers (C4 — nível 2)

| Container | Tecnologia (Manifesto Cap. II Art. 4) | Responsabilidade |
|---|---|---|
| Cliente web | Next.js / React (`src/`) | Renderização, input, previsão otimista, conexão WSS |
| API + Gateway de tempo real | Node.js + TypeScript (`server/`) | Autenticação, comandos, consultas de viewport, push de eventos |
| Worker de ações | Node.js + TypeScript (`server/`, mesmo código, outro processo) | Resolver jobs vencidos |
| PostgreSQL | 16+ | Estado canônico, jobs de ação, sessões, auditoria |
| Redis | 7+ | Gatilho de jobs atrasados (fila), pub/sub de notificações entre processos, cache de viewport |

Infra: Docker desde o início (`docker-compose` em dev/staging), VPS em produção.

## 4. Camadas do código do servidor (`server/src/`)

| Anel | Pasta | Conteúdo | Pode importar |
|---:|---|---|---|
| 0 | `domain/` | Entidades, value objects, fórmulas, regras de validação, máquina de estados da ação | nada |
| 1 | `application/` | Casos de uso (`StartAction`, `ResolveAction`, `CreateCharacter`, `Login`), **portas** (interfaces de repositório, fila, relógio, RNG, notificador) | `domain` |
| 2 | `adapters/` | Implementações das portas: Postgres, Redis, WebSocket, HTTP, hashing de senha, memória (testes) | `domain`, `application` |
| 3 | `main/` | Composição (injeção de dependências), configuração, bootstrap de processos | tudo |

## 5. O Fluxo de Ação (Manifesto Cap. II Art. 2) — implementação

```
Cliente                 API (StartAction)                 Postgres                 Redis             Worker (ResolveAction)
  | ACTION_START  ------> | autentica sessão                 |                        |                     |
  |                       | carrega personagem+tile (FOR UPDATE)                      |                     |
  |                       | domain.validateStart(...)        |                        |                     |
  |                       | BEGIN; INSERT action_job(status=PENDING, completes_at)    |                     |
  |                       |        UPDATE characters SET busy_job_id=...; COMMIT      |                     |
  |                       | enfileira gatilho atrasado ------------------------------> | delay=completes_at |
  | <---- ACCEPTED(job) --|                                  |                        |                     |
  |                                                          |          (no horário)  | --> resolve(jobId)  |
  |                                                          | BEGIN; UPDATE action_job SET status=RESOLVING   |
  |                                                          |   WHERE id=$1 AND status=PENDING  (0 linhas ⇒ já resolvido: no-op)
  |                                                          | domain.resolve(...) ⇒ deltas                     |
  |                                                          | aplica deltas (tile, inventário, skill, peso)    |
  |                                                          | status=DONE, libera busy; INSERT event_outbox; COMMIT
  | <------------------------------ ACTION_COMPLETED (WSS, via outbox → pub/sub) ---------------------------- |
```

### Garantias e modos de falha

| Falha | Consequência sem proteção | Proteção |
|---|---|---|
| Redis perde o gatilho | ação nunca resolve (personagem preso) | **Reconciliador**: varre `action_job` com `status=PENDING AND completes_at < now() - margem` e resolve |
| Gatilho entregue 2× | recurso duplicado | Transição condicional `PENDING → RESOLVING` (só 1 transação vence) |
| Worker cai no meio | estado parcial | Tudo numa transação: ou aplica tudo ou nada; job volta a ser elegível |
| Dois `ACTION_START` simultâneos | duas ações paralelas | `SELECT … FOR UPDATE` no personagem + `busy_job_id` + índice único parcial de job ativo por personagem |
| Notificação perdida | cliente não atualiza | **Transactional outbox**: evento gravado na mesma transação; cliente também reconsulta estado ao reconectar |
| Relógio do cliente adulterado | ação acelerada | Duração calculada só no servidor; `completes_at` do servidor |

## 6. Segurança (OWASP ASVS nível 2 como alvo)

- Senhas: hash com **scrypt** (`node:crypto`, parâmetros N=2^15, r=8, p=1) + salt único; nunca em log.
- Sessões: token opaco aleatório (256 bits) guardado como hash no banco; cookie `HttpOnly; Secure; SameSite=Strict`; expiração e revogação.
- Toda entrada validada por esquema na fronteira (adapters), antes do caso de uso.
- Rate limiting por conta e por IP nos comandos e no login.
- Admin: papel explícito no banco; rotas de admin exigem papel; trilha de auditoria append-only.
- Segredos só por variáveis de ambiente (12-factor); nenhum segredo no repositório.

## 7. Observabilidade e operação

- Logs estruturados (JSON) com `requestId`/`jobId`/`characterId`; sem PII.
- Métricas: latência de comando (p50/p95/p99), jobs pendentes, atraso de resolução, reconciliações, erros por tipo.
- SLO inicial (Alfa): 99% dos jobs resolvidos em ≤ 2 s após `completes_at`; 0 jobs perdidos.
- Migrações de banco versionadas, sempre para frente, revisadas em PR.

## 8. O que é dívida do protótipo atual

O cliente em `src/` é um **protótipo single-player** (estado em `localStorage`, regras dentro de componentes React). Ele é a referência de UX, **não** a referência de regras. As regras canônicas migram para `server/src/domain`, e o cliente passa a consumir o servidor (Fase I, ver guia de implementação).
