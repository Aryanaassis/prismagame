# 082 — Diálogo em árvore — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-18 · **Status:** concluída em 2026-12-18 — roteiro autorizado pelo PO; decisão provisória `DEC-167`
> **Fontes:** [estudo 39](../../../docs/study/39-dialogo-em-arvore.md); Manifesto V 2.3; specs [078](../078-construtor-de-missoes/spec.md), [077](../077-contratos-do-relicario/spec.md).

## User Stories

- **US-1:** como jogador, converso com o Relicário escolhendo respostas, e a conversa me dá informação, presentes e missões.
- **US-2:** como Guardião, monto a conversa numa árvore, sem código, e o servidor recusa a conversa quebrada dizendo o que está errado.

## Acceptance Scenarios

- **Given** ao lado do Relicário da Orla, **When** escolho "Conversar", **Then** vejo a fala de início e as respostas.
- **Given** uma resposta com teste de Mineração 10,0 e fala de falha, **When** não tenho a skill, **Then** vou para a fala de falha; sem fala de falha, a resposta vem apagada com o motivo.
- **Given** a resposta que dá pão, **When** a escolho duas vezes, **Then** recebo o pão uma vez só; sem espaço na carga, a recusa diz o peso.
- **Given** a resposta que começa a missão, **Then** valem as regras da missão (já feita, em curso, condição).
- **Given** uma conversa com fala inexistente ou solta, **When** o Guardião grava, **Then** recebe a lista de erros e nada é gravado.

## Functional Requirements

- **FR-001:** diálogo como dado (migração 062), com o mesmo validador no editor e no conteúdo.
- **FR-002:** conversa sem estado: o servidor confere proximidade, fala, resposta e teste a cada passo.
- **FR-003:** eventos CHECK_SKILL (com fala de falha opcional), GIVE_ITEM (uma vez por personagem, até 5, dentro da carga) e START_QUEST (regras da missão).
- **FR-004:** editor em árvore no `/editor`, registro `DIALOG_UPSERT` no Livro dos Atos.
- **FR-005:** "Conversar" no menu do Relicário e a janela de conversa.

## Success Criteria

- [x] **SC-001:** cenários com teste (domínio, fluxo, contrato, HTTP, cliente).
- [x] **SC-002:** suítes verdes com PostgreSQL real, `tsc` 0, Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste e fotos.
