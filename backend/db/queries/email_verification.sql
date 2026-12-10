-- name: IssueEmailVerificationCode :one
INSERT INTO customer_email_verifications (email, code_digest, expires_at, attempts, last_sent_at)
VALUES (@email, @code_digest, NOW() + INTERVAL '15 minutes', 0, NOW())
ON CONFLICT (email) DO UPDATE SET
    code_digest = EXCLUDED.code_digest,
    expires_at = EXCLUDED.expires_at,
    attempts = 0,
    last_sent_at = EXCLUDED.last_sent_at
WHERE customer_email_verifications.last_sent_at <= NOW() - INTERVAL '60 seconds'
RETURNING email;

-- name: ConsumeEmailVerificationAttempt :one
UPDATE customer_email_verifications
SET attempts = attempts + 1
WHERE email = @email
  AND attempts < @max_attempts
  AND expires_at > NOW()
RETURNING code_digest;

-- name: DeleteEmailVerification :exec
DELETE FROM customer_email_verifications
WHERE email = @email;
