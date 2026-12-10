# 018 — Masmorras instanciáveis — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** CONCLUÍDA em 2026-12-10 · APPROVED em 2026-12-10 (DEC-77 do PO; o resto em decisões provisórias, DEC-78, com a autorização do PO de 2026-12-10)
> **Fontes:** DEC-77 (masmorras instanciáveis, não editáveis pelos jogadores; construções e tudo o que ocorrer lá dentro é temporário); DEC-69 (entradas como portais vagantes); spec 014 (portais); specs 009 a 013 (caminhar, coletar, construir, caçar por área no nível do personagem).

## Contexto

- Os portais vagantes (spec 014) já levam a exploração rápida ("Explorar"). Falta entrar: uma masmorra de verdade, com mapa, monstros e baús.
- O PO decidiu (DEC-77): cada entrada abre uma instância; o terreno lá dentro não se edita; tudo o que se fizer lá some quando ela fecha.

## Escopo

- **Instância por nível:** cada masmorra aberta ganha um nível próprio do mundo (−100, −101, …), gerado na abertura a partir de uma semente: chão de Masmorra, paredes na borda e pilares por dentro, baús e a saída no ponto de entrada. O mapa, a caminhada, a coleta (abrir baú), a caça por área e a construção de objetos já funcionam no nível do personagem.
- **Entrar:** num portal de Ruína (os tipos do conteúdo), a ação "Entrar na masmorra" abre uma instância só do personagem e o leva à saída dela.
- **Sair:** na saída, "Sair da masmorra" volta ao lugar da entrada na superfície e fecha a instância. Ao vencer o prazo (2 h), o processo do servidor põe quem estiver lá dentro de volta na entrada e fecha.
- **Temporário (DEC-77):** fechar apaga os hexágonos do nível (paredes, baús abertos, construções). O que o personagem leva no inventário sai com ele.
- **Não editável (DEC-77):** paredes e pilares sem estoque não se coletam; lá dentro não se constrói piso nem passagem (só objetos, que somem com a instância).
- Fora: grupos (entrar junto), chefes, recompensa por completar, masmorras na caverna.

## User Stories

- **US-1:** como aventureiro, entro numa Ruína, caço o que vive lá, abro os baús e saio com o que achei.
- **US-2:** como jogador, sei que o que construir lá dentro é provisório: a masmorra se desfaz quando eu sair ou o prazo vencer.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Entrar
  Given um personagem livre no hexágono de um portal de Ruína
  When conclui "Entrar na masmorra"
  Then uma instância é aberta num nível novo, com paredes na borda, baús e a saída onde ele aparece, e o prazo de 2 h

Scenario: Sair com o que achou
  Given o personagem na saída da sua masmorra, com 2 Minérios de Cobre de um baú
  When conclui "Sair da masmorra"
  Then ele está na superfície, no lugar da entrada, com os 2 minérios; o nível da masmorra não tem mais hexágonos

Scenario: O prazo vence
  Given uma masmorra aberta há 2 h com o personagem dentro, ocupado
  When o processo do servidor roda
  Then o job dele é cancelado, ele volta à entrada e a instância fecha

Scenario: Não editável
  Given o personagem numa masmorra
  Then não há coleta nas paredes e construir piso ou passagem é recusado (UNBUILDABLE)
```

## Functional Requirements

- **FR-001 — Conteúdo:** `dungeons { kinds, enterMs, ttlMs, radius, biome, wallObject, chestObject, exitObject, chests, pillarChance }`; tipos de portal, bioma e objetos existentes; a parede e a saída sem estoque.
- **FR-002 — Geração:** determinística pela semente e pela âncora: disco de raio `radius`; a borda é parede; por dentro, pilar com chance `pillarChance` a partir da distância 2; `chests` baús entre os hexágonos alcançáveis da saída a partir da metade do raio; a saída na âncora.
- **FR-003 — Entrar:** o portal de um tipo de masmorra no hexágono do personagem, na superfície, livre; job ENTER_DUNGEON de `enterMs`; na conclusão, o portal ainda está lá: o nível é −100 − (contador mod 30.000), os hexágonos e a instância são gravados, o personagem vai à âncora no nível novo.
- **FR-004 — Sair:** job LEAVE_DUNGEON de `enterMs`, só no hexágono de saída da própria instância; na conclusão volta à âncora no nível 0 e fecha a instância (apaga os hexágonos e a linha).
- **FR-005 — Prazo:** o processo periódico fecha as instâncias vencidas: cancela o job de quem está dentro, devolve à âncora e apaga.
- **FR-006 — Não editável:** num nível de masmorra, estrutura de piso ou de dois níveis é recusada (UNBUILDABLE).
- **FR-007 — HTTP e cliente:** `POST /actions/enter-dungeon {portalId}` e `POST /actions/leave-dungeon`; o catálogo leva os tipos; o menu do portal ganha "Entrar na masmorra" e o da saída, "Sair da masmorra"; o mapa diz "Masmorra" no nível dela.

## Success Criteria

- [x] SC-001: os quatro cenários, nos dois adaptadores (instância, hexágonos e jobs com contrato). `dungeon-flow.test.ts` (entrar, abrir baú, sair; prazo com job cancelado; recusas; portal que andou; piso recusado); contrato de abrir, achar, vencidas, quem está dentro e fechar apagando também a rebrota, e dos jobs ENTER_DUNGEON e LEAVE_DUNGEON, na memória e no PGlite.
- [x] SC-002: a geração da Alfa: tamanho, paredes, pilares, baús alcançáveis, e quanto tempo levam abrir e fechar no PostgreSQL nativo. `scripts/measure-dungeon.mjs`: 217 hexágonos, 67,3 de parede e pilar em média, 3 baús alcançáveis em todas as 200 sementes; no PostgreSQL 16.6 nativo, abrir em 8,3 ms e fechar em 5,9 ms (medianas de 20).
- [x] SC-003: ao vivo em 390 × 844: entrar numa Ruína, abrir um baú e sair com o item. Feito em 2026-12-10: Ruína em (24, −123); o menu mostrou "Masmorra · Entrar · 3,0 s · Instância só sua; o que acontecer lá dentro se desfaz"; dentro, o selo "Masmorra", paredes, pilares e 2 baús à vista; "Abriu Baú: +2 Minério de Cobre"; na saída, "Saiu da masmorra; ela se desfez", de volta à superfície com o minério no inventário.
- [x] SC-004: suíte verde, cobertura nos limiares, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde. Servidor 900 testes (51 só na CI), 99,49% linhas / 93,45% ramos; cliente 500; Gauntlet e Validator PASS; catraca 64; `next build` 14/14.

## Decisões provisórias (DEC-78)

| # | Pergunta | Decisão provisória |
|---|---|---|
| Q1 | Que portal leva à masmorra? | A Ruína; o Esconderijo continua só para explorar. |
| Q2 | Quem entra junto? | Ninguém: instância do personagem (não há grupos ainda). |
| Q3 | Quanto dura? | 2 h; vencido, o personagem volta à entrada. |
| Q4 | O que é "tudo que ocorrer lá" (DEC-77)? | O mundo de dentro: terreno, construções, baús abertos. O inventário sai com o personagem. |
| Q5 | Como é o mapa? | Disco de raio 8, paredes na borda, 12% de pilares, 3 baús com minério e seda; aranhas e morcegos. |
| Q6 | Como se numeram as instâncias? | Nível −100 − (contador mod 30.000). |

## Achados

- **O nível deixou de ser só superfície e caverna:** `Level` virou número (0, −1 e de −100 para baixo), e as checagens do banco aceitam os níveis de masmorra. A troca de nível pela entrada de caverna continua só entre 0 e −1: dentro da masmorra não há objeto que ligue níveis.
- **O evento da saída diz para onde (`to`):** o diário o lia como chegada de caminhada ("Chegou a…"); a masmorra agora é lida antes.
- **O selo do mapa subiu a complexidade da tela** além do limite do Gauntlet; virou um componente próprio.
- **Reaproveitar um nível depois de 30.000 instâncias** fecha a instância antiga antes; o caso está no código, mas não num teste de fluxo (exigiria abrir 30.000 instâncias ou dois personagens com o contador forjado). Fica anotado como risco baixo.

