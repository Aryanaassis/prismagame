-- 023 — Terraformação (spec 017 FR-002, FR-003): o job TERRAFORM só tem o alvo (o próprio hexágono); o progresso de
-- cada hexágono fica no contador do mundo `tf:<id>:<q>:<r>` (022).
ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_type_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_type_check CHECK (action_type IN ('GATHER', 'MOVE', 'CRAFT', 'HUNT', 'BUILD', 'EXPLORE', 'PROSPECT', 'TERRAFORM'));

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_resource_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_resource_check CHECK (
        (action_type = 'GATHER' AND resource_id IS NOT NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'MOVE' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'CRAFT' AND resource_id IS NULL AND craft IS NOT NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'HUNT' AND resource_id IS NULL AND craft IS NULL AND hunt IS NOT NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'BUILD' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NOT NULL AND explore IS NULL)
        OR (action_type = 'EXPLORE' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NOT NULL)
        OR (action_type IN ('PROSPECT', 'TERRAFORM') AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
    );
