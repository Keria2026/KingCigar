-- +goose Up
ALTER TABLE agents DROP CONSTRAINT agents_tier_hierarchy_check, DROP CONSTRAINT agents_level_check,
    ALTER COLUMN level TYPE integer, ALTER COLUMN override_commission_bps SET DEFAULT 0;
ALTER TABLE agents DROP CONSTRAINT agents_direct_commission_bps_check,
    ADD CHECK (direct_commission_bps BETWEEN 0 AND 10000);
ALTER TABLE agent_commissions DROP CONSTRAINT agent_commissions_rate_bps_check,
    ADD CHECK (rate_bps BETWEEN 0 AND 10000);

ALTER TABLE agent_commissions DROP CONSTRAINT agent_commissions_commission_type_check,
    ADD CHECK (commission_type IN ('direct','tier2_override','upstream_difference'));

-- Keep each root's assigned budget and bring legacy children within it.
WITH RECURSIVE tree(id, depth, budget) AS (
    SELECT id, 1, direct_commission_bps FROM agents WHERE parent_agent_id IS NULL
    UNION ALL
    SELECT a.id, t.depth+1, LEAST(a.direct_commission_bps, t.budget)
    FROM agents a JOIN tree t ON t.id = a.parent_agent_id
)
UPDATE agents a SET level=t.depth, direct_commission_bps=t.budget FROM tree t
WHERE a.id=t.id AND (a.level<>t.depth OR a.direct_commission_bps<>t.budget);

CREATE VIEW agent_tree AS
WITH RECURSIVE paths(ancestor_id, descendant_id) AS (
    SELECT id,id FROM agents
    UNION ALL
    SELECT p.ancestor_id, a.id FROM paths p JOIN agents a ON a.parent_agent_id=p.descendant_id
)
SELECT ancestor_id, descendant_id FROM paths;

-- +goose StatementBegin
CREATE FUNCTION enforce_agent_allocation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE parent agents%ROWTYPE;
BEGIN
    IF TG_OP = 'UPDATE' AND OLD.parent_agent_id IS DISTINCT FROM NEW.parent_agent_id THEN
        RAISE EXCEPTION 'The parent of an existing agent is fixed' USING ERRCODE='23514';
    END IF;
    IF NEW.parent_agent_id IS NULL THEN
        NEW.level := 1;
    ELSE
        SELECT * INTO STRICT parent FROM agents WHERE id=NEW.parent_agent_id FOR SHARE;
        IF NEW.direct_commission_bps > parent.direct_commission_bps THEN
            RAISE EXCEPTION 'Rate exceeds parent allocation' USING ERRCODE='23514';
        END IF;
        NEW.level := parent.level+1;
    END IF;
    IF TG_OP='UPDATE' AND NEW.direct_commission_bps<OLD.direct_commission_bps AND EXISTS (
        SELECT FROM agents WHERE parent_agent_id=NEW.id AND direct_commission_bps>NEW.direct_commission_bps
    ) THEN
        RAISE EXCEPTION 'Rate is below a direct child allocation' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
END $$;
-- +goose StatementEnd
CREATE TRIGGER agent_allocation BEFORE INSERT OR UPDATE OF level,parent_agent_id,direct_commission_bps ON agents
FOR EACH ROW EXECUTE FUNCTION enforce_agent_allocation();

-- +goose Down
ALTER TABLE agent_commissions DROP CONSTRAINT agent_commissions_commission_type_check,
    ADD CHECK (commission_type IN ('direct','tier2_override'));
DROP TRIGGER agent_allocation ON agents;
DROP FUNCTION enforce_agent_allocation();
DROP VIEW agent_tree;
ALTER TABLE agents ALTER COLUMN level TYPE smallint, ALTER COLUMN override_commission_bps SET DEFAULT 300,
    ADD CONSTRAINT agents_level_check CHECK(level IN (1,2)),
    ADD CONSTRAINT agents_tier_hierarchy_check CHECK ((level=1 AND parent_agent_id IS NULL) OR (level=2 AND parent_agent_id IS NOT NULL)),
    DROP CONSTRAINT agents_direct_commission_bps_check, ADD CHECK (direct_commission_bps BETWEEN 0 AND 5000);
ALTER TABLE agent_commissions DROP CONSTRAINT agent_commissions_rate_bps_check, ADD CHECK (rate_bps BETWEEN 0 AND 5000);
