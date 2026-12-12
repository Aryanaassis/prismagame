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

| Velocidade | `moveTimeMs` | Exemplos | Sensação visual |
|---|---:|---|---|
| Rápida | 450–550 ms | Espírito da Floresta, Filhote de Lobo, Harpia | Ágil, difícil de cercar a pé |
| Média | 650–800 ms | Javali, Goblin, Lobo, Sapo Gigante | Ritmo natural próximo ao passo humano (`714 ms`) |
| Pesada | 1.000–1.400 ms | Urso-Coruja, Golem de Pedra, Ogro | Passadas lentas e imponentes |

**Regras de terreno e segurança:**
- A criatura só entra em hexágonos transitáveis (sem água nem objeto sólido, salvo voadoras/anfíbias no futuro) e preferencialmente dentro dos seus `biomes` compatíveis.
- **Respeito absoluto ao Santuário (Cap. IV 1.4):** nenhuma criatura agressiva entra em hexágono com `sanctuary = true` nem inicia perseguição contra jogador dentro de Santuário.
- **Leash (coleira territorial):** toda criatura guarda `leashOrigin`. Se se afastar além de `leashRadius`, abandona a perseguição, volta à origem e regenera vida fora de combate (evita *kiting* infinito até cidades).

---

## 4. Máquina de Estados e Comportamentos (IA Leve)

Cada entidade opera numa máquina de 5 estados (`IDLE` → `WANDER` → `ALERT/FLEE` → `CHASE/ENGAGE` → `RETURN`):

| Comportamento | Gatilho | Movimento | Combate | Espécies típicas |
|---|---|---|---|---|
| `NEUTRAL` | Só reage se atacada | Passeio curto (`leash 5 m`), pausas longas (`4–10 s`) | Contra-ataca quem a feriu | Javali Selvagem |
| `ELUSIVE` | Jogador a `≤ 3 m` | **Foge** na direção oposta ao jogador | Tenta escapar se ferida | Espírito da Floresta |
| `AGGRESSIVE` | Jogador a `≤ aggroRadius` (2–3 m) fora de Santuário | Patrulha (`leash 8–10 m`), persegue até `leashRadius` | Engaja ao alcançar | Goblin, Lobo, Escorpião |
| `DEFENSIVE` | Aliado da mesma espécie atacado a `≤ 3 m` | Fica perto do ninho/bando (`packSize 2–4`) | Chama reforço próximo | Abelha Gigante, Lobo (matilha) |
| `TERRITORIAL` | Invasão de `≤ 2 m` da origem | Quase estacionário (`leash 4 m`), guarda recurso/ruína | Alta resistência, mini-chefe | Urso-Coruja, Golem de Pedra, Grifo |

---

## 5. Stats Canônicos e Progressão por Tier (Manifesto Cap. IV 1.1)

Todos os stats entram como **parâmetros de conteúdo** (`alpha.json`) compatíveis com as fórmulas canônicas de acerto, dano e mitigação já implementadas em `server/src/domain/combat.ts`:

| Campo | Unidade / Faixa | Papel |
|---|---|---|
| `tier` | `1..7` | Faixa de progressão do bioma |
| `behavior` | `NEUTRAL \| ELUSIVE \| AGGRESSIVE \| DEFENSIVE \| TERRITORIAL` | Padrão de IA e movimentação |
| `role` | `PREY \| SKIRMISHER \| BRUTE \| RANGED \| ELITE` | Identidade tática e ícone no mapa |
| `skill` | inteiro ×10 (`30` a `680`) | Define acerto/evasão contra o jogador (Cap. IV 1.1) |
| `health` | `25` a `450` | Vida máxima |
| `damage` | `4` a `42` | Dano base por golpe |
| `attribute` | `6` a `45` | Modificador de atributo primário |
| `armor` | `0` a `28` | Mitigação física |
| `attackSpeedMs` | `1.600` a `3.200 ms` | Cadência de ataque (padrão `2.000 ms`, igual ao tick PvP) |
| `moveTimeMs` | `450` a `1.400 ms` | Tempo por hexágono de 1 m |
| `leashRadius` / `aggroRadius` | hexágonos (`0..12`) | Alcance territorial e de detecção |
| `resistances` | `{ physical, poison, fire, frost }` (`-0.25..+0.5`) | Fraquezas e resistências elementais (Tiers 2+) |
| `ability` (opcional) | `WEB_SLOW \| POISON_DOT \| FROST_HOWL \| FIRE_AURA \| SLAM` | Habilidade assinatura de Tiers 2–7 |
| `ecology` | `{ diet, carryingCapacity, growthRate, minRefuge }` | População por Região (Estudo 17 §3.4) |

### Tabela de Bestiário Inicial Proposto (14 espécies cobrindo os principais biomas)

| Tier | Espécie | Biomas | Comportamento | Papel | Skill | Vida | Dano | Armadura | Velocidade | Loot principal |
|---:|---|---|---|---|---:|---:|---:|---:|---:|---|
| 1 | Morcego da Caverna | Cavernas / Masmorra | `AGGRESSIVE` | `SKIRMISHER` | 30 | 25 | 4 | 0 | 550 ms | Carne Crua |
| 1 | Goblin Batedor | Planície, Colinas | `AGGRESSIVE` | `SKIRMISHER` | 40 | 32 | 5 | 1 | 680 ms | Pano Rasgado, Ossos |
| 1 | Javali Selvagem | Floresta, Planície | `NEUTRAL` | `PREY` | 50 | 40 | 6 | 2 | 720 ms | Pele de Javali, Carne Crua |
| 1 | Abelha Gigante | Planície, Floresta, Savana | `DEFENSIVE` | `SKIRMISHER` | 60 | 35 | 7 | 1 | 520 ms | Mel (cura), Ferrão |
| 1 | Filhote de Lobo | Floresta, Taiga | `AGGRESSIVE` | `SKIRMISHER` | 100 | 55 | 8 | 2 | 600 ms | Pele de Lobo |
| 2 | Lobo da Floresta | Floresta, Taiga, Selva | `AGGRESSIVE` | `SKIRMISHER` | 150 | 80 | 12 | 4 | 560 ms | Pele de Lobo, Presa de Lobo |
| 2 | Aranha da Caverna | Cavernas, Masmorra, Pântano | `AGGRESSIVE` | `SKIRMISHER` | 120 | 65 | 10 | 3 | 620 ms | Seda de Aranha, Veneno |
| 2 | Espírito da Floresta | Floresta, Selva, Faelands | `ELUSIVE` | `PREY` | 140 | 45 | 6 | 1 | 460 ms | Pó de Fada, Folha Brilhante |
| 2 | Urso-Coruja *(Elite)* | Floresta, Taiga | `TERRITORIAL` | `ELITE` | 200 | 160 | 18 | 8 | 1.050 ms | Garra e Pena de Urso-Coruja |
| 3 | Golem de Pedra | Montanha, Colinas, Cânion | `TERRITORIAL` | `BRUTE` | 250 | 210 | 20 | 14 | 1.250 ms | Fragmento de Golem, Pedra |
| 3 | Ogro da Montanha | Montanha, Terras Áridas | `AGGRESSIVE` | `BRUTE` | 260 | 230 | 24 | 10 | 1.150 ms | Pele Grossa, Dente de Ogro |
| 4 | Basilisco do Pântano | Pântano, Mangue | `AGGRESSIVE` | `BRUTE` | 320 | 240 | 26 | 12 | 850 ms | Couro de Basilisco, Veneno |
| 5 | Escorpião das Dunas | Deserto, Mesa, Savana | `AGGRESSIVE` | `BRUTE` | 400 | 280 | 30 | 18 | 750 ms | Placa de Quitina, Ferrão |
| 6 | Lobo-Gélido | Tundra, Geleira | `AGGRESSIVE` | `SKIRMISHER` | 500 | 320 | 34 | 16 | 580 ms | Pele Gélida, Coração Congelado |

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
