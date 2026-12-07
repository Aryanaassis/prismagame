-- 004 — Trilha de auditoria dos editores (spec 001 FR-013).
-- Append-only imposto pelo próprio banco: UPDATE e DELETE são proibidos por trigger.

CREATE TABLE admin_audit (
    id              BIGSERIAL PRIMARY KEY,
    actor_player_id UUID NOT NULL REFERENCES players(id),
    action          VARCHAR(30) NOT NULL CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT')),
    target          VARCHAR(100) NOT NULL,
    before_state    JSONB,
    after_state     JSONB,
    occurred_at     TIMESTAMPTZ NOT NULL
);

CREATE FUNCTION admin_audit_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'admin_audit é append-only';
END;
$$;

CREATE TRIGGER admin_audit_no_update_delete
    BEFORE UPDATE OR DELETE ON admin_audit
    FOR EACH ROW EXECUTE FUNCTION admin_audit_append_only();
