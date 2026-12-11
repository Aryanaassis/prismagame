# Spec 029 — Lei da Espada: PvP Direto e Protocolo de Prioridade (Fase III, Item III-1)

**Status:** concluída em 2026-12-11 (`DEC-92`, decisão provisória sob `DEC-65`)
**Decisões relacionadas:** DEC-38, DEC-42 (emenda do Santuário), DEC-48 (conservação de moeda), DEC-59 (Lei da Espada PvE), DEC-65, DEC-83 (diplomacia de clãs), DEC-92
**Fonte canônica:** Manifesto Capítulo IV, Artigo 1 (1.1 Fórmulas, 1.2 Combate em Tempo Real em ticks de 2 s, 1.4 Protocolo de Prioridade de Ação: Regras 1, 2 e 3)

## Contexto

A Fase III (Beta Aberto, Manifesto Cap. VI) inaugura o conflito direto entre jogadores. As fórmulas de acerto, dano e mitigação (Art. 1.1) já existem no domínio (`server/src/domain/combat.ts`). Esta spec entrega o combate direto PvP em tempo real (tick de 2 s, Art. 1.2), o Protocolo de Prioridade de Ação (Art. 1.4: interrupção imediata de ações com perda de 50% dos recursos comprometidos), a proteção de Santuário (`hex_tiles.sanctuary`, padrão `false` pela emenda DEC-38/42) e a proteção diplomática/de novato.

## Perguntas abertas (decisão do PO — valores provisórios na DEC-92)

1. **Q1 (Zonas / Santuário):** O mundo nasce sem Santuário padrão (`DEC-38/42`); todo hexágono com `sanctuary = false` fora do raio de proteção do nascimento é aberto a PvP. O campo `sanctuary` já fica pronto para o Prefeito (III-4).
2. **Q2 (Proteção de novato):** Personagens com soma de skills `< 50,0` (`500` em décimos) ou a `<= 5` hexes do ponto de nascimento (`spawn`) ficam protegidos (`NOVICE_PROTECTED`): não podem sofrer nem iniciar PvP.
3. **Q3 (Perda ao ser derrotado em PvP):** Ao cair a `0` de vida, o derrotado fica com `1` de vida (`COMBAT.defeatHealth`), é realocado ao nascimento e transfere **10% das moedas soltas** (`floor(coins * 0.1)`) ao vencedor via **livro-razão** (conservação de moeda 100%, `DEC-48`). Nenhum item é destruído nesta versão.
4. **Q4 (Recarga e diplomacia):** Recarga de `2.000 ms` por atacante (Art. 1.2), alcance `<= 1` hexágono no mesmo nível, e bloqueio contra si mesmo, membros do mesmo clã (`SAME_CLAN`) ou clã Aliado (`ALLY_PROTECTED`, spec 022).

## User Stories

### US-1 — Ataque PvP direto em território sem lei
Como jogador fora de Santuário e acima do nível de novato, quero desferir um golpe direto em outro personagem adjacente (até 1 m, mesmo nível) a cada 2 segundos usando as fórmulas canônicas da Lei da Espada, recebendo feedback imediato no mapa e no diário.

### US-2 — Protocolo de Prioridade de Ação (interrupção de tarefa)
Como atacante em território sem lei, ao golpear um personagem que esteja coletando, criando, construindo, caçando ou caminhando, a ação dele é interrompida imediatamente, perdendo todo o progresso e 50% dos recursos comprometidos (Manifesto IV 1.4 Regras 1 e 2).

### US-3 — Santuário, proteção de novato e diplomacia
Como novato, aliado de clã ou morador em hexágono de Santuário, quero estar protegido contra ataques PvP, recebendo recusa clara do servidor quando qualquer regra de proteção se aplicar.

### US-4 — Derrota com transferência justa de moedas
Como vencedor de um combate PvP, quando a vida do alvo chega a 0, ele é realocado ao ponto de nascimento com 1 de vida e 10% das moedas soltas dele passam para o meu saldo pelo livro-razão, sem criar nem destruir moeda.

## Acceptance Scenarios

```gherkin
Scenario: Ataque direto em território sem lei respeita fórmulas canônicas e tick de 2 s
  Given dois personagens não-novatos adjacentes na superfície fora de Santuário e fora do raio seguro do nascimento
  When o atacante dispara POST /v1/characters/:id/pvp/attack contra o defensor
  Then o servidor calcula acerto e dano pelas fórmulas do Manifesto IV 1.1
  And registra last_pvp_at do atacante e publica evento PVP_HIT para ambos
  And um segundo ataque em menos de 2.000 ms é recusado com PVP_COOLDOWN (409)

Scenario: Primazia da Ameaça interrompe criação/construção e devolve só 50% dos insumos
  Given o defensor executando uma ação CRAFT ou BUILD com insumos comprometidos
  When o atacante inicia um golpe PvP contra o defensor
  Then o job ativo do defensor é cancelado imediatamente com motivo PVP_INTERRUPTED
  And apenas floor(qty / 2) de cada insumo comprometido é devolvido ao inventário do defensor

Scenario: Santuário, novato e aliado bloqueiam PvP
  Given um hexágono com sanctuary = true (ou personagem novato, ou mesmo clã/Aliado)
  When o atacante tenta iniciar PvP
  Then o servidor recusa com IN_SANCTUARY, NOVICE_PROTECTED, SAME_CLAN ou ALLY_PROTECTED (422)
  And nenhuma vida, moeda ou job é alterado

Scenario: Derrota em PvP conserva moeda no livro-razão e realoca ao nascimento
  Given um defensor com 50 moedas e vida baixa
  When um golpe PvP reduz sua vida a 0 ou menos
  Then o defensor fica com 1 de vida e volta ao ponto de nascimento
  And 5 moedas saem do defensor e entram no atacante pelo livro-razão (soma líquida = 0)
```

## Functional Requirements

- **FR-001 (Domínio puro):** `server/src/domain/pvp.ts` implementa `validatePvpAttack`, `resolvePvpStrike` (reusando `hitChance` e `finalDamage` de `combat.ts`) e `interruptionRefund` (devolve `floor(qty / 2)` dos insumos).
- **FR-002 (Persistência e migração):** Migração `035_pvp_sanctuary.sql` adiciona `hex_tiles.sanctuary` (`BOOLEAN NOT NULL DEFAULT FALSE`), `characters.last_pvp_at` (`BIGINT NOT NULL DEFAULT 0`) e o motivo `'PVP_LOOT'` em `coin_ledger`.
- **FR-003 (Travamento sem deadlock):** `attackCharacter` em `server/src/application/pvp.ts` trava atacante e defensor em ordem determinística de ID (`idA < idB`) dentro de uma única transação ACID.
- **FR-004 (Protocolo de Prioridade):** Antes de aplicar o golpe, se o defensor tiver job ativo (`activeJobId`), ele é cancelado com motivo `'PVP_INTERRUPTED'`, devolvendo `floor(qty / 2)` dos insumos comprometidos (`craft.consumed` ou `build.consumed`) e emitindo `ACTION_CANCELLED`.
- **FR-005 (Derrota e livro-razão):** Se a vida do defensor cair a `<= 0`, sua vida vai a `1`, posição vai ao `spawn` (nível 0) e `floor(coins * 0.1)` é transferido ao atacante via `postLedger` com motivo `'PVP_LOOT'` (dois lançamentos simétricos: `-loot` e `+loot`).
- **FR-006 (HTTP e eventos):** `POST /v1/characters/:characterId/pvp/attack` com `{ targetCharacterId }`, emitindo `PVP_HIT` para atacante e defensor (incluindo `defeated` e `coinLoot`).
- **FR-007 (Cliente):** Ao selecionar um hexágono com outro personagem visível, o menu oferece **"Atacar <Nome>"** (desabilitado se distância > 1, mesmo clã ou Aliado) e o Diário traduz `PVP_HIT` e `PVP_INTERRUPTED`.

## Success Criteria

- [x] **SC-001:** Testes unitários e de aplicação cobrem 100% das regras do Art. 1.1, 1.2 e 1.4 (incluindo interrupção com perda de 50% e bloqueios de Santuário, novato, clã/aliado e cooldown).
- [x] **SC-002:** Teste de concorrência/conservação prova que ataques simultâneos mútuos não geram deadlock e a soma de moedas no livro-razão fecha em zero.
- [x] **SC-003:** Todos os portões passam (servidor com cobertura ≥ 95% linhas / ≥ 90% ramos, cliente Jest, Gauntlet 0 regressões, `tsc-ratchet` 0 erros, `validate.mjs` PASS, `next build` verde) e prova ao vivo com duas contas de teste em `prismma_live`.
