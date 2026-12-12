package main

import (
	"context"
	"net"
	"net/http"
	"testing"
	"time"

	"github.com/king-cigar/backend/internal/testutil"
)

func TestAPIServeAndShutdown(t *testing.T) {
	t.Setenv("API_PORT", "invalid")
	if err := run(t.Context()); err == nil {
		t.Error("accepted invalid API port")
	}
	pool := testutil.MigratedPool(t)
	t.Setenv("DATABASE_URL", pool.Config().ConnString())
	t.Setenv("APP_ENV", "development")
	t.Setenv("MEDIA_UPLOADS_ENABLED", "false")
	t.Setenv("PRIMARY_ADMIN_PASSWORD", "")
	t.Setenv("TURNSTILE_SECRET_KEY", "test-no-network")
	ln, err := (&net.ListenConfig{}).Listen(t.Context(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	addr := ln.Addr().String()
	host, port, err := net.SplitHostPort(addr)
	if err != nil {
		t.Fatal(err)
	}
	t.Setenv("API_HOST", host)
	t.Setenv("API_PORT", port)
	if err := ln.Close(); err != nil {
		t.Fatal(err)
	}
	ctx, cancel := context.WithTimeout(t.Context(), 15*time.Second)
	defer cancel()
	done := make(chan error, 1)
	go func() { done <- run(ctx) }()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+addr+"/v1/health", nil)
	if err != nil {
		t.Fatal(err)
	}
	client := &http.Client{Timeout: time.Second}
	defer client.CloseIdleConnections()
	for {
		select {
		case err := <-done:
			t.Fatalf("server stopped before ready: %v", err)
		case <-ctx.Done():
			t.Fatal(ctx.Err())
		case <-time.After(25 * time.Millisecond):
			response, err := client.Do(req)
			if err != nil {
				continue
			}
			_ = response.Body.Close()
			if response.StatusCode != 200 {
				t.Errorf("health status %d", response.StatusCode)
			}
			cancel()
			if err := <-done; err != nil {
				t.Fatal(err)
			}
			return
		}
	}
}
