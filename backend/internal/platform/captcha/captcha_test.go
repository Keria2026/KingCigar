package captcha

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestTurnstileVerify(t *testing.T) {
	tests := []struct {
		name    string
		token   string
		status  int
		body    string
		wantErr error
		wantAny bool
	}{
		{name: "accepted", token: "tok", status: http.StatusOK, body: `{"success":true}`},
		{name: "rejected", token: "tok", status: http.StatusOK, body: `{"success":false,"error-codes":["invalid-input-response"]}`, wantErr: ErrRejected},
		{name: "missing token", token: "  ", status: http.StatusOK, body: `{"success":true}`, wantErr: ErrRejected},
		{name: "upstream failure", token: "tok", status: http.StatusInternalServerError, body: `{}`, wantAny: true},
		{name: "malformed body", token: "tok", status: http.StatusOK, body: `not-json`, wantAny: true},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
				if err := r.ParseForm(); err != nil {
					t.Errorf("parse form: %v", err)
				}
				if r.PostForm.Get("secret") != "secret-key" {
					t.Errorf("secret = %q", r.PostForm.Get("secret"))
				}
				w.WriteHeader(tc.status)
				_, _ = w.Write([]byte(tc.body))
			}))
			defer srv.Close()

			v := NewTurnstile("secret-key")
			v.endpoint = srv.URL

			err := v.Verify(t.Context(), tc.token)
			switch {
			case tc.wantAny:
				if err == nil || errors.Is(err, ErrRejected) {
					t.Fatalf("Verify() = %v, want a transport error", err)
				}
			case tc.wantErr != nil:
				if !errors.Is(err, tc.wantErr) {
					t.Fatalf("Verify() = %v, want %v", err, tc.wantErr)
				}
			default:
				if err != nil {
					t.Fatalf("Verify() = %v", err)
				}
			}
		})
	}
}

func TestDisabledAcceptsAnyToken(t *testing.T) {
	if err := (Disabled{}).Verify(t.Context(), ""); err != nil {
		t.Fatalf("Verify() = %v", err)
	}
}
