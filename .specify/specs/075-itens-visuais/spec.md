# 075 — Itens visuais e equipamento — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — pedido do PO; decisão provisória `DEC-160`
> **Fontes:** [estudo 33](../../../docs/study/33-itens-visuais-e-mouse-que-age.md); specs [005](../005-lei-da-forja/spec.md), [006](../006-lei-da-espada/spec.md), [027](../027-transporte-montarias/spec.md), [053](../053-bau/spec.md), [055](../055-carga-coerente/spec.md), [070](../070-embarcacoes/spec.md).

## User Stories

- **US-1:** vejo cada item desenhado, do tamanho dele, numa grade que arrumo arrastando.
- **US-2:** escolho a arma, a armadura, a montaria e o veículo que uso; sem escolher, vale o melhor.
- **US-3:** troco com o baú, o porão e o mercador em janelas lado a lado.

## Acceptance Scenarios

- **Given** lança e adaga, **When** equipo a adaga, **Then** a caçada usa o dano da adaga.
- **Given** cavalo e mula, **When** escolho o cavalo, **Then** a carga é base + 20 kg e o passo é o do cavalo; **When** desmonto, **Then** ando a pé e posso correr.
- **Given** carga acima da base, **When** desmonto, **Then** OVERWEIGHT e nada muda.
- **Given** o item escolhido some do inventário, **Then** volta o automático.
- **Given** o baú aberto, **When** clico com o direito numa pilha, **Then** ela vai inteira para o outro lado; com Shift, uma unidade.
- **Given** o mercador, **Then** cada item mostra o preço já com a taxa; o que ele não compra fica apagado.

## Functional Requirements

- **FR-001:** desenho vetorial próprio por item (`item-art.ts`, `ItemIcon`); um teste exige desenho para todo item do conteúdo.
- **FR-002:** grade de 10 colunas (menos em tela estreita), encaixe automático, arrasto, arrumação no aparelho.
- **FR-003:** `loadout` JSONB em `characters` (migração 057); `POST /v1/characters/:id/equipment`; luta, passo e carga usam o que está em uso; catálogo traz `gearQuality` e `transports`.
- **FR-004:** ficha e dica com dano, armadura, carga, passo e efeito da comida, já com a qualidade.
- **FR-005:** janelas de baú, porão e mercador com duas grades; arrastar, clique direito, Shift e botões.

## Success Criteria

- [x] **SC-001:** cenários com teste (`equipment`, `equip-flow`, contrato nos dois adaptadores, `http-api`, `inventory-view`, `item-grid`, `ItemScreens`, `PlayScreen`).
- [x] **SC-002:** suítes verdes com PostgreSQL real, cobertura no portão, `tsc` 0, Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste e fotos (log de 2026-12-17).
