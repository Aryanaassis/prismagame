# Estudo de Conteúdo 01: Introdução e Filosofia de Design

## 1. Visão Geral

Este documento e seus subsequentes servem como um guia de design de baixo nível para o conteúdo do Prismma Game. O objetivo é criar uma progressão de jogador coesa, onde os sistemas de coleta, fabricação, combate e exploração se entrelaçam de forma natural e recompensadora.

## 2. A Filosofia do Ciclo de Jogo (Core Loop)

Nosso design é centrado em um ciclo de jogo fundamental:

**EXPLORAR -> COLETAR -> FABRICAR -> SUPERAR -> REPETIR**

1.  **Explorar**: O jogador se aventura em um novo bioma ou área. A curiosidade é recompensada com a descoberta de novos recursos, criaturas e desafios.
2.  **Coletar**: O jogador interage com o mundo para obter recursos brutos (madeira, minérios, peles de animais). A coleta é a base da economia.
3.  **Fabricar**: Usando os recursos coletados, o jogador fabrica equipamentos melhores (ferramentas, armas, armaduras) ou consumíveis (poções, comida). A fabricação é a manifestação da progressão.
4.  **Superar**: Com seu novo equipamento, o jogador agora pode superar desafios que antes eram difíceis ou impossíveis, como derrotar criaturas mais fortes ou sobreviver em biomas mais perigosos.
5.  **Repetir**: A superação de um desafio recompensa o jogador com acesso a um *novo* ciclo de exploração, com recursos e desafios de um nível superior.

## 3. O Sistema de "Tiers" (Níveis de Progressão)

Para estruturar essa progressão, todo o conteúdo (recursos, criaturas, itens, missões) será organizado em "Tiers". Um jogador progride de um Tier para o outro.

*   **Tier 1 (A Era do Sobrevivente)**: Foco em sobrevivência básica nas planícies e florestas iniciais. Recursos: Madeira, Pedra. Inimigos: Goblins.
*   **Tier 2 (A Era do Caçador)**: O jogador domina as florestas densas. Recursos: Couro. Inimigos: Lobos.
*   **Tier 3 (A Era do Ferro)**: Expansão para as montanhas e o domínio da forja. Recursos: Minério de Ferro. Inimigos: Golems de Pedra.
*   **Tier 4 (A Era do Aço)**: Conquista dos picos e cavernas profundas. Recursos: Ervas raras, couros exóticos. Inimigos: Criaturas do pântano.
*   **Tier 5 (A Era do Deserto)**: Sobrevivência e exploração em desertos áridos. Recursos: Minerais especiais, Cactos.
*   **Tier 6 (A Era do Gelo)**: Viagem para a tundra e biomas congelados. Recursos: Minérios glaciais.
*   **Tier 7 (A Era Vulcânica)**: Conquista de ilhas vulcânicas perigosas. Recursos: Obsidiana, enxofre. Inimigos: Elementais de fogo.
*   **Tier 8 (A Era das Profundezas)**: Exploração do subterrâneo (Underdark). Recursos: Mithril, Adamantina.
*   **Tier 9 (A Era Arcana)**: Acesso a planos astrais ou áreas magicamente corrompidas. Recursos: Essências etéreas.
*   **Tier 10 (A Era Lendária)**: Conquista do Coração do Mundo. Desafios de fim de jogo e materiais únicos.

## 4. Harmonia entre Sistemas

- **O Combate impulsiona a Fabricação**: Criaturas de Tiers mais altos dropam materiais exclusivos necessários para fabricar os melhores equipamentos. Para conseguir uma armadura de Golem, você precisa primeiro ser capaz de derrotar um Golem.
- **A Fabricação impulsiona o Combate**: Você não consegue derrotar um Golem usando uma espada de pedra. Você precisa fabricar equipamentos progressivamente melhores para enfrentar desafios maiores.
- **A Exploração impulsiona Tudo**: Nenhum progresso é possível sem se aventurar. Novos recursos, criaturas e receitas são encontrados ao explorar novos hexágonos e regiões.
- **As Missões guiam o Jogador**: As missões servem como um "tutorial invisível", guiando o jogador naturalmente através dos Tiers, sugerindo o que eles devem fazer a seguir ("Colete ferro nas montanhas", "Cace 5 lobos na floresta densa").

Com estes princípios, garantimos que cada parte do jogo tem um propósito e contribui para uma experiência de jogador unificada e satisfatória.
