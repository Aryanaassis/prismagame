# Estudo 08: Sistema de Eventos e Backend

## 1. Visão Geral do Sistema

Este é o sistema nervoso central do jogo. Embora muitas ações sejam iniciadas no cliente para uma experiência de usuário responsiva (atualizações otimistas), elas são formalizadas como eventos enviados a um endpoint de backend. Em uma arquitetura de produção completa, esse backend seria responsável por validar, processar e autorizar todas as mutações de estado do jogo.

**Documentos de Referência:**
- `docs/central-system.md`
- `docs/subsystems/events-api.md`

## 2. Análise da Documentação

- **Server-Authoritative**: A documentação é clara: o servidor é a fonte final da verdade. O cliente pode prever o resultado, mas o servidor tem a palavra final.
- **Endpoint de Ingestão**: O plano prevê um endpoint HTTP `POST /events/ingest` protegido por chave de API para receber eventos do jogo.
- **Event Sourcing (Fonte de Eventos)**: A arquitetura ideal é baseada em *event sourcing*, onde cada mudança no estado do jogo é registrada como um evento imutável. Isso permite auditabilidade, reprocessamento e resiliência.
- **Processamento Assíncrono**: Os eventos devem ser colocados em uma fila para processamento assíncrono por *workers*, garantindo que o endpoint de ingestão seja rápido e resiliente.
- **Idempotência**: O sistema deve ser capaz de lidar com eventos duplicados (por exemplo, devido a retries de rede) sem causar efeitos colaterais indesejados, usando uma `idempotency_key`.

## 3. Análise do Código

- **Endpoint de Ingestão (`src/app/api/events/ingest/route.ts`)**:
  - **Implementado**: Um endpoint `POST /api/events/ingest` foi criado usando as Route Handlers do Next.js.
  - **Implementado**: O endpoint verifica a presença de um cabeçalho `x-api-key` e o valida contra a chave esperada (`dev-key`), protegendo-o contra acesso não autorizado.
  - **Implementado**: Ele realiza uma validação básica do corpo da requisição para garantir que os campos `type` e `payload` existam.
  - **Implementado**: Ele responde com um status `202 Accepted`, que é a resposta HTTP correta para solicitações que são aceitas para processamento assíncrono. Ele também retorna um `correlationId` para rastreamento.
  - **Alinhamento**: A implementação atual é um **mock muito bem-feito** do que a documentação descreve. Ele simula o comportamento de um endpoint de ingestão real.

- **Chamadas de Eventos no Cliente (Ex: `src/app/game/map/region/[regionId]/page.tsx`)**:
  - **Implementado**: As principais ações do jogador, como `handleHarvest`, `handleBattle` e `handleBuild`, fazem uma chamada `fetch` para o endpoint `/api/events/ingest`.
  - **Implementado**: O corpo da chamada contém o `type` da ação e um `payload` com os dados relevantes (ID do jogador, ID do recurso, etc.).
  - **Alinhamento**: O cliente está se comunicando corretamente com o backend simulado, seguindo o padrão de envio de eventos.

- **Processamento de Eventos (Estado Atual)**:
  - **Lacuna**: Atualmente, **não há um processador de eventos real**. O endpoint de ingestão simplesmente aceita o evento e o descarta. As mutações de estado (atualizar inventário, remover recurso do mapa) estão sendo feitas **diretamente no cliente** através de "atualizações otimistas".
  - **Análise**: Esta é uma abordagem perfeitamente aceitável e muito inteligente para a fase de prototipagem. Ela permite que a interface do usuário seja rápida e responsiva, enquanto a arquitetura de eventos já está no lugar, pronta para ser conectada a um backend real no futuro. A validação e processamento autoritativo são a próxima grande fronteira técnica.

## 4. Conclusão e Próximos Passos

O sistema de eventos do backend é um excelente exemplo de design de protótipo: ele simula a arquitetura final de forma convincente, permitindo que o frontend seja construído como se o backend completo já existisse. A estrutura está pronta para a transição para um sistema de produção.

**Próximos Passos (Transição para Produção):**
- **Implementar um Processador de Fila**: O próximo passo seria substituir o mock por um sistema real de fila e processamento. Isso envolveria:
  1.  **Escolher uma Tecnologia de Fila**: Como Firebase Pub/Sub, Redis, ou RabbitMQ.
  2.  **Modificar o Endpoint de Ingestão**: Em vez de apenas retornar `202 Accepted`, o endpoint agora publicaria a carga do evento em um tópico da fila.
  3.  **Criar Workers (Cloud Functions/Cloud Run)**: Criar funções de backend que escutam a fila de eventos. Cada worker pegaria um evento, validaria seus dados e regras de negócio (ex: "o jogador tem o nível necessário para colher este recurso?"), e então aplicaria a mutação autoritativa no Firestore.
  4.  **Sincronização em Tempo Real**: Após processar o evento, o worker enviaria uma mensagem (via FCM ou WebSocket) para os clientes relevantes para informar sobre a mudança de estado confirmada. O cliente, então, reconciliaria seu estado otimista com o estado autoritativo do servidor.
- **Implementar Validação de Idempotência**: O worker precisaria de uma lógica para verificar a `idempotency_key` (provavelmente em um cache como Redis ou em uma coleção do Firestore) para evitar o processamento de eventos duplicados.
