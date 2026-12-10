-- 022 — Prospecção (spec 015 FR-002, FR-004): o job PROSPECT só tem o alvo (sem dados JSON), e o contador do mundo
-- guarda quantos veios novos já foram achados; a conclusão trava a linha dele.
ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_type_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_type_check CHECK (action_type IN ('GATHER', 'MOVE', 'CRAFT', 'HUNT', 'BUILD', 'EXPLORE', 'PROSPECT'));

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_resource_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_resource_check CHECK (
        (action_type = 'GATHER' AND resource_id IS NOT NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'MOVE' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'CRAFT' AND resource_id IS NULL AND craft IS NOT NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'HUNT' AND resource_id IS NULL AND craft IS NULL AND hunt IS NOT NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'BUILD' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NOT NULL AND explore IS NULL)
        OR (action_type = 'EXPLORE' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NOT NULL)
        OR (action_type = 'PROSPECT' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
    );

CREATE TABLE world_counters (
    name  VARCHAR(40) PRIMARY KEY,
    value BIGINT NOT NULL CHECK (value >= 0)
);
