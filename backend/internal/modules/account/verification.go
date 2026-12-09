package account

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"
	"mime"
	"mime/quotedprintable"
	"net"
	"net/mail"
	"net/smtp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/sqlcgen"
)

const (
	verificationCodeModulus = 1_000_000
	verificationMaxAttempts = 5
)

// ErrVerificationRate indicates that an email recipient recently received a verification code.
var ErrVerificationRate = errors.New("wait one minute before requesting another verification email")

// ErrInvalidVerificationCode indicates that the code is wrong, expired, or has used all its attempts.
var ErrInvalidVerificationCode = errors.New("invalid or expired verification code")

type verificationMailer struct {
	host    string
	address string
	from    string
}

// ConfigureVerification configures the application's SMTP relay for customer verification.
func (s *Service) ConfigureVerification(host string, port int, from string) error {
	address, err := mail.ParseAddress(from)
	if err != nil {
		return fmt.Errorf("invalid verification sender: %w", err)
	}
	s.mailer = &verificationMailer{host: host, address: net.JoinHostPort(host, fmt.Sprint(port)), from: address.Address}
	return nil
}

// SendVerification issues a fresh six-digit code for the mailbox and emails it. Each address may request a code once per minute.
func (s *Service) SendVerification(ctx context.Context, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	address, err := mail.ParseAddress(email)
	if err != nil || address.Address != email || strings.ContainsAny(email, "\r\n") {
		return ErrInvalidInput
	}
	if s.pool == nil || s.mailer == nil || s.authMgr == nil {
		return errors.New("customer verification unavailable")
	}

	code, err := s.issueVerificationCode(ctx, email)
	if err != nil {
		return err
	}
	return s.mailer.send(ctx, email, code)
}

// issueVerificationCode stores a digest of a new code, replacing any earlier one, and returns the plaintext code for delivery.
func (s *Service) issueVerificationCode(ctx context.Context, email string) (string, error) {
	code, err := generateVerificationCode()
	if err != nil {
		return "", err
	}
	if _, err := sqlcgen.New(s.pool).IssueEmailVerificationCode(ctx, sqlcgen.IssueEmailVerificationCodeParams{
		Email:      email,
		CodeDigest: s.codeDigest(email, code),
	}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return "", ErrVerificationRate
		}
		return "", fmt.Errorf("issue verification code: %w", err)
	}
	return code, nil
}

// checkVerificationCode spends one attempt for the email and reports whether code is the latest issued code.
// The attempt is recorded in its own statement so failed guesses persist even when registration is rejected.
func (s *Service) checkVerificationCode(ctx context.Context, email, code string) error {
	digest, err := sqlcgen.New(s.pool).ConsumeEmailVerificationAttempt(ctx, sqlcgen.ConsumeEmailVerificationAttemptParams{
		Email:       email,
		MaxAttempts: verificationMaxAttempts,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrInvalidVerificationCode
		}
		return fmt.Errorf("check verification code: %w", err)
	}
	if !hmac.Equal([]byte(digest), []byte(s.codeDigest(email, code))) {
		return ErrInvalidVerificationCode
	}
	return nil
}

func (s *Service) codeDigest(email, code string) string {
	return s.authMgr.Digest("customer_email_code\x00" + email + "\x00" + code)
}

func generateVerificationCode() (string, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(verificationCodeModulus))
	if err != nil {
		return "", fmt.Errorf("generate verification code: %w", err)
	}
	return fmt.Sprintf("%06d", n.Int64()), nil
}

func (m *verificationMailer) send(ctx context.Context, to, code string) error {
	ctx, cancel := context.WithTimeout(ctx, 8*time.Second)
	defer cancel()
	conn, err := (&net.Dialer{}).DialContext(ctx, "tcp", m.address)
	if err != nil {
		return fmt.Errorf("dial verification relay: %w", err)
	}
	defer func() { _ = conn.Close() }()
	deadline, _ := ctx.Deadline()
	if err := conn.SetDeadline(deadline); err != nil {
		return err
	}
	client, err := smtp.NewClient(conn, m.host)
	if err != nil {
		return fmt.Errorf("connect verification relay: %w", err)
	}
	defer func() { _ = client.Close() }()
	if err := client.Mail(m.from); err != nil {
		return err
	}
	if err := client.Rcpt(to); err != nil {
		return err
	}
	writer, err := client.Data()
	if err != nil {
		return err
	}

	var body bytes.Buffer
	qp := quotedprintable.NewWriter(&body)
	_, qpErr := fmt.Fprintf(qp, "雪茄码头邮箱验证码：%s\r\n15 分钟内有效。若非本人操作，请忽略此邮件。\r\n\r\nYour 雪茄码头 verification code: %s\r\nValid for 15 minutes. If you did not request this, you can ignore this email.\r\n", code, code)
	qpErr = errors.Join(qpErr, qp.Close())
	subject := mime.QEncoding.Encode("utf-8", "雪茄码头 邮箱验证码")
	_, writeErr := fmt.Fprintf(writer, "From: %s\r\nTo: %s\r\nSubject: %s\r\nContent-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: quoted-printable\r\n\r\n%s", m.from, to, subject, body.String())
	return errors.Join(qpErr, writeErr, writer.Close())
}
