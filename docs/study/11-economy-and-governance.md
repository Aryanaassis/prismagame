# Estudo de Conteúdo 11: Economia e Governança

## 1. Visão Geral

Este documento canoniza o sistema econômico do jogo, definindo as leis que governam a criação (fontes) e a destruição (sumidouros) da moeda principal, o **Ouro (Gold)**. Uma economia equilibrada é fundamental para dar valor às ações dos jogadores e garantir a estabilidade do mundo a longo prazo. O objetivo é criar um sistema onde o esforço é recompensado e as decisões estratégicas, especialmente no âmbito da governança, têm consequências econômicas tangíveis.

## 2. A Moeda: Ouro (Gold)

O Ouro é a unidade monetária primária para todas as transações entre jogadores e com NPCs. Ele é armazenado individualmente por cada jogador (`player.gold`) e coletivamente por facções (`faction.treasury`).

## 3. Fontes de Moeda (Faucets)

As fontes são os mecanismos pelos quais o Ouro é introduzido no mundo. Elas devem ser controladas para evitar a hiperinflação.

-   **Combate (PvE):** Derrotar criaturas (Goblins, Lobos, etc.) recompensa os jogadores com uma pequena quantidade de Ouro. Esta é a fonte primária de renda para jogadores iniciantes e combatentes.
    -   *Referência: `mockEnemies` em `src/lib/data.ts`.*
-   **Conclusão de Missões (Quests):** Completar missões oferecidas por NPCs recompensa os jogadores com Ouro, além de experiência. Isso incentiva os jogadores a seguirem as narrativas guiadas.
    -   *Referência: `mockQuests` em `src/lib/data.ts`.*
-   **Venda de Itens para NPCs:** Certos itens "lixo" ou drops comuns podem ser vendidos a NPCs mercadores por um valor fixo e baixo. Este é um faucet menor, projetado para limpar o inventário.

## 4. Sumidouros de Moeda (Sinks)

Os sumidouros são os mecanismos cruciais que removem o Ouro do jogo, combatendo a inflação e dando valor à moeda.

-   **Custos de Ações de Governança:** Ações estratégicas de alto nível devem ter um custo significativo, pago pelo tesouro da facção.
    -   **Reivindicar Território (`Claim`):** Custo fixo em ouro para reivindicar um hexágono neutro. (Ex: 1.000 Ouro).
    -   **Desafiar Território (`Challenge`):** Custo fixo em ouro para iniciar uma batalha por um território rival. (Ex: 5.000 Ouro).
-   **Manutenção de Território (Futuro):** Um imposto semanal ou diário que a facção deve pagar por cada hexágono que controla. Se o tesouro não puder cobrir o custo, a facção perde o controle do território. Este será o principal sumidouro do jogo em estágio avançado.
-   **Taxas de Mercado (`Market Tax`):** Todas as transações realizadas no mercado de jogadores (compra e venda) terão uma taxa percentual. Uma parte dessa taxa é um sumidouro (destruída) e a outra parte pode ser o imposto arrecadado pela facção governante.
-   **Reparos de Equipamentos (Futuro):** O uso de equipamentos causará perda de durabilidade. Reparar itens em um NPC ferreiro custará ouro.
-   **Viagens Rápidas (Futuro):** O uso de sistemas de viagem rápida entre cidades controladas custará ouro.

## 5. A Economia do Território

Este é o ponto de intersecção entre a economia e a governança, tornando a conquista de territórios uma atividade econômica lucrativa.

-   **O Imposto Territorial (`Territory Tax`):**
    -   O líder da facção que controla um hexágono pode definir uma taxa de imposto (ex: 1% a 10%) sobre as atividades comerciais naquela região.
    -   **Mecanismo:** Quando um jogador realiza uma venda no painel de comércio (`TradePanel`) dentro de uma região controlada, a taxa de imposto definida é aplicada sobre o valor da venda.
    -   **Arrecadação:** O valor do imposto é automaticamente transferido do jogador vendedor e depositado no tesouro (`treasury`) da facção governante.
    -   **Exceção:** Membros da facção governante são isentos de impostos em seus próprios territórios.
-   **Incentivo Estratégico:** Facções serão incentivadas a controlar hexágonos que são centros de comércio ou que contêm recursos valiosos, pois a atividade de outros jogadores nessas regiões gerará uma renda passiva para o tesouro da facção. O ouro arrecadado pode então ser usado para financiar a expansão (reivindicar mais territórios) ou defender os existentes.

## 6. Fluxo Econômico Canônico

1.  **Jogador A** derrota um Golem, ganhando `50 Ouro` (Fonte).
2.  **Jogador A** viaja para uma região controlada pela **Facção X** para vender o `Golem Fragment` (valor base: 80 Ouro).
3.  **Facção X** estabeleceu um imposto de `5%` na região.
4.  **Jogador A** vende o fragmento. Ele recebe `76 Ouro` (`80 - 5%`).
5.  O tesouro da **Facção X** recebe `4 Ouro` (Imposto Arrecadado).
6.  Com o tesouro acumulado, o líder da **Facção X** gasta `1.000 Ouro` para reivindicar um hexágono adjacente (Sumidouro).

Este ciclo completo demonstra como a atividade individual (combate) alimenta a economia de mercado, que por sua vez financia as ações políticas e estratégicas das facções, criando um sistema dinâmico e interdependente.
