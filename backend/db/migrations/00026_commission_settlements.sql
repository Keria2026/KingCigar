-- +goose Up
CREATE TABLE commission_settlements (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    agent_id bigint NOT NULL REFERENCES agents(id),
    request_key uuid NOT NULL DEFAULT gen_random_uuid(),
    start_day date NOT NULL,
    end_day date NOT NULL,
    paid_day date NOT NULL,
    amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE(agent_id,request_key),
    CHECK (start_day <= end_day AND end_day <= paid_day)
);
CREATE INDEX commission_settlements_agent_history ON commission_settlements(agent_id,id DESC);
CREATE TABLE commission_settlement_items (
    settlement_id bigint NOT NULL REFERENCES commission_settlements(id),
    commission_id bigint NOT NULL REFERENCES agent_commissions(id),
    amount_minor bigint NOT NULL CHECK (amount_minor >= 0),
    PRIMARY KEY(settlement_id,commission_id)
);
ALTER TABLE agent_commissions ADD COLUMN available_at timestamptz,
    ADD COLUMN paid_cny_minor bigint NOT NULL DEFAULT 0 CHECK (paid_cny_minor BETWEEN 0 AND commission_cny_minor);

UPDATE agent_commissions SET available_at=CASE WHEN status='settled' THEN least(created_at,coalesce(settled_at,updated_at)) ELSE updated_at END,
    paid_cny_minor=CASE WHEN status='settled' THEN commission_cny_minor ELSE 0 END WHERE status IN ('available','settled');
WITH legacy AS MATERIALIZED (
    SELECT c.id,c.beneficiary_agent_id,gen_random_uuid() AS request_key,
        (c.available_at AT TIME ZONE 'Asia/Shanghai')::date AS start_day,
        (coalesce(c.settled_at,c.updated_at) AT TIME ZONE 'Asia/Shanghai')::date AS paid_day,
        coalesce(c.settled_at,c.updated_at) AS registered_at,c.paid_cny_minor
    FROM agent_commissions c WHERE c.status='settled'
), batches AS (
    INSERT INTO commission_settlements(agent_id,request_key,start_day,end_day,paid_day,amount_minor,created_at)
    SELECT beneficiary_agent_id,request_key,start_day,start_day,paid_day,paid_cny_minor,registered_at FROM legacy
    RETURNING id,request_key
)
INSERT INTO commission_settlement_items SELECT b.id,l.id,l.paid_cny_minor FROM batches b JOIN legacy l USING(request_key);
ALTER TABLE agent_commissions ADD CHECK (status <> 'settled' OR paid_cny_minor=commission_cny_minor);
CREATE INDEX commission_settlement_open ON agent_commissions(beneficiary_agent_id,available_at,id) WHERE status='available';

-- +goose StatementBegin
CREATE FUNCTION stamp_commission_availability() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF NEW.status='available' AND NEW.available_at IS NULL THEN NEW.available_at=now(); END IF;
    RETURN NEW;
END $$;
-- +goose StatementEnd
CREATE TRIGGER commission_available_date BEFORE INSERT OR UPDATE OF status ON agent_commissions
FOR EACH ROW EXECUTE FUNCTION stamp_commission_availability();

-- +goose Down
-- Preserve recorded payments: a rollback after financial use requires a reconciled conversion.
-- +goose StatementBegin
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM agent_commissions WHERE paid_cny_minor>0 AND paid_cny_minor<commission_cny_minor)
 OR EXISTS(SELECT 1 FROM commission_settlement_items GROUP BY commission_id HAVING count(*)>1)
 OR EXISTS(SELECT 1 FROM commission_settlement_items GROUP BY settlement_id HAVING count(*)>1)
 THEN RAISE EXCEPTION 'Cannot discard partial or grouped settlement history'; END IF;
END $$;
-- +goose StatementEnd
DROP TRIGGER commission_available_date ON agent_commissions;
DROP FUNCTION stamp_commission_availability();
DROP INDEX commission_settlement_open;
DROP TABLE commission_settlement_items;
DROP TABLE commission_settlements;
ALTER TABLE agent_commissions DROP COLUMN paid_cny_minor,DROP COLUMN available_at;
