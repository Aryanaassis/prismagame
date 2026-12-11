# Spec 027 — Transporte: montarias e veículos

**Status:** Concluída em 2026-12-10 (aprovada pelo PO em 2026-12-10, fila II-3 do `handoff.md` §7.2)
**Decisões relacionadas:** DEC-84, DEC-89, DEC-90 (provisória)
**Depende de:** [Spec 009](../009-andar-ate-um-destino/spec.md), [Spec 020](../020-mercador/spec.md), [Spec 023](../023-commodities-regionais/spec.md)

## Contexto

Pela DEC-84, Prismma Eternal não tem teleporte nem *fast-travel*: toda mercadoria viaja carregada de um mercado local a outro. A pé, um personagem carrega no máximo 30 kg (`inventoryWeightMax: 30000`). Esta spec introduz **montarias e veículos** que aumentam a capacidade de carga e reduzem o tempo de viagem, sem nunca tornar a viagem instantânea.

## User Stories

### US-1 — Viajar mais rápido com montaria
Como jogador atravessando o continente, quero possuir um Cavalo de Montaria para reduzir o tempo de cada passo sem quebrar o ritmo de viagem no mapa.

### US-2 — Transportar grandes cargas entre mercados locais
Como mercador comprando commodities na Serra para vender na Orla, quero possuir uma Mula de Carga ou Carroça de Madeira para carregar dezenas de quilos extras e lucrar em caravanas.

## Acceptance Scenarios

1. **A pé vs montado:** Dado um personagem sem transporte e outro com `riding-horse` (fator `0.6`), o passo do montado custa 60% do tempo a pé e nunca menos que `100 ms`.
2. **Sem empilhamento infinito:** Dado um personagem com 5 `pack-mule` no inventário, o bônus de carga conta apenas 1 montaria ativa (`+50 kg`), nunca `5 × 50 kg`.
3. **Combinação montaria + veículo:** Dado um personagem com `riding-horse` (`+20 kg`, `0.6`) e `wooden-cart` (`+120 kg`, `0.85`), a capacidade extra é `+140 kg` e a velocidade respeita o limite da carroça (`0.85`).
4. **Compra pesada no mercado local:** Dado um personagem com `wooden-cart` (capacidade efetiva 150 kg), ele consegue comprar 100 kg de `iron-ore` no `mercador-da-serra`, compra que seria recusada (`OVERWEIGHT`) a pé (30 kg).

## Functional Requirements

- **FR-001 (Domínio puro):** `server/src/domain/transport.ts` define `TransportSpec`, `TransportProfile`, `effectiveTransport()`, `travelStepMs()`, `effectiveCarryCapacity()` e `transportErrors()`.
- **FR-002 (Conteúdo):** `server/content/alpha.json` declara os itens `pack-mule`, `riding-horse` e `wooden-cart` (`type: "TRANSPORT"`, `weightGrams: 0`), a lista `transports` validada em `validateContent()` e ofertas nos mercadores locais.
- **FR-003 (Movimento):** `startMove` (`server/src/application/start-move.ts`) aplica `effectiveTransport()` ao tempo de cada passo quando `transports` está configurado.
- **FR-004 (Carga na compra):** `startTrade` (`server/src/application/trade.ts`) usa `effectiveCarryCapacity()` ao calcular o espaço livre (`freeGrams`) na compra.

## Success Criteria

- **SC-001:** Testes automatizados provam que uma carga acima do limite a pé (ex.: 100 kg de `iron-ore`) é recusada sem transporte, aceita com `wooden-cart` e percorre a rota mais rápido que a pé, com tempo mínimo estritamente positivo (zero teleporte).
- **SC-002:** Todos os testes do servidor, Gauntlet (0 regressões), `validate.mjs` e `tsc` passam.
