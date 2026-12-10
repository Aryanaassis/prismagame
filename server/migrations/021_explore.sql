-- 021 — Portais vagantes (spec 014 FR-006): o job EXPLORE guarda em explore o portal e o tipo da hora do início
-- ({ portalId, kind }); só o EXPLORE tem explore. As visitas guardam a última exploração por personagem e portal.
ALTER TABLE action_jobs ADD COLUMN explore JSONB;

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_type_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_type_check CHECK (action_type IN ('GATHER', 'MOVE', 'CRAFT', 'HUNT', 'BUILD', 'EXPLORE'));

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_resource_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_resource_check CHECK (
        (action_type = 'GATHER' AND resource_id IS NOT NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'MOVE' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'CRAFT' AND resource_id IS NULL AND craft IS NOT NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'HUNT' AND resource_id IS NULL AND craft IS NULL AND hunt IS NOT NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'BUILD' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NOT NULL AND explore IS NULL)
        OR (action_type = 'EXPLORE' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NOT NULL)
    );

CREATE TABLE portal_visits (
    character_id UUID NOT NULL REFERENCES characters (id) ON DELETE CASCADE,
    portal_id    VARCHAR(40) NOT NULL,
    visited_at   TIMESTAMPTZ NOT NULL,
    PRIMARY KEY (character_id, portal_id)
);
