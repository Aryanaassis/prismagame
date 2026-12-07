# Rito adversário tático 01 — Portão da Alfa (spec 001)

> **Data:** 2026-12-07 · **Nível:** 1, tático (Gaunlet `02-agentes/rito-adversario.md` §2) · **Persona:** Mobile/Performance (nova; nenhum rito tático anterior no projeto)
> **Incremento atacado:** o MVP como está em `main` após as specs 002 (mundo de 30 biomas, 5.419 hexes) e 003 (movimento por bioma).
> **Executor:** o agente de implementação, encarnando a persona. **Limitação declarada:** auditor = autor. Uma revisão independente fica a critério do PO.

## Lente de ataque

Latência e vazão do ciclo de ação: o mundo cresceu de ~100 para 5.419 hexes nas specs 002 e 003, e nenhum teste de carga foi refeito depois disso. A pergunta da persona: o servidor ainda responde no orçamento (`scripts/load.mjs`: p95 HTTP de jogo ≤ 250 ms; atraso do evento p95 ≤ 1 s) e o SC-005 da spec 001 (99% dos jobs resolvidos em ≤ 2 s) ainda vale?

## Ataques e evidências

| # | Ataque | Resultado medido |
|---|--------|------------------|
| 1 | Carga ao vivo: 50 jogadores, 60 s, composição dev (`node scripts/load.mjs http://127.0.0.1:8080 50 60`) | **CARGA FALHOU:** p95 HTTP 500 ms (orçamento 250 ms; medição anterior ao mundo grande: 135 ms). Eventos: p95 361 ms, máx 612 ms; 0 eventos perdidos; 0 respostas 5xx |
| 2 | Causa: cada transação do adaptador em memória copiava o estado inteiro (`structuredClone`), e as transações são serializadas | 16 ms por cópia com 5.419 hexes, o que limita a ~60 transações/s. O viewport também varria o mundo inteiro a cada consulta |
| 3 | SC-005 com PostgreSQL real (PGlite), agendador real e relógio real, 300 jobs vencendo em rajada | isolado: p99 666–1.012 ms ✅. Dentro da suíte paralela do Jest: p99 6.817 ms ❌ (o teste media a disputa de CPU entre os workers, não o servidor) |
| 4 | Suíte do servidor repetida 7 vezes (com e sem cobertura) | 1 falha intermitente na 1ª execução, não reproduzida nas 6 seguintes; o relatório da execução que falhou se perdeu |

## Achados

| ID | Classe | Achado | Correção | Dono | Estado |
|----|--------|--------|----------|------|--------|
| RT01-1 | MAIOR | Vazão da composição dev regrediu com o mundo de 5.419 hexes (p95 500 ms > 250 ms) | `memory-unit-of-work.ts`: os hexes passam a ser compartilhados entre transações (os adaptadores sempre substituem o objeto do hex, nunca o alteram no lugar); `memory-queries.ts`: o viewport visita só os hexes do raio (`hexesInRadius`). Nova medição: **p95 152 ms**, eventos p95 153 ms, máx 218 ms, **CARGA OK** | agente | corrigido |
| RT01-2 | MENOR | Medição de latência por relógio de parede não pode rodar dentro da suíte paralela | `npm run test:latency` roda o teste isolado (`--runInBand`), com passo próprio na CI do GitHub; na suíte comum ele é pulado | agente | corrigido |
| RT01-3 | MENOR | Falha intermitente da suíte do servidor (1 em 7), já registrada no log de 2026-12-06 como instabilidade do contrato sobre PGlite | não corrigido: sem reprodução, não há causa provada. Fica em observação na CI do GitHub | PO/agente | aberto |

O produção usa PostgreSQL, não o adaptador em memória; o RT01-1 afeta o desenvolvimento local e a CI de processo. A carga no caminho de produção (PostgreSQL + Redis reais) roda no job `system` da CI do GitHub.

## Veredito

**Incremento aceito**, com o achado MAIOR corrigido e medido de novo, e o RT01-3 aberto em observação.
