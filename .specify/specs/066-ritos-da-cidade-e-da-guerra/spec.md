# 066 — Ritos da cidade e da guerra — Spec

> **Protocolo:** SDD · **Dono:** PO · **Revisão:** 2026-12-17 · **Status:** concluída em 2026-12-17 — meta do PO: "eliminar todas as incoerências do jogo"; decisão provisória `DEC-149`
> **Fontes:** Manifesto IV 1.4, 4.2 e 4.3, V 1.2; `DEC-42`, `DEC-94`; [estudo 28](../../../docs/study/28-auditoria-do-manifesto.md) #2 a #6; specs [031](../031-guerra-de-clas/spec.md) e [032](../032-cidades-prefeito/spec.md).

## Contexto (as incoerências)

Votava-se e declarava-se guerra de qualquer lugar; o fundador ligava o Santuário sem eleição; a terra tomada na guerra ficava aberta ao perdedor; e a troca de dono de terra não deixava registro.

## User Stories

- **US-1:** como cidadão, voto na Câmara Municipal da minha cidade.
- **US-2:** como clã vencedor, fico com o direito sobre a terra das torres que derrubei.
- **US-3:** como Guardião, reconstruo quem foi dono de cada terra.

## Acceptance Scenarios

- **Given** terra livre de objeto, **When** fundo uma cidade, **Then** a Câmara Municipal nasce no centro; com objeto, `TILE_TAKEN`.
- **Given** um eleitor longe da Câmara, **When** vota, **Then** `NOT_AT_TOWN_HALL`.
- **Given** o fundador sem eleição, **When** liga o Santuário, **Then** `MAYOR_NOT_ELECTED`; as taxas ele muda.
- **Given** uma cidade no mundo, **When** declaro guerra longe de uma Câmara, **Then** `NOT_AT_TOWN_HALL`.
- **Given** uma torre derrubada, **When** alguém reivindica durante a guerra, **Then** `WAR_CONTESTED`; depois dela, só o vencedor consegue, por 7 dias (`WAR_SPOILS` para os outros).

## Functional Requirements

- **FR-001:** objeto `TOWN_HALL`, alcance de 1 hexágono, para o voto e a declaração.
- **FR-002:** `mayorElected` na cidade; eleição sem vencedor mantém o mandato que havia.
- **FR-002a:** a primeira eleição termina em 3 dias; as seguintes, em 30 (`DEC-151`).
- **FR-003:** `war_spoils` e `spoilState`.
- **FR-004:** trilha de auditoria para `TILE_OWNER`, `PVP_DEFEAT` e `MARKET_TRADE`.
- **FR-005:** migrações 052 e 053, nos dois adaptadores; nome de cidade único sem diferenciar maiúsculas.

## Success Criteria

- [x] **SC-001:** cada cenário com teste (`land-rites-flow`, `land`, contratos).
- [x] **SC-002:** suítes verdes com PostgreSQL real, cobertura no portão, `tsc` 0 e Gauntlet PASS.
- [x] **SC-003:** prova ao vivo com conta de teste.
