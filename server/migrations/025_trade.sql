-- 025 — Moeda e mercador (spec 020 FR-002): saldo por personagem, livro-razão só acrescentado e o job TRADE.
-- Conservação (DEC-48): o saldo só muda junto com lançamentos cuja soma é a mudança; nunca fica negativo.
ALTER TABLE characters ADD COLUMN coins BIGINT NOT NULL DEFAULT 0 CHECK (coins >= 0);

CREATE TABLE coin_ledger (
    id           BIGSERIAL PRIMARY KEY,
    character_id UUID NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
    delta        BIGINT NOT NULL CHECK (delta <> 0),
    source       VARCHAR(60) NOT NULL,
    sink         VARCHAR(60) NOT NULL,
    reason       VARCHAR(10) NOT NULL CHECK (reason IN ('SELL', 'BUY', 'FEE')),
    job_id       UUID,
    occurred_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX coin_ledger_character ON coin_ledger (character_id, id);

ALTER TABLE action_jobs ADD COLUMN trade JSONB;
ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_type_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_type_check CHECK (action_type IN ('GATHER', 'MOVE', 'CRAFT', 'HUNT', 'BUILD', 'EXPLORE', 'PROSPECT', 'TERRAFORM', 'ENTER_DUNGEON', 'LEAVE_DUNGEON', 'TRADE'));
ALTER TABLE action_jobs DROP CONSTRAINT action_jobs_resource_check;
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_resource_check CHECK (
        (action_type = 'GATHER' AND resource_id IS NOT NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'MOVE' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'CRAFT' AND resource_id IS NULL AND craft IS NOT NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'HUNT' AND resource_id IS NULL AND craft IS NULL AND hunt IS NOT NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
        OR (action_type = 'BUILD' AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NOT NULL AND explore IS NULL)
        OR (action_type IN ('EXPLORE', 'ENTER_DUNGEON') AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NOT NULL)
        OR (action_type IN ('PROSPECT', 'TERRAFORM', 'LEAVE_DUNGEON', 'TRADE') AND resource_id IS NULL AND craft IS NULL AND hunt IS NULL AND walk IS NULL AND build IS NULL AND explore IS NULL)
    );
-- só o TRADE tem `trade`
ALTER TABLE action_jobs
    ADD CONSTRAINT action_jobs_trade_check CHECK ((action_type = 'TRADE') = (trade IS NOT NULL));
