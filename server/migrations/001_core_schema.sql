-- 001 — Esquema central do MVP.
-- Fonte canônica: Manifesto Cap. II Art. 1 (Players, Characters, Skills, CharacterSkills, Items,
-- CharacterInventory, HexTiles). Nomes em snake_case minúsculo (equivalente ao DDL do manifesto).
-- Adições do MVP, todas declaradas em docs/central-system.md §5 e .mom/memory/decisions.json:
--   characters.busy_job_id, items.item_key, resource_definitions, action_jobs, event_outbox.
-- Desvio declarado: o índice único parcial de CharacterInventory do manifesto usa subconsulta
-- no WHERE (inválido em PostgreSQL); no MVP todo item é empilhável, então vale UNIQUE simples.

CREATE TABLE players (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email           VARCHAR(255) UNIQUE NOT NULL,
    hashed_password TEXT NOT NULL,
    status          VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_login_at   TIMESTAMPTZ
);

CREATE TABLE characters (
    id                       UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    player_id                UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    char_name                VARCHAR(50) UNIQUE NOT NULL,
    strength                 SMALLINT NOT NULL DEFAULT 10,
    dexterity                SMALLINT NOT NULL DEFAULT 10,
    intelligence             SMALLINT NOT NULL DEFAULT 10,
    constitution             SMALLINT NOT NULL DEFAULT 10,
    health_current           INT NOT NULL DEFAULT 100,
    health_max               INT NOT NULL DEFAULT 100,
    stamina_current          INT NOT NULL DEFAULT 100,
    stamina_max              INT NOT NULL DEFAULT 100,
    mana_current             INT NOT NULL DEFAULT 100,
    mana_max                 INT NOT NULL DEFAULT 100,
    q_coord                  INT NOT NULL,
    r_coord                  INT NOT NULL,
    skill_points_cap         INT NOT NULL DEFAULT 7000,
    inventory_weight_current INT NOT NULL DEFAULT 0 CHECK (inventory_weight_current >= 0),
    inventory_weight_max     INT NOT NULL DEFAULT 30000 CHECK (inventory_weight_max > 0),
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_online                BOOLEAN NOT NULL DEFAULT FALSE,
    busy_job_id              UUID,
    CHECK (inventory_weight_current <= inventory_weight_max)
);

CREATE TABLE skills (
    id                SERIAL PRIMARY KEY,
    skill_name        VARCHAR(50) UNIQUE NOT NULL,
    description       TEXT,
    primary_attribute VARCHAR(20)
);

CREATE TABLE character_skills (
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    skill_id     INT NOT NULL REFERENCES skills(id),
    value        INT NOT NULL DEFAULT 100 CHECK (value >= 0),
    is_locked    BOOLEAN NOT NULL DEFAULT FALSE,
    PRIMARY KEY (character_id, skill_id)
);

CREATE TABLE items (
    id           SERIAL PRIMARY KEY,
    item_key     VARCHAR(50) UNIQUE NOT NULL,
    item_name    VARCHAR(100) NOT NULL,
    description  TEXT,
    item_type    VARCHAR(30) NOT NULL,
    weight       INT NOT NULL CHECK (weight >= 0),
    is_stackable BOOLEAN NOT NULL DEFAULT FALSE,
    effects      JSONB
);

CREATE TABLE character_inventory (
    id           BIGSERIAL PRIMARY KEY,
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    item_id      INT NOT NULL REFERENCES items(id),
    quantity     INT NOT NULL CHECK (quantity > 0),
    UNIQUE (character_id, item_id)
);

CREATE TABLE hex_tiles (
    q_coord        INT NOT NULL,
    r_coord        INT NOT NULL,
    terrain_type   VARCHAR(30) NOT NULL,
    owner_id       UUID,
    resources      JSONB NOT NULL DEFAULT '{}'::jsonb,
    improvement_id INT,
    PRIMARY KEY (q_coord, r_coord)
);

-- Conteúdo editável (Manifesto Cap. V). Parâmetros sem fórmula canônica: spec 001 Q1, Q2, Q7.
CREATE TABLE resource_definitions (
    id                    VARCHAR(50) PRIMARY KEY,
    item_id               INT NOT NULL REFERENCES items(id),
    required_skill_id     INT NOT NULL REFERENCES skills(id),
    required_tool_tag     VARCHAR(30),
    base_time_ms          INT NOT NULL CHECK (base_time_ms > 0),
    yield_base            DOUBLE PRECISION NOT NULL CHECK (yield_base >= 0),
    yield_per_skill_point DOUBLE PRECISION NOT NULL CHECK (yield_per_skill_point >= 0),
    gain_chance           DOUBLE PRECISION NOT NULL CHECK (gain_chance BETWEEN 0 AND 1),
    gain_amount           INT NOT NULL CHECK (gain_amount >= 0)
);

-- Fluxo de Ação (Manifesto Cap. II Art. 2). Fonte da verdade do job; a fila Redis é só gatilho.
CREATE TABLE action_jobs (
    id           UUID PRIMARY KEY,
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    action_type  VARCHAR(20) NOT NULL,
    resource_id  VARCHAR(50) NOT NULL,
    q_coord      INT NOT NULL,
    r_coord      INT NOT NULL,
    status       VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'RESOLVING', 'DONE', 'CANCELLED')),
    created_at   TIMESTAMPTZ NOT NULL,
    completes_at TIMESTAMPTZ NOT NULL
);

-- Defesa em profundidade: no máximo um job ativo por personagem, garantido pelo banco.
CREATE UNIQUE INDEX action_jobs_one_active_per_character
    ON action_jobs (character_id) WHERE status IN ('PENDING', 'RESOLVING');
CREATE INDEX action_jobs_due ON action_jobs (completes_at) WHERE status = 'PENDING';

ALTER TABLE characters
    ADD CONSTRAINT characters_busy_job_fk FOREIGN KEY (busy_job_id) REFERENCES action_jobs(id);

-- Transactional outbox: eventos gravados na mesma transação do efeito (central-system.md §5).
CREATE TABLE event_outbox (
    id           BIGSERIAL PRIMARY KEY,
    event_type   VARCHAR(40) NOT NULL,
    character_id UUID NOT NULL,
    job_id       UUID NOT NULL,
    occurred_at  TIMESTAMPTZ NOT NULL,
    payload      JSONB NOT NULL,
    published_at TIMESTAMPTZ
);
CREATE INDEX event_outbox_unpublished ON event_outbox (id) WHERE published_at IS NULL;
