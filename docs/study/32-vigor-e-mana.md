# Estudo 32 — Vigor e mana

> **Origem:** pedido do PO em 2026-12-17 ("prossiga com vigor e mana, do estudo até o fim"); lacuna apontada no [estudo 28](28-auditoria-do-manifesto.md).
> **Estatuto:** estudo (`DEC-04`). As escolhas aplicadas são provisórias (`DEC-158`) e revisáveis pelo PO.
> **Método:** Manifesto, decisões, estudos antigos e código relidos; contas com as fórmulas do jogo.

---

## 1. Resposta curta

1. O Manifesto manda que os dois **existam** (II 1.2: 100 de cada) e **apareçam** (III 2.1: vigor verde, mana azul). Ele **não diz para que servem**. As colunas estavam no banco desde a primeira migração e nada as usava.
2. **Vigor serve para correr.** Cada hexágono correndo leva 60% do tempo e custa 1.
3. **Mana paga até metade do preço em vida de uma magia.** A outra metade é sempre do corpo.
4. Nenhum dos dois castiga: sem vigor, anda-se como sempre; sem mana, a magia custa o que sempre custou.

## 2. Por que não um medidor que bloqueia

| Modelo | O que faria | Veredito |
|---|---|---|
| Energia que trava a ação | sem vigor, não se coleta nem se constrói | ❌ pune quem joga muito e contraria o espírito da `DEC-154`: comer ajuda, e não comer não castiga |
| Vigor que acelera todo trabalho | mais um bônus invisível sobre o da comida | ❌ dois bônus iguais; não há escolha |
| Vigor por golpe no PvP | cansaço no combate | ⏸️ o combate tem fórmula própria no Manifesto (IV 1.1); fica como pergunta |
| **Vigor para correr** | gasto escolhido, na hora certa: fugir, perseguir, chegar antes | ✅ é decisão do jogador |
| Mana como preço extra da magia | vida, fragmento, dreno **e** mana | ❌ a magia já é cara; só encareceria |
| Mana no lugar da vida | magia sem sangue | ❌ quebra a Lei do Preço Vital (`DEC-110`, ordem do PO) |
| **Mana divide o preço** | metade mana, metade corpo | ✅ a lei continua valendo e a mana vira alívio |

## 3. A conta

### Vigor

| Situação | Resultado |
|---|---|
| Andar 100 m em campo limpo | 71 s |
| Correr 100 m com o vigor cheio | 43 s |
| Cavalo, sem gastar nada | 43 s |
| Encher do zero | 5 min; bem alimentado, 2 min 30 s |

Correr empata com o cavalo, mas acaba em 100 m: quem viaja longe continua querendo montaria. Correr não vale montado, com carroça nem no barco. Enquanto se corre, o vigor não volta.

**Comida ganha mais um uso:** quem está bem alimentado recupera o vigor no dobro do ritmo.

### Mana

| Magia | Preço em vida | Com mana |
|---|---|---|
| Raízes Enredantes | 10 | 5 de vida e 5 de mana |
| Bastião Vivo | 22 | 11 e 11 |
| Eclipse Carmesim | 45 | 23 e 22 |

A maestria e a contramedida descontam primeiro; a mana divide o que sobra. Ela volta 1 a cada 10 s, mais devagar que a vida (1 a cada 6 s): quem conjura sem parar esgota a mana antes e volta ao preço cheio.

## 4. Como funciona por dentro

- São retratos com hora, como a vida: nenhum processo por ponto (`DEC-80`).
- Correndo, o vigor é gravado **no mesmo comando** que move o personagem: nenhuma ida a mais ao banco por passo.
- O caminho é o mesmo de antes; só o tempo do passo muda. A chegada prevista já conta até onde o vigor paga.

## 5. Incoerência achada no caminho

O botão **Treinar** da magia comparava a vida com o preço cheio, ignorando a contramedida escolhida. Com o Cálice de Âmbar, que zera o preço em vida, ele continuava bloqueado para quem estava ferido.

## 6. Limites

- Os atributos não mudam o vigor nem a mana: todos têm 100.
- Não há poção de vigor nem de mana.
- Criaturas não correm atrás de ninguém: a corrida vale entre jogadores e contra o relógio.

## 7. Perguntas ao PO (nenhuma bloqueia)

- **Q1:** golpes de PvP devem custar vigor?
- **Q2:** Constituição e Inteligência devem aumentar o vigor e a mana?
