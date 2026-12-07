-- 003 — Movimento como ação com timer (spec 001 FR-012; DEC-11).
-- O job de movimento não tem recurso; o banco garante que só a coleta exige resource_id.

ALTER TABLE action_jobs ALTER COLUMN resource_id DROP NOT NULL;

ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_type_check CHECK (action_type IN ('GATHER', 'MOVE'));

ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_resource_check CHECK (
        (action_type = 'GATHER' AND resource_id IS NOT NULL) OR (action_type = 'MOVE' AND resource_id IS NULL)
    );
