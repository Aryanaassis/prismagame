# Spec 031 — Doutrinas da Guerra: Guerra de Clãs, Torres de Controle e Trégua (Fase III, Item III-3)

**Status:** concluída em 2026-12-11 (`DEC-94`, decisão provisória sob `DEC-65`)
**Decisões relacionadas:** DEC-38/42, DEC-48 (conservação de moeda), DEC-65, DEC-83 (clãs e diplomacia), DEC-92 (PvP), DEC-93 (posse de hexágono), DEC-94
**Fonte canônica:** Manifesto Capítulo IV, Artigo 4.3 (As Doutrinas da Guerra)

## Contexto

Com PvP direto (Spec 029) e Posse de Hexágono (Spec 030) ativos, a Fase III abre o conflito organizado entre clãs: declaração formal com sumidouro de 50.000 moedas, aviso prévio de 24 h, duração de 7 dias, destruição de Torres de Controle inimigas e período de trégua de 30 dias para o perdedor.

## Perguntas abertas (decisão do PO — valores provisórios na DEC-94)

1. **Q1 (Origem das 50.000 moedas):** Debitadas da **tesouraria do clã** declarante (com extrato `WAR`, permissão `DIPLOMACY`).
2. **Q2 (Local da declaração sem capitais — DEC-38):** Permitida de qualquer lugar enquanto não existem cidades/capitais (III-4).
3. **Q3 (Torre de Controle):** Construída em hexágono possuído pelo clã (`500` moedas da tesouraria, permissão `TREASURY`), com `500` de vida e valor `1.000` pontos; atacável em tick de `2 s` a até 1 hexágono durante guerra ativa.

## User Stories

### US-1 — Declarar guerra com aviso prévio de 24 h
Como diplomata/líder de um clã com 50.000 moedas na tesouraria, quero declarar guerra a outro clã (fora de trégua), iniciando um aviso prévio de 24 h seguido de 7 dias de guerra ativa.

### US-2 — Construir e atacar Torres de Controle
Como clã dono de hexágonos, quero erguer Torres de Controle para defender meu território; em guerra ativa, membros do clã inimigo podem atacar e destruir a torre, pontuando na guerra e liberando o hexágono.

### US-3 — Vitória por valor destruído e trégua de 30 dias
Ao fim dos 7 dias, o clã com maior valor de torres inimigas destruídas vence, e o perdedor entra em trégua de 30 dias sem poder declarar nem sofrer nova guerra.

## Acceptance Scenarios

```gherkin
Scenario: Declaração de guerra debita 50.000 da tesouraria e cria aviso prévio de 24 h + 7 dias ativos
  Given clã A com 60.000 na tesouraria e clã B fora de trégua
  When líder do clã A dispara POST /v1/characters/:id/war/declare contra clã B
  Then a tesouraria do clã A cai para 10.000 com lançamento WAR
  And a guerra inicia em WARMUP com startsAt = now + 24h e endsAt = startsAt + 7d

Scenario: Destruir Torre de Controle inimiga pontua na guerra e libera o hexágono
  Given guerra ACTIVE entre clã A e clã B e uma Torre de Controle do clã B no hexágono (10, 0)
  When membro do clã A ataca a torre adjacente até sua vida chegar a 0
  Then a torre é removida, o placar do clã A sobe em 1.000 e o hexágono (10, 0) perde a posse do clã B

Scenario: Fim da guerra declara vencedor e impõe trégua de 30 dias ao perdedor
  Given guerra vencida pelo clã A após endsAt
  When concludeWar é executado
  Then o clã B fica em trégua por 30 dias e novas declarações envolvendo o clã B são recusadas com IN_TRUCE
```

## Functional Requirements

- **FR-001 (Domínio puro):** `server/src/domain/war.ts` implementa `WAR` (50.000 moedas, 24 h warmup, 7 d duração, 30 d trégua, torre 500 HP / valor 1.000 / custo 500), `warStatusAt`, `validateWarDeclaration`, `validateTowerAttack`, `applyTowerStrike` e `resolveWarWinner`.
- **FR-002 (Migração):** `037_clan_wars.sql` cria tabelas `clan_wars` e `control_towers` e amplia `clan_treasury_ledger` para o tipo `'WAR'`.
- **FR-003 (Portas e adaptadores):** `GameStore` suporta operações de guerra, torre de controle e débito de tesouraria; `Memory` e `Postgres` passam no contrato.
- **FR-004 (Casos de uso e HTTP):** `declareWar`, `buildControlTower`, `attackControlTower`, `concludeWar` em `server/src/application/war.ts`; rotas `POST /v1/characters/:id/war/declare`, `/war/tower`, `/war/attack-tower` e `GET /v1/characters/:id/war`.
- **FR-005 (Cliente):** Métodos tipados em `api.ts`, `useGame.ts` e tradução de erros em `view-model.ts`.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem todas as regras do Manifesto IV 4.3 (24 h warmup, 7 d duração, 30 d trégua, 50.000 moedas, pontuação e vitória).
- [x] **SC-002:** Testes de aplicação, contrato (Memória + PGlite) e HTTP provam o ciclo completo: declarar → construir torre → destruir torre em guerra ativa → concluir guerra → bloqueio de trégua.
- [x] **SC-003:** Todos os portões passam e prova ao vivo em `prismma_live` com migração `037`.
