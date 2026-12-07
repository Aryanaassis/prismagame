# Catálogo Mestre do Jogo (GAME_CATALOG)

Este arquivo documenta o catálogo unificado e tipado de elementos do jogo, servindo como fonte primária de verdade para consulta, balanceamento e evolução futura.

## Onde está
- Código: `src/lib/game-catalog.ts`
- Testes: `src/lib/__tests__/game-catalog.test.ts`

## O que agrega
- `itemsById`: índice de todos os itens (`allItems`) por `id`.
- `enemiesById`: índice de todos os inimigos (`mockEnemies`) por `id`.
- `recipesById`: índice de todas as receitas (`allRecipes`) por `id`.
- `biomes`: lista com `id`, `name`, e relacionamentos:
  - `enemies` (via `HUNT_TABLES`)
  - `cropResources` (invertidos de `cropBiomeRequirements`)
  - `herbs` (via `getHerbsForBiome`)
  - `gatherables` (derivados de `RegionGrid`/itens coletáveis por bioma)
  - `npcs` (via `defaultNPCSpawnConfig` quando disponível)
- `attributes`: atributos base (`strength`, `dexterity`, `intelligence`, `constitution`, `speed`) com descrições.
- `huntTables` e `enemyTiers`: referências diretas dos dados atuais.
- `cropResources`: catálogo de recursos de plantações.

> Observação: `BiomeId` foi expandido para incluir biomas adicionais: `savanna`, `jungle`, `coast`, `glacier`, `volcanic`.

## Como importar
```ts
import {
  GAME_CATALOG,
  getItem,
  getEnemy,
  getRecipe,
  getBiomeEnemies,
  getBiomeCropResources,
  getBiomeHerbs,
  getBiomeGatherables,
  getBiomeNPCs,
} from '@/lib/game-catalog';
```

## Exemplos de uso
- Buscar item por `id`:
```ts
const item = getItem('healing-potion-basic');
```
- Listar inimigos de um bioma:
```ts
const enemies = getBiomeEnemies('forest'); // ['goblin', 'wolf', ...]
```
- Recursos de plantação por bioma:
```ts
const crops = getBiomeCropResources('plains'); // ['wheat']
```
- Ervas por bioma (ex.: floresta):
```ts
const herbs = getBiomeHerbs('forest'); // ['sun-herb', 'glow-moss', ...]
```
- Coletáveis por bioma (ex.: vulcânica):
```ts
const gather = getBiomeGatherables('volcanic'); // ['stone', 'coal', 'raw-obsidian']
```
- NPCs por bioma (ex.: deserto; vazio se não configurado):
```ts
const npcs = getBiomeNPCs('desert'); // ['merchant', 'guard', ...] ou []
```
- Mapear tiers dos inimigos de Montanha:
```ts
const mountainTiers = getBiomeEnemies('mountain').map(id => ({ id, tier: GAME_CATALOG.enemyTiers[id] }));
```

## Racional
- Evita duplicação e desencontro: centraliza a consulta e permite balanceamentos consistentes.
- Mantém flexibilidade: referencia diretamente as fontes atuais (`data.ts`, `farming-config.ts`, `crop-spawn-config.ts`, `herb-spawn-config.ts`, `npc-spawn-config.ts`).
- Preparado para expansão: biomas como `savanna`, `jungle`, `coast`, `glacier` e `volcanic` já entram no tipo `BiomeId`; entradas ausentes em `HUNT_TABLES`/`defaultNPCSpawnConfig` retornam listas vazias.

## Próximos passos sugeridos
- Completar `HUNT_TABLES` para biomas recém-adicionados quando aplicável.
- Expandir `defaultNPCSpawnConfig` para cobrir todos os biomas (ou fornecer editor/Admin).
- Alinhar tipos de bioma em `types.ts`/UI com `BiomeId` onde necessário.
- Expor na UI de administração (CatalogExplorer) as novas relações (`herbs`, `gatherables`, `npcs`).
- Normalizar `effects` dos consumíveis e reduzir hardcodes em `BattleView.tsx`.
- Completar `HUNT_TABLES` para biomas sem entradas e alinhar tipos de bioma em `types.ts` com `BiomeId` se necessário.
- Expandir o catálogo para incluir `factions`, `npcs`, `buildings` e `kits`.
- Conectar uma interface de administração para edição e visualização do catálogo.