# Súmula Canônica 02: Arquitetura de Dados

**Fonte:** Manifesto do Mundo Vindouro - Capítulo II

## 1. Stack Tecnológico Canonizado
- **Backend:** Node.js com TypeScript
- **Frontend:** React
- **Banco de Dados Primário:** PostgreSQL
- **Cache e Filas:** Redis
- **Infraestrutura:** Docker em VPS (Hetzner/DigitalOcean)
- **Desenvolvimento:** Git (GitHub Flow), CI/CD (GitHub Actions)

## 2. Entidades Fundamentais (Esquema de Dados)

- **Players:** A conta do mundo real (`id`, `email`, `hashed_password`).
- **Characters:** A persona no jogo (`id`, `player_id`, `char_name`, atributos, estado, localização).
- **Skills:** Definição de todas as habilidades possíveis (`id`, `skill_name`).
- **CharacterSkills:** Tabela de junção que liga `Characters` a `Skills`, armazenando o valor e o estado de trava.
- **Items:** Definição de todos os protótipos de itens (`id`, `item_name`, `type`, `weight`, `effects`).
- **CharacterInventory:** Tabela de junção que representa o inventário de um personagem.
- **HexTiles:** A unidade atômica do mapa (`q_coord`, `r_coord`, `terrain_type`, `owner_id`, `resources`).
- **Clans:** A estrutura de organização social (`id`, `clan_name`, `founder_id`).
- **ClanMembers:** Tabela de junção para membros de clãs.

## 3. Fluxo de Ação Canônico (Ex: Minerar)
1.  **Iniciação (Cliente):** Envia requisição `ACTION_START`.
2.  **Validação (Servidor):** Verifica autenticação, estado, localização, recursos, ferramentas e skills.
3.  **Criação do Job (Servidor):** Cria um job com `duration` calculada e `Completion Timestamp` em uma fila (Redis).
4.  **Execução (Fila):** O personagem é marcado como ocupado. O job "dorme" até o timestamp.
5.  **Resolução (Servidor):** Um worker processa o job, valida o estado final e executa uma **transação atômica** no banco de dados (UPDATE `HexTiles`, `CharacterInventory`, `CharacterSkills`, `Characters`).
6.  **Notificação (Servidor):** Informa o cliente sobre a conclusão via WebSocket.

## 4. Arquitetura do Mapa
- **Coordenadas:** Coordenadas Axiais (`q`, `r`) para toda a lógica interna.
- **Renderização:** O cliente requisita apenas uma "janela" (viewport) de tiles ao redor do personagem.
- **Níveis de Zoom:**
    - **Cidade (Máximo):** Detalhes individuais.
    - **Região:** Dados agregados no servidor para otimização.
    - **Mundo (Mínimo):** Agregação máxima para visão estratégica.
