// Package captcha verifies human-interaction tokens issued by the storefront challenge widget.
package captcha

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

const turnstileEndpoint = "https://challenges.cloudflare.com/turnstile/v0/siteverify"

// ErrRejected indicates that the challenge provider rejected the token.
var ErrRejected = errors.New("captcha verification rejected")

// Verifier checks a challenge token submitted by a client.
type Verifier interface {
	Verify(ctx context.Context, token string) error
}

// Disabled accepts every request. It is only wired in development when no provider secret is configured.
type Disabled struct{}

// Verify always succeeds.
func (Disabled) Verify(context.Context, string) error { return nil }

// Turnstile verifies tokens against Cloudflare Turnstile.
type Turnstile struct {
	secret   string
	endpoint string
	client   *http.Client
}

// NewTurnstile constructs a Turnstile verifier that uses the given secret key.
func NewTurnstile(secret string) *Turnstile {
	return &Turnstile{
		secret:   secret,
		endpoint: turnstileEndpoint,
		client:   &http.Client{Timeout: 5 * time.Second},
	}
}

type turnstileResponse struct {
	Success    bool     `json:"success"`
	ErrorCodes []string `json:"error-codes"`
}

// Verify returns ErrRejected when the token is missing, expired, reused, or invalid.
func (t *Turnstile) Verify(ctx context.Context, token string) error {
	token = strings.TrimSpace(token)
	if token == "" {
		return ErrRejected
	}

	form := url.Values{"secret": {t.secret}, "response": {token}}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, t.endpoint, strings.NewReader(form.Encode()))
	if err != nil {
		return fmt.Errorf("build turnstile request: %w", err)
	}
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	resp, err := t.client.Do(req)
	if err != nil {
		return fmt.Errorf("call turnstile: %w", err)
	}
	defer func() { _ = resp.Body.Close() }()

	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<16))
	if err != nil {
		return fmt.Errorf("read turnstile response: %w", err)
	}
	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("turnstile returned status %d", resp.StatusCode)
	}

	var result turnstileResponse
	if err := json.Unmarshal(body, &result); err != nil {
		return fmt.Errorf("decode turnstile response: %w", err)
	}
	if !result.Success {
		return ErrRejected
	}
	return nil
}
