# 003 — Tempo de movimento por bioma — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-07 · **Status:** APPROVED (DEC-29: "o tempo de movimento varia por bioma"; "prossiga")
> **Fontes:** Manifesto Cap. I Art. 2 ("o tempo é o recurso universal"), Cap. II Art. 3 (ações por timer, servidor calcula o fim).
> **Origem:** pergunta 8 da arqueologia (`docs/study/arqueologia-01-prismma-game.md` §3.10, Visão de Região: a ETA considera "o custo de movimento do terreno"); custos base do estudo [`docs/study/13-movimentacao-no-mapa.md`](../../../docs/study/13-movimentacao-no-mapa.md) §6. Substitui a Q4 da spec 002 (tempo fixo). Depende da spec 002.

## Contexto

Hoje todo passo leva `moveTimeMs` (3.000 ms), seja numa planície ou numa geleira. O PO decidiu que o tempo varia com o bioma (DEC-29). Esta spec dá a cada bioma um **custo de movimento** (multiplicador) e faz o servidor calcular a duração do passo a partir do bioma de **destino**. O cliente passa a mostrar a estimativa antes de o jogador confirmar.

## User Stories

- **P1** — Como jogador, eu quero que atravessar montanhas e pântanos leve mais tempo que cruzar planícies, para que a escolha do caminho importe.
- **P1** — Como jogador, eu quero ver quanto tempo um passo vai levar antes de confirmar, para planejar.
- **P2** — Como designer, eu quero ajustar o custo de cada bioma só no conteúdo, sem código.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Duração pelo bioma de destino
  Given moveTimeMs = 3000 e o custo de movimento de MOUNTAIN = 1,6
  And um personagem livre ao lado de um hex MOUNTAIN
  When ele inicia o movimento para esse hex
  Then o job termina em 3000 × 1,6 = 4800 ms

Scenario: Custo desconhecido não quebra o jogo
  Given um hex cujo terreno não está no conteúdo (ex.: pintado por um editor antigo)
  When um personagem se move para ele
  Then a duração é moveTimeMs (custo 1)

Scenario: Conteúdo com custo inválido é recusado
  Given um bioma com custo de movimento ausente, zero, negativo ou acima do teto
  When o conteúdo é validado
  Then o servidor não sobe e aponta o bioma

Scenario: Estimativa no cliente
  Given o catálogo traz os biomas com seu custo
  When o jogador abre o menu de um hex vizinho
  Then a ação mostra a duração estimada (ex.: "Mover para cá · 4,8 s")
  And a duração efetiva continua sendo a calculada pelo servidor
```

## Functional Requirements

| ID | Requisito | Prioridade |
|----|-----------|------------|
| FR-001 | Cada bioma do conteúdo tem `moveCost`: número finito em [0,5; 5] (provisório, Q2) | P1 |
| FR-002 | Domínio: duração do passo = `round(moveTimeMs × moveCost do destino)`; terreno sem custo conhecido → custo 1 | P1 |
| FR-003 | `startMove` usa o custo do bioma do hex de destino lido na mesma transação (`lockTile`) | P1 |
| FR-004 | `GET /v1/catalog` inclui `biomes: [{ id, name, traversal, moveCost }]` e `moveTimeMs`, vindos do conteúdo | P2 |
| FR-005 | Cliente: a ação "Mover para cá" mostra a duração estimada em segundos, com uma casa decimal | P2 |
| FR-006 | `REQUIRES_VESSEL` (spec 002) vence o custo: água continua recusada | P1 |

## Success Criteria

- [x] SC-001: duração medida em teste para os 30 biomas = `round(3000 × moveCost)`
- [x] SC-002: catálogo HTTP com `biomes` e `moveTimeMs` vindos do conteúdo (os biomas não moram no banco, então não há contrato de adaptador a testar)
- [x] SC-003: servidor mantém cobertura ≥ 95% linhas / ≥ 90% ramos; Gauntlet e `npm run ci` PASS; catraca sem regressão
- [x] SC-004: prova ao vivo: passo para MOUNTAIN conclui em ≈ 4,8 s e para PLAINS em ≈ 3,0 s

## Key Entities (arquivos tocados)

| Entidade | Arquivo | O que muda |
|----------|---------|------------|
| Conteúdo | `server/src/domain/game-content.ts`, `server/content/alpha.json` | `moveCost` por bioma, validado |
| Movimento | `server/src/domain/movement.ts`, `application/start-move.ts` | duração pelo custo do destino |
| Catálogo | `server/src/application/ports.ts`, rota `/v1/catalog`, `src/lib/game-client/protocol.ts` | biomas e `moveTimeMs` no catálogo |
| Cliente | `src/lib/game-client/view-model.ts` | estimativa na ação de mover |

## Edge Cases

- [ ] Arredondamento: `round` para o ms inteiro mais próximo; custo 1,3 × 3000 = 3900 exato.
- [ ] Mudança do custo no conteúdo com jobs em andamento: o job já agendado mantém seu horário (o servidor não recalcula o passado).
- [ ] Sucessão de bioma (estudo 17, futuro): o custo segue o bioma **atual** do hex, que é o lido no `lockTile`.
- [ ] Embarcações (DEC-22, futura spec): o custo na água virá do barco, não do bioma.

## Questões abertas ao PO (nenhum valor de jogo foi inventado sem marcação)

| ID | Lacuna | Tratamento provisório |
|---|---|---|
| Q1 | Custo de cada um dos 30 biomas | os 7 do estudo 13 (Planície 1,0; Floresta 1,3; Montanha 1,6; Deserto 1,4; Tundra 1,4; Pântano 1,5; Rio 2,0) e os outros 23 por analogia de terreno, marcados como provisórios no conteúdo |
| Q2 | Limites do custo | [0,5; 5]: nenhum bioma é mais rápido que a metade nem mais lento que 5× |
| Q3 | Custo pelo bioma de destino, de origem ou pela média dos dois | destino (o terreno em que se entra), como no estudo 13 |
| Q4 | Estradas, montarias, carga e clima (estudo 13) alteram o custo? | fora desta spec; o multiplicador do bioma é a base para eles |

## Referências (// Ref:)

- Manifesto Cap. II Art. 3: ações por timer, conclusão calculada pelo servidor.
- `docs/study/13-movimentacao-no-mapa.md` §6: custos base por terreno.
