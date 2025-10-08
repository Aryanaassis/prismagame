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

*   **Tier 1 (Iniciante)**: Focado nas planícies e florestas iniciais. Recursos: Madeira, Pedra. Inimigos: Goblins.
*   **Tier 2 (Intermediário Baixo)**: Leva o jogador para florestas mais densas. Recursos: Couro. Inimigos: Lobos.
*   **Tier 3 (Intermediário)**: Expande para as montanhas baixas. Recursos: Minério de Ferro. Inimigos: Golems de Pedra.
*   **Tier 4 (Intermediário Alto)**: Exploração de pântanos e áreas úmidas. Recursos: Ervas raras, couros exóticos. Inimigos: Criaturas do pântano.
*   **Tier 5 (Avançado Baixo)**: Aventura nos desertos áridos. Recursos: Minerais especiais, Cactos. Sobrevivência ao calor.
*   **Tier 6 (Avançado)**: Viagem para a tundra e biomas gelados. Recursos: Minérios glaciais. Inimigos: Bestas resistentes ao frio. Requer equipamento térmico.
*   **Tier 7 (Avançado Alto)**: Descoberta de ilhas vulcânicas. Recursos: Obsidiana, enxofre. Inimigos: Elementais de fogo.
*   **Tier 8 (Mestre)**: Exploração das profundezas subterrâneas (Underdark). Recursos: Mithril, Adamantina. Inimigos: Criaturas da escuridão.
*   **Tier 9 (Grande Mestre)**: Acesso a planos astrais ou áreas magicamente corrompidas. Recursos: Essências etéreas. Inimigos: Seres mágicos.
*   **Tier 10 (Lendário)**: O Coração do Mundo. Desafios de fim de jogo, chefes mundiais. Recursos: Materiais lendários únicos para os melhores itens.

## 4. Harmonia entre Sistemas

- **O Combate impulsiona a Fabricação**: Criaturas de Tiers mais altos dropam materiais exclusivos necessários para fabricar os melhores equipamentos. Para conseguir uma armadura de Golem, você precisa primeiro ser capaz de derrotar um Golem.
- **A Fabricação impulsiona o Combate**: Você não consegue derrotar um Golem usando uma espada de pedra. Você precisa fabricar equipamentos progressivamente melhores para enfrentar desafios maiores.
- **A Exploração impulsiona Tudo**: Nenhum progresso é possível sem se aventurar. Novos recursos, criaturas e receitas são encontrados ao explorar novos hexágonos e regiões.
- **As Missões guiam o Jogador**: As missões servem como um "tutorial invisível", guiando o jogador naturalmente através dos Tiers, sugerindo o que eles devem fazer a seguir ("Colete ferro nas montanhas", "Cace 5 lobos na floresta densa").

Com estes princípios, garantimos que cada parte do jogo tem um propósito e contribui para uma experiência de jogador unificada e satisfatória.
