-- +goose Up
-- Full refunds leave all existing payout receipts and allocations intact.
CREATE TABLE commission_refund_reviews (
    commission_id bigint PRIMARY KEY REFERENCES agent_commissions(id),
    agent_id bigint NOT NULL REFERENCES agents(id),
    amount_minor bigint NOT NULL CHECK (amount_minor > 0),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (agent_id,commission_id)
);
CREATE INDEX commission_refund_recent ON commission_refund_reviews(created_at DESC,commission_id DESC);

CREATE TABLE commission_refund_actions (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    commission_id bigint NOT NULL,
    agent_id bigint NOT NULL,
    request_key uuid NOT NULL,
    decision text NOT NULL CHECK (decision IN ('absorb','offset')),
    amount_minor bigint NOT NULL CHECK (amount_minor > 0),
    actor text NOT NULL,
    note text NOT NULL CHECK (length(note) BETWEEN 1 AND 300),
    offset_settlement_id bigint UNIQUE REFERENCES commission_settlements(id),
    created_at timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (agent_id,commission_id) REFERENCES commission_refund_reviews(agent_id,commission_id),
    UNIQUE (agent_id,request_key),
    CHECK ((decision='offset') = (offset_settlement_id IS NOT NULL))
);
CREATE INDEX commission_refund_actions_review ON commission_refund_actions(commission_id,id DESC);
CREATE INDEX commission_refund_actions_date ON commission_refund_actions(created_at);

CREATE VIEW commission_refund_balances AS
SELECT r.commission_id,r.agent_id,r.amount_minor,r.created_at,
       (r.amount_minor-coalesce(sum(a.amount_minor),0))::bigint AS pending,
       coalesce(sum(a.amount_minor) FILTER (WHERE a.decision='absorb'),0)::bigint AS absorbed,
       coalesce(sum(a.amount_minor) FILTER (WHERE a.decision='offset'),0)::bigint AS offset_amount
FROM commission_refund_reviews r LEFT JOIN commission_refund_actions a ON a.commission_id=r.commission_id
GROUP BY r.commission_id;

-- Serialize with both individual and FIFO payouts. Read the committed allocations
-- after acquiring the locks, including any payment that completed while waiting.
-- +goose StatementBegin
CREATE FUNCTION queue_refunded_commissions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    PERFORM c.id FROM agent_commissions c WHERE c.order_id=NEW.id
        ORDER BY c.beneficiary_agent_id,c.available_at,c.id FOR UPDATE;
    INSERT INTO commission_refund_reviews(commission_id,agent_id,amount_minor)
        SELECT c.id,c.beneficiary_agent_id,c.paid_hkd_minor FROM agent_commissions c
        WHERE c.order_id=NEW.id AND c.paid_hkd_minor>0
        ON CONFLICT (commission_id) DO NOTHING;
    RETURN NULL;
END $$;
-- +goose StatementEnd
CREATE TRIGGER review_commission_on_full_refund AFTER UPDATE OF status ON orders
FOR EACH ROW WHEN (NEW.status='refunded' AND OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION queue_refunded_commissions();

INSERT INTO commission_refund_reviews(commission_id,agent_id,amount_minor,created_at)
    SELECT c.id,c.beneficiary_agent_id,c.paid_hkd_minor,o.updated_at FROM agent_commissions c
    JOIN orders o ON o.id=c.order_id WHERE o.status='refunded' AND c.paid_hkd_minor>0;

-- +goose Down
-- A non-cash offset must never be reinterpreted as a cash payout.
-- +goose StatementBegin
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM commission_refund_actions)
 THEN RAISE EXCEPTION 'Cannot remove resolved commission refunds'; END IF;
END $$;
-- +goose StatementEnd
DROP TRIGGER review_commission_on_full_refund ON orders;
DROP FUNCTION queue_refunded_commissions();
DROP VIEW commission_refund_balances;
DROP TABLE commission_refund_actions;
DROP TABLE commission_refund_reviews;
