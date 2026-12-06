package account

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/mail"
	"net/smtp"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

const registrationRole = "customer_registration"

// ErrVerificationRate indicates that an email recipient recently received a verification message.
var ErrVerificationRate = errors.New("wait one minute before requesting another verification email")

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

// SendVerification sends a short-lived, email-bound registration token to the mailbox owner.
func (s *Service) SendVerification(ctx context.Context, email string) error {
	email = strings.ToLower(strings.TrimSpace(email))
	address, err := mail.ParseAddress(email)
	if err != nil || address.Address != email || strings.ContainsAny(email, "\r\n") {
		return ErrInvalidInput
	}
	if s.pool == nil || s.mailer == nil || s.authMgr == nil {
		return errors.New("customer verification unavailable")
	}
	if _, err := sqlcgen.New(s.pool).ReserveCustomerVerification(ctx, email); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrVerificationRate
		}
		return fmt.Errorf("reserve verification email: %w", err)
	}
	token, err := s.authMgr.IssueToken(auth.Claims{
		Subject: 1, Role: registrationRole, Email: email, ExpiresAt: time.Now().Add(15 * time.Minute).Unix(),
	})
	if err != nil {
		return err
	}
	return s.mailer.send(ctx, email, token)
}

func (m *verificationMailer) send(ctx context.Context, to, token string) error {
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
	_, writeErr := fmt.Fprintf(writer, "From: %s\r\nTo: %s\r\nSubject: KingCigar email verification\r\nContent-Type: text/plain; charset=UTF-8\r\n\r\nPaste this verification token into your KingCigar registration form within 15 minutes:\r\n\r\n%s\r\n", m.from, to, token)
	return errors.Join(writeErr, writer.Close())
}
