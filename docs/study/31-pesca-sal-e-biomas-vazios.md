# Estudo 31 — Pesca, sal e biomas vazios

> **Origem:** meta do PO ("eliminar todas as incoerências do jogo") e limite aberto no [estudo 30](30-embarcacoes-e-viagem-longa.md) §6: o mar não dava nada.
> **Estatuto:** estudo (`DEC-04`). As escolhas aplicadas são provisórias (`DEC-157`) e revisáveis pelo PO.
> **Método:** varredura do conteúdo inteiro, cruzando o que cada bioma promete com o que ele dá; código do gerador e do carregador relido.

---

## 1. O que a varredura achou

| Promessa do conteúdo | Realidade |
|---|---|
| O Arquipélago é bioma de origem do Sal Marinho | não tinha sal nem objeto algum |
| Existe um Salar | não tinha sal |
| Caça-se em terra | 7 biomas de terra não tinham um animal: Vulcânico, Prado Alpino, Carste, Salar, Campo de Basalto, Charneca e Chaparral |
| A água é metade do planeta | nada nela se coletava |

Todo item tem origem e uso, e todo recurso tem um objeto que o dá: nesses pontos a varredura não achou furo.

## 2. Decisões

1. **Cardume** é um objeto como o arbusto: aparece na água, rende 4 peixes e se refaz em 8 horas. Reaproveita a coleta inteira, sem motor novo.
2. **Pesca-se de três lugares:** do barco, da margem (o alcance é o hexágono vizinho) e no rio a pé. Quem não tem barco também pesca.
3. **Vara de Pesca** (2 madeiras e 1 seda) e habilidade própria, a **Pesca**. Com ela são oito habilidades para um teto de 7.000 pontos: ninguém é mestre em tudo, como manda o Manifesto.
4. **Comida:** Peixe Assado (10 de vida, 2,5 h) e Peixe ao Sal (18 de vida, 4,5 h), que dá destino ao sal.
5. **Sal** no Arquipélago, em recifes, e no Salar, com a crosta que já existia.
6. **Caça nos 7 biomas**, só com animais que já existem e cabem no lugar. Construto de Rocha nos de pedra; Escorpião no Vulcânico e no Salar; Puma no Carste e no Prado; Carneiro no Prado e na Charneca; Javali na Charneca e no Chaparral; Hiena no Chaparral.

Os Relicários não compram peixe, como não compram colheita (`DEC-153`): o comércio de comida é entre jogadores.

## 3. Mudar o mundo sem recriá-lo

O carregador recusava qualquer mudança de densidade e exigia regenerar o mundo, o que apagaria o que os jogadores construíram. No mundo planetário isso é rigor demais para um caso: **objeto novo, depois dos que já existiam, só aparece onde não havia nada**. Nenhum hexágono conhecido muda, e os modificados estão gravados por inteiro.

O carregador passou a aceitar exatamente esse caso. Tirar um objeto, mudar uma densidade, pôr o novo antes dos antigos ou acrescentar algo sólido continua exigindo a regeneração explícita. Um teste compara os dois mundos hexágono a hexágono.

## 4. Barcos e cardumes

O barco passa por cima do cardume e do recife. Só não atraca nem é lançado ali, porque tomaria o lugar deles.

## 5. Limites

- O rio segue sem animais de caça: tem peixe.
- Não há espécies, isca, rede nem peixe raro; a base precisa provar que diverte.
- O cardume não se move.
