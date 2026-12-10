-- 024 — Masmorras instanciáveis (spec 018, DEC-77): cada instância é um nível próprio (−100 para baixo) com os seus
-- hexágonos, apagados quando ela fecha. Os jobs de entrar (com o portal, como EXPLORE) e de sair (só o alvo).
ALTER TABLE hex_tiles DROP CONSTRAINT hex_tiles_level_check;
ALTER TABLE hex_tiles ADD CONSTRAINT hex_tiles_level_check CHECK (level IN (0, -1) OR level <= -100);
ALTER TABLE characters DROP CONSTRAINT characters_level_check;
ALTER TABLE characters ADD CONSTRAINT characters_level_check CHECK (level IN (0, -1) OR level <= -100);

CREATE TABLE dungeon_instances (
    level        SMALLINT PRIMARY KEY CHECK (level <= -100),
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    portal_id    VARCHAR(40) NOT NULL,
    anchor_q     INTEGER NOT NULL,
    anchor_r     INTEGER NOT NULL,
    radius       SMALLINT NOT NULL CHECK (radius > 0),
    opened_at    BIGINT NOT NULL,
    expires_at   BIGINT NOT NULL
);
CREATE INDEX dungeon_instances_expires ON dungeon_instances (expires_at);

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_type_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_type_check CHECK (action_type IN ('GATHER', 'MOVE', 'CRAFT', 'HUNT', 'BUILD', 'EXPLORE', 'PROSPECT', 'TERRAFORM', 'ENTER_DUNGEON', 'LEAVE_DUNGEON'));

ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_resource_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_resource_check CHECK (
        (action_type = 'GATHER' AND resource_id IS NOT NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'MOVE' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'CRAFT' AND resource_id IS NULL AND craft IS NOT NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'HUNT' AND resource_id IS NULL AND craft IS NULL AND hunt IS NOT NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'BUILD' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NOT NULL AND explore IS NULL)
        OR (action_type IN ('EXPLORE', 'ENTER_DUNGEON') AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NOT NULL)
        OR (action_type IN ('PROSPECT', 'TERRAFORM', 'LEAVE_DUNGEON') AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
    );
