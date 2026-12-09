-- 011 — Ação CRAFT (spec 005 FR-001, FR-002, FR-010, FR-012, FR-015).
-- Receitas são conteúdo editável (como recursos). O job CRAFT guarda a receita do início e os insumos retirados:
-- termina com a receita da hora em que começou (mundo vivo, FR-015) e devolve exatamente o que tirou (FR-010).

CREATE TABLE recipe_definitions (
    id                VARCHAR(50) PRIMARY KEY,
    recipe_name       VARCHAR(100) NOT NULL,
    skill_id          INT NOT NULL REFERENCES skills(id),
    difficulty        INT NOT NULL CHECK (difficulty >= 0),
    min_skill         INT NOT NULL CHECK (min_skill >= 0),
    -- item_key -> quantidade (> 0); o validador de conteúdo garante que os itens existem
    inputs            JSONB NOT NULL CHECK (jsonb_typeof(inputs) = 'object'),
    output_item_id    INT NOT NULL REFERENCES items(id),
    output_quantity   INT NOT NULL CHECK (output_quantity > 0),
    base_time_ms      INT NOT NULL CHECK (base_time_ms > 0),
    required_tool_tag VARCHAR(30),
    gain_chance       DOUBLE PRECISION NOT NULL CHECK (gain_chance BETWEEN 0 AND 1),
    gain_amount       INT NOT NULL CHECK (gain_amount >= 0)
);

ALTER TABLE action_jobs ADD COLUMN craft JSONB;

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_type_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_type_check CHECK (action_type IN ('GATHER', 'MOVE', 'CRAFT'));

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_resource_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_resource_check CHECK (
        (action_type = 'GATHER' AND resource_id IS NOT NULL AND craft IS NULL)
        OR (action_type = 'MOVE' AND resource_id IS NULL AND craft IS NULL)
        OR (action_type = 'CRAFT' AND resource_id IS NULL AND craft IS NOT NULL)
    );

-- Criação de item de alta qualidade é ação logada (Manifesto Cap. V 1.2).
ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit
    ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT', 'CRAFT_MASTERWORK'));
