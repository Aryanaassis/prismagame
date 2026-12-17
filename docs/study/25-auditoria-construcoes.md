# Estudo 25 — Auditoria Completa e Rigorosa do Sistema de Construções

> **Data:** 2026-12-12 · **Escopo:** Specs `011` (Construir), `030` (Posse de Hexágono), `042` (Fauna Viva) e `045` (Construção Modular por Sub-Hexágono).
> **Arquivos auditados:** `server/src/domain/build.ts`, `modular-build.ts`, `walk.ts`, `hex.ts`, `server/src/application/start-build.ts`, `complete-build.ts`, `start-move.ts`, `resolve-job.ts`, `cancel-job.ts`, `server/src/adapters/fauna/fauna-world.ts`, `memory-store.ts`, `pg-game-store.ts`, `pg-game-queries.ts`, `character-routes.ts`, `schemas.ts`, `server/migrations/041_modular_build.sql`, `src/lib/game-client/build-view.ts`, `canvas-draw.ts`, `src/components/play/SidePanels.tsx`, `HexShapePicker.tsx`.
> **Natureza:** Somente auditoria (nenhum código alterado nesta etapa).
> **Andamento (2026-12-14):** os 5 P0 (C-01 a C-05) e o A-03 foram corrigidos pela [spec 049](../../.specify/specs/049-construcao-p0/spec.md) (`DEC-116`). Os P1 restantes (A-01, A-02, A-04, A-05) e os P2 seguem abertos.

---

## 1. Resumo Executivo

> **Estado em 2026-12-17:** todos os defeitos P0 e P1 foram corrigidos nas specs 049 e 050 (conferido no código); as lacunas P2 viraram as specs 051 a 054 e o cerco, a 057 (`DEC-126`). A coluna **Hoje** foi conferida no código na data.

A base geométrica e a persistência compacta em bitmasks de 6 bits (`DEC-80`, `DEC-108`) estão **bem projetadas**, e a conservação de materiais no cancelamento está íntegra. Porém, a auditoria ponta a ponta revelou **5 defeitos críticos (P0)** — incluindo **paredes modulares atravessáveis em movimento**, **construções modulares indestrutíveis/irreversíveis**, **bypass de colisão/ocupação** e **fauna atravessando paredes** — além de **5 defeitos de alta severidade (P1)** de UX, modelo de dados e cache de renderização.

| Camada | Saúde | Principal achado | Hoje (2026-12-17) |
|---|---|---|---|
| Geometria & Bitmasks (`modular-build.ts`) | 🟢 Sólida | Mapeamento axial das 6 arestas bate 100% entre servidor, SVG e Canvas 2D. | 🟢 Igual; o cerco usa as mesmas 6 faces (spec 057). |
| Conservação de Itens (`cancel-job.ts`) | 🟢 Sólida | Reembolsa exatamente `job.build.consumed` (com perda de 50% em `PVP_INTERRUPTED`). | 🟢 Igual. |
| Regras de Posicionamento (`build.ts`) | 🔴 Crítica | `mask !== undefined` pula checagem de `here.object` e `site.occupied` (`C-03`). | 🟢 Corrigido (spec 049, `DEC-116`): `placementProblem` confere objeto, ocupação e máscara. |
| Movimento & Colisão (`resolve-job.ts`, `start-move.ts`) | 🔴 Crítica | `completeStep` não passa `fromTile` → jogador atravessa parede modular erguida em trânsito (`C-01`). | 🟢 Corrigido (spec 049): o passo confere as faces da saída e da entrada; o portão entra pela chave do dono (spec 052). |
| Desmontagem & Persistência (`complete-build.ts`, `pg-game-store.ts`) | 🔴 Crítica | Paredes modulares e pisos parciais não podem ser desmontados; `COALESCE` impede gravar `NULL` (`C-02`). | 🟢 Corrigido (spec 049; valores na `DEC-118`): desmonte modular, gravação de `NULL` sem `COALESCE`. |
| Território & Concorrência (`start-build.ts`, `complete-build.ts`) | 🔴 Crítica | Lock duplicado, `passage` não checa dono no nível oposto e `completeBuild` não revalida dono (`C-04`). | 🟢 Corrigido (spec 049): uma trava, posse nos dois níveis e reconferida na conclusão. |
| Fauna Viva (`fauna-world.ts`) | 🔴 Crítica | `isWalkableTile` ignora `wallMask` → animais e monstros atravessam paredes modulares (`C-05`). | 🟢 Corrigido (spec 049): a fauna respeita parede, portão e Santuário (`crossable` em `fauna-world.ts`). |
| Cliente & UX (`build-view.ts`, `HexShapePicker.tsx`, `SidePanels.tsx`) | 🟠 Alta | Custo/tempo errados no menu, conflito `TILE_OCCUPIED` no próprio hexágono e 2 modelos incompatíveis de parede (`A-01`, `A-02`). | 🟢 Corrigido (spec 050, `DEC-117`): custo e tempo por face no menu, um modelo só de parede. |
| Renderização Canvas (`canvas-draw.ts`) | 🟠 Alta | Ignora `wallType`, omite `floorType`/`wallType` do hash de cache e piso cheio apaga o bioma original (`A-03`, `A-04`). | 🟢 Corrigido (specs 049 e 050): paleta por material, tipos no hash e piso sem apagar o bioma. |

---

## 2. Defeitos Críticos (🔴 P0)

### C-01 — Colisão de paredes modulares é ignorada durante a execução da caminhada
- **Onde:** [`server/src/application/resolve-job.ts:100-106`](../../server/src/application/resolve-job.ts#L100-L106)
- **Evidência:** Em `start-move.ts:79`, o A* chama `enterMs(rules, toTile, fromTile)` corretamente. Porém, na execução de cada passo em `completeStep`:
  ```ts
  const tile = await store.lockTile(job.target, level);
  if (!tile) return cancelJob(store, job, now, 'TARGET_GONE');
  if (rules && enterMs(rules, tile) === null) return cancelJob(store, job, now, 'PATH_BLOCKED');
  ```
  `completeStep` **não lê `fromTile`** e **não passa `fromTile` nem `tile.q/r`** para `enterMs`.
- **Impacto:** Se uma parede modular for concluída enquanto outro personagem caminha naquela rota, o personagem **atravessa a parede** sem cancelar o movimento.

### C-02 — Paredes modulares e pisos parciais são permanentes e indestrutíveis (impossível desmontar)
- **Onde:** [`server/src/application/complete-build.ts:39-47`](../../server/src/application/complete-build.ts#L39-L47) e [`server/src/adapters/postgres/pg-game-store.ts:640-646`](../../server/src/adapters/postgres/pg-game-store.ts#L640-L646)
- **Evidência:**
  - Quando uma parede é construída com `mask`, `completeBuild` grava apenas `wall_type`/`wall_mask` (sem `object` e sem `resources`). Como desmontar hoje depende de coletar `tile.object` (`verb: "Desmontar"`), **não existe nenhum caminho no servidor ou no cliente para remover uma face de parede ou um setor de piso**.
  - Agravante no PostgreSQL: `writeTileModular` usa `COALESCE($4, floor_type), COALESCE($5, floor_mask), COALESCE($6, wall_type), COALESCE($7, wall_mask)` — mesmo passando `floorType: null` ou `wallType: null`, o banco **mantém o valor antigo**.
- **Impacto:** Qualquer erro de clique no `HexShapePicker` ou tentativa de abrir uma porta/remodelar uma casa deixa o hexágono **permanentemente bloqueado**.

### C-03 — Construções modulares ignoram `here.object` e `site.occupied` no servidor
- **Onde:** [`server/src/domain/build.ts:84-91`](../../server/src/domain/build.ts#L84-L91)
- **Evidência:** O bloco `if (mask !== undefined)` retorna `null` **antes** das linhas 92–95 (`if (here.object !== null)` e `if (object !== null && rules.blocks(object) && site.occupied)`).
- **Impacto:**
  1. Via API (ou em condição de corrida), é possível colocar `wallMask` e `floorMask` em cima de árvores, pedras, veios, entradas de caverna e até em cima de uma `WALL_WOOD` inteira já existente.
  2. É possível fechar `wallMask = 63` em torno de outro jogador parado no hexágono (prendendo-o sem saída, já que não pode desmontar paredes modulares — `C-02`).

### C-04 — Falhas na proteção de território e lock duplicado na transação
- **Onde:** [`server/src/application/start-build.ts:91-96`](../../server/src/application/start-build.ts#L91-L96) e [`server/src/application/complete-build.ts:33-38`](../../server/src/application/complete-build.ts#L33-L38)
- **Evidência:**
  1. `createBuildJob` chama `store.lockTile(input.target, character.level)` na linha 91 e logo em seguida `readSite()` chama `store.lockTile` no mesmo hexágono na linha 96 (round-trip duplicado no PostgreSQL, contra `DEC-80`).
  2. Para `passage` (`bothLevels: true`), `canModifyTile` só é verificado no nível de origem (`character.level`): um jogador na caverna pode cavar uma passagem **para dentro de um hexágono protegido por outro clã na superfície**.
  3. `completeBuild` não revalida `canModifyTile`: se o hexágono for reivindicado durante o tempo de construção, a obra ainda é gravada no terreno alheio.

### C-05 — Fauna Viva atravessa paredes modulares
- **Onde:** [`server/src/adapters/fauna/fauna-world.ts:73-76`](../../server/src/adapters/fauna/fauna-world.ts#L73-L76) e [`server/src/domain/fauna.ts:192`](../../server/src/domain/fauna.ts#L192)
- **Evidência:** `isWalkableTile` só verifica `landBiomes.has(tile.terrain)` e `blockingObjects.has(tile.object)`, ignorando `tile.wallMask`. Além disso, `groupTilesByRegion` fixa `sanctuary: false` (linha 92).
- **Impacto:** Lobos, javalis e predadores atravessam qualquer muro modular construído pelos jogadores (e entram em áreas de Santuário).

---

## 3. Defeitos de Alta Severidade (🟠 P1)

### A-01 — `build-view.ts` e `HexShapePicker.tsx`: custo, tempo e bloqueios incorretos na UI
- **Onde:** [`src/lib/game-client/build-view.ts:102-112`](../../src/lib/game-client/build-view.ts#L102-L112) e [`src/components/play/HexShapePicker.tsx:106-137`](../../src/components/play/HexShapePicker.tsx#L106-L137)
- **Problemas:**
  1. `problemOf` exige **100% dos insumos da peça inteira** (`structure.inputs`): se o jogador tem 1 madeira (suficiente para 1 ou 2 faces de parede), a linha aparece desabilitada com *"Faltam materiais"*.
  2. Para `distance === 0` (próprio hexágono), `problemOf` marca `Parede de madeira` como `TILE_OCCUPIED` (*"Há alguém neste hexágono"*), embora paredes por face possam ser erguidas nas arestas do próprio hexágono; o botão `Formato` fica clicável ao lado de uma linha desabilitada com erro contraditório.
  3. O `HexShapePicker` não exibe o **custo escalado em materiais nem o tempo real** conforme o jogador seleciona/desmarca faces ou setores.
  4. O botão `Formato` continua visível mesmo quando `currentMask === 63` (hexágono já completo).

### A-02 — Dois modelos incompatíveis para `wooden-wall` no mesmo menu
- **Onde:** [`src/components/play/SidePanels.tsx:119-127`](../../src/components/play/SidePanels.tsx#L119-L127) e [`server/src/application/complete-build.ts:44-50`](../../server/src/application/complete-build.ts#L44-L50)
- **Evidência:**
  - Clicar direto em **Construir Parede de madeira** envia `mask: undefined` → grava `tile.object = 'WALL_WOOD'` (bloco central sólido, **desmontável**).
  - Clicar em **Formato → Inteiro → Construir** envia `mask: 63` → grava `tile.wallMask = 63` (6 arestas nas bordas, **indestrutível**, sem `tile.object`).
- **Impacto:** Duas representações diferentes para a mesma estrutura gerando comportamento e visual inconsistentes.

### A-03 — Piso completo (`floorMask === 63`) apaga permanentemente o bioma natural original
- **Onde:** [`server/src/application/complete-build.ts:42-43`](../../server/src/application/complete-build.ts#L42-L43)
- **Evidência:** `if (nextMask === FULL_MASK) await store.writeTileFloor(job.target, level, structure.places.floor);` substitui `hex_tiles.terrain_type` por `FLOOR_WOOD`.
- **Impacto:** Ao implementar desmontagem de piso, o servidor não saberá mais restaurar se aquele hexágono era `FOREST`, `PLAINS` ou `HILLS`. Manter `terrain_type` intacto e renderizar `floorMask === 63` como piso total resolve ambos os problemas (preserva o bioma e permite desfazer).

### A-04 — Cache de renderização stale e `wallType` ignorado no Canvas 2D
- **Onde:** [`src/lib/game-client/canvas-draw.ts:37, 60-91`](../../src/lib/game-client/canvas-draw.ts#L37-L91)
- **Evidência:**
  1. `tilesSignature` inclui `floorMask` e `wallMask`, mas **omite `floorType` e `wallType`** — trocar o material de um piso/parede com a mesma máscara não invalida `lastBaked`.
  2. `drawEdgeWalls` usa cores fixas de madeira (`#3b2412` / `#9a6e41`) e ignora `tile.wallType`, bloqueando paredes de pedra/metal.

### A-05 — O(4.921) desnecessário no A* e `mask` não rejeitada em estruturas não modulares
- **Onde:** [`server/src/application/start-move.ts:107-116`](../../server/src/application/start-move.ts#L107-L116) e [`server/src/domain/build.ts:84-91`](../../server/src/domain/build.ts#L84-L91)
- **Evidência:**
  1. Se o destino tiver `wallMask === 63` (fechado dos 6 lados), `validateWalkStart` não rejeita imediatamente e o A* lê até **4.921 hexágonos** (`WALK_RADIUS = 40`) antes de retornar `NO_PATH` (fere `DEC-80`).
  2. Enviar `{ structureId: "workbench", mask: 1 }` na API não é rejeitado por `placementProblem` (aceita e grava `mask` inútil no job).

---

## 4. Lacunas de Gameplay e Evolução (🟡 P2)

1. **Catálogo mínimo (4 estruturas):** Faltam **Parede de Pedra**, **Piso de Pedra**, **Porta / Portão** (passável pelo dono/clã, bloqueado para estranhos), **Baú / Armazém** e **Forja / Fogueira**.
2. **Sem durabilidade, reparo ou cerco:** Em Guerra de Clãs (Spec 031), paredes modulares não podem ser atacadas nem destruídas.
3. **Sem pré-visualização fantasma (Ghost Preview) no mapa:** O jogador só vê a forma no mini-SVG do menu, sem prévia translúcida sobre o hexágono real.
4. **Menu dentro de Masmorras:** `buildOptions` no cliente ainda lista *Piso de madeira* e *Passagem* dentro de Masmorras (`level < -1`), só falhando no servidor com `UNBUILDABLE`.

---

## 5. Pontos Positivos Verificados (✅)

- **Geometria axial flat-top 100% consistente:** As 6 direções em `EDGE_DIRECTIONS` (`SE, S, SW, NW, N, NE`) correspondem matematicamente aos vértices `(i*60° → (i+1)*60°)` em `HexShapePicker.tsx` e `canvas-draw.ts`.
- **Conservação de materiais íntegra:** `cancel-job.ts` reembolsa exatamente `job.build.consumed` (com perda de 50% em interrupção PvP).
- **Armazenamento compacto (`DEC-80`):** 2 bytes de bitmask (`SMALLINT` `0..63`) cobrem todas as 63 combinações de piso e 63 de parede por hexágono.
- **Validação de entrada HTTP:** `schemas.ts` restringe `mask` a inteiro `[1, 63]`.

---

## 6. Plano de Correção Recomendado (Ordem de Execução)

1. **Fase 1 (P0 — Integridade e Segurança):**
   - Corrigir `completeStep` em `resolve-job.ts` para checar `isEdgeBlocked` com `fromTile` + `tile`.
   - Criar ação/rota de **Desmontar modular** (remover faces de parede ou setores de piso com devolução parcial de material) e corrigir `writeTileModular` no PostgreSQL (sem `COALESCE` bloqueando `NULL`).
   - Corrigir `placementProblem` em `build.ts` (checar `here.object`, impedir fechar outro jogador vivo com `mask === 63`, rejeitar `mask` em estruturas não modulares).
   - Unificar lock em `start-build.ts`, checar `canModifyTile` no nível oposto da `Passagem` e revalidar dono em `completeBuild`.
   - Integrar `isEdgeBlocked` e `sanctuary` no simulador de **Fauna Viva** (`fauna-world.ts`).
2. **Fase 2 (P1 — UX, Modelo Único e Canvas):**
   - Unificar `wooden-wall` no modelo modular (sem bloco legado incompatível) e parar de sobrescrever `tile.terrain` quando `floorMask === 63` (preservando o bioma original).
   - Corrigir `build-view.ts` e `HexShapePicker.tsx` (mostrar custo/tempo dinâmicos por bit, liberar 1 face no próprio hexágono e esconder `Formato` quando completo).
   - Atualizar `canvas-draw.ts` (`tilesSignature` incluindo `floorType`/`wallType` e paleta por `wallType`) + rejeição O(1) de `wallMask === 63` em `start-move.ts`.
3. **Fase 3 (P2 — Expansão de Conteúdo):**
   - Adicionar **Parede de Pedra**, **Piso de Pedra**, **Portão (passável pelo dono/clã)** e **Ghost Preview** no Canvas 2D.
