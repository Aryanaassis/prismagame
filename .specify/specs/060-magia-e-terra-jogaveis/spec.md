# 060 — Magia e terra do clã jogáveis — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 (decisão provisória) — meta do PO: "eliminar todas as incoerências do jogo"; regras já decididas nas `DEC-110`, `DEC-115`, `DEC-93` e `DEC-94`; detalhes na `DEC-141`
> **Fontes:** [spec 046](../046-sistema-magias/spec.md) (magia), [spec 030](../030-posse-de-hexagono/spec.md) (posse), [spec 031](../031-guerra-de-clas/spec.md) (Torre de Controle); Manifesto IV 1.1 (fórmulas) e II 1.2 (atributos).

## Contexto (as incoerências)

1. O servidor aceita magia na caçada (`DEC-115`), mas a tela não tem como escolher a magia: ninguém a usa.
2. O dreno de Força, Destreza, Inteligência ou Constituição aparece na tela e **não muda nada** no combate; o preço da magia avançada é de mentira.
3. Quem caça com magia não ganha maestria, não sofre o dreno de atributo e não pode usar contramedida; quem conjura fora da caçada ganha maestria sem gastar o fragmento que a `DEC-115` exige de **cada** conjuração.
4. O botão de reivindicar terra só reivindica para o personagem. A Torre de Controle exige terra do clã; sem ela, ninguém ergue torre, e a guerra não se vence.
5. O extrato da tesouraria mostra `undefined` para guerra, compra e imposto de terra.

## Decisões de desenho (provisórias, `DEC-141`)

- **Uma lei só:** toda conjuração, na caçada ou fora dela, custa vida (menos com maestria e contramedida), um fragmento do grimório e o dreno da magia, e pode dar maestria. Fora da caçada é **treino**: a tela diz que o dano só existe na caçada.
- **Atributos que valem:** o atributo é 10 menos os drenos ativos, no mínimo 1. Força e Destreza entram no dano da arma (fórmula do Manifesto); Inteligência multiplica o poder da magia (÷ 10); cada ponto de Constituição a menos aumenta em 1/200 o golpe recebido, o mesmo divisor do Manifesto. Vale na caçada, no PvP e contra a torre.
- O dreno da própria conjuração só pesa a partir da luta seguinte.

## User Stories

- **US-1:** como conjurador, escolho no menu de caça a magia e a contramedida, e vejo quanto custam.
- **US-2:** como conjurador, sinto o preço: com a Força drenada, bato menos até ela voltar.
- **US-3:** como tesoureiro do clã, reivindico terra para o clã e ergo nela a Torre de Controle.

## Acceptance Scenarios

- **Given** uma magia de tomo, **When** caço com ela, **Then** pago a vida, o fragmento e o dreno, e a maestria pode subir; com o Selo de Preservação, o dreno não vem e o selo é gasto.
- **Given** dreno de 4 em Destreza, **When** caço com a Lança, **Then** o dano bruto usa Destreza 6.
- **Given** nenhum fragmento, **When** treino a magia, **Then** a recusa é `MISSING_FRAGMENT` e nada é cobrado.
- **Given** um membro com a permissão de tesouraria em terra livre, **Then** o menu oferece reivindicar para si e para o clã.

## Functional Requirements

- **FR-001:** `planCast` confere e `applyCast` cobra; `castSpell` e `startHunt` usam os dois.
- **FR-002:** `attributesOf` lê os drenos ativos numa consulta só; a caçada, o PvP e a torre usam o resultado.
- **FR-003:** `POST …/actions/hunt` aceita `mitigationItemId`; a tela de magia traz o fragmento de cada magia e quantos há.
- **FR-004:** cliente: magia e contramedida no grupo Caçar; treino explicado na tela de Magia; terra para o clã; extrato com todos os tipos.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`hunt-flow`, `magic-flow`, `drained-attributes`, `SiegeMenu`, `MagicScreen`).
- [x] **SC-002:** portões verdes: servidor 1.407 com PostgreSQL real, cobertura 98,4% de linhas e 90,5% de ramos, cliente 616, `tsc` 0, Gauntlet e `validate.mjs` PASS.
- [x] **SC-003:** ao vivo: caçada com Bastião Vivo cobrou 22 de vida, 1 fragmento e 1 de Constituição e deu maestria; com o Selo, sem dreno; sem fragmento, recusa. Terra do clã (200) e torre (500) saíram da tesouraria, pela API; os botões têm teste de tela.
