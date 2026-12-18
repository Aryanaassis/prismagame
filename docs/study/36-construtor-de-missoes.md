# Estudo 36 — Construtor de missões

> **Data:** 2026-12-17 · **Pedido do PO:** "prossiga com o construtor de missões, do estudo até o fim".
> **Fonte:** Manifesto V 2.3, "O Tear do Destino": criar missões "sem escrever uma linha de código"; o Objeto Missão tem **Gatilhos** (falar com NPC X, entrar na região Y, data/hora), **Objetivos** ordenados (FETCH, KILL, REACH, TALK), **Condições** (ex.: skill > 50,0) e **Recompensas** (item, moeda, ganho de skill, marca de reputação). O mesmo artigo pede um Editor de Diálogo em árvore.
> **Resultado:** [spec 078](../../.specify/specs/078-construtor-de-missoes/spec.md); decisão provisória `DEC-163`.

## 1. O que existe e o que falta

| Peça da Lei | No jogo hoje |
|---|---|
| NPC X | só os Relicários Antigos (`DEC-112`): são os NPCs |
| Editores sem código (V 2.1, 2.2) | tile, item, receita e criatura, com validação, auditoria e a mesma tela `/editor` |
| Missões | nada |
| Reputação | não existe |
| Diálogo em árvore | não existe |

## 2. Escopo desta spec

| Dentro | Fora (spec própria depois) |
|---|---|
| Objeto Missão completo: gatilho, condições, objetivos, recompensas | Editor de Diálogo em árvore: a missão tem um texto de abertura e um texto por objetivo, que já dão a fala do NPC |
| Editor visual de missões no `/editor` | Reputação: a "marca" vira a própria conclusão da missão, que outra pode exigir (§4) |
| Painel de missões do jogador | NPCs novos (o Manifesto pede tabelas de protótipo e instância de NPC) |

## 3. Peças, traduzidas para o mundo

- **Gatilhos:** `TALK` (aceita-se ao lado do Relicário), `AREA` (aceita-se dentro de uma área do mapa) e uma **janela de datas** opcional (de/até).
- **Condições:** skill mínima (em pontos, como a tela mostra) e "ter concluído a missão X".
- **Objetivos**, em ordem:
  - `FETCH`: ter N do item; ao avançar, **o item é entregue** (some).
  - `KILL`: vencer N caçadas da criatura, contadas **depois** de aceitar (a resolução da caçada soma).
  - `REACH`: estar a até R metros de um ponto da superfície.
  - `TALK`: estar ao lado de um Relicário.
- **Recompensas:** moeda, itens, pontos de skill.

O jogador avança pelo botão "Avançar" (como entregar um contrato); só `KILL` conta sozinho. Verificar posição a cada passo do mundo custaria uma leitura por passo de todo jogador com missão: o botão custa uma leitura por clique.

## 4. Coerência com o resto

- **Fonte de moeda controlada** (Lei IV 3.1): no máximo 1.000 moedas por missão; missão repetível só com intervalo de 24 h ou mais. Lançamento próprio no livro-razão (`QUEST`).
- **Item que nasce da recompensa:** até 5 tipos, 100 de cada; recusa a conclusão se não couber na carga (a mesma regra de carga da spec 055), sem perder o progresso.
- **Skill:** até 5,0 pontos, pela mesma função que respeita o teto de 7.000 (Lei II 1.2).
- **Edição viva:** a missão em curso segue a definição de agora; mudar a ordem dos objetivos não apaga o progresso, mas o passo atual pode passar a ser outro. O editor avisa quantos a têm em curso, como já faz com criaturas.
- **Auditoria:** toda gravação de missão entra no Livro dos Atos (`QUEST_UPSERT`).
- **Conteúdo inicial:** 3 missões no conteúdo, gravadas só se ainda não existirem: a edição do Guardião nunca é sobrescrita ao reiniciar.

## 5. Perguntas ao PO (decididas provisoriamente)

- **Q1:** os tetos (1.000 moedas, 5 itens × 100, 5,0 pontos de skill, 24 h para repetir).
- **Q2:** o objetivo avança pelo botão, não sozinho (só a caçada conta sozinha).
- **Q3:** diálogo em árvore, reputação e NPCs novos ficam para specs próprias.
