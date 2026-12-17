# Estudo 34 — Correio e amigos

> **Data:** 2026-12-17 · **Pedido do PO:** "prossiga com correio e amigos, do estudo até o fim".
> **Fonte:** Manifesto III 2.1, barra de navegação: "Social (Chat, Correio, Amigos)". O chat existe (spec 034); correio e amigos não.
> **Resultado:** [spec 076](../../.specify/specs/076-correio-e-amigos/spec.md); decisão provisória `DEC-161`.

## 1. O que a Lei e as decisões já dizem

| Fonte | Regra | Consequência aqui |
|---|---|---|
| Manifesto III 2.1 | a aba Social tem Chat, Correio e Amigos | duas seções novas na tela Social |
| `DEC-84` | "item só muda de lugar carregado por alguém"; sem viagem instantânea | **a carta não leva item nem moeda**: seria teleporte de carga. Para trocar coisas, encontra-se ou usa-se o mercado local |
| `DEC-97`, `DEC-152` | o chat guarda só as 100 últimas por canal; nada de registro eterno de conversa | a caixa de cartas guarda as 100 mais novas por personagem |
| Manifesto III 1.x (menu do outro jogador) | "Inspecionar", "Negociar", "Convidar para Grupo", "Seguir", "Atacar" | o menu de quem está no mapa ganha "Escrever carta" e "Pedir amizade" (os outros ficam para quando houver grupo e troca direta) |
| `DEC-42` | mundo sem proteção especial | ninguém recebe tratamento à parte; o bloqueio é ferramenta de cada um |

## 2. Perguntas e escolhas

### 2.1 A carta chega na hora?

| Opção | A favor | Contra |
|---|---|---|
| **Na hora (aplicada)** | o chat de clã já atravessa o mundo na hora; informação não é carga | menos "mundo" |
| Demora pela distância (mensageiro) | coerente com a lentidão do mundo | a mesma conversa iria de graça pelo chat do clã, então só atrapalha quem não tem clã |

A DEC-84 fala de corpos e itens; palavras já correm o mundo pelo chat. A demora só puniria quem está sem clã.

### 2.2 E o abuso?

Carta é o canal mais fácil para assédio: chega a um nome, sem estar perto. Medidas, todas baratas:

- **Bloquear** por nome: a carta e o pedido de amizade de quem está bloqueado **somem em silêncio** (quem envia vê "enviada"). Avisar que foi bloqueado convida a criar outro personagem para insistir.
- **Intervalo de 10 s** entre cartas do mesmo remetente (o chat usa 2 s; a carta é mais longa e vai a um só).
- **Texto higienizado** como no chat; assunto de 1 a 60 caracteres, corpo de 1 a 1.000.
- Bloquear desfaz a amizade e os pedidos pendentes entre os dois.

### 2.3 O que o amigo vê?

Só o **nome** e se está **conectado**. Posição no mapa seria um rastreador: num mundo de PvP aberto (`DEC-42`), quem vira "amigo" de fachada descobriria onde a vítima está. Fica de fora.

### 2.4 Pedido de amizade

- Pedido por nome ou pelo menu do mapa; aceitar, recusar, cancelar e desfazer.
- Quem pede a quem já lhe pediu **aceita** na hora (os dois querem).
- Até **100 amigos** por personagem (o mesmo limite do chat; nada de lista infinita no banco).

### 2.5 Aviso

Carta nova e pedido de amizade chegam como evento do personagem (o mesmo caminho do convite de clã), com notificação na tela. Nenhuma consulta periódica a mais.

## 3. Custo

- Uma tabela de cartas com índice por destinatário; a poda das 100 roda só ao gravar, como no chat.
- Amizade e bloqueio: tabelas pequenas com chave composta; a lista de amigos é uma consulta só, com o nome e o estado de conexão por junção.
- Nada no caminho quente (passo, coleta, viewport).

## 4. Perguntas ao PO (decididas provisoriamente)

- **Q1:** a carta deveria demorar pela distância? Provisório: não (§2.1).
- **Q2:** o amigo deveria ver onde o outro está? Provisório: não, só se está conectado (§2.3).
- **Q3:** grupo de caça e troca direta entre jogadores (do mesmo menu do Manifesto) ficam para uma spec própria.
