# 007 — Cockpit compacto e rpgístico — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-09 · **Status:** DONE em 2026-12-09 · APPROVED em 2026-12-09 (DEC-60)
> **Fontes:** Manifesto Cap. III (1.2 paleta canônica, 1.3 clareza, 2.1 cockpit com "barras finas e claras de Vida", 2.2 inventário); DEC-53 (Playfair Display + PT Sans, mantida); DEC-55 (tela única).
> **Origem:** pedido do PO ("a interface tem que ser mais compacta e minimalista e rpgística") e a proposta visual aprovada (canvas "cockpit compacto e rpgístico", 2026-12-09). Depende das specs 004 a 006.

## Contexto

Fotos de hoje em 390×844 (`ferramentas/celular.mjs`):
- **Âmbar em todo lugar.** O Manifesto pede o destaque "com moderação", mas cada ação do hexágono é um botão cheio de âmbar.
- **Motivo de bloqueio repetido.** Com o personagem ocupado, "Seu personagem já está ocupado" aparece embaixo de cada ação, quatro vezes.
- **Painel de Ações Ativas pesado.** É um cartão inteiro, e "Livre para agir." ocupa uma linha mesmo sem ação.
- **Vida só em texto.** O Cap. III 2.1 pede barras finas.
- **Mapa com rótulo e rejunte.** Cada hexágono leva uma sigla de 2 letras e um rejunte preto.
- **Notificações empilhadas.** Elas cobrem o menu no celular (achado da spec 006).
- **Inventário em lista, com duas fileiras de filtros.** A categoria `WEAPON` aparece sem tradução.

## User Stories

- **P1** — Como jogador no celular, eu quero ver mais mapa e menos moldura, para decidir para onde ir sem rolar nada.
- **P1** — Como jogador, eu quero as ações do hexágono como uma lista de comandos curta, com o motivo de bloqueio uma vez só.
- **P1** — Como jogador, eu quero um mapa contínuo, sem grade preta nem siglas, em que cada bioma tenha uma textura própria.
- **P2** — Como jogador, eu quero minha Vida como uma barra fina, e o andamento da ação sempre à vista numa faixa fina.
- **P2** — Como jogador, eu quero o inventário em espaços de mochila, com a quantidade no canto, e um filtro compacto.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Mapa contínuo com textura
  Given o mapa do /play
  Then nenhum hexágono tem sigla de terreno nem rejunte (contorno) de outra cor
  And cada hexágono é pintado pela textura do seu bioma, ancorada nas coordenadas do mundo
  And o nome do terreno continua no nome acessível do hexágono e no título do menu

Scenario: Lista de comandos com o motivo uma vez só
  Given o personagem ocupado coletando Madeira num hexágono com duas coletas e duas caçadas
  When o jogador abre o menu do hexágono
  Then uma linha diz o que ele está fazendo e quanto falta
  And as quatro ações aparecem desabilitadas, sem repetir "Seu personagem já está ocupado"
  And um motivo que não é a ocupação (ex.: falta a ferramenta) continua aparecendo sob a sua ação

Scenario: Vida e andamento
  Given o personagem com 80 de 100 de Vida, caçando
  Then a barra de status mostra uma barra de Vida a 80% com "80/100"
  And uma faixa âmbar fina na base da barra de status avança com a ação

Scenario: Uma notificação por vez
  Given duas caçadas concluídas em sequência
  Then só a notificação mais recente fica na tela

Scenario: Inventário em espaços
  Given um inventário com Lança de Pedra (arma) e 12 Peles de Javali
  Then cada pilha é um espaço quadrado com o nome e, se for mais de 1, a quantidade no canto
  And o filtro por tipo é uma lista de escolha com "Arma", nunca "WEAPON"

Scenario: Tela única
  Given 320×568, 390×544, 390×844, 412×915 e 1280×585
  Then a página não rola em nenhum, com o menu aberto e caçando
```

## Functional Requirements

- **FR-001 Mapa contínuo.** Os hexágonos não têm sigla nem rejunte. Cada um é pintado por uma textura vetorial do seu bioma (`patternUnits="userSpaceOnUse"`), que continua de um hexágono para o vizinho do mesmo bioma. Todo bioma do catálogo tem textura; um terreno desconhecido usa a textura neutra. As texturas são provisórias, até a arte final (DEC-60).
- **FR-002 Lista de comandos.** O menu do hexágono agrupa as ações em COLETAR, CAÇAR e MOVER. Cada ação é uma linha de 44 px de altura, com o alvo à esquerda e o tempo e o risco à direita. O nome acessível continua o de hoje (ex.: "Coletar Madeira"). Nenhum botão do menu fica cheio de âmbar.
- **FR-003 Motivo uma vez só.** Com o personagem ocupado, uma linha no topo do menu mostra a ação e o tempo restante. As dicas `BUSY` não se repetem sob as ações; as outras dicas continuam.
- **FR-004 Ações Ativas compactas.** Ações Ativas cabe numa linha (rótulo, tempo, barra fina) e some quando não há ação. Uma faixa âmbar de 2 px na base da barra de status mostra o progresso.
- **FR-005 Vida em barra.** A barra de status mostra a Vida como barra fina vermelha com o número, e o estado da conexão como um ponto com nome acessível.
- **FR-006 Uma notificação.** Só a notificação mais recente fica visível. O Diário continua com todas.
- **FR-007 Inventário em espaços.** Os itens aparecem numa grade de espaços quadrados: ícone do tipo, nome, quantidade no canto quando passa de 1 e a qualidade quando não é Comum. Filtro e ordem são listas de escolha numa linha só. Os tipos `WEAPON` e `ARMOR` ganham rótulo ("Arma", "Armadura").
- **FR-008 Tom rpgístico.** Os títulos ficam em Playfair Display (DEC-53), com espaçamento de capitulares. Os rótulos de seção e da barra inferior ficam em maiúsculas espaçadas. Os painéis levam um pequeno losango âmbar como ornamento. Tudo dentro da paleta do Cap. III 1.2.

## Fora de escopo

- Arte final de terreno, Vigor e Mana (não existem no servidor) e telas de Clã e Social.
- Ações novas no inventário (equipar, descartar): o servidor ainda não as aceita (spec 004 FR-014).

## Success Criteria

- [x] SC-001: em 390×844, o mapa tem mais altura que hoje no menu aberto (hoje 394 px) e caçando (hoje 328 px). Medido: 421 e 352 px.
- [x] SC-002: zero px de rolagem da página nos cinco tamanhos do cenário "Tela única".
- [x] SC-003: nenhum `WEAPON`/`ARMOR` cru na tela; nenhuma repetição de "já está ocupado" no menu.
- [x] SC-004: suíte verde, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde.
