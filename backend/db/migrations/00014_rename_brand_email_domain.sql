-- +goose Up
-- +goose StatementBegin
UPDATE admin_users
SET email = regexp_replace(email, '@kingcigar\.[a-z]+$', '@cigarharbor.example')
WHERE email ~ '@kingcigar\.[a-z]+$';

UPDATE agents
SET email = regexp_replace(email, '@kingcigar\.[a-z]+$', '@cigarharbor.example'),
    payout_account = replace(payout_account, '@kingcigar.ch', '@cigarharbor.example'),
    updated_at = NOW()
WHERE email ~ '@kingcigar\.[a-z]+$'
   OR payout_account LIKE '%@kingcigar.ch%';

UPDATE customers
SET email = regexp_replace(email, '@kingcigar\.[a-z]+$', '@cigarharbor.example'),
    updated_at = NOW()
WHERE email ~ '@kingcigar\.[a-z]+$';

UPDATE orders
SET customer_email = regexp_replace(customer_email, '@kingcigar\.[a-z]+$', '@cigarharbor.example')
WHERE customer_email ~ '@kingcigar\.[a-z]+$';

UPDATE order_returns
SET customer_email = regexp_replace(customer_email, '@kingcigar\.[a-z]+$', '@cigarharbor.example')
WHERE customer_email ~ '@kingcigar\.[a-z]+$';
-- +goose StatementEnd

-- +goose Down
-- +goose StatementBegin
UPDATE admin_users
SET email = replace(email, '@cigarharbor.example', '@kingcigar.ch')
WHERE email LIKE '%@cigarharbor.example';

UPDATE agents
SET email = replace(email, '@cigarharbor.example', '@kingcigar.ch'),
    payout_account = replace(payout_account, '@cigarharbor.example', '@kingcigar.ch'),
    updated_at = NOW()
WHERE email LIKE '%@cigarharbor.example'
   OR payout_account LIKE '%@cigarharbor.example%';

UPDATE customers
SET email = replace(email, '@cigarharbor.example', '@kingcigar.ch'),
    updated_at = NOW()
WHERE email LIKE '%@cigarharbor.example';

UPDATE orders
SET customer_email = replace(customer_email, '@cigarharbor.example', '@kingcigar.ch')
WHERE customer_email LIKE '%@cigarharbor.example';

UPDATE order_returns
SET customer_email = replace(customer_email, '@cigarharbor.example', '@kingcigar.ch')
WHERE customer_email LIKE '%@cigarharbor.example';
-- +goose StatementEnd
