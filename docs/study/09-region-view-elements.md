# Estudo de Conteúdo 09: Anatomia da Region View

## 1. Visão Geral

Este documento canoniza a lógica procedural para a geração de conteúdo dentro da `RegionView`. Ele detalha como um bioma pai, definido no mapa-múndi hexagonal, se traduz em um ambiente rico com terrenos, recursos, criaturas e Pontos de Interesse (POIs) específicos no mapa de tiles quadrados.

O objetivo é garantir que cada bioma ofereça uma experiência de exploração única, com seus próprios desafios e recompensas, tornando a decisão de qual região explorar uma escolha estratégica para o jogador.

## 2. Princípios de Geração

A geração de conteúdo dentro de uma região segue estes princípios:

-   **Determinismo:** Para um dado `seed` de mundo e coordenadas de região, a geração será sempre a mesma.
-   **Coerência Temática:** Os elementos gerados (terreno, flora, fauna, POIs) devem ser tematicamente consistentes com o bioma pai.
-   **Densidade Variável:** Biomas diferentes terão diferentes densidades de recursos, inimigos e POIs, criando áreas de alto risco/alta recompensa e áreas mais seguras.
-   **Pontos de Interesse como Âncoras:** Os POIs servem como âncoras narrativas e de jogabilidade, quebrando a monotonia do terreno procedural e criando focos de atividade.

## 3. Anatomia por Bioma

A seguir, a decomposição dos elementos de cada bioma na `RegionView`.

---

### **A. Bioma: Floresta (Tiers 1-2)**

As florestas são ambientes densos, focados na coleta de recursos básicos e no combate inicial.

-   **Terreno Principal:**
    -   **Grama (Grass):** Tile padrão, movimentação normal.
    -   **Terra (Dirt):** Variação visual para a grama.
    -   **Árvores Densas (Dense Trees):** Obstáculos intransponíveis que formam as "paredes" da região.
-   **Recursos (Nodes):**
    -   **Árvore (Wood):** Abundante. Fonte de `Madeira`. Requer a habilidade `Woodcutting`.
    -   **Arbusto de Frutas (Berries):** Comum. Fonte de `Frutas`. Requer a habilidade `Foraging`.
-   **Criaturas:**
    -   **Goblin (Tier 1):** Comum. Encontrado em clareiras.
    -   **Lobo (Tier 2):** Incomum. Encontrado nas áreas mais densas da floresta.
-   **Pontos de Interesse (POIs):**
    -   **Acampamento Goblin:** Uma pequena área com vários Goblins e um baú simples.
    -   **Cabana do Eremita:** Um NPC (`Old Man Willow`) que oferece missões de coleta e caça.
    -   **Fortaleza Central:** Um tile especial no centro da região (0,0) que pode ser reivindicado por facções.

---

### **B. Bioma: Montanha (Tiers 3-4)**

As montanhas são terrenos difíceis, de alto risco, focados na mineração de recursos avançados.

-   **Terreno Principal:**
    -   **Rocha (Rock):** Tile padrão.
    -   **Cascalho (Gravel):** Variação visual.
    -   **Paredes de Montanha (Mountain Wall):** Obstáculos intransponíveis.
    -   **Passagens Estreitas:** Corredores que limitam a movimentação.
-   **Recursos (Nodes):**
    -   **Rocha (Stone):** Abundante. Fonte de `Pedra`. Requer `Mining`.
    -   **Veio de Ferro (Iron Ore):** Comum. Fonte de `Minério de Ferro`. Requer `Mining` e Picareta de Pedra ou melhor.
    -   **Veio de Carvão Mineral (Coal):** Incomum, em áreas mais profundas. Fonte de `Carvão Mineral`. Requer `Mining`.
-   **Criaturas:**
    -   **Golem de Pedra (Tier 3-4):** Raro. Encontrado guardando veios de recursos valiosos.
-   **Pontos de Interesse (POIs):**
    -   **Entrada de Caverna:** Leva a uma instância de masmorra (dungeon).
    -   **Forja Abandonada:** Um local onde o NPC Ferreiro (`Grizelda`) pode ser encontrado.
    -   **Fortaleza Central:** Um tile especial no centro da região (0,0) que pode ser reivindicado por facções.

---

### **C. Bioma: Planície (Tiers 1, 3, 5...)**

As planícies são áreas abertas, focadas na interação social, agricultura e caça.

-   **Terreno Principal:**
    -   **Grama Alta (Tall Grass):** Tile padrão.
    -   **Caminho de Terra (Dirt Path):** Conecta POIs e facilita a movimentação.
-   **Recursos (Nodes):**
    -   **Arbusto de Frutas (Berries):** Comum.
    -   **Pedaços de Pedra (Loose Stones):** Incomum. Fonte de `Pedra`.
-   **Criaturas:**
    -   **Goblin (Tier 1):** Incomum, em pequenos grupos.
    -   (Animais de caça passivos a serem adicionados: veados, coelhos).
-   **Pontos de Interesse (POIs):**
    -   **Posto Avançado da Guarda:** Local onde o NPC Capitão (`Captain Valerius`) oferece missões de combate.
    -   **Encruzilhada:** Um ponto central onde um NPC Mercador (`Silas the Wanderer`) pode aparecer.
    -   **Ruínas Antigas:** Um local com pedras e talvez um pequeno puzzle ou segredo.
    -   **Fortaleza Central:** Um tile especial no centro da região (0,0) que pode ser reivindicado por facções.

---

### **D. Bioma: Água (Obstáculo)**

Biomas de água servem como barreiras naturais no mapa-múndi e têm conteúdo limitado na `RegionView`.

-   **Terreno Principal:**
    -   **Água Rasa (Shallow Water):** Permite a passagem com lentidão.
    -   **Água Profunda (Deep Water):** Intransponível.
-   **Recursos (Nodes):** Nenhum.
-   **Criaturas:** Nenhuma (no momento).
-   **Pontos de Interesse (POIs):**
    -   **Ilha Pequena:** Uma pequena porção de terra no meio da água.
    -   **Navio Naufragado:** Um ponto de interesse visual.
    -   **Fortaleza Central:** Um tile especial no centro da região (0,0) que pode ser reivindicado por facções.
