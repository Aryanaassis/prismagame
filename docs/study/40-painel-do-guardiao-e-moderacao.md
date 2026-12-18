# Estudo 40 — O Painel do Guardião e o Cetro da Justiça

> Roteiro do estudo 28 §5, autorizado pelo PO em 2026-12-18. Fonte: Manifesto V, Artigo 1: 1.1 O Painel do Guardião (métricas vitais, balança econômica, feed de alertas), 1.2 O Livro dos Atos (já existe: trilha `admin_audit` encadeada, consulta e verificação) e 1.3 O Cetro da Justiça (visualizador de personagem e intervenções MUTE, FREEZE, JAIL, SUMMON, FORCE_DISCONNECT e BAN, cada uma com confirmação dupla).

## 1. O que já havia

| Peça | Estado |
|---|---|
| Papel `admin` (Guardião) | existe; CLI `grant-role` |
| Livro dos Atos (1.2) | `admin_audit` encadeado, consulta por filtros e `audit/verify` |
| Status `banned` na conta | existe no banco; nada o aplica; o login e a sessão já recusam conta fora de `active` |
| Encerrar sessões e WebSocket de um jogador | existe para a exclusão da conta (LGPD): `ACCOUNT_ERASED` no barramento |
| Medição de CPU, memória e laço | só no script de medição, não na API |
| Denúncia de jogador | não existe |

## 2. Achado ao medir

No banco ao vivo, 6 de 20 personagens têm moedas que não batem com a soma do livro-razão (diferenças de 5.000 e 50.000): concessões antigas feitas fora do livro. Hoje toda mudança de moeda no código passa por `postLedger`; a regra "moeda = soma dos lançamentos" é exatamente o detector de duplicação que a Lei pede. O painel mostra esses casos como alerta vermelho, com o nome; não se corrige dado do PO por conta própria.

## 3. Decisões

### 3.1 Painel (1.1)
- **Métricas vitais:** conectados agora (WebSocket), personagens marcados online, contas novas e personagens ativos em 24 h, CPU e memória do processo, atraso do laço de eventos, latência da API (média e p95 dos últimos 5 minutos, medida em cada resposta).
- **Balança econômica:** massa monetária (personagens + tesouros de clã), volume de trocas em 24 h (vendas, compras e P2P), fontes e sumidouros de 24 h por motivo do livro-razão.
- **Alertas:** moeda sem lançamento (duplicação provável), lançamento acima de 10.000 moedas em 24 h, denúncias abertas, IP com mais de 30 recusas de validação em 10 minutos.
- Números de um processo (latência, CPU, recusas por IP) são do processo que respondeu; os do banco valem para o cluster.

### 3.2 Cetro (1.3)
- **Visualizador:** busca por nome; ficha com posição, nível, moedas, skills, inventário, clã, sanções em vigor, últimos 30 eventos e últimos atos do Livro sobre ele.
- **Intervenções** (todas no Livro dos Atos, com motivo obrigatório):
  - **MUTE (tempo):** não fala no chat nem manda carta.
  - **FREEZE (tempo):** não age (toda escrita do personagem é recusada); a ação em curso é cancelada.
  - **JAIL (tempo):** cancela a ação, leva à prisão (coordenada do conteúdo) e congela; ao vencer, volta para onde estava. É a única viagem instantânea do jogo, e é do Guardião, não do jogador (DEC-84 vale para jogadores).
  - **SUMMON:** leva o personagem para o lado do personagem do Guardião.
  - **FORCE_DISCONNECT:** encerra as sessões e o WebSocket do jogador.
  - **BAN / desbanir:** conta `banned` (todas as sessões encerradas, login recusado); desbanir volta a `active`.
  - Sanção com tempo: de 1 minuto a 30 dias; levantar a sanção antes é outro ato.
- **Confirmação dupla:** na tela, o botão abre a confirmação, e é preciso digitar o nome do personagem; o servidor exige o nome digitado no pedido (`confirm`), que tem de bater. Um clique errado não pune ninguém.

### 3.3 Aplicação barata das sanções
Conferir no banco a cada ação seria uma leitura a mais no caminho quente. Cada processo guarda **só os personagens sancionados** (em geral nenhum ou poucos) num mapa, lido do banco a cada 5 segundos por um índice parcial, e relido na hora quando um Guardião sanciona (mensagem no barramento). A conferência por requisição é uma consulta a um mapa: zero leituras. O pior caso entre processos é 5 segundos.

### 3.4 Denúncia (o "Contas Sinalizadas por Jogadores")
- No menu de quem está no hexágono, categoria Pessoas: **Denunciar**, com motivo (até 200 caracteres). Uma denúncia por alvo a cada 24 h por quem denuncia; ninguém denuncia a si mesmo.
- O Guardião vê as abertas no painel e as fecha (ato no Livro).

## 4. Fora do escopo
- Gráficos históricos (séries temporais): o painel mostra o agora e as últimas 24 h; série histórica pede armazenamento próprio.
- Moderação automática.

## 5. Decisão
`DEC-168` (provisória).
