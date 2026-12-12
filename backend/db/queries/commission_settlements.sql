-- name: GetSettlementBalance :one
SELECT coalesce(sum(c.commission_hkd_minor-c.paid_hkd_minor),0)::bigint AS outstanding,
    coalesce(to_char(timezone('Asia/Shanghai',min(c.available_at)),'YYYY-MM-DD'),'')::text AS oldest,
    coalesce(sum(c.commission_hkd_minor-c.paid_hkd_minor) FILTER (WHERE c.available_at >= sqlc.arg(start_at)::timestamptz AND c.available_at < sqlc.arg(end_at)::timestamptz),0)::bigint AS period_balance
FROM agents a LEFT JOIN agent_commissions c ON a.id=c.beneficiary_agent_id AND c.status='available' AND c.commission_hkd_minor>c.paid_hkd_minor
WHERE a.id = sqlc.arg(agent_id)::bigint GROUP BY a.id;

-- name: ListSettlementHistory :many
SELECT b.id,to_char(b.start_day,'YYYY-MM-DD')::text AS start_day,to_char(b.end_day,'YYYY-MM-DD')::text AS end_day,
to_char(b.paid_day,'YYYY-MM-DD')::text AS paid_day,b.amount_minor,b.currency,
(SELECT count(*) FROM commission_settlement_items i WHERE i.settlement_id=b.id)::bigint AS entries,
coalesce(c.order_number,'')::text AS offset_order
FROM commission_settlements b
LEFT JOIN commission_refund_actions r ON r.offset_settlement_id=b.id
LEFT JOIN agent_commissions c ON c.id=r.commission_id
WHERE b.agent_id = sqlc.arg(agent_id) AND (sqlc.arg(before_id)::bigint=0 OR b.id < sqlc.arg(before_id))
ORDER BY b.id DESC LIMIT 21;

-- name: LockSettlementAgent :one
SELECT id FROM agents WHERE id = sqlc.arg(agent_id) FOR NO KEY UPDATE;

-- name: FindSettlementRequest :one
SELECT id,amount_minor,currency,to_char(start_day,'YYYY-MM-DD')::text AS start_day,to_char(end_day,'YYYY-MM-DD')::text AS end_day,
to_char(paid_day,'YYYY-MM-DD')::text AS paid_day FROM commission_settlements WHERE agent_id = sqlc.arg(agent_id) AND request_key = sqlc.arg(request_key);

-- name: LockOutstandingCommissions :many
SELECT c.id,(c.commission_hkd_minor-c.paid_hkd_minor)::bigint AS remaining,to_char(timezone('Asia/Shanghai',c.available_at),'YYYY-MM-DD')::text AS available_day
FROM agent_commissions c WHERE c.beneficiary_agent_id = sqlc.arg(agent_id) AND c.status='available' AND c.commission_hkd_minor>c.paid_hkd_minor
AND c.available_at >= sqlc.arg(start_at)::timestamptz AND c.available_at < sqlc.arg(end_at)::timestamptz
ORDER BY c.available_at,c.id FOR UPDATE;

-- name: InsertSettlement :one
INSERT INTO commission_settlements(agent_id,request_key,start_day,end_day,paid_day,amount_minor)
VALUES (sqlc.arg(agent_id),sqlc.arg(request_key),sqlc.arg(start_day)::text::date,sqlc.arg(end_day)::text::date,sqlc.arg(paid_day)::text::date,sqlc.arg(amount_minor)) RETURNING id;

-- name: ApplySettlementAmount :execrows
UPDATE agent_commissions SET paid_hkd_minor=paid_hkd_minor + sqlc.arg(amount)::bigint,
 status=CASE WHEN paid_hkd_minor + sqlc.arg(amount) = commission_hkd_minor THEN 'settled' ELSE 'available' END,
 settled_at=CASE WHEN paid_hkd_minor + sqlc.arg(amount) = commission_hkd_minor THEN timezone('Asia/Shanghai',sqlc.arg(paid_day)::text::timestamp) ELSE NULL END,
 updated_at=now()
 WHERE id = sqlc.arg(commission_id) AND status='available' AND sqlc.arg(amount) >= 0 AND sqlc.arg(amount) <= commission_hkd_minor-paid_hkd_minor;

-- name: InsertSettlementItem :exec
INSERT INTO commission_settlement_items(settlement_id,commission_id,amount_minor) VALUES (sqlc.arg(settlement_id),sqlc.arg(commission_id),sqlc.arg(amount_minor));
