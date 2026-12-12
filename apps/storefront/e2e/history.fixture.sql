-- Isolated Playwright stack only. Use the newly registered buyer and partner.
-- Keep this customer's 201 orders and 101 returns separate from the 21 paid reversals.
BEGIN;
CREATE TEMP TABLE history_actor ON COMMIT DROP AS
 SELECT a.id AS partner, c.id AS buyer, c.email, a.agent_code AS code
 FROM agents a CROSS JOIN customers c WHERE a.agent_code = :'code' AND c.email = :'email';
DO $$ BEGIN
 IF (SELECT count(*) FROM history_actor) <> 1 THEN RAISE EXCEPTION 'Missing isolated actors'; END IF;
END $$;
UPDATE customers SET default_city = :'code' || ' City' WHERE email = :'email';

INSERT INTO orders(order_number, idempotency_key, status, customer_email, customer_name,
  shipping_country, shipping_state, shipping_city, shipping_address_line1, shipping_postal_code,
  display_currency, exchange_rate_ppm, subtotal_minor, shipping_minor, total_minor,
  payment_provider, payment_session_url, expires_at, hkd_exchange_rate_ppm, agent_id,
  customer_id, created_at, referral_code)
 SELECT code||'-'||lpad(i::text,3,'0'),code||'-'||i,
  CASE WHEN i=0 THEN 'cancelled' ELSE 'paid' END,
  CASE WHEN i BETWEEN 1 AND 201 THEN email ELSE 'extra@example.test' END,
  'History','CN','','','','','HKD',1000000,100000,0,100000,'hosted_demo','',
  now()-interval '1 day',1000000,partner,CASE WHEN i BETWEEN 1 AND 201 THEN buyer END,
  now()-interval '2 days'+i*interval '1 second',code
 FROM history_actor CROSS JOIN generate_series(0,222) i;

INSERT INTO order_payment_reviews(order_id,reservation_released_at)
 SELECT o.id, o.expires_at FROM orders o JOIN history_actor h ON o.agent_id=h.partner
 WHERE o.order_number=h.code||'-000';

INSERT INTO order_returns(return_number,order_id,order_number,customer_email,reason,status,currency,created_at)
 SELECT 'RMA-'||o.order_number,o.id,o.order_number,h.email,'历史售后核对','approved','HKD',o.created_at
 FROM orders o JOIN history_actor h ON o.customer_id=h.buyer ORDER BY o.created_at LIMIT 101;

INSERT INTO agent_commissions(order_id,order_number,beneficiary_agent_id,commission_type,rate_bps,
  base_amount_chf_cents,commission_chf_cents,commission_hkd_minor,status,available_at,paid_hkd_minor)
 SELECT o.id,o.order_number,h.partner,'direct',2000,100000,20000,20000,
  CASE WHEN o.customer_id IS NULL THEN 'settled' ELSE 'available' END, o.created_at,
  CASE WHEN o.customer_id IS NULL THEN 20000 ELSE 0 END
 FROM orders o JOIN history_actor h ON o.agent_id=h.partner WHERE o.status='paid';
UPDATE orders o SET status='refunded' FROM history_actor h
 WHERE o.agent_id=h.partner AND o.status='paid' AND o.customer_id IS NULL;

INSERT INTO commission_refund_actions(commission_id,agent_id,request_key,decision,amount_minor,actor,note)
 SELECT c.id,h.partner,gen_random_uuid(),'absorb',1,'test@example.test','核对记录 #'||i
 FROM history_actor h JOIN agent_commissions c ON c.beneficiary_agent_id=h.partner
 CROSS JOIN generate_series(1,21) i WHERE c.order_number=h.code||'-222' ORDER BY i;
COMMIT;
