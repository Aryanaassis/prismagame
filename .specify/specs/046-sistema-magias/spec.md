# 046 — Sistema de Magias: Grimórios por Bioma, Tomos, Magias Supremas e Custo Vital — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-12 · **Status:** concluída em 2026-12-12 (`DEC-110`, ordem direta do PO em 2026-12-12)
> **Fontes:** Manifesto Cap. II 1.2–1.3 (teto global de 7000 pontos de skill, IMM-003), DEC-48 (alcançabilidade verificada), DEC-55 (tela única).

## Contexto

O mundo de Prismma Eternal não nasce com magias conhecidas: o conhecimento arcano é conquistado pela exploração e caça de criaturas mágicas, reunindo **Fragmentos de Grimório** específicos de cada bioma, combinando-os em **Tomos de Área** e, ao dominar todos os Tomos do mundo, despertando as **Magias Supremas**. Neste mundo, **a magia drena vida e atributos** do conjurador, exigindo preparo, maestria ou contramedidas para amenizar, contrabalancear ou anular o sacrifício.

## User Stories

- **US-1:** como jogador, começo sem magias e encontro Fragmentos de Grimório ao derrotar criaturas mágicas; ao reunir os fragmentos de um bioma, monto o Grimório daquele bioma e libero suas magias contextualizadas.
- **US-2:** como jogador, ao reunir todos os Grimórios de uma área, encaderno um Tomo liberando magias avançadas; ao reunir todos os Tomos do mundo, libero as Magias Supremas.
- **US-3:** como jogador, cada magia aprendida evolui como uma skill (dentro do teto global de 7000 pontos), e toda conjuração drena Vida ou Atributos (temporários ou permanentes), podendo ser amenizada ou anulada com maestria ou itens catalisadores/contramedidas.

## Acceptance Scenarios

- **Given** um personagem novo, **When** consulta `GET /v1/characters/:id/magic`, **Then** não possui nenhum grimório, tomo ou magia aprendida.
- **Given** um personagem com 3 Fragmentos de Grimório da Mata, **When** monta o Grimório das Matas, **Then** os fragmentos são consumidos e as 2 magias do bioma são liberadas com skill inicial `0`.
- **Given** um personagem com todos os Grimórios de uma área, **When** encaderna o Tomo correspondente, **Then** libera as magias avançadas; reunindo os 3 Tomos, libera as Magias Supremas.
- **Given** um personagem conjurando uma magia, **When** não usa contramedida, **Then** perde HP (e sofre dreno de atributo se a magia exigir) e ganha pontos na skill da magia; **When** usa uma contramedida (ex.: Cálice de Âmbar), **Then** o catalisador é consumido e o dreno vital é amenizado ou anulado.

## Functional Requirements

- **FR-001 (Catálogo arcano e Lei do Preço Vital — `server/src/domain/magic.ts`):** 6 Grimórios de Bioma, 3 Tomos de Área, 1 Códice Supremo, 12 Magias (6 básicas, 4 avançadas, 2 supremas) e 3 Contramedidas (`siphon-elixir`, `amber-chalice`, `preservation-seal`). Cálculo de dreno reduzido pela skill da magia e pelas contramedidas.
- **FR-002 (Persistência — `042_magic_system.sql`):** Tabelas `character_grimoires`, `character_tomes`, `character_spells` e `character_stat_drains` (temporários com `expires_at` e permanentes com `expires_at IS NULL`).
- **FR-003 (Casos de uso e rotas HTTP):** `GET /v1/characters/:id/magic`, `POST .../magic/grimoires/:grimoireId`, `POST .../magic/tomes/:tomeId`, `POST .../magic/supreme`, `POST .../magic/cast`. Cada magia usa skill `spell:<id>` integrada ao teto de `7000` (IMM-003).
- **FR-004 (Interface `MagicScreen.tsx`):** Nova aba **Magia** (`M`) no HUD com sub-abas **Conjurar**, **Grimórios** e **Tomos & Supremo**, exibindo drenos ativos, contramedidas disponíveis e custos reais em HP/Atributos.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem `magic.ts` (progressão grimório → tomo → supremo, dreno vital/atributo, redução por skill e anulação por contramedida) e `magic-flow.test.ts` (fluxo completo + conservação de inventário e teto de skills).
- [x] **SC-002:** Alcançabilidade 100% em `game-content.test.ts` com todos os fragmentos de grimório dropados por criaturas mágicas.
- [x] **SC-003:** Todos os portões verdes (Jest servidor + cliente, Gauntlet PASS, `tsc-ratchet` 0/0, `validate.mjs` PASS, `next build` verde).
