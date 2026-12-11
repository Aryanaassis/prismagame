# Spec 030 — Lei da Terra: Posse de Hexágono e Imposto Semanal (Fase III, Item III-2)

**Status:** concluída em 2026-12-11 (`DEC-93`, decisão provisória sob `DEC-65`)
**Decisões relacionadas:** DEC-38/42, DEC-48 (conservação de moeda), DEC-65, DEC-83 (clãs), DEC-92 (PvP), DEC-93
**Fonte canônica:** Manifesto Capítulo IV, Artigo 3.2 (Imposto sobre a Terra) e Artigo 4.1 (Posse de HexTiles)

## Contexto

A Fase III exige propriedade formal da terra como base para cidades/prefeito (III-4) e guerra de clãs com Torres de Controle (III-3). Esta spec entrega a reivindicação e o abandono de hexágonos por personagem ou por clã, a fórmula canônica do Imposto Semanal sobre a Terra (Manifesto IV 3.2), a proteção de construção no hexágono próprio e a exibição do dono no viewport do cliente.

## Perguntas abertas (decisão do PO — valores provisórios na DEC-93)

1. **Q1 (Custo de reivindicar):** `200` moedas pagas pelo livro-razão (sumidouro `tax`, motivo `LAND_CLAIM`) para reivindicar um hexágono de terra livre na superfície fora do raio seguro do nascimento (`> 5` hexes).
2. **Q2 (Limite de posse):** até `5` hexágonos por personagem individual e até `25` hexágonos por clã (reivindicação em nome do clã exige permissão `TREASURY`).
3. **Q3 (O que a posse dá):** proteção exclusiva de construção no hexágono (apenas o dono ou membros do clã dono podem construir ali) e exibição pública da posse no hexágono selecionado; base para Torres de Controle (III-3) e Cidades (III-4).
4. **Q4 (Imposto semanal):** fórmula canônica `ImpostoSemanal = ceil((50 + ValorRecursos/1000 + ValorMelhorias*0.1) * (1 + TaxaPrefeitura/100))`, cobrado semanalmente pelo livro-razão (`LAND_TAX`); sem saldo, a posse é liberada.

## User Stories

### US-1 — Reivindicar e abandonar um hexágono
Como jogador na superfície fora da zona de nascimento, quero reivindicar um hexágono de terra livre (para mim ou para o meu clã) pagando 200 moedas, e poder abandoná-lo quando não quiser mais pagar imposto.

### US-2 — Proteção de construção e transparência no mapa
Como dono de um hexágono (ou membro do clã dono), quero que o mapa mostre quem possui o hexágono e impeça estranhos de construir na minha terra.

### US-3 — Imposto semanal sobre a terra (sumidouro de moeda)
Como operador da economia, quero que cada hexágono possuído cobre o imposto semanal canônico do Manifesto IV 3.2 pelo livro-razão, liberando a terra automaticamente se o dono não tiver saldo.

## Acceptance Scenarios

```gherkin
Scenario: Reivindicar hexágono livre debita 200 moedas no livro-razão e registra posse
  Given um personagem com 250 moedas na superfície a mais de 5 hexes do nascimento em terreno LAND livre
  When dispara POST /v1/characters/:id/territory/claim
  Then o servidor debita 200 moedas no livro-razão (motivo LAND_CLAIM, sumidouro tax)
  And grava owner_character_id no hexágono

Scenario: Reivindicação respeita limites, água, zona de nascimento e posse existente
  Given um hexágono já possuído, de água, na caverna, ou dentro do raio 5 do nascimento
  When um jogador tenta reivindicá-lo
  Then o servidor recusa com ALREADY_CLAIMED, NOT_CLAIMABLE ou TOO_CLOSE_TO_SPAWN (422)

Scenario: Fórmula canônica do Imposto Semanal (Manifesto IV 3.2)
  Given ValorRecursos = 10000, ValorMelhorias = 200 e TaxaPrefeitura = 10%
  When o domínio calcula weeklyLandTax
  Then o resultado é ceil((50 + 10 + 20) * 1.1) = 88 moedas

Scenario: Abandonar hexágono libera a posse
  Given o dono (ou membro com permissão TREASURY do clã dono) no próprio hexágono
  When dispara POST /v1/characters/:id/territory/abandon
  Then o hexágono volta a ficar sem dono
```

## Functional Requirements

- **FR-001 (Domínio puro):** `server/src/domain/territory.ts` implementa `TERRITORY` (custo 200, limites 5/25, raio seguro 5), `weeklyLandTax(resourceValue, improvementValue, mayorTaxPct)`, `validateClaim(...)` e `canModifyTile(...)`.
- **FR-002 (Migração):** `036_hex_ownership.sql` adiciona `owner_character_id`, `owner_clan_id`, `claimed_at`, `last_tax_week` em `hex_tiles` (com índices parciais por dono) e adiciona `'LAND_CLAIM'` e `'LAND_TAX'` em `coin_ledger`.
- **FR-003 (Portas e adaptadores):** `GameStore` suporta `setTileOwner`, `countOwnedTiles` e `lockTile` expondo `owner`; `Memory` e `Postgres` passam no contrato.
- **FR-004 (Casos de uso e HTTP):** `claimHex`, `abandonHex` e `collectLandTax` em `server/src/application/territory.ts`; rotas `POST /v1/characters/:characterId/territory/claim` e `POST /v1/characters/:characterId/territory/abandon`.
- **FR-005 (Cliente):** Menu do hexágono exibe dono (quando houver) e oferece **Reivindicar terra (200 moedas)** ou **Abandonar terra** no hexágono atual.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem a fórmula canônica do Imposto Semanal, limites 5/25, zona de nascimento, água/caverna e posse por clã.
- [x] **SC-002:** Testes de aplicação, contrato (Memória + PGlite) e HTTP validam reivindicação, abandono, conservação de moeda no livro-razão e inadimplência no imposto semanal.
- [x] **SC-003:** Todos os portões passam (servidor, cliente, Gauntlet, `tsc-ratchet`, `validate.mjs`, `next build`) e prova ao vivo em `prismma_live`.
