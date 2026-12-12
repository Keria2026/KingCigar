-- name: GetCommissionReviewSummary :one
SELECT count(*)::bigint AS total,count(*) FILTER (WHERE r.pending>0)::bigint AS open_count,
       coalesce(sum(r.pending),0)::bigint AS pending,coalesce(sum(r.absorbed),0)::bigint AS absorbed,
       coalesce(sum(r.offset_amount),0)::bigint AS offset_amount
FROM commission_refund_balances r WHERE (@agent_id::bigint=0 OR r.agent_id = @agent_id);

-- name: ListCommissionReviews :many
SELECT r.commission_id,r.agent_id,r.amount_minor,r.pending,r.absorbed,r.offset_amount,r.created_at,
       a.agent_code,a.display_name,c.order_number,
       (SELECT coalesce(sum(i.amount_minor),0)::bigint FROM commission_settlement_items i
           JOIN commission_refund_actions ra ON ra.offset_settlement_id=i.settlement_id
           WHERE i.commission_id=r.commission_id)::bigint AS previously_offset,
       (SELECT coalesce(sum(p.commission_hkd_minor-p.paid_hkd_minor),0)::bigint FROM agent_commissions p
           WHERE p.beneficiary_agent_id=r.agent_id AND p.status='available')::bigint AS outstanding
FROM commission_refund_balances r JOIN agents a ON a.id=r.agent_id JOIN agent_commissions c ON c.id=r.commission_id
WHERE (@agent_id::bigint=0 OR r.agent_id = @agent_id) AND (@include_closed::boolean OR r.pending>0)
ORDER BY r.created_at DESC,r.commission_id DESC LIMIT 20 OFFSET @skip_rows::integer;

-- name: ListCommissionReviewActions :many
SELECT id,decision,amount_minor,actor,note,created_at,coalesce(offset_settlement_id,0)::bigint AS settlement_id
FROM commission_refund_actions WHERE commission_id = @commission_id AND (@before_id::bigint=0 OR id < @before_id)
ORDER BY id DESC LIMIT 21;

-- name: FindCommissionReviewAction :one
SELECT id,commission_id,decision,amount_minor,note FROM commission_refund_actions
WHERE agent_id = @agent_id AND request_key = @request_key;

-- name: PendingCommissionReview :one
SELECT r.pending FROM commission_refund_balances r WHERE r.commission_id = @commission_id AND r.agent_id = @agent_id;

-- name: RecordCommissionReviewAction :one
INSERT INTO commission_refund_actions(commission_id,agent_id,request_key,decision,amount_minor,actor,note,offset_settlement_id)
VALUES (@commission_id,@agent_id,@request_key,@decision,@amount_minor,@actor,@note,NULLIF(@settlement_id::bigint,0))
RETURNING id;
