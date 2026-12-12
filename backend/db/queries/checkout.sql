-- name: LockCheckoutSKUs :many
SELECT id FROM product_skus WHERE id = ANY(@ids::bigint[]) ORDER BY id FOR UPDATE;

-- name: IssueCheckoutReceipt :exec
INSERT INTO checkout_receipts (key_hash, order_id, signed_in)
SELECT @key_hash, @order_id, @signed_in
WHERE (SELECT count(*) FROM checkout_receipts WHERE order_id = @order_id) < 8
ON CONFLICT (key_hash) DO NOTHING;

-- name: PurgeExpiredReceipts :exec
DELETE FROM checkout_receipts WHERE key_hash IN (
    SELECT key_hash FROM checkout_receipts WHERE expires_at <= now()
    ORDER BY expires_at LIMIT 50 FOR UPDATE SKIP LOCKED
);

-- name: FindCheckoutReceipt :one
SELECT o.order_number, o.customer_email FROM checkout_receipts r
JOIN orders o ON o.id = r.order_id
WHERE r.key_hash = @key_hash AND r.expires_at > now()
AND CASE WHEN r.signed_in THEN o.customer_id = @viewer::bigint
         ELSE @viewer::bigint = 0 END;

-- name: FindAccountReceipt :one
SELECT order_number, customer_email FROM orders
WHERE customer_id = @viewer::bigint AND order_number = @order_number;
