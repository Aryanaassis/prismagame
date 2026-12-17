# Estudo 24 — Auditoria de Conteúdo sob a Luz do Lore Canônico

> **Data:** 2026-12-12 · **Referência:** [`docs/lore.md`](../lore.md) (`DEC-111`), [`AGENTS.md`](../../AGENTS.md), [`server/content/alpha.json`](../../server/content/alpha.json), [`server/src/domain/magic.ts`](../../server/src/domain/magic.ts).
> **Escopo:** Somente auditoria e anotação (nenhum código ou catálogo alterado nesta etapa).

---

## 1. Critérios da Auditoria (Pilares do Lore — `DEC-111`)

1. **Mundo natural da Terra retomado pela natureza (`DEC-106`):** 10 mil anos após as guerras de extermínio, o planeta é selvagem, sem cidades nem leis iniciais.
2. **Vida inteligente quase erradicada:** Não existem civilizações humanoides prontas nem raças genéricas de alta fantasia ocupando o mapa.
3. **Sobreviventes amnésicos:** Os jogadores despertam de cápsulas do tempo mágicas sem memórias e sem magias, reconstruindo tecnologia e sociedade a partir do zero.
4. **Retorno dos deuses e magia dormente:** A onda de impacto da volta dos deuses quebrou os selos das cápsulas, perturbou magias antigas dormentes, impregnou criaturas com fragmentos de grimórios e reabriu ruínas da Era Antiga.
5. **Magia com custo vital (`DEC-110`):** Canalizar a magia desperta cobra Vida e/ou Atributos, refletindo o poder destrutivo da Era Antiga.

**Legenda:** `✅ Alinhado` · `🟡 Ajuste de contexto/nome/fonte` · `🔴 Contradição direta com o lore`

---

## 2. Criaturas, Fauna e Monstros (14 espécies em `alpha.json`)

| Criatura (`id`) | Tier | Biomas | Loot Atual | Status | Diagnóstico sob o Lore | Hoje (2026-12-17) |
|---|---|---|---|---|---|---|
| Javali Selvagem (`wild-boar`) | 1 | Floresta, Planície, Estepe | Pele de Javali, Carne Crua | ✅ | Fauna real da Terra. | ✅ Igual. |
| Filhote de Lobo (`wolf-pup`) | 2 | Floresta, Taiga | Pele de Lobo | ✅ | Fauna real da Terra. | ✅ Igual. |
| Lobo da Floresta (`forest-wolf`) | 2 | Floresta, Taiga, Selva | Pele de Lobo, Presa de Lobo | ✅ | Fauna real da Terra. | ✅ Igual. |
| Morcego da Caverna (`cave-bat`) | 1 | Cavernas, Masmorra | Carne Crua | ✅ | Fauna real subterrânea. | ✅ Igual. |
| Aranha da Caverna (`cave-spider`) | 2 | Cavernas, Masmorra | Seda de Aranha | ✅ | Plausível; serve bem como fauna subterrânea. | ✅ Igual. |
| **Goblin Batedor** (`goblin-scout`) | 1 | Planície, Colinas, Estepe | Tecido Rasgado, Fragmentos de Osso | 🔴 | **Contradição direta:** humanoide inteligente de fantasia genérica em mundo onde a vida inteligente foi erradicada há 10 mil anos. | ✅ Substituído pela **Hiena das Estepes** (`wild-hyena`: couro grosso, fragmentos de osso) (spec 047, `DEC-112`). |
| **Ogro das Montanhas** (`mountain-ogre`) | 4 | Montanha, Colinas, Ermos | Couro de Ogro, Fragmentos de Osso | 🔴 | **Contradição direta:** outro humanoide de fantasia genérica sem raiz no lore. | ✅ Substituído pelo **Puma da Serra** (`mountain-cougar`, tier 4: pele de puma, fragmentos de osso) (spec 047, `DEC-112`). |
| **Urso-Coruja** (`owlbear`) | 3 | Floresta, Taiga, Sequoias | Garra de Urso-Coruja, Carne, **Frag. Profundezas** | 🟡 | Híbrido clássico de D&D (foge do tom "mundo normal"); **além disso**, dropa fragmento das **Profundezas/Cavernas** vivendo na Floresta. | ✅ Substituído pelo **Urso Pardo** (`grizzly-bear`: garra de urso, carne). O fragmento das Profundezas passou à **Sombra das Profundezas** (`abyssal-stalker`, cavernas e masmorra) (spec 047, `DEC-112`). |
| **Abelha Gigante** (`giant-bee`) | 1 | Planície, Floresta, Savana | Mel Silvestre | 🟡 | "Gigante" destoa do mundo real, salvo se justificada como mutação pela onda mágica (ou virar *Enxame Silvestre*). | ✅ Virou **Enxame Silvestre** (`wild-swarm`: mel silvestre) (spec 047, `DEC-112`). |
| **Espírito da Floresta** (`forest-sprite`) | 2 | Floresta, Bambu, Nebular | **Pó Feérico**, Frag. Matas | 🟡 | Funciona bem como **magia dormente desperta**, mas "Espírito/Pó Feérico" soa a conto de fadas. Melhor como *Eco Silvestre / Resíduo Arcano*. | ✅ Virou **Eco Silvestre** (`forest-wisp`); o Pó Feérico virou **Cinza Arcana** (`arcane-ash`) (spec 047, `DEC-112`). |
| **Golem de Rocha** (`rock-golem`) | 4 | Montanha, Cânion, Ermos, Colinas | Fragmento de Golem, Pedra, Frag. Serra | 🟡 | **Excelente encaixe potencial** se recontextualizado como **construto da Era Antiga (10 mil anos atrás)** reativado pela volta dos deuses. | ✅ Virou **Construto de Rocha**, da Era Antiga; o fragmento virou **Núcleo de Construto** (spec 047, `DEC-112`). |
| **Basilisco do Pântano** (`swamp-basilisk`) | 5 | Pântano, Manguezal | Escama de Basilisco, Frag. Águas | 🟡 | Precisa ser enquadrado como réptil/fera **desperta ou mutada pela onda divina** (justificando o fragmento mágico). | ✅ Mantido como fera desperta pela onda divina (spec 047, `DEC-112`). |
| **Escorpião das Dunas** (`dune-scorpion`) | 5 | Deserto, Mesa, Semideserto | Placa de Quitina, Frag. Fogo | 🟡 | Idem: fera natural do deserto impregnada por magia dormente. | ✅ Mantido como fera desperta (spec 047, `DEC-112`). |
| **Lobo Glacial** (`frost-wolf`) | 6 | Tundra, Geleira, Taiga | Pele de Lobo Glacial, Presa, Frag. Gelo | 🟡 | Idem: lobo ártico impregnado pela onda mágica nas geleiras. | ✅ Mantido como fera desperta (spec 047, `DEC-112`). |

**Achado estrutural:** Falta uma separação explícita entre **Fauna Natural** (animais comuns da Terra) e **Criaturas Despertas / Construtos Antigos** (seres tocados pela onda do retorno dos deuses — fonte dos fragmentos de grimório). E falta uma criatura mágica **dentro das Cavernas/Masmorras** para dropar `grimoire-frag-depths`.

---

## 3. Mercadores NPC (`economy.merchants`)

| Entidade | Local | O que faz hoje | Status | Diagnóstico sob o Lore | Hoje (2026-12-17) |
|---|---|---|---|---|---|
| **Mercador da Orla** (`mercador-da-orla`) | `(20, 18)` | Compra peles/carne; vende ferramentas, mulas, carroças e **catalisadores mágicos** | 🔴 | **Contradição forte:** humanos organizados vendendo carroças e artefatos mágicos contradizem o mundo recém-desperto sem civilização. | ✅ Recontextualizado como **Relicário da Orla**, autômato de escambo da Era Antiga (spec 047, `DEC-112`). Continua vendendo mula, carroça e contramedidas. |
| **Mercador da Serra** (`mercador-da-serra`) | `(70, 18)` | Compra madeira/sal; vende ferro, lã e **cavalos** | 🔴 | Mesmo conflito: sugere sociedade mercantil pré-existente. | ✅ Recontextualizado como **Relicário da Serra** (spec 047, `DEC-112`); compra também os fragmentos de grimório e o lingote de cobre; o preço das commodities é a cotação regional (`DEC-131`). |

**Caminhos para decisão futura do PO:**
1. Recontextualizar como **Autômatos / Relicários de Escambo da Era Antiga** (reativados junto com as cápsulas) ou **Primeiros Despertos** em acampamentos rudimentares; ou
2. Substituir gradualmente por **doma de montarias na natureza**, **crafting de carroças e catalisadores** e **Mercado P2P** nas cidades fundadas pelos jogadores.

---

## 4. Biomas, Plantas, Recursos e Objetos

| Categoria | Itens atuais | Status | Diagnóstico sob o Lore | Hoje (2026-12-17) |
|---|---|---|---|---|
| **30 biomas de superfície** | Floresta, Planície, Deserto, Tundra, Taiga, Sequoias, Bambu, Carste, Salar, etc. | ✅ | 100% alinhados (já convertidos para biomas reais da Terra na Spec 043, `DEC-106`). | ✅ Na verdade **31** biomas de superfície já na data do estudo (o `LAKE` existe desde a spec 026); a contagem acima estava errada. |
| **4 biomas de caverna** | `CAVE_STONE`, `CAVE_ICE`, `CAVE_CRYSTAL`, `CAVE_FUNGUS` | ✅ / 🟡 | Pedra e Gelo são 100% naturais; Cristal e Fungos são plausíveis e podem referenciar ressonância da magia antiga no subsolo. | ✅ Igual (mais `DUNGEON` nas masmorras e os pisos `FLOOR_WOOD`/`FLOOR_STONE` na camada construída). |
| **Objetos naturais** | `TREE`, `BUSH`, `STONE`, `ROCK`, `VEIN`, `STUMP`, `BUSH_BARE`, `ENTRANCE` | ✅ | 100% alinhados. | ✅ Igual; somaram-se os construídos (parede, portão, baú, forja, fogueira). |
| **Recursos coletáveis** | `wood`, `stone`, `fruit`, `copper-ore` | ✅ | Coerentes com recomeço do zero (Idades da Pedra e do Cobre). | ✅ Igual (`wood`, `stone`, `fruit`, `copper-ore`); o baú da masmorra dá minério de cobre e seda. |
| **12 Commodities regionais** | `iron-ore`, `hardwood`, `obsidian-shard`, `fine-flint`, `thick-hide`, `fine-silk`, `highland-wool`, `swamp-amber`, `frost-herb`, `desert-resin`, `sea-salt`, `spices` | ✅ / 🟡 | Nomes 100% alinhados ao mundo real da Terra; porém, várias ainda não têm nó coletável na natureza (só circulam no catálogo/mercadores). | 🟡 Igual: as 12 ainda **não têm nó coletável** na natureza; só circulam pelos Relicários. |
| **Terraformação** | `reforest` (Reflorestar usando `fruit`) | ✅ | Coerente com reconstrução ecológica pelos sobreviventes. | ✅ Igual. |

---

## 5. Materiais, Loot, Armas, Armaduras e Receitas

| Categoria | Itens atuais | Status | Diagnóstico sob o Lore | Hoje (2026-12-17) |
|---|---|---|---|---|
| **Ferramentas e armas iniciais** | `primitive-axe`, `stone-hammer`, `stone-axe`, `stone-pickaxe`, `stone-spear`, `wolf-fang-dagger` | ✅ | Excelentes para sobreviventes amnésicos recomeçando da pedra, madeira e osso. | ✅ Igual, mais a lança de garra de urso (`bear-claw-spear`). |
| **Armaduras** | `leather-jerkin`, `wolf-leather-armor`, `chitin-armor`, `frost-hide-armor` | ✅ / 🟡 | Bem alinhadas, exceto `frost-hide-armor` que pede `fey-dust` ("Pó Feérico"). | ✅ A armadura de pele glacial usa **Cinza Arcana** no lugar do Pó Feérico (spec 047, `DEC-112`). |
| **Kit inicial do personagem** | Nasce com `primitive-axe` e skills de coleta em `10.0` | 🟡 | Aceitável como instinto remanescente/ferramenta improvisada junto à cápsula, mas vale decidir se desperta de mãos vazias. | 🟡 Igual: nasce com `primitive-axe` e coleta em `10.0`; decisão do PO ainda em aberto. |
| **Loot fora do lore** | `torn-cloth` (Goblin), `ogre-hide` (Ogro), `owlbear-claw` (Urso-Coruja), `fey-dust` (Pó Feérico) | 🔴 / 🟡 | Atrelados às criaturas problemáticas; além disso, `torn-cloth`, `bone-shards`, `honey`, `owlbear-claw`, `golem-fragment`, `ogre-hide` e `basilisk-hide` ainda não possuem receitas (loot sem uso). | ✅ Os quatro itens saíram (spec 047, `DEC-112`); osso, mel, núcleo de construto e escama de basilisco viraram insumo de receita. 🔴 **Novo:** o couro grosso (`coarse-hide`) e a pele de puma (`cougar-pelt`) não têm uso (achado de 2026-12-17; corrigido na `DEC-136`: o Relicário da Orla compra os dois). |
| **Contramedidas mágicas** | `siphon-elixir`, `amber-chalice`, `preservation-seal` | 🟡 | Conceito **100% alinhado**, mas hoje só existem à venda no *Mercador da Orla*; deveriam ser craftáveis com ervas/âmbar/resina ou achados em Ruínas Antigas. | ✅ Craftáveis: Elixir de Sifão (mel + cinza), Cálice de Âmbar (núcleo + cinza), Selo de Preservação (escama + osso + cinza); seguem à venda no Relicário da Orla (spec 047, `DEC-112`). |

---

## 6. Sistema de Magias (`server/src/domain/magic.ts` — Spec 046)

| Elemento | Estado atual | Status | Diagnóstico sob o Lore | Hoje (2026-12-17) |
|---|---|---|---|---|
| **Início com 0 magias** | Personagem nasce sem grimórios/tomos/feitiços | ✅ | Espelha diretamente a amnésia pós-cápsula do tempo. | ✅ Igual; o perfil mágico grava na transação do jogo (`DEC-128`). |
| **6 Grimórios por bioma** | Matas, Águas e Brumas, Pedra e Serra, Areias e Fogo, Gelo e Vento, Profundezas | ✅ / 🟡 | Estrutura perfeita; apenas o drop de `grimoire-frag-depths` está na criatura errada (`owlbear` na floresta). | ✅ O fragmento das Profundezas cai da Sombra das Profundezas, nas cavernas (spec 047, `DEC-112`). |
| **3 Tomos + 2 Magias Supremas** | *Tomo da Vida e Terra*, *Chamas e Brumas*, *Gelo e Abismo*; *Eclipse Carmesim* e *Coração do Mundo* | ✅ / 🟡 | Tom sombrio/elemental muito alinhado; descrições podem citar explicitamente os antigos mortais de 10 mil anos e o impacto divino. | ✅ Igual (mesmos nomes em `magic.ts`). |
| **Dreno vital e de atributos** | Toda magia custa HP e/ou atributos (temporário ou permanente) | ✅ | 100% alinhado à ideia de magia perigosa que quase destruiu o mundo. | ✅ Igual; vale também na caçada com magia (`DEC-115`). |

---

## 7. Construções, Transportes, Portais e Masmorras

| Sistema | Estado atual | Status | Diagnóstico sob o Lore | Hoje (2026-12-17) |
|---|---|---|---|---|
| **Construções** | `wooden-wall`, `workbench`, `wood-floor`, `passage` (+ pisos/paredes modulares) | ✅ | 100% alinhado à reconstrução da sociedade. | ✅ Somaram-se parede e piso de pedra, portão, baú, forja, fogueira e o cerco (specs 051 a 057). |
| **Transportes** | `pack-mule`, `riding-horse`, `wooden-cart` | 🟡 | Itens realistas e ótimos, mas hoje só compráveis em NPCs; no lore, fariam mais sentido via **doma** (mula/cavalo) e **carpintaria** (carroça). | 🟡 Igual: só se compram nos Relicários; doma e carpintaria não existem. |
| **Portais Vagantes** | `RUIN` (Ruína) e `HIDEOUT` (Esconderijo) | ✅ / 🟡 | `RUIN` encaixa perfeitamente (vestígios da Era Antiga); `HIDEOUT` sugere bandidos atuais — melhor renomear para *Cápsula Rompida* ou *Abrigo Antigo*. | ✅ `HIDEOUT` virou **Cápsula Rompida**; `RUIN` virou **Ruína Antiga** (spec 047, `DEC-112`). |
| **Loot de Ruínas e Masmorras** | `RUIN` dá carne/peles de javali e lobo; `DUNGEON_CHEST` dá cobre e seda de aranha | 🟡 | Ruínas de uma civilização hiper-poderosa de 10 mil anos atrás dando "carne crua" quebra a imersão; deveriam dar relíquias antigas, fragmentos de grimório, ligas metálicas ou catalisadores. | 🟡 Ruína Antiga dá minério de cobre, cinza arcana e Elixir de Sifão (spec 047, `DEC-112`); o baú da masmorra ainda dá só cobre e seda. |

---

## 8. Prioridades Recomendadas (para decisão futura do PO)

> **Estado em 2026-12-17:** as de alta e média prioridade foram feitas na spec 047 (`DEC-112`), exceto o baú da masmorra (ainda cobre e seda) e a origem dos transportes (ainda só nos Relicários). O prólogo de despertar existe na seleção de personagem. Seguem abertos: o kit inicial, o nó coletável das commodities e o arco dos Deuses.

1. **Alta prioridade (contradições diretas):**
   - Remover ou substituir `goblin-scout` e `mountain-ogre` (e seus loots `torn-cloth` e `ogre-hide`) por fauna natural ou construtos/criaturas despertas da Era Antiga.
   - Definir o destino dos 2 **Mercadores NPC** (recontextualizar como autômatos antigos/pioneiros despertos ou substituir por crafting/doma/Mercado P2P).
2. **Média prioridade (coesão de mundo e progressão):**
   - Mover o drop de `grimoire-frag-depths` do `owlbear` para uma criatura mágica subterrânea; substituir `owlbear` e renomear `fey-dust` (*Resíduo Arcano*).
   - Atualizar o loot de `RUIN` e `DUNGEON_CHEST` para relíquias/catalisadores/fragmentos em vez de carne crua; renomear `HIDEOUT`.
   - Dar receitas úteis para os catalisadores mágicos (`siphon-elixir`, `amber-chalice`, `preservation-seal`) usando as commodities naturais (`swamp-amber`, `frost-herb`, `desert-resin`) e os loots hoje sem receita.
3. **Baixa prioridade (imersão e horizonte narrativo):**
   - Adicionar prólogo de despertar na criação/seleção de personagem e no Diário inicial.
   - Planejar a futura mecânica do arco central: **o retorno e as ações dos Deuses nesta nova era**.


---

## 9. Conferência das tabelas (2026-12-17)

A coluna **Hoje** foi conferida contra `server/content/alpha.json` e `server/src/domain/magic.ts` na data: 15 criaturas, 2 Relicários, 2 portais, 10 construções, 3 transportes, 15 receitas. O diagnóstico original fica como registro de 2026-12-12.

- **Erro corrigido:** a contagem de biomas de superfície era 31, não 30.
- **Incoerência nova achada:** o couro grosso (`coarse-hide`, da Hiena) e a pele de puma (`cougar-pelt`, do Puma) não entram em receita nem são comprados por Relicário. Corrigida no mesmo dia: o Relicário da Orla compra os dois, e uma regra testada garante que todo loot serve para algo (`DEC-136`).
