# 071 — Viagem longa — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17; decisão provisória `DEC-156`
> **Fontes:** [estudo 30](../../../docs/study/30-embarcacoes-e-viagem-longa.md) §4; `DEC-84` (sem viagem instantânea); specs [009](../009-andar-ate-um-destino/spec.md), [019](../019-carga-realista/spec.md), [048](../048-mundo-escala-terra/spec.md).

## User Stories

- **US-1:** como viajante, escolho no mapa um lugar a quilômetros e sigo até lá sem clicar a cada 40 m.
- **US-2:** como navegador, atravesso o mar e paro na margem mais perto do meu destino.

## Acceptance Scenarios

- **Given** um destino a mais de 40 m na superfície, **When** mando viajar, **Then** o servidor segue em trechos, cada passo com o tempo inteiro dele.
- **Given** um mar no caminho e eu a pé, **Then** a rota o contorna ou, sem passagem, recusa com `NO_PATH`.
- **Given** que navego para um ponto em terra, **Then** o barco não desembarca sozinho numa ponta do caminho; para na margem mais perto, e só o trecho final, a até 40 m, desembarca.
- **Given** que nada mais aproxima do destino, **Then** a viagem para e o diário diz onde.
- **Given** que mudo de destino no meio, **Then** a viagem muda de rumo sem parar.
- **Given** uma queda de rede de até 20 s, **Then** a viagem continua.

## Functional Requirements

- **FR-001:** `POST …/actions/move` aceita qualquer hexágono da superfície no mundo planetário; no subsolo e em mundo sem atlas, o limite segue 40 m (`TOO_FAR`).
- **FR-002:** a rota sai do mapa natural em duas malhas (400 m e 8 m), com teto de nós abertos; cada trecho usa o A* da spec 009 sobre o mundo atual.
- **FR-003:** cada rota nova termina mais perto do ponto que persegue; sem isso, a viagem acaba com `halted`.
- **FR-004:** no mapa afastado, o clique abre o menu de viagem junto do ponteiro e o clique direito já parte; em curso, mostra-se a distância que falta.
- **FR-005:** o jogador só é dado por ausente depois de 20 s sem conexão.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`course`, `sailing-flow`, `ws-gateway`, `Vessels`).
- [x] **SC-002:** viagens de 5 a 28,8 km simuladas no planeta real: todas chegam ou param na margem certa; trecho de 1 a 5 ms, rota nova até 37 ms.
- [x] **SC-003:** prova ao vivo com conta de teste: rota de 337 m iniciada, com o passo medido em 794 ms para 785 da regra.
