# Estudo 33 — Itens visuais e mouse que age

> **Data:** 2026-12-17 · **Pedido do PO:** "inventário, baú e todo gerenciamento de itens deve ser visual e semelhante a Diablo 2, tanto itens guardados no inventário quanto equipados. […] tudo que for interagível deve mudar o ícone do mouse […] o menu deve ser mais conciso e focado em ícones […] clique esquerdo comum […] se o player clicar com o direito, deve ai sim surgir mais opções."
> **Resultado:** specs [074](../../.specify/specs/074-mouse-que-age/spec.md) e [075](../../.specify/specs/075-itens-visuais/spec.md); decisões `DEC-159` e `DEC-160`, provisórias.

## 1. O que havia

| Área | Antes | Incoerência |
|---|---|---|
| Inventário | quadrados do mesmo tamanho com ícone do **tipo** e o nome; filtro e ordem | machado, pão e armadura pareciam iguais; nada dizia o que estava em uso |
| Equipado | não existia: o servidor usava sempre a melhor arma, armadura, montaria e carroça carregadas | o jogador não escolhia; não dava para descer do cavalo e correr (spec 073), nem lutar com a adaga |
| Baú e porão | lista de texto "4 Pedra [1] [Tudo]" dentro do menu do hexágono | o inventário do baú lia `inventory` (total por item) e misturava qualidades |
| Mercador | linhas "Vender 3 Pele de Javali +34" | sem desenho, sem saber o que ele compra antes de ler tudo |
| Mapa | clique esquerdo **abria o menu**; direito e duplo clique andavam | o contrário do gênero; nenhum cursor dizia o que o clique faria |
| Menu | lista de linhas de 44 px com título por grupo | longo; numa árvore, 6 a 9 linhas |

## 2. O gênero (mecânica, não cópia)

Usam-se as **mecânicas** que o gênero firmou, sem nome, arte ou texto de jogo algum (regra do projeto):

- **Grade com itens de tamanhos diferentes**: arma longa ocupa 1 × 3, armadura 2 × 3, recurso 1 × 1. O tamanho comunica o que o item é antes do nome.
- **Boneco com lugares** para o que está em uso; arrastar da grade para o lugar veste, arrastar de volta tira.
- **Dica sob o ponteiro** com a ficha; **moldura colorida** pela qualidade.
- **Clique direito = uso rápido** (comer, vestir); Ctrl/Shift para mover pilha inteira ou uma unidade entre janelas.
- **Janelas lado a lado** para trocar com baú e mercador.
- **Cursor contextual**: o ícone muda com o que está sob ele; o clique esquerdo faz a ação mais natural; o direito abre as demais (o PO pediu exatamente isso).

## 3. Decisões e por quê

1. **A grade organiza, o peso limita.** O limite de carga continua o peso (spec 055); a grade cresce para baixo. Uma grade com limite próprio seria uma segunda regra de carga, contradizendo a DEC-124. A arrumação é **do aparelho** (localStorage por dono): não muda nada no jogo, então não vai ao servidor nem custa escrita (regra de eficiência do PO).
2. **Equipar é do servidor.** Lugares: arma, armadura, montaria, veículo. Uma coluna JSONB `loadout` em `characters` (migração 057), lida no mesmo `SELECT` de `lockCharacter` — zero consulta a mais. Lugar ausente = automático (o comportamento antigo; ninguém perde nada ao migrar); `null` = vazio de propósito; escolhido = aquele, enquanto estiver no inventário. O item equipado **continua no inventário e pesa igual**: equipar não move itens, então nenhum outro caso de uso precisa saber de "equipado" para vender, guardar ou gastar.
3. **Ferramentas não se equipam.** O servidor já usa a mais rápida de cada tipo (spec 005); obrigar a vestir o machado para cortar seria um passo a mais sem escolha real. O boneco mostra um **cinto** só de leitura.
4. **Desmontar carregado é recusado** (OVERWEIGHT), pela mesma razão de vender a carroça carregado (spec 055 FR-003).
5. **Clique esquerdo age; de longe, anda até ao lado e age ao chegar.** A intenção fica no cliente, uma por vez; outro clique a troca. O servidor não muda: recebe o mesmo `move` e depois a mesma ação. Ação de algo que só existe no menu (desmontar, construir, reivindicar) **nunca** vai para o clique esquerdo: o erro de um clique não pode destruir obra.
6. **Toque continua abrindo o menu.** Sem mouse não há cursor nem clique direito; o toque curto mostra as opções, e as janelas têm botões para tudo (sem arrastar).
7. **Cursores em SVG** com os traços do Lucide (ISC), já usado na tela, contorno escuro para ler em qualquer bioma; cache por tipo.

## 4. Medidas

- Leitura do personagem: a mesma consulta, com uma coluna a mais (JSONB `{}` na maioria). Nenhum índice novo.
- Cursor: calculado só quando o hexágono sob o ponteiro muda (já havia esse estado); o rótulo segue o ponteiro por `transform`, sem renderização React.

## 5. Perguntas ao PO (decididas provisoriamente)

- **Q1:** a grade deveria ter limite de espaço além do peso? Provisório: não (§3.1).
- **Q2:** ferramentas deveriam ir a um lugar do boneco? Provisório: não, cinto automático (§3.3).
- **Q3:** anéis, amuletos, elmo e botas: só quando houver itens assim no conteúdo.
