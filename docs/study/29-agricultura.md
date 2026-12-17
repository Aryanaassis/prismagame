# Estudo 29 — Agricultura e alimentação

> **Origem:** pedido do PO em 2026-12-17 ("comece pelo estudo da agricultura").
> **Estatuto:** estudo (`DEC-04`). As escolhas aplicadas são provisórias (`DEC-153`, `DEC-154`) e revisáveis pelo PO.
> **Método:** Manifesto, estudos [14](14-sistema-plantacoes-estudo.md) e [15](15-sistema-agricultura-completo.md) e código relidos; conta reproduzível em [`server/scripts/simulate-farming.mjs`](../../server/scripts/simulate-farming.mjs); casos de outros jogos.

---

## 1. Resposta curta

1. **O buraco não era só a lavoura: comida não servia para nada.** Assava-se e temperava-se carne, mas não existia comer. Lavoura sem isso produziria itens inúteis.
2. **Comer** cura um pouco e deixa o personagem **bem alimentado**: o trabalho sai 10% mais rápido por horas. Não há fome nem castigo.
3. **Três lavouras**, cada uma no seu solo: trigo, batata e arroz. Planta-se com enxada, amadurece em 12 a 20 horas, colhe-se à mão.
4. **Nenhum motor novo:** plantar é uma obra, crescer é o renascimento, colher é a coleta e o campo abandonado volta à natureza.

## 2. O que a Lei pede

- "Uma floresta pode ser desmatada para dar lugar a uma fazenda" (Manifesto I). As clareiras (`DEC-147`) abriram o chão.
- "O minerador precisa do fazendeiro para se alimentar" (Manifesto I). É a interdependência: quem trabalha precisa querer comida.
- "Sistemas, não roteiros": a demanda nasce do efeito da comida, não de uma missão.

## 3. O que os estudos antigos propunham

| Proposta | Aqui | Por quê |
|---|---|---|
| Ciclo de 5 a 13 minutos | 12 e 20 horas | minutos viram repetição sem fim e comida infinita; horas casam com uma visita por dia |
| Plantações selvagens raras por bioma | a primeira semente vem do Javali ou do Relicário | mudar densidades mudaria o mundo e exigiria regenerá-lo |
| Irrigação, adubo, pragas, estações | fora desta entrega | cada um é um sistema; a base precisa provar que diverte |
| Foice, regador | só a enxada | uma ferramenta basta para o ciclo |
| Seis culturas | três | cobrem 19 dos 28 biomas de terra; os 9 restantes importam comida, o que alimenta o comércio (`DEC-84`) |

## 4. A conta

### 4.1 Comida (skill 0)

| Comida | Vida | Bem alimentado | Trabalho por hora alimentada | Peso por hora |
|---|---|---|---|---|
| Frutas | 2 | 10 min | 22,9 s | 1.200 g |
| Carne Assada | 12 | 1,5 h | 33,3 s | 267 g |
| Batata Assada | 10 | 3 h | 10,4 s | 117 g |
| Pão | 12 | 4 h | 10,0 s | 88 g |
| Arroz Cozido | 12 | 4 h | 9,7 s | 88 g |
| Ensopado | 25 | 6 h | 6,1 s | 83 g |

Bem alimentado, cada hora de trabalho poupa **327 s**. Toda comida se paga; a da lavoura custa menos da metade da fruta e pesa 10 vezes menos.

### 4.2 Lavoura

| Cultura | Amadurece | Colheita | Saldo por dia | Pessoas por hexágono (3 h de jogo) |
|---|---|---|---|---|
| Trigo | 12 h | 5 | 8,0 | 3,6 |
| Batata | 20 h | 8 | 8,4 | 4,2 |
| Arroz | 20 h | 8 | 8,4 | 3,7 |

Um lavrador com os 5 hexágonos que pode ter sustenta perto de 18 pessoas: produz para vender, não só para si. A terra dá cerca de 170 moedas de valor base por semana, contra 50 de imposto.

### 4.3 Moeda

Os Relicários **vendem** um pouco de semente (5 por hora de cada, a 8 moedas) e **não compram** colheita nem prato de lavoura. A lavoura não cria moeda: quem paga o lavrador é outro jogador, no mercado da cidade.

## 5. O que outros jogos fazem

| Jogo | O que faz | Lição |
|---|---|---|
| **Albion Online** | a colheita leva cerca de 22 horas ([guia de 2026](https://www.albionfreemarket.com/articles/view/mastering-the-art-of-farming-in-albion-online)) | um ciclo por dia combina com um mundo persistente |
| **Valheim** | sem morte por fome: a comida é um bônus temporário ([GameSpot](https://gamespot.com/articles/heres-a-sneak-peek-at-valheims-new-food-system-with-hearth-home-update/1100-6494951/)) | premiar quem come em vez de castigar quem não come |
| **Wurm Online** | lavoura com skill própria e nutrição ao comer ([Wurmpedia](https://wurmpedia.com/index.php/Guides:Farming_Tips)) | agricultura como profissão, não como passatempo |

As páginas foram lidas pelo resumo da busca. Jogadores de Valheim também reclamam que, sem fome, falta consequência; a decisão fica registrada para rever.

## 6. Opções

| Tema | Opção aplicada | Alternativas |
|---|---|---|
| Efeito da comida | bônus de 10% no trabalho | fome com castigo (muda o ritmo de todo o jogo); só cura (o minerador não precisaria do fazendeiro) |
| Quem colhe | em terra com dono, só ele e o clã; em terra livre, quem chegar | dono do plantio em qualquer lugar (contraria o mundo sem lei) |
| Campo esquecido | 7 dias maduro e a natureza retoma | fica para sempre (entulha o mundo e trava o terreno alheio) |
| Semente | a própria colheita: 1 planta 5 ou 8 | item de semente separado (mais um passo sem decisão) |
| Comer em combate | uma refeição por minuto, e nunca durante uma ação | sem limite (comida viraria poção de batalha) |

## 7. Achados laterais

- **A bancada alheia:** qualquer um podia desmontar, pela coleta, a bancada, a forja ou a fogueira erguida na terra de outro. Agora só o dono e o clã.
- **O mapa não redesenhava** quando um objeto virava outro com a mesma inicial, como a Pedra que vira Cascalho. Corrigido.

## 8. Limites

- A conta usa tempos médios. Para a carne e o sal, 30 s e 20 s por unidade são estimativas.
- O bônus vale para coletar, criar, construir, plantar, prospectar e terraformar. Não vale para andar nem caçar.
- Os dois cadastros antigos (estudos 14 e 15) ficam como ideias: irrigação, adubo, pragas, estações e animais.
- A forma da fazenda (cercas, celeiro, animais da `DEC-33`) fica para depois que houver jogadores plantando.
