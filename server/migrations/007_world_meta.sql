-- 007 — Metadados do mundo gerado (spec 002 FR-008). Uma linha só: qual gerador, versão e parâmetros produziram
-- os hex_tiles. O loader recusa carregar conteúdo cujo mundo difere do persistido (nunca sobrescreve em silêncio);
-- a troca é explícita via `regenerate-world --confirm` (FR-009), auditada.

CREATE TABLE world_meta (
    id                SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
    generator_version VARCHAR(40) NOT NULL,
    params            JSONB NOT NULL,
    tile_count        INT NOT NULL CHECK (tile_count > 0),
    generated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Auditoria das regenerações (FR-009). Separada de admin_audit, que exige um jogador como autor:
-- a regeneração é operação de ambiente (CLI), cujo autor é o operador informado.
CREATE TABLE world_audit (
    id                    BIGSERIAL PRIMARY KEY,
    operator              VARCHAR(100) NOT NULL,
    generator_version     VARCHAR(40) NOT NULL,
    params                JSONB NOT NULL,
    tiles_before          INT NOT NULL,
    tiles_after           INT NOT NULL,
    jobs_cancelled        INT NOT NULL,
    characters_relocated  INT NOT NULL,
    occurred_at           TIMESTAMPTZ NOT NULL
);

CREATE FUNCTION world_audit_append_only() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'world_audit é append-only';
END;
$$;

CREATE TRIGGER world_audit_no_update_delete
    BEFORE UPDATE OR DELETE ON world_audit
    FOR EACH ROW EXECUTE FUNCTION world_audit_append_only();
