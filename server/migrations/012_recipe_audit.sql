-- 012 — Editor de Receitas (spec 005 FR-015): a edição de receita é registrada na trilha de auditoria.
ALTER TABLE admin_audit DROP CONSTRAINT admin_audit_action_check;
ALTER TABLE admin_audit
    ADD CONSTRAINT admin_audit_action_check CHECK (action IN ('TILE_UPSERT', 'TILE_DELETE', 'ITEM_UPSERT', 'RECIPE_UPSERT', 'CRAFT_MASTERWORK'));
