-- 014 — Ação HUNT (spec 006 FR-001 a FR-003, FR-011, FR-014).
-- Criaturas são conteúdo editável (como receitas). O job HUNT guarda a criatura e o caçador da hora do início: a
-- resolução só simula, com a semente do job, e termina com a criatura daquela hora (mundo vivo).

CREATE TABLE creature_definitions (
    id            VARCHAR(50) PRIMARY KEY,
    creature_name VARCHAR(100) NOT NULL,
    -- ids de bioma (terra); o validador de conteúdo garante que existem
    biomes        JSONB NOT NULL CHECK (jsonb_typeof(biomes) = 'array'),
    skill         INT NOT NULL CHECK (skill >= 0),
    health        INT NOT NULL CHECK (health > 0),
    damage        DOUBLE PRECISION NOT NULL CHECK (damage > 0),
    attribute     DOUBLE PRECISION NOT NULL CHECK (attribute >= 0),
    armor         DOUBLE PRECISION NOT NULL CHECK (armor >= 0),
    hunt_time_ms  INT NOT NULL CHECK (hunt_time_ms > 0),
    -- [{ itemId, chance, quantity }]; o validador garante itens, chance em (0, 1] e quantidade > 0
    loot          JSONB NOT NULL CHECK (jsonb_typeof(loot) = 'array'),
    gain_chance   DOUBLE PRECISION NOT NULL CHECK (gain_chance BETWEEN 0 AND 1),
    gain_amount   INT NOT NULL CHECK (gain_amount >= 0)
);

ALTER TABLE action_jobs ADD COLUMN hunt JSONB;

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_type_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_type_check CHECK (action_type IN ('GATHER', 'MOVE', 'CRAFT', 'HUNT'));

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_resource_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_resource_check CHECK (
        (action_type = 'GATHER' AND resource_id IS NOT NULL AND craft IS NULL AND hunt IS NULL)
        OR (action_type = 'MOVE' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL)
        OR (action_type = 'CRAFT' AND resource_id IS NULL AND craft IS NOT NULL AND hunt IS NULL)
        OR (action_type = 'HUNT' AND resource_id IS NULL AND craft IS NULL AND hunt IS NOT NULL)
    );
