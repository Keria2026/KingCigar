-- name: RecordReservationExpiry :exec
INSERT INTO order_payment_reviews (order_id, reservation_released_at)
VALUES (@order_id, clock_timestamp())
ON CONFLICT(order_id) DO UPDATE SET reservation_released_at = EXCLUDED.reservation_released_at;

-- name: ReportDelayedPayment :exec
INSERT INTO order_payment_reviews (order_id, payment_reported_at)
VALUES (@order_id, clock_timestamp())
ON CONFLICT(order_id) DO UPDATE SET payment_reported_at = EXCLUDED.payment_reported_at
WHERE order_payment_reviews.payment_reported_at IS NULL;

-- name: GetFulfillmentRules :one
SELECT
   (r.reservation_released_at IS NOT NULL)::boolean AS expired_by_worker,
   (r.payment_reported_at IS NOT NULL AND r.received_at IS NULL)::boolean AS payment_reported,
   r.received_at, coalesce(r.verified_by,'')::text AS verified_by,
   EXISTS (SELECT 1 FROM order_returns t WHERE t.order_id = o.id AND t.status='approved' AND t.return_type='refund') AS refund_approved,
   EXISTS (SELECT 1 FROM order_returns t WHERE t.order_id = o.id AND t.status IN ('requested','approved') AND t.return_type='exchange') AS exchange_pending
FROM orders o LEFT JOIN order_payment_reviews r ON r.order_id = o.id
WHERE o.id = @order_id;

-- name: ConfirmVerifiedReceipt :exec
INSERT INTO order_payment_reviews(order_id, received_at, verified_at, verified_by)
VALUES (@order_id,@receipt_time::timestamptz,clock_timestamp(),@verified_by)
ON CONFLICT(order_id) DO UPDATE SET received_at=EXCLUDED.received_at,
    verified_at=EXCLUDED.verified_at,verified_by=EXCLUDED.verified_by;

-- name: RecountOriginalDiscount :exec
-- Honor the actual transfer amount, never attach a new voucher with the same code.
UPDATE discounts SET used_count=used_count+1, updated_at=now()
WHERE id = (SELECT o.discount_id FROM orders o WHERE o.id = @order_id::bigint);

-- name: ReturnOrderNumber :one
SELECT order_number FROM order_returns WHERE id = @id;
