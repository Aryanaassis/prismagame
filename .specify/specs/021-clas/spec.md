# 021 — Clãs (básico) — Spec

> **Protocolo:** SDD · **Dono:** Arquiteto de Sistemas (PO) · **Revisão:** 2026-12-10 · **Status:** APPROVED em 2026-12-10 (cânone do Manifesto II 1.6, III 2.4 e VI Fase II; o resto em decisões provisórias, DEC-82, sob a autonomia da DEC-65)
> **Fontes:** Manifesto VI Fase II ("Sistema de Clãs (Básico): permitir a criação de clãs e gerenciamento de membros"); Manifesto II 1.6 (`Clans`: nome único até 50, tag única até 5, fundador, descrição pública e interna; `ClanMembers`: um clã por personagem, rank Member/Officer/Leader, data de ingresso); Manifesto III 2.4 (Tela de Clã: Visão Geral com nome, tag, descrição pública e Mensagem do Dia editável por líderes; Membros com nome, rank, status e data de ingresso, e botões de gestão para líderes); Manifesto V (ações logadas); spec 020 (moeda e livro-razão).

## Contexto

- O ícone "Clã" da barra de baixo existe desde a spec 004, desabilitado ("em breve"). O Beta Fechado pede o básico: fundar um clã e gerir os membros.

## Escopo

- **Fundar:** um personagem sem clã funda um, com nome (as mesmas regras do nome de personagem; único no mundo pela chave e pelo esqueleto, como os nomes de personagem) e tag (2 a 5 letras ou dígitos latinos, guardada em maiúsculas, única). Paga a taxa de fundação (sumidouro de moeda, no livro-razão) e vira o Líder.
- **Convidar:** Líder e Oficiais convidam um personagem sem clã pelo nome. O convite fica pendente até ser aceito, recusado ou cancelado; no máximo 20 pendentes por clã.
- **Aceitar ou recusar:** o convidado aceita (entra como Membro; os outros convites dele somem) ou recusa.
- **Sair:** qualquer membro sai; o Líder só sai se for o último (o clã se desfaz) ou depois de passar a liderança.
- **Gerir:** o Líder promove um Membro a Oficial, rebaixa um Oficial, passa a liderança (e vira Oficial) e expulsa qualquer um; o Oficial expulsa Membros.
- **Textos:** o Líder edita a descrição pública; Líder e Oficiais editam a Mensagem do Dia (até 500 caracteres cada).
- **Tela de Clã:** o ícone "Clã" passa a funcionar. Sem clã: os convites recebidos e o formulário de fundação. Com clã: Visão Geral (nome, tag, descrição, Mensagem do Dia) e Membros (nome, rank, online/ocupado/offline, data de ingresso, botões de gestão conforme o rank).
- **Aviso em tempo real:** cada mudança manda um evento `CLAN_CHANGED` aos membros (e ao convidado), e a tela recarrega.
- **Trilha:** fundar, entrar, sair, expulsar, mudar rank e desfazer vão para a trilha de auditoria.
- **Conta eliminada:** os personagens saem dos clãs; onde era o Líder, assume o Oficial mais antigo (ou o Membro mais antigo); o clã que fica vazio some.
- São comandos sociais, instantâneos, fora do Action Flow (não agem sobre o mundo).
- Fora: bandeira, descrição interna, hierarquia/política, tesouraria, manutenção semanal, guerra e posse de território.

## User Stories

- **US-1:** como jogador, fundo o clã "Guardiões da Orla" [ORLA] e convido meus amigos pelo nome.
- **US-2:** como convidado, vejo o convite na tela de Clã e aceito com um toque.
- **US-3:** como Líder, promovo quem ajuda, expulso quem atrapalha e deixo um recado na Mensagem do Dia.

## Acceptance Scenarios (Given/When/Then)

```gherkin
Scenario: Fundar
  Given um personagem sem clã com 120 moedas
  When funda "Guardiões da Orla" com a tag "orla"
  Then o clã existe com a tag ORLA, ele é o Líder, o saldo cai 100 e o livro-razão tem o lançamento CLAN

Scenario: Convidar e aceitar
  Given o Líder de ORLA e um personagem sem clã chamado Bruna
  When o Líder convida "bruna" e Bruna aceita
  Then Bruna é Membro de ORLA, com a data de ingresso, e o convite some

Scenario: Recusas
  Given os casos: já tem clã, nome ou tag em uso, nome inválido, sem moedas, convidado já em clã, convite repetido, Membro tentando convidar, Oficial expulsando Oficial, Líder saindo com outros membros
  When pede a ação
  Then é recusada com o motivo e nada muda

Scenario: Desfazer
  Given um clã só com o Líder
  When o Líder sai
  Then o clã se desfaz, com os convites dele, e o nome e a tag ficam livres
```

## Functional Requirements

- **FR-001:** domínio: validação de nome e tag, a tabela de permissões por rank (quem convida, expulsa, promove, rebaixa, passa a liderança, edita o quê) e as transições.
- **FR-002:** banco (migração 026): `clans` (id, nome, chave, esqueleto, tag, fundador, descrição pública, Mensagem do Dia, criação), `clan_members` (clã, personagem único, rank, ingresso) e `clan_invites` (clã, personagem, quem convidou, quando); `coin_ledger.reason` aceita CLAN.
- **FR-003:** casos de uso, cada um numa transação: fundar, convidar, cancelar convite, aceitar, recusar, sair, expulsar, mudar rank, passar liderança, editar textos. Cada mudança grava eventos `CLAN_CHANGED` para os afetados e a trilha.
- **FR-004:** HTTP: `GET /v1/characters/:id/clan` (o clã com membros, ou os convites recebidos) e `POST /v1/characters/:id/clan/{found,invite,cancel-invite,accept,decline,leave,kick,rank,transfer,texts}`.
- **FR-005:** cliente: o ícone Clã habilitado e a tela de Clã do Manifesto III 2.4 (sem a bandeira, a hierarquia e a tesouraria).

## Success Criteria

- [x] SC-001: os cenários nos dois adaptadores, com contrato para clã, membros, convites e o lançamento CLAN.
- [x] SC-002: a tabela de permissões coberta por inteiro: cada ação × cada rank do autor × cada rank do alvo.
- [ ] SC-003: ao vivo: fundar, convidar um segundo personagem, aceitar, promover, sair.
- [x] SC-004: suíte verde, cobertura nos limiares, Gauntlet sem regressão, catraca de tipos sem subir, `next build` verde.

## Decisões provisórias (DEC-82)

- Taxa de fundação de 100 moedas (sumidouro); sem manutenção semanal por enquanto.
- Nome do clã com as regras do nome de personagem (3 a 50, um alfabeto, único pela chave e pelo esqueleto); tag de 2 a 5 caracteres A–Z e 0–9.
- Convite sem prazo; no máximo 20 pendentes por clã; aceitar um apaga os outros convites do personagem.
- Expulsar: o Líder expulsa qualquer um; o Oficial, só Membros. Passar a liderança faz do Líder antigo um Oficial.
