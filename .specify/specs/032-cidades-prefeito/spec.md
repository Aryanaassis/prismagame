# Spec 032 — Os Ritos da Governança: Cidades, Prefeito, Eleições e Impostos (Fase III, Item III-4)

**Status:** concluída em 2026-12-11 (`DEC-95`, decisão provisória sob `DEC-65`)
**Decisões relacionadas:** DEC-38/42 (emenda do Santuário), DEC-48 (conservação de moeda), DEC-65, DEC-89 (imposto de importação), DEC-92 (PvP), DEC-93 (posse de hexágono), DEC-95
**Fonte canônica:** Manifesto Capítulo IV, Artigo 1.4 Regra 3 (Santuário), Artigo 3.2 (Taxa de Mercado e TaxaPrefeitura 0%–25%) e Artigo 4.2 (Os Ritos da Governança)

## Contexto

Pela emenda `DEC-38/42`, o mundo nasce sem cidades e sem lei. Esta spec entrega a fundação de cidades por jogadores sobre hexágonos possuídos, o sistema de eleição mensal para Prefeito (taxa não-reembolsável de 10.000 moedas, 1 voto por conta `Player` com propriedade na cidade) e os poderes do Prefeito: ajustar a `TaxaPrefeitura` (`0%`–`25%`), a taxa de mercado (`0%`–`25%`) e ligar/desligar o estado de **Santuário** nos limites da cidade.

## Perguntas abertas (decisão do PO — valores provisórios na DEC-95)

1. **Q1 (Fundação de cidade):** Qualquer personagem dono do hexágono atual (na superfície) pode fundar uma cidade pagando `10.000` moedas no livro-razão (`CITY_FOUND`, sumidouro `tax`), desde que a distância até outra cidade seja `>= 25` hexes. Raio da cidade = `10` hexes; o fundador inicia como Prefeito.
2. **Q2 (Ciclo eleitoral):** Eleição mensal (`30 dias`); candidatura custa `10.000` moedas (`MAYOR_FEE`, canônico) e exige propriedade na cidade; 1 voto por `playerId` com propriedade na cidade (canônico).
3. **Q3 (Santuário e impostos):** O Prefeito ajusta `landTaxPct` (`0%`–`25%`), `marketTaxPct` (`0%`–`25%`, padrão `5%`) e alterna `sanctuary` (atualizando os hexágonos da cidade para o PvP da Spec 029).

## User Stories

### US-1 — Fundar uma cidade de jogadores
Como dono de um hexágono fora da área de outras cidades, quero fundar uma cidade pagando 10.000 moedas, criando um centro político com raio de 10 hexágonos.

### US-2 — Eleição mensal para Prefeito (1 voto por conta)
Como proprietário de terra dentro dos limites de uma cidade, quero me candidatar pagando 10.000 moedas e votar uma única vez por conta `Player`, impedindo manipulação com personagens secundários.

### US-3 — Governança do Prefeito (impostos e Santuário)
Como Prefeito eleito, quero ajustar a taxa de imposto sobre a terra (0%–25%), a taxa de mercado (0%–25%) e ativar/desativar o Santuário na cidade.

## Acceptance Scenarios

```gherkin
Scenario: Fundar cidade debita 10.000 moedas e elege o fundador como prefeito inicial
  Given personagem dono do hexágono (30, 0) com 15.000 moedas e nenhuma cidade a menos de 25 hexes
  When dispara POST /v1/characters/:id/cities com nome "Porto Alvo"
  Then 10.000 moedas são debitadas no livro-razão (CITY_FOUND)
  And a cidade nasce com raio 10, marketTaxPct 5, landTaxPct 0 e sanctuary false

Scenario: Candidatura exige propriedade + 10.000 moedas e voto é único por conta Player
  Given uma cidade em (30, 0) e dois personagens da mesma conta Player com terra na cidade
  When um deles se candidata (paga 10.000) e o primeiro vota
  Then o segundo personagem da mesma conta Player é recusado com ALREADY_VOTED (409)

Scenario: Prefeito ajusta taxas (0-25%) e ativa Santuário nos hexágonos da cidade
  Given o Prefeito da cidade
  When dispara PUT /v1/characters/:id/cities/:cityId/policy com landTaxPct 15, marketTaxPct 8 e sanctuary true
  Then a política da cidade é atualizada e os hexágonos no raio ficam com sanctuary = true
```

## Functional Requirements

- **FR-001 (Domínio puro):** `server/src/domain/city.ts` implementa `CITY` (custo 10.000, candidatura 10.000, raio 10, distância mínima 25, taxas 0–25%, ciclo 30 dias), `validateCityName`, `validateCityFounding`, `validatePolicyUpdate` e `tallyElection`.
- **FR-002 (Migração):** `038_cities_governance.sql` cria `cities`, `city_candidates` e `city_votes` (com `PRIMARY KEY (city_id, election_cycle, player_id)` garantindo 1 voto por conta no banco!) e adiciona `'CITY_FOUND'` e `'MAYOR_FEE'` em `coin_ledger`.
- **FR-003 (Portas e adaptadores):** `Memory` e `Postgres` implementam persistência de cidades, candidaturas, votos e atualização de Santuário por raio, passando no contrato.
- **FR-004 (Casos de uso e HTTP):** `foundCity`, `runForMayor`, `voteMayor`, `concludeElection`, `setCityPolicy`, `listCities` em `server/src/application/cities.ts` + rotas HTTP em `/v1/cities` e `/v1/characters/:id/cities/*`.
- **FR-005 (Cliente):** Métodos tipados em `api.ts` e mensagens de erro em `view-model.ts`.

## Success Criteria

- [x] **SC-001:** Testes unitários cobrem todas as regras de fundação, nome, limites de taxa 0–25%, 1 voto por conta e apuração.
- [x] **SC-002:** Testes de aplicação, contrato (Memória + PGlite) e HTTP provam fundação, candidatura (10k), bloqueio de voto duplo da mesma conta `Player`, apuração de novo prefeito e ativação de Santuário.
- [x] **SC-003:** Todos os portões passam e prova ao vivo em `prismma_live` com migração `038`.
