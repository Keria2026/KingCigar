// Package auth provides PBKDF2-SHA256 password hashing and HMAC-SHA256 signed bearer tokens for customers, partners, and super-admins.
package auth

import (
	"context"
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"time"
)

const (
	// RoleSuperAdmin grants top-level Shopify-grade store and agent management permissions.
	RoleSuperAdmin = "super_admin"
	// RoleAdmin identifies a role-scoped admin console operator account.
	RoleAdmin = "admin"
	// RoleAgent grants affiliate partner portal access scoped to the agent's hierarchy.
	RoleAgent = "agent"
	// RoleCustomer grants storefront member account and linked order access.
	RoleCustomer = "customer"

	pbkdf2Iterations = 210_000
	pbkdf2SaltBytes  = 16
	pbkdf2KeyBytes   = 32
	tokenTTL         = 7 * 24 * time.Hour
)

var (
	// ErrUnauthorized indicates the bearer token is missing, malformed, or signature-invalid.
	ErrUnauthorized = errors.New("authentication required")
	// ErrForbidden indicates the authenticated caller lacks the required role.
	ErrForbidden = errors.New("insufficient role permissions")
)

// Claims describes the authenticated identity encoded inside a signed 雪茄码头 bearer token.
type Claims struct {
	Subject      int64    `json:"sub"`
	Role         string   `json:"role"`
	RoleID       int64    `json:"role_id,omitempty"`
	RoleCode     string   `json:"role_code,omitempty"`
	IsSuperAdmin bool     `json:"is_super_admin,omitempty"`
	Permissions  []string `json:"permissions,omitempty"`
	Email        string   `json:"email"`
	Name         string   `json:"name"`
	AgentCode    string   `json:"agent_code,omitempty"`
	AgentLevel   int      `json:"agent_level,omitempty"`
	IssuedAt     int64    `json:"iat"`
	ExpiresAt    int64    `json:"exp"`
}

type claimsContextKey struct{}

// WithClaims stores authenticated claims on ctx for downstream audit and service authorization.
func WithClaims(ctx context.Context, claims Claims) context.Context {
	return context.WithValue(ctx, claimsContextKey{}, claims)
}

// ClaimsFromContext retrieves authenticated claims attached to ctx, if present.
func ClaimsFromContext(ctx context.Context) (Claims, bool) {
	if ctx == nil {
		return Claims{}, false
	}
	claims, ok := ctx.Value(claimsContextKey{}).(Claims)
	return claims, ok
}

// IsAdminRole reports whether role represents an admin console operator (super-admin or role-scoped staff).
func IsAdminRole(role string) bool {
	return role == RoleSuperAdmin || role == RoleAdmin
}

// Manager signs and verifies stateless HMAC-SHA256 bearer tokens and password hashes.
type Manager struct {
	secret []byte
}

// NewManager constructs an auth Manager backed by secret bytes.
func NewManager(secret string) *Manager {
	cleaned := strings.TrimSpace(secret)
	if cleaned == "" {
		cleaned = "dev_king_cigar_auth_secret_change_me"
	}
	return &Manager{secret: []byte(cleaned)}
}

// HashPassword hashes plaintext using random 16-byte salt and 210,000 PBKDF2-SHA256 iterations.
func HashPassword(password string) (string, error) {
	if len(password) < 6 {
		return "", errors.New("password must be at least 6 characters")
	}
	salt := make([]byte, pbkdf2SaltBytes)
	if _, err := rand.Read(salt); err != nil {
		return "", fmt.Errorf("generate password salt: %w", err)
	}
	return hashPasswordWithSalt(password, salt)
}

func hashPasswordWithSalt(password string, salt []byte) (string, error) {
	dk, err := pbkdf2.Key(sha256.New, password, salt, pbkdf2Iterations, pbkdf2KeyBytes)
	if err != nil {
		return "", fmt.Errorf("derive pbkdf2 key: %w", err)
	}
	return fmt.Sprintf("$pbkdf2-sha256$%d$%s$%s", pbkdf2Iterations, hex.EncodeToString(salt), hex.EncodeToString(dk)), nil
}

// VerifyPassword validates plaintext against an encoded PBKDF2-SHA256 password digest in constant time.
func VerifyPassword(password, encodedHash string) bool {
	parts := strings.Split(strings.TrimSpace(encodedHash), "$")
	if len(parts) != 5 || parts[1] != "pbkdf2-sha256" {
		return false
	}
	iters, err := strconv.Atoi(parts[2])
	if err != nil || iters < 10_000 {
		return false
	}
	salt, err := hex.DecodeString(parts[3])
	if err != nil || len(salt) == 0 {
		return false
	}
	expectedDK, err := hex.DecodeString(parts[4])
	if err != nil || len(expectedDK) == 0 {
		return false
	}
	actualDK, err := pbkdf2.Key(sha256.New, password, salt, iters, len(expectedDK))
	if err != nil {
		return false
	}
	return subtle.ConstantTimeCompare(actualDK, expectedDK) == 1
}

// IssueToken serializes claims and signs the payload with HMAC-SHA256.
func (m *Manager) IssueToken(claims Claims) (string, error) {
	now := time.Now().UTC()
	if claims.IssuedAt == 0 {
		claims.IssuedAt = now.Unix()
	}
	if claims.ExpiresAt == 0 {
		claims.ExpiresAt = now.Add(tokenTTL).Unix()
	}

	payloadJSON, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("marshal token claims: %w", err)
	}
	encodedPayload := base64.RawURLEncoding.EncodeToString(payloadJSON)
	sig := m.sign(encodedPayload)
	return encodedPayload + "." + base64.RawURLEncoding.EncodeToString(sig), nil
}

// VerifyToken validates token structure, HMAC signature, and expiration timestamp.
func (m *Manager) VerifyToken(token string) (Claims, error) {
	trimmed := strings.TrimSpace(token)
	dotIdx := strings.IndexByte(trimmed, '.')
	if dotIdx <= 0 || dotIdx >= len(trimmed)-1 {
		return Claims{}, ErrUnauthorized
	}
	encodedPayload := trimmed[:dotIdx]
	encodedSig := trimmed[dotIdx+1:]

	sigBytes, err := base64.RawURLEncoding.DecodeString(encodedSig)
	if err != nil {
		return Claims{}, ErrUnauthorized
	}
	expectedSig := m.sign(encodedPayload)
	if !hmac.Equal(sigBytes, expectedSig) {
		return Claims{}, ErrUnauthorized
	}

	payloadBytes, err := base64.RawURLEncoding.DecodeString(encodedPayload)
	if err != nil {
		return Claims{}, ErrUnauthorized
	}
	var claims Claims
	if err := json.Unmarshal(payloadBytes, &claims); err != nil {
		return Claims{}, ErrUnauthorized
	}
	if claims.Subject <= 0 || claims.ExpiresAt < time.Now().UTC().Unix() {
		return Claims{}, ErrUnauthorized
	}
	return claims, nil
}

// ExtractBearer parses an HTTP Authorization header containing a Bearer token.
func ExtractBearer(authHeader string) string {
	const prefix = "Bearer "
	if len(authHeader) <= len(prefix) {
		return ""
	}
	if !strings.EqualFold(authHeader[:len(prefix)], prefix) {
		return ""
	}
	return strings.TrimSpace(authHeader[len(prefix):])
}

// RequireRole validates the Authorization header token and enforces an allowed role.
func (m *Manager) RequireRole(authHeader string, allowedRoles ...string) (Claims, error) {
	if m == nil {
		return Claims{}, ErrUnauthorized
	}
	token := ExtractBearer(authHeader)
	if token == "" {
		return Claims{}, ErrUnauthorized
	}
	claims, err := m.VerifyToken(token)
	if err != nil {
		return Claims{}, err
	}
	for _, allowed := range allowedRoles {
		if claims.Role == allowed {
			return claims, nil
		}
	}
	return Claims{}, ErrForbidden
}

// OptionalCustomer parses a valid customer token when provided, ignoring invalid or guest headers cleanly.
func (m *Manager) OptionalCustomer(authHeader string) (Claims, bool) {
	if m == nil {
		return Claims{}, false
	}
	token := ExtractBearer(authHeader)
	if token == "" {
		return Claims{}, false
	}
	claims, err := m.VerifyToken(token)
	if err != nil || claims.Role != RoleCustomer {
		return Claims{}, false
	}
	return claims, true
}

func (m *Manager) sign(encodedPayload string) []byte {
	mac := hmac.New(sha256.New, m.secret)
	_, _ = mac.Write([]byte(encodedPayload))
	return mac.Sum(nil)
}

// Digest returns a hex HMAC-SHA256 of message keyed by the server secret, for storing low-entropy secrets such as one-time codes.
func (m *Manager) Digest(message string) string {
	return hex.EncodeToString(m.sign(message))
}
