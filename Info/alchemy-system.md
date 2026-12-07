# Sistema de Alquimia (estado atual)

## Visão Geral

Há dois caminhos ativos no projeto:
- Poções via sistema de crafting (implementado): receitas em `src/lib/data.ts` (`alchemyRecipes`) que produzem itens consumíveis. Requerem a estação `kitchen` com tier mínimo e têm `craftTimeMs` definido.
- Laboratório de Alquimia (experimental): tipos em `src/lib/alchemy-types.ts`, dados em `src/lib/alchemy-data.ts` e UI em `src/components/game/AlchemyLabPanel.tsx`. A aba “Alquimia” existe, porém a ação de preparar (`onBrew`) ainda não altera inventário/estado e alguns IDs não possuem itens correspondentes.

## Estrutura de Dados (Crafting)

- `Recipe`: `id`, `name`, `description`, `inputs` (array de `{ id, quantity }`), `output` (`{ id, quantity }`), `craftTimeMs`, `stationRequired` (`{ id: BuildingStationId; minTier: number }`). Ver definição em `src/lib/types.ts`.

## Estação

- `kitchen` (BuildingStationId): usada por todas as receitas de poções atuais. Tier mínimo varia por receita (1 ou 2).

## Receitas de Poções Atuais (`src/lib/data.ts`)

- `healing-potion-basic-recipe`: berries(3), honey(1), blue-mushroom(1) → `healing-potion-basic`; `craftTimeMs` 8000; `kitchen` tier 1.
- `mana-potion-basic-recipe`: blue-mushroom(2), honey(1), kelp(1) → `mana-potion-basic`; `craftTimeMs` 10000; `kitchen` tier 1.
- `strength-potion-recipe`: pepper(2), honey(1), wolf-fang(1) → `strength-potion`; `craftTimeMs` 12000; `kitchen` tier 2.
- `speed-potion-recipe`: honey(2), blue-mushroom(1), bee-stinger(1) → `speed-potion`; `craftTimeMs` 15000; `kitchen` tier 2.
- `defense-potion-recipe`: blue-mushroom(1), honey(1), boar-hide(1) → `defense-potion`; `craftTimeMs` 10000; `kitchen` tier 1.

### Outras receitas relacionadas (fora de `alchemyRecipes`)

- `anti-venom-potion`: venom-gland(1), honey(1) → `anti-venom-potion`; sem `craftTimeMs` e sem `stationRequired` definidos. Esta receita está fora do grupo `alchemyRecipes` e segue o fluxo geral de crafting.

> Observação: apesar do item existir com `effects.heal: 8`, não há lógica implementada para remover veneno em combate no `BattleView.tsx`.

## Itens de Saída (mock)

- `healing-potion-basic`: consumable; `effects: { heal: 35 }`.
- `mana-potion-basic`: consumable; `effects: { heal: 25 }` (nota: nome sugere mana; efeito atual está como `heal`).
- `strength-potion`: consumable; `effects: { heal: 15 }`.
- `speed-potion`: consumable; `effects: { speedMultiplier: 1.3 }`.
- `defense-potion`: consumable; `effects: { heal: 10 }`.

## Integração de UI

- `CraftingPanel`: receitas com `id` contendo `potion`/`alchemy` ou itens de saída com nome "Poção" são categorizadas como “alquimia”.
- `AlchemyLabPanel` (experimental): exibe `potions` de `alchemy-data`; mostra processo, ingredientes e efeitos; o botão “Preparar Poção” não atualiza inventário/estado ainda.

## Limitações Conhecidas

- IDs do laboratório (ex.: `minor-healing-potion`, `invisibility-potion`) não possuem itens em `mockItems`, impactando ícones/exibição.
- Inventário inicial inclui `healing-potion` (sem definição em `mockItems`), enquanto as receitas produzem `healing-potion-basic`.

## Próximos Passos (opcional)

- Mapear `potions` do laboratório para `Item`s e conectar `onBrew` ao inventário.
- Padronizar efeitos das poções (se `mana` deve usar `mp` em vez de `heal`).