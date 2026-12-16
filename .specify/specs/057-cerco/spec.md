# 057 — Cerco — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-16 · **Status:** concluída em 2026-12-16 (decisão provisória) — regras do PO na `DEC-120` (Q4 da spec 051); números provisórios na `DEC-126`; meta do PO em 2026-12-16: "eliminar todas as incoerências do jogo"
> **Fontes:** [spec 051](../051-construcao-p2/spec.md) Q4, [spec 052](../052-portao/spec.md) (portão e chaves), [spec 031](../031-guerra-de-clas/spec.md) (guerra e Torre de Controle), [spec 049](../049-construcao-p0/spec.md) (desmonte modular), [Estudo 25](../../../docs/study/25-auditoria-construcoes.md) §4.2; `DEC-80`, `DEC-94`, `DEC-118`, `DEC-120`.

## Contexto (a incoerência)

A guerra de clãs existe (spec 031), mas as paredes e os portões são indestrutíveis: um clã fecha o território e o inimigo, em guerra, não tem como entrar. O Estudo 25 (§4.2) apontou a lacuna, e o PO decidiu a regra na `DEC-120`: paredes e portões têm vida; só se atacam durante guerra de clãs ativa contra o dono, com ferramentas (martelo e picareta); o dono ou o clã repara com martelo, gastando material proporcional ao dano.

## Decisões de desenho (provisórias, `DEC-126`)

- **Vida por face, dano por camada:** cada face tem vida pelo material: parede de madeira 100, parede de pedra 300, portão de madeira 150. O dano fica guardado por hexágono e por camada (`wall_damage`, `gate_damage`), dois inteiros pequenos, sem estrutura por face (`DEC-80`). O golpe mira uma face; quando o dano da camada chega à vida de uma face, **a face golpeada cai** e o dano da camada volta a 0. Uma camada sem faces tem dano 0.
- **Golpe:** ação instantânea com intervalo de 2 s, o mesmo relógio do PvP e da Torre (`last_pvp_at`). O dano é o da melhor ferramenta de cerco no inventário: picareta (`pickaxe`) 20, martelo (`hammer`) 12, pela etiqueta da ferramenta. Sem ferramenta: `MISSING_TOOL`.
- **Quem golpeia:** o personagem cujo clã está em guerra **ativa** contra o clã do dono do hexágono (o clã dono, ou o clã do personagem dono). Sem dono, sem clã do dono ou sem guerra ativa: `NO_ACTIVE_WAR`. Sem clã: `NOT_IN_CLAN`.
- **Alcance:** o hexágono alvo a até 1 hexágono, no mesmo nível do personagem, que tem de estar conectado (`OFFLINE`).
- **Queda da face:** não devolve material e não dá pontos de guerra (os pontos continuam só nas Torres, `DEC-94`).
- **Reparo:** quem tem a chave do hexágono (as mesmas do portão e do baú) repara a camada a até 1 hexágono, com martelo, instantaneamente. Custo: para cada insumo da obra, `ceil(qtd_da_obra / 6 × dano / vida_da_face)`, no mínimo 1. O dano volta a 0. Recusas: `NOTHING_TO_REPAIR`, `MISSING_TOOL`, `MISSING_INPUTS`, `NOT_ALLOWED` (sem a chave), `NOT_AT_LOCATION`, `BUSY`.
- **O dano aparece:** o hexágono do viewport traz `wallDamage`/`gateDamage` quando maior que 0; o mapa escurece a face danificada e o menu mostra a vida.

## User Stories

- **US-1:** como membro de um clã em guerra, derrubo a parede ou o portão do território inimigo com uma picareta ou um martelo.
- **US-2:** como dono, reparo a parede danificada gastando material.
- **US-3:** como jogador fora de guerra, não consigo derrubar a parede de ninguém.
- **US-4:** como jogador, vejo no mapa e no menu quanto dano a parede já levou.

## Acceptance Scenarios

- **Given** uma parede de madeira do clã B e o meu clã A em guerra ativa com B, **When** golpeio a face com a picareta, **Then** a camada leva 20 de dano; no 5º golpe (2 s entre eles) a face cai e o dano volta a 0.
- **Given** a mesma parede e nenhuma guerra ativa (ou ainda no aviso prévio), **When** golpeio, **Then** recebo `NO_ACTIVE_WAR` e nada muda.
- **Given** guerra ativa, **When** golpeio duas vezes em menos de 2 s, **Then** o 2º golpe recebe `PVP_COOLDOWN`.
- **Given** guerra ativa e nenhuma ferramenta, **When** golpeio, **Then** recebo `MISSING_TOOL`.
- **Given** uma face que não existe no hexágono, **When** golpeio, **Then** recebo `NO_STRUCTURE`.
- **Given** a minha parede de madeira com 40 de dano, um martelo e madeira, **When** reparo, **Then** gasto `ceil(3/6 × 40/100) = 1` de madeira e o dano volta a 0; sem a chave, `NOT_ALLOWED`.
- **Given** o portão derrubado numa face, **When** o inimigo anda por ali, **Then** a face está aberta para ele.

## Functional Requirements

- **FR-001 (dados):** a migração 048 acrescenta `hex_tiles.wall_damage` e `gate_damage` (`SMALLINT`, `>= 0`). `TileState`, `TileModularPatch` e `TileView` ganham os campos. Gravar uma camada com máscara 0 zera o dano dela nos dois adaptadores.
- **FR-002 (domínio):** `domain/siege.ts` traz a vida por face, o dano por ferramenta, a validação do golpe, a aplicação do golpe (dano, queda da face) e o custo do reparo, funções puras.
- **FR-003 (golpe):** `POST /v1/characters/:id/siege/strike` com `{ target: {q, r}, layer: 'wall' | 'gate', edge: 0..5 }` aplica o golpe na transação do hexágono travado, com as recusas acima.
- **FR-004 (reparo):** `POST /v1/characters/:id/siege/repair` com `{ target: {q, r}, layer }` repara com as recusas acima; os insumos saem do inventário na mesma transação.
- **FR-005 (ver):** o viewport traz o dano; o cliente mostra a vida da camada e oferece **Golpear parede/portão** (a face entre o alvo e o personagem) e **Reparar**.

## Success Criteria

- [x] **SC-001:** cada FR tem teste que falhou antes (domínio, fluxo, contrato Memória + PGlite + PostgreSQL real, HTTP e cliente).
- [x] **SC-002:** portões verdes: servidor, cliente, `tsc`, Gauntlet e `validate.mjs`.
- [x] **SC-003:** no jogo ao vivo, um clã em guerra derruba uma face de parede do outro e o dono repara outra.

## Perguntas abertas (decisão do PO)

- **Q1:** os números de vida e dano (madeira 100, pedra 300, portão 150; picareta 20, martelo 12) estão bons? (provisórios na `DEC-126`)
- **Q2:** derrubar uma face deve dar pontos de guerra, como a Torre? (hoje, não)
