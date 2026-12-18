# Estudo 39 — Diálogo em árvore (o Editor de Diálogo do Tear do Destino)

> Roteiro do estudo 28 §5, autorizado pelo PO em 2026-12-18 ("siga conforme sua lógica até o fim da lista"). Fonte: Manifesto V 2.3: "Editor de Diálogo: uma interface de árvore visual. Cada nó é uma fala do NPC. Os conectores são as opções de resposta do jogador, que levam a outros nós. Nós especiais podem acionar eventos (CHECK_SKILL, GIVE_ITEM, START_QUEST)." Base: spec 078 e estudo 36 (missões como dado; os Relicários são os NPCs, DEC-112).

## 1. O que a Lei pede e o que já havia

| Pedido | Antes desta spec |
|---|---|
| Fala do NPC | só a abertura da missão (um texto) |
| Respostas que levam a outras falas | não havia |
| CHECK_SKILL | só como condição de missão |
| GIVE_ITEM | só como recompensa de missão |
| START_QUEST | só pelo botão Aceitar do Diário |
| Editor em árvore | não havia |

## 2. Decisões

1. **Quem fala:** os Relicários (DEC-112), como no gatilho `TALK` das missões. NPCs novos com aparência e patrulha (V 2.2, "Editor de NPC") ficam fora: pedem protótipo e instância de NPC no mapa, outro assunto.
2. **A conversa não guarda estado.** O cliente diz em que fala está e qual resposta escolheu; o servidor confere tudo de novo a cada passo: estar ao lado do Relicário, a fala existir, a resposta existir, o teste de skill. Nenhuma tabela de "conversa em curso"; nada a limpar.
3. **CHECK_SKILL fica na resposta**, não num nó à parte: "Leio os selos (Mineração 10,0)". Com a skill, segue para a fala da resposta; sem ela, vai para a fala de falha, se houver; sem fala de falha, a resposta aparece apagada com o motivo. Assim o jogador vê o caminho que a perícia abre, que é o sentido do teste.
4. **GIVE_ITEM sai uma vez por personagem por resposta** (tabela `dialog_gifts`), até 5 unidades de um item do conteúdo, e só se couber na carga. Sem esse limite, a conversa seria uma fonte infinita de itens; a economia (Lei IV) não admite torneira aberta. A segunda vez a conversa segue, sem presente.
5. **START_QUEST usa as regras da missão** (gatilho, condições, janela, repetição): a conversa é só outra porta para o mesmo Aceitar, na mesma transação.
6. **Validação igual no editor e na carga do conteúdo:** ids, textos, até 40 falas e 6 respostas por fala, falas que existem, testes de skill válidos, missões e itens que existem, e nenhuma fala solta (que nenhuma resposta alcança a partir do início).
7. **A árvore visual:** a fala recuada sob a resposta que leva a ela, na ordem em que a conversa a alcança; uma fala aparece uma vez (voltar a ela é escolher o destino na lista); a fala solta aparece no fim, em vermelho. Cada resposta tem "+ fala", que cria a fala seguinte já ligada.
8. **Livro dos Atos:** gravar um diálogo registra `DIALOG_UPSERT` com o antes e o depois.

## 3. Conteúdo inicial

"Conversa com o Relicário da Orla": de onde vêm as cápsulas, o trabalho (começa a missão "Peles para o Relicário"), pão para a viagem (uma vez) e os selos na pedra, legíveis só para quem minera (Mineração 25,0, acima dos 10,0 de quem começa; sem ela, a fala de falha).

## 4. Custo

Uma leitura do diálogo e uma do personagem por resposta; o presente, uma leitura e uma escrita de chave primária. Nenhum processo, nenhum estado em memória.

## 5. Decisão

`DEC-167` (provisória).
