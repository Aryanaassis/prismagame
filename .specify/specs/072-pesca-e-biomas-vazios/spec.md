# 072 — Pesca, sal e biomas vazios — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17; decisão provisória `DEC-157`
> **Fontes:** [estudo 31](../../../docs/study/31-pesca-sal-e-biomas-vazios.md); specs [016](../016-flora-densidade/spec.md), [059](../059-fontes-das-commodities/spec.md), [069](../069-comer/spec.md), [070](../070-embarcacoes/spec.md).

## User Stories

- **US-1:** como pescador, pesco do barco, da margem ou no rio, e asso o que pesquei.
- **US-2:** como mercador, encontro o sal onde o jogo diz que ele nasce.
- **US-3:** como caçador, encontro caça em toda terra.

## Acceptance Scenarios

- **Given** um cardume a até 1 m e uma vara, **When** pesco, **Then** ganho peixe e o cardume diminui; esgotado, volta em 8 h.
- **Given** um cardume no caminho, **When** navego, **Then** passo por cima; ali não atraco nem lanço barco.
- **Given** o mundo já existente, **When** o conteúdo só acrescenta objetos, **Then** ele carrega sem regenerar e nada conhecido muda; qualquer outra mudança é recusada.

## Functional Requirements

- **FR-001:** água aceita objeto, desde que não seja sólido; entrada de caverna, só em terra.
- **FR-002:** acréscimo puro ao mundo planetário atualiza os parâmetros gravados, sem tocar em `hex_tiles`.
- **FR-003:** conteúdo `alpha-23`: cardume, vara, peixe, duas receitas, habilidade Pesca, sal no Arquipélago e no Salar.
- **FR-004:** todo bioma de terra, menos o rio, tem ao menos um animal.
- **FR-005:** toda origem declarada de commodity tem a fonte dela, conferida por teste.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`sailing-flow`, `pg-planetary-world`, `game-content`, `vessel-view`).
- [x] **SC-002:** suítes completas verdes com PostgreSQL real, cobertura no portão, `tsc` 0 e Gauntlet PASS.
- [x] **SC-003:** prova ao vivo: o mundo carregou sem regenerar e a pesca funcionou com conta de teste.
