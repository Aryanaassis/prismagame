-- 017 — Andar até um destino e descer à caverna (spec 009 FR-004, FR-008).
-- O personagem guarda o nível (0 superfície, −1 caverna); os existentes ficam na superfície.
ALTER TABLE characters ADD COLUMN level SMALLINT NOT NULL DEFAULT 0 CHECK (level IN (0, -1));

-- A caminhada é um job MOVE só: o passo em curso nas colunas de sempre e o resto do caminho em walk
-- ({ level, rest: [{ q, r, level, durationMs }], destination }). Só o MOVE tem walk.
ALTER TABLE action_jobs ADD COLUMN walk JSONB;

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_resource_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_resource_check CHECK (
        (action_type = 'GATHER' AND resource_id IS NOT NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL)
        OR (action_type = 'MOVE' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL)
        OR (action_type = 'CRAFT' AND resource_id IS NULL AND craft IS NOT NULL AND hunt IS NULL AND walk IS NULL)
        OR (action_type = 'HUNT' AND resource_id IS NULL AND craft IS NULL AND hunt IS NOT NULL AND walk IS NULL)
    );
