# Estudo 23 — Biomas Reais da Terra: Revisão de Coerência Geográfica

> **Data:** 2026-12-12 · **Origem:** Ordem direta do PO ao revisar a renderização ao vivo (`previas/audit-fauna.png`)
> **Objetivo:** Auditar os 31 biomas de superfície de `server/content/alpha.json`, identificar os biomas excessivamente fantásticos/irreais e propor a substituição por biomas reais do planeta Terra preservando o equilíbrio geográfico, climático e de jogabilidade.

---

## 1. Diagnóstico do Mapa Atual

O mundo atual de Prismma Eternal possui **31 biomas de superfície** (30 originais da DEC-21 + `LAKE` da spec 026). Enquanto 21 deles representam ecossistemas reais da Terra (Mar, Floresta, Planície, Taiga, Tundra, Deserto, Savana, Manguezal, Geleira, etc.), **10 biomas** introduzidos na faixa de `weirdness` elevada (`0.88–1.0`) e extremo árido (`WASTELAND`) têm estética ou conceito de alta fantasia / pós-apocalíptico:

| Bioma atual | Nome | Problema identificado | Hoje (2026-12-17) |
|---|---|---|---|
| `FLOATING_ISLANDS` | Ilhas Flutuantes | Fenômeno fisicamente impossível (ilhas voando no céu) | ✅ Removido do conteúdo (spec 043, `DEC-106`). |
| `CRYSTAL_CAVES` | Cavernas de Cristal | Bioma de superfície incoerente (já existe `CAVE_CRYSTAL` no nível −1) | ✅ Removido do conteúdo (spec 043, `DEC-106`). |
| `MUSHROOM_FOREST` | Floresta de Cogumelos | Fungos gigantes roxos em escala florestal — alta fantasia exagerada | ✅ Removido do conteúdo (spec 043, `DEC-106`). |
| `FAELANDS` | Terras Feéricas | Território mágico rosa-choque quebrando a paleta natural do mapa | ✅ Removido do conteúdo (spec 043, `DEC-106`). |
| `BONEYARD` | Ossário | Paisagem macabra artificial em escala de bioma | ✅ Removido do conteúdo (spec 043, `DEC-106`). |
| `HAUNTED_WOODS` | Bosque Assombrado | Floresta roxa sobrenatural | ✅ Removido do conteúdo (spec 043, `DEC-106`). |
| `ASHLANDS` | Terras de Cinzas | Estética apocalíptica redundante com `VOLCANIC` | ✅ Removido do conteúdo (spec 043, `DEC-106`). |
| `OBSIDIAN_FIELDS` | Campos de Obsidiana | Exagerado em escala regional (na Terra são derrames basálticos) | ✅ Removido do conteúdo (spec 043, `DEC-106`). |
| `PETRIFIED_FOREST` | Floresta Petrificada | Formação geológica pontual, não um bioma recorrente | ✅ Removido do conteúdo (spec 043, `DEC-106`). |
| `WASTELAND` | Terra Devastada | Nome e estética pós-apocalípticos | ✅ Removido do conteúdo (spec 043, `DEC-106`). |

Na captura ao vivo (`previas/audit-fauna.png`), o contraste entre a Floresta/Planície natural e os blocos roxos/rosa de `FAELANDS` e `CRYSTAL_CAVES` vizinhos ao ponto de nascimento evidenciou o rompimento da proposta de um **mundo medieval verossímil**.

---

## 2. Critérios de Substituição

1. **100% biomas reais do planeta Terra** — reconhecíveis geograficamente, com equivalentes reais documentados.
2. **Coerência climática e geológica** — cada substituto respeita exatamente a faixa de elevação, umidade e temperatura já configurada em `world.rules` (`alpha.json`).
3. **Paleta sóbria e acessível (WCAG 1.4.1)** — cores naturais (verdes musgo, ocre, cinza calcário, sal claro, basalto escuro), siglas de 2 letras únicas e motivos vetoriais distintos no Canvas 2D.
4. **Zero quebra de conteúdo** — mantém exatamente 31 biomas de superfície, preserva o ponto de nascimento em `FOREST`, mantém `cave.floorFrom` coerente e atualiza as 3 criaturas que citavam biomas substituídos.

---

## 3. Tabela de Substituição 1-para-1

| # | Bioma removido | Faixa climática (`world.rules`) | Novo bioma real | ID | Cor | Sigla | Custo mov. | Referência na Terra | Hoje (2026-12-17) |
|---|---|---|---|---|---|---|---|---|---|
| 1 | `FLOATING_ISLANDS` | `elevation [0.83, 1], weirdness [0.95, 1]` | **Prado Alpino** | `ALPINE_MEADOW` | `#8ea67c` | `Pa` | 1.4 | Alpes, Andes, Himalaia | ✅ Conferido: nome, custo e faixa em `alpha.json`; cor e sigla em `biomes.ts`. |
| 2 | `CRYSTAL_CAVES` | `elevation [0.7, 1], weirdness [0.94, 1]` | **Carste Calcário** | `KARST` | `#9ca39b` | `Ca` | 1.5 | Guilin (China), Chapada Diamantina | ✅ Conferido: nome, custo e faixa em `alpha.json`; cor e sigla em `biomes.ts`. |
| 3 | `MUSHROOM_FOREST` | `moisture [0.6, 1], weirdness [0.94, 1]` | **Floresta Nebular** | `CLOUD_FOREST` | `#3d6e5e` | `Fn` | 1.4 | Monteverde, Mata Atlântica de Altitude | ✅ Conferido: nome, custo e faixa em `alpha.json`; cor e sigla em `biomes.ts`. |
| 4 | `FAELANDS` | `temperature [0.72, 1], weirdness [0.94, 1]` | **Bosque de Bambu** | `BAMBOO_FOREST` | `#5f8c49` | `Bb` | 1.2 | Arashiyama (Japão), Sichuan (China) | ✅ Conferido: nome, custo e faixa em `alpha.json`; cor e sigla em `biomes.ts`. |
| 5 | `BONEYARD` | `moisture [0, 0.4], weirdness [0.94, 1]` | **Salar** | `SALT_FLATS` | `#d8d6cf` | `Sl` | 1.1 | Salar de Uyuni (Bolívia), Bonneville | ✅ Conferido: nome, custo e faixa em `alpha.json`; cor e sigla em `biomes.ts`. |
| 6 | `HAUNTED_WOODS` | `weirdness [0.94, 1]` | **Bosque de Sequoias** | `REDWOOD_FOREST` | `#4c5938` | `Sq` | 1.4 | Costa da Califórnia, Pacífico Noroeste | ✅ Conferido: nome, custo e faixa em `alpha.json`; cor e sigla em `biomes.ts`. |
| 7 | `ASHLANDS` | `temperature [0, 0.3], weirdness [0.88, 0.94]` | **Charneca** | `MOORLAND` | `#6c6e58` | `Ch` | 1.3 | Highlands da Escócia, Yorkshire | ✅ Conferido: nome, custo e faixa em `alpha.json`; cor e sigla em `biomes.ts`. |
| 8 | `OBSIDIAN_FIELDS` | `moisture [0, 0.25], weirdness [0.88, 0.94]` | **Campo de Basalto** | `BASALT_PLAINS` | `#4b4e54` | `Bs` | 1.3 | Islândia, Planalto do Decão | ✅ Conferido: nome, custo e faixa em `alpha.json`; cor e sigla em `biomes.ts`. |
| 9 | `PETRIFIED_FOREST` | `weirdness [0.88, 0.94]` | **Chaparral** | `CHAPARRAL` | `#8f8856` | `Cp` | 1.2 | Bacia do Mediterrâneo, Cerrado | ✅ Conferido: nome, custo e faixa em `alpha.json`; cor e sigla em `biomes.ts`. |
| 10 | `WASTELAND` | `moisture [0, 0.08]` | **Semideserto** | `SHRUBLAND` | `#b89f6f` | `Sd` | 1.1 | Caatinga, Atacama periférico, Outback | ✅ Conferido: nome, custo e faixa em `alpha.json`; cor e sigla em `biomes.ts`. |

> **Nota sobre `VOLCANIC` e `BADLANDS`:** ambos são mantidos por serem biomas reais do planeta Terra (caldeiras/terrenos vulcânicos como Islândia/Etna e *badlands* como Dakota do Sul/Bardenas Reales).

---

## 4. Impacto no Sistema

- **Objetos e recursos:** cada novo bioma herda densidades realistas de `TREE`, `STONE` e `BUSH` compatíveis com sua ecologia (ex.: `BAMBOO_FOREST` e `REDWOOD_FOREST` com árvores; `SALT_FLATS` aberto e árido; `KARST` e `BASALT_PLAINS` ricos em pedra; `CLOUD_FOREST` com vegetação densa).
- **Subsolo (`cave.floorFrom`):** `KARST` → `CAVE_CRYSTAL` (cavernas calcárias com geodos reais); `CLOUD_FOREST` → `CAVE_FUNGUS` (cavernas úmidas).
- **Bestiário (`creatures`):**
  - `forest-sprite`: `FOREST`, `BAMBOO_FOREST`, `CLOUD_FOREST` (hoje **Eco Silvestre**, `forest-wisp`, nos mesmos biomas; spec 047);
  - `owlbear`: `FOREST`, `TAIGA`, `REDWOOD_FOREST` (hoje **Urso Pardo**, `grizzly-bear`, nos mesmos biomas; spec 047);
  - `dune-scorpion`: `DESERT`, `MESA`, `SHRUBLAND`.
- **Arquivos impactados:** apenas 4 arquivos de código/dados (`server/content/alpha.json`, `src/lib/game-client/biomes.ts`, `src/lib/game-client/terrain-textures.ts`, `server/test/domain/game-content.test.ts`).


---

> **Conferência das tabelas (2026-12-17):** os 10 biomas removidos não existem mais no conteúdo; os 10 novos batem em nome, custo de movimento e faixa climática (`server/content/alpha.json`) e em cor e sigla (`src/lib/game-client/biomes.ts`), e o subsolo da §4 (`KARST` → `CAVE_CRYSTAL`, `CLOUD_FOREST` → `CAVE_FUNGUS`) está em `cave.floorFrom`.
