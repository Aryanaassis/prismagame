-- 061 — Coleta contínua e itinerante (spec 079; DEC-164): o modo da coleta automática, guardado no job.
ALTER TABLE action_jobs ADD COLUMN gather JSONB;
ALTER TABLE action_jobs ADD CONSTRAINT action_jobs_gather_check CHECK (gather IS NULL OR action_type = 'GATHER');
