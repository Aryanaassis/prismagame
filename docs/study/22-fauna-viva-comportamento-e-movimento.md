# Estudo 22 — Fauna Viva: Movimentação, Comportamento, Stats e Ecologia

> **Data:** 2026-12-11 · **Status:** estudo concluído para aprovação do PO (antes da Spec 042)
> **Fontes:** [Estudo 03 (Design de Criaturas)](03-creature-design.md), [Estudo 13 (Movimentação)](13-movimentacao-no-mapa.md), [Estudo 17 (Ecologia Autossustentável)](17-ecologia-autossustentavel.md), [Estudo 21 (Mundo de 1 m)](21-mundo-de-1-metro.md), [`plano-biomas-tiers.md`](../plano-biomas-tiers.md), `Firebase_Arqueologia/app/src/data/creatures.json`, Manifesto Cap. II 1.2 e Cap. IV 1.1 / 3.1, DEC-33 e DEC-80.

---

## 1. Diagnóstico do Estado Atual

Hoje o servidor possui apenas **4 criaturas** (`wild-boar`, `wolf-pup`, `cave-bat`, `cave-spider`) em `server/content/alpha.json`:
- **26 dos 30 biomas** não possuem nenhuma fauna;
- As criaturas são **invisíveis no mapa** (a caça é apenas um botão de menu por célula de Região);
- Não há movimentação autônoma, comportamento nem população finita por região.

---

## 2. Arquitetura de Duas Camadas (DEC-80: Custo Proporcional aos Jogadores Ativos)

Simular milhões de animais em 2,31 milhões de hexágonos desperdiçaria CPU e banco. A solução combina duas camadas:

1. **Camada Macro (PostgreSQL — persistente por Região):**
   - Tabela `fauna_populations (level, ci, cj, species_id, count, updated_at)` por célula de Região (raio 5 = 91 hexágonos).
   - Crescimento logístico avaliado sob demanda + dispersão entre regiões vizinhas (Estudo 17 §3.4).
   - Enquanto não existir a criação em cativeiro (`DEC-33`), cada espécie mantém um piso mínimo de refúgio (`minRefuge = 1`) para evitar extinção irreversível.
2. **Camada Micro (Memória — instâncias vivas só nas Regiões com jogadores online):**
   - Apenas regiões com ao menos 1 jogador conectado materializam entidades vivas (`FaunaEntity`) em memória: `id`, `speciesId`, `coord`, `target`, `stepCompletesAt`, `leashOrigin`, `state`, `hp`, `maxHp`, `targetCharId`.
   - **Zero escritas no PostgreSQL a cada passo da fauna.** O banco só é tocado quando uma criatura morre (reduz população da região, entrega loot e registra troféus/moedas no livro-razão).
   - **Orçamento DEC-80:** 1.000 jogadores distribuídos em ~200 regiões × ~8 entidades = ~1.600 entidades ativas → **< 1 MB de RAM** e **< 0,5 ms por tick de 500 ms**.
   - Quando o último jogador sai da região, as instâncias voltam a dormir na camada macro após 30 s.

---

## 3. Movimentação da Fauna no Mapa (1 m / hexágono)

Cada espécie se move hexágono a hexágono sobre a mesma malha do jogador, com **interpolação contínua a 60 FPS no Canvas 2D** (reutilizando `walk-motion.ts` da Spec 041):

| Velocidade | `moveTimeMs` | Exemplos | Sensação visual | Hoje (2026-12-17) |
|---|---:|---|---|---|
| Rápida | 450–550 ms | Espírito da Floresta, Filhote de Lobo, Harpia | Ágil, difícil de cercar a pé | Morcego 480, Eco Silvestre 460, Lobo Glacial 500, Enxame 540, Lobo da Floresta 540 ms. |
| Média | 650–800 ms | Javali, Goblin, Lobo, Sapo Gigante | Ritmo natural próximo ao passo humano (`714 ms`) | Javali 720, Hiena 600, Filhote de Lobo 620, Aranha 580, Sombra 640, Escorpião 620, Basilisco 760 ms (o Goblin e o Sapo não existem). |
| Pesada | 1.000–1.400 ms | Urso-Coruja, Golem de Pedra, Ogro | Passadas lentas e imponentes | Urso Pardo 820, Puma 960, Construto de Rocha 1.150 ms (o Urso-Coruja e o Ogro não existem). |

**Regras de terreno e segurança:**
- A criatura só entra em hexágonos transitáveis (sem água nem objeto sólido, salvo voadoras/anfíbias no futuro) e preferencialmente dentro dos seus `biomes` compatíveis.
- **Respeito absoluto ao Santuário (Cap. IV 1.4):** nenhuma criatura agressiva entra em hexágono com `sanctuary = true` nem inicia perseguição contra jogador dentro de Santuário.
- **Leash (coleira territorial):** toda criatura guarda `leashOrigin`. Se se afastar além de `leashRadius`, abandona a perseguição, volta à origem e regenera vida fora de combate (evita *kiting* infinito até cidades).

---

## 4. Máquina de Estados e Comportamentos (IA Leve)

Cada entidade opera numa máquina de 5 estados (`IDLE` → `WANDER` → `ALERT/FLEE` → `CHASE/ENGAGE` → `RETURN`):

| Comportamento | Gatilho | Movimento | Combate | Espécies típicas | Hoje (2026-12-17) |
|---|---|---|---|---|---|
| `NEUTRAL` | Só reage se atacada | Passeio curto (`leash 5 m`), pausas longas (`4–10 s`) | Contra-ataca quem a feriu | Javali Selvagem | Javali Selvagem. |
| `ELUSIVE` | Jogador a `≤ 3 m` | **Foge** na direção oposta ao jogador | Tenta escapar se ferida | Espírito da Floresta | Eco Silvestre e Morcego da Caverna. |
| `AGGRESSIVE` | Jogador a `≤ aggroRadius` (2–3 m) fora de Santuário | Patrulha (`leash 8–10 m`), persegue até `leashRadius` | Engaja ao alcançar | Goblin, Lobo, Escorpião | Hiena, Lobo da Floresta, Puma, Escorpião e Lobo Glacial. |
| `DEFENSIVE` | Aliado da mesma espécie atacado a `≤ 3 m` | Fica perto do ninho/bando (`packSize 2–4`) | Chama reforço próximo | Abelha Gigante, Lobo (matilha) | Enxame Silvestre e Filhote de Lobo. |
| `TERRITORIAL` | Invasão de `≤ 2 m` da origem | Quase estacionário (`leash 4 m`), guarda recurso/ruína | Alta resistência, mini-chefe | Urso-Coruja, Golem de Pedra, Grifo | Aranha, Urso Pardo, Sombra das Profundezas, Construto de Rocha e Basilisco. |

---

## 5. Stats Canônicos e Progressão por Tier (Manifesto Cap. IV 1.1)

Todos os stats entram como **parâmetros de conteúdo** (`alpha.json`) compatíveis com as fórmulas canônicas de acerto, dano e mitigação já implementadas em `server/src/domain/combat.ts`:

| Campo | Unidade / Faixa | Papel | Hoje (2026-12-17) |
|---|---|---|---|
| `tier` | `1..7` | Faixa de progressão do bioma | ✅ Existe (1 a 6 no conteúdo). |
| `behavior` | `NEUTRAL \| ELUSIVE \| AGGRESSIVE \| DEFENSIVE \| TERRITORIAL` | Padrão de IA e movimentação | ✅ Existe. |
| `role` | `PREY \| SKIRMISHER \| BRUTE \| RANGED \| ELITE` | Identidade tática e ícone no mapa | ✅ Existe. |
| `skill` | inteiro ×10 (`30` a `680`) | Define acerto/evasão contra o jogador (Cap. IV 1.1) | ✅ Existe (30 a 540). |
| `health` | `25` a `450` | Vida máxima | ✅ Existe (25 a 165). |
| `damage` | `4` a `42` | Dano base por golpe | ✅ Existe (4 a 19). |
| `attribute` | `6` a `45` | Modificador de atributo primário | ✅ Existe. |
| `armor` | `0` a `28` | Mitigação física | ✅ Existe (0 a 65, na escala de mitigação do combate). |
| `attackSpeedMs` | `1.600` a `3.200 ms` | Cadência de ataque (padrão `2.000 ms`, igual ao tick PvP) | ❌ Não existe; a caçada usa o tempo da caçada (`huntTimeMs`). |
| `moveTimeMs` | `450` a `1.400 ms` | Tempo por hexágono de 1 m | ✅ Existe (460 a 1.150 ms). |
| `leashRadius` / `aggroRadius` | hexágonos (`0..12`) | Alcance territorial e de detecção | ✅ Existe (4 a 7 e 2 a 4). |
| `resistances` | `{ physical, poison, fire, frost }` (`-0.25..+0.5`) | Fraquezas e resistências elementais (Tiers 2+) | ❌ Não existe. |
| `ability` (opcional) | `WEB_SLOW \| POISON_DOT \| FROST_HOWL \| FIRE_AURA \| SLAM` | Habilidade assinatura de Tiers 2–7 | ❌ Não existe. |
| `ecology` | `{ diet, carryingCapacity, growthRate, minRefuge }` | População por Região (Estudo 17 §3.4) | ❌ Não existe; a população por Região vem do simulador em memória (spec 042). |

### Tabela de Bestiário Inicial Proposto (14 espécies cobrindo os principais biomas)

> **Hoje (2026-12-17):** o conteúdo tem 15 espécies; a 15ª é a **Sombra das Profundezas** (`abyssal-stalker`, t3, cavernas e masmorra, fragmento das Profundezas; spec 047). Os números de hoje (coluna à direita) vieram do equilíbrio da spec 042 e da spec 047; a vida e o dano ficaram menores que os propostos.

| Tier | Espécie | Biomas | Comportamento | Papel | Skill | Vida | Dano | Armadura | Velocidade | Loot principal | Hoje (2026-12-17) |
|---:|---|---|---|---|---:|---:|---:|---:|---:|---|---|
| 1 | Morcego da Caverna | Cavernas / Masmorra | `AGGRESSIVE` | `SKIRMISHER` | 30 | 25 | 4 | 0 | 550 ms | Carne Crua | `cave-bat`, t1, `ELUSIVE`/`PREY`, skill 30, vida 25, dano 4, armadura 0, 480 ms; carne crua. |
| 1 | Goblin Batedor | Planície, Colinas | `AGGRESSIVE` | `SKIRMISHER` | 40 | 32 | 5 | 1 | 680 ms | Pano Rasgado, Ossos | Substituído pela **Hiena das Estepes** (`wild-hyena`), t1, `AGGRESSIVE`, skill 60, vida 35, dano 7, armadura 5, 600 ms; couro grosso, osso (spec 047). |
| 1 | Javali Selvagem | Floresta, Planície | `NEUTRAL` | `PREY` | 50 | 40 | 6 | 2 | 720 ms | Pele de Javali, Carne Crua | `wild-boar`, t1, `NEUTRAL`/`PREY`, skill 50, vida 40, dano 6, armadura 0, 720 ms; pele de javali, carne. |
| 1 | Abelha Gigante | Planície, Floresta, Savana | `DEFENSIVE` | `SKIRMISHER` | 60 | 35 | 7 | 1 | 520 ms | Mel (cura), Ferrão | Virou **Enxame Silvestre** (`wild-swarm`), t1, `DEFENSIVE`/`PREY`, skill 45, vida 30, dano 5, 540 ms; mel (spec 047). |
| 1 | Filhote de Lobo | Floresta, Taiga | `AGGRESSIVE` | `SKIRMISHER` | 100 | 55 | 8 | 2 | 600 ms | Pele de Lobo | `wolf-pup`, **t2**, `DEFENSIVE`, skill 150, vida 60, dano 9, armadura 20, 620 ms; pele de lobo. |
| 2 | Lobo da Floresta | Floresta, Taiga, Selva | `AGGRESSIVE` | `SKIRMISHER` | 150 | 80 | 12 | 4 | 560 ms | Pele de Lobo, Presa de Lobo | `forest-wolf`, t2, `AGGRESSIVE`, skill 190, vida 75, dano 11, armadura 25, 540 ms; pele e presa de lobo. |
| 2 | Aranha da Caverna | Cavernas, Masmorra, Pântano | `AGGRESSIVE` | `SKIRMISHER` | 120 | 65 | 10 | 3 | 620 ms | Seda de Aranha, Veneno | `cave-spider`, t2, **`TERRITORIAL`**, skill 120, vida 50, dano 8, armadura 10, 580 ms; seda (sem Pântano). |
| 2 | Espírito da Floresta | Floresta, Selva, Faelands | `ELUSIVE` | `PREY` | 140 | 45 | 6 | 1 | 460 ms | Pó de Fada, Folha Brilhante | Virou **Eco Silvestre** (`forest-wisp`), t2, `ELUSIVE`/`PREY`, skill 140, vida 45, dano 7, 460 ms; cinza arcana, fragmento das Matas (spec 047). |
| 2 | Urso-Coruja *(Elite)* | Floresta, Taiga | `TERRITORIAL` | `ELITE` | 200 | 160 | 18 | 8 | 1.050 ms | Garra e Pena de Urso-Coruja | Virou **Urso Pardo** (`grizzly-bear`), **t3**, `TERRITORIAL`/`BRUTE`, skill 280, vida 115, dano 14, armadura 40, 820 ms; garra de urso, carne (spec 047). |
| 3 | Golem de Pedra | Montanha, Colinas, Cânion | `TERRITORIAL` | `BRUTE` | 250 | 210 | 20 | 14 | 1.250 ms | Fragmento de Golem, Pedra | Virou **Construto de Rocha** (`rock-golem`), **t4**, `TERRITORIAL`/`BRUTE`, skill 360, vida 150, dano 16, armadura 65, 1.150 ms; núcleo de construto, pedra, fragmento da Serra. |
| 3 | Ogro da Montanha | Montanha, Terras Áridas | `AGGRESSIVE` | `BRUTE` | 260 | 230 | 24 | 10 | 1.150 ms | Pele Grossa, Dente de Ogro | Substituído pelo **Puma da Serra** (`mountain-cougar`), t4, `AGGRESSIVE`/`BRUTE`, skill 400, vida 165, dano 18, armadura 55, 960 ms; pele de puma, osso (spec 047). |
| 4 | Basilisco do Pântano | Pântano, Mangue | `AGGRESSIVE` | `BRUTE` | 320 | 240 | 26 | 12 | 850 ms | Couro de Basilisco, Veneno | `swamp-basilisk`, **t5**, `TERRITORIAL`/`ELITE`, skill 480, vida 155, dano 18, armadura 55, 760 ms; escama, fragmento das Águas. |
| 5 | Escorpião das Dunas | Deserto, Mesa, Savana | `AGGRESSIVE` | `BRUTE` | 400 | 280 | 30 | 18 | 750 ms | Placa de Quitina, Ferrão | `dune-scorpion`, t5, `AGGRESSIVE`/`SKIRMISHER`, skill 460, vida 140, dano 19, armadura 60, 620 ms; quitina, fragmento do Fogo. |
| 6 | Lobo-Gélido | Tundra, Geleira | `AGGRESSIVE` | `SKIRMISHER` | 500 | 320 | 34 | 16 | 580 ms | Pele Gélida, Coração Congelado | **Lobo Glacial** (`frost-wolf`), t6, `AGGRESSIVE`/`ELITE`, skill 540, vida 160, dano 19, armadura 60, 500 ms; pele glacial, presa, fragmento do Gelo. |

---

## 6. Visão no Cliente (Canvas 2D)

- Cada entidade viva aparece no `Viewport.fauna` com `{ id, speciesId, coord, target, stepCompletesAt, state, hp, maxHp, behavior }`.
- O Canvas 2D desenha cada criatura com **interpolação contínua a 60 FPS** (mesmo motor `walk-motion.ts`), silhueta/ícone distinto por papel, anel colorido por comportamento (verde = Neutro, ciano = Esquivo, âmbar = Territorial/Defensivo, vermelho = Agressivo, coroa dourada = Elite) e mini-barra de vida se ferida.
- **Hover** mostra nome, tier, comportamento, faixa de risco e distância; **clique** abre a ação direta *"Caçar"* (ou caminhar até o alcance e caçar).

---

## 7. Decisões em Aberto para o PO antes da Spec 042

1. **Q1 — Agressividade passiva no mapa:** criaturas `AGGRESSIVE` podem iniciar combate automaticamente quando o jogador passa perto (respeitando Santuário e novato), ou por enquanto só entram em combate quando o jogador escolhe caçar? *(Recomendado: começar com perseguição visual + alerta de ameaça, e ativar aggro automático só fora de áreas iniciais/Santuário para não frustrar novatos na Jornada Inaugural.)*
2. **Q2 — Escopo da primeira entrega (Spec 042):** implementar tudo de uma vez (Bestiário 14 espécies + Fauna viva vagando no Canvas 2D + População ecológica por Região), ou fatiar em duas specs (042: Bestiário + Fauna Viva no Mapa; 043: Ecologia + Habilidades especiais)?
3. **Q3 — Loot & Receitas:** incluir receitas iniciais alcançáveis para os novos loots (ex.: Mel como consumível de cura, Armadura de Couro de Lobo, Adagas de Presa) já na Spec 042?
