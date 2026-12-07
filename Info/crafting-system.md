# Sistema de Crafting (Atual)

## Visão Geral

O crafting usa receitas definidas em código e agregadas em `allRecipes` (`src/lib/data.ts`). Cada `Recipe` pode exigir uma estação (`stationRequired`) com tier mínimo e opcionalmente define o tempo de fabricação (`craftTimeMs`). Estações vêm de construções que "providenciam" uma estação com determinado tier.

## Estrutura de Dados

```typescript
// Tipos usados atualmente (src/lib/types.ts)
export interface Ingredient { id: string; quantity: number; }
export interface StationRequirement { id: 'smelter' | 'forge' | 'kitchen' | 'warehouse' | 'camp' | string; minTier: number; }
export interface Recipe {
  id: string;
  name: string;
  description: string;
  inputs: Ingredient[];
  output: { id: string; quantity: number };
  stationRequired?: StationRequirement;
  craftTimeMs?: number;
}
```

- `stationRequired` é opcional; quando presente, bloqueia a receita até haver a estação e o `minTier` exigidos.
- `craftTimeMs` controla o tempo de fabricação. Se ausente, cabe ao cliente definir padrão/UX.
- Receitas aprendidas por jogador: `Player.knownRecipeIds?: string[]`.

## Estações de Trabalho

Estações disponíveis no código (src/lib/types.ts):
- `smelter` — fundição (ex.: refino de minério)
- `forge` — forja (ex.: ferramentas/armas de metal)
- `kitchen` — cozinha (ex.: comidas/poções simples)
- `camp`, `warehouse` — declaradas, uso atual limitado a provisão/estrutura

Construções que fornecem estações (src/lib/data.ts → `mockBuildingTemplates`):
- `smelter-t1` → `provides: { stationId: 'smelter', tier: 1 }`
- `forge-t1` → `provides: { stationId: 'forge', tier: 1 }`
- `camp-t1` → `provides: { stationId: 'kitchen', tier: 1 }`

## Exemplos de Receitas Reais

Do arquivo `src/lib/data.ts`:

- `smelt-iron`
  - `inputs`: `iron-ore(2)`, `charcoal(1)`
  - `output`: `iron-ingot(1)`
  - `stationRequired`: `{ id: 'smelter', minTier: 1 }`
  - `craftTimeMs`: não definido (usa padrão/UX)

- `healing-potion-basic-recipe`
  - `inputs`: `berries(3)`, `honey(1)`, `blue-mushroom(1)`
  - `output`: `healing-potion-basic(1)`
  - `craftTimeMs`: `8000`
  - `stationRequired`: `{ id: 'kitchen', minTier: 1 }`

- `carrot-bread`
  - `inputs`: `carrot(1)`
  - `output`: `carrot-bread(1)`
  - `craftTimeMs`: `4000`
  - `stationRequired`: não exigida

> Observação: `allRecipes = [...mockRecipes, ...cropRecipes, ...alchemyRecipes]`.

## Aprendizado de Receitas

- Jogador pode começar com `knownRecipeIds` (ver `mockPlayer`).
- Alguns itens têm `effects.learnRecipeId` para ensinar uma receita ao usar (ex.: `scroll-iron-ingot`).

## Estado de Recursos e Itens

- Itens de saída existem em `mockItems` e `cropItems` (ex.: `iron-ingot`, `healing-potion-basic`, `carrot-bread`).
- Poções têm uso reconhecido em `BattleView` (ex.: `strength-potion`, `speed-potion`, `defense-potion`, `mana-potion-basic`).

## Notas de Design (legado / não implementado)

- Categorias de crafting, sistema de qualidade, árvores de especialização e experiência por receita constavam em documentos anteriores, mas não fazem parte dos tipos atuais e não estão implementados.

Esta versão documenta fielmente os tipos e exemplos presentes no código atual e serve de base para futuras expansões.