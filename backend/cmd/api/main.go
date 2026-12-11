// Command api runs the 雪茄码头 HTTP API server.
package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"

	"github.com/king-cigar/backend/internal/config"
	"github.com/king-cigar/backend/internal/modules/account"
	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/modules/agent"
	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/modules/media"
	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/modules/store"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/captcha"
	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/platform/events"
	"github.com/king-cigar/backend/internal/platform/httpserver"
	"github.com/king-cigar/backend/internal/platform/logger"
	"github.com/king-cigar/backend/internal/platform/r2"
	"github.com/king-cigar/backend/internal/platform/riverqueue"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

func main() {
	if err := run(); err != nil {
		slog.Error("api server terminated with error", slog.Any("err", err))
		os.Exit(1)
	}
}

func run() error {
	cfg, err := config.Load()
	if err != nil {
		return err
	}

	log := logger.New(cfg.LogLevel)
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	pool, err := db.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		return err
	}
	defer pool.Close()

	if err := riverqueue.EnsureSchema(ctx, pool); err != nil {
		return err
	}

	riverClient, err := river.NewClient(riverpgxv5.New(pool), &river.Config{
		Logger: log,
	})
	if err != nil {
		return fmt.Errorf("create river insert client: %w", err)
	}

	queries := sqlcgen.New(pool)
	orderHub := events.NewOrderHub()
	storeSvc := store.NewService(queries, cfg.DefaultLocale, cfg.DefaultCurrency)
	catalogSvc := catalog.NewService(queries, cfg.DefaultLocale, cfg.DefaultCurrency)
	payResolver := payment.NewDBResolver(queries, cfg.WebhookSecret)
	orderSvc := order.NewService(
		pool,
		payResolver,
		order.NewRiverTimeoutScheduler(riverClient),
		cfg.DefaultLocale,
		cfg.DefaultCurrency,
		cfg.AppEnv != "production",
		orderHub,
	)
	adminSvc := admin.NewService(pool, orderHub, cfg.WebhookSecret)
	var storage media.ObjectStorage
	if cfg.MediaUploads {
		r2Client, err := r2.NewClient(r2.Config{
			Endpoint:              cfg.S3Endpoint,
			Region:                cfg.S3Region,
			Bucket:                cfg.S3Bucket,
			AccessKeyID:           cfg.S3AccessKeyID,
			SecretAccessKey:       cfg.S3SecretAccessKey,
			PublicBaseURL:         cfg.MediaCDNBaseURL,
			ApplyPublicReadPolicy: cfg.AppEnv != "production",
		})
		if err != nil {
			return fmt.Errorf("init r2 media client: %w", err)
		}
		storage = r2Client
	}
	mediaSvc := media.NewService(storage, queries)
	authMgr := auth.NewManager(cfg.AuthSecret)
	if cfg.PrimaryAdminPassword != "" {
		hash, err := auth.HashPassword(cfg.PrimaryAdminPassword)
		if err != nil {
			return fmt.Errorf("hash configured administrator password: %w", err)
		}
		if err := queries.ConfigurePrimaryAdmin(ctx, hash); err != nil {
			return fmt.Errorf("configure primary administrator: %w", err)
		}
	}
	accountSvc := account.NewService(pool, authMgr)
	if err := accountSvc.ConfigureVerification(cfg.SMTPHost, cfg.SMTPPort, cfg.SMTPFrom, cfg.SMTPUsername, cfg.SMTPPassword, cfg.SMTPImplicitTLS); err != nil {
		return err
	}
	agentSvc := agent.NewService(pool, authMgr)

	var humanVerifier captcha.Verifier = captcha.Disabled{}
	if cfg.TurnstileSecretKey != "" {
		humanVerifier = captcha.NewTurnstile(cfg.TurnstileSecretKey)
	} else {
		log.Warn("human verification disabled: TURNSTILE_SECRET_KEY is not set", slog.String("env", cfg.AppEnv))
	}

	router, _ := httpserver.NewRouter(httpserver.Dependencies{
		Logger:             log,
		CORSAllowedOrigins: cfg.CORSAllowedOrigins,
		AuthManager:        authMgr,
		StoreService:       storeSvc,
		CatalogService:     catalogSvc,
		OrderService:       orderSvc,
		AdminService:       adminSvc,
		MediaService:       mediaSvc,
		AccountService:     accountSvc,
		AgentService:       agentSvc,
		CaptchaVerifier:    humanVerifier,
	})

	srv := &http.Server{
		Addr:              cfg.ListenAddr(),
		Handler:           router,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      30 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	errCh := make(chan error, 1)
	go func() {
		log.Info("starting http api server", slog.String("addr", cfg.ListenAddr()), slog.String("env", cfg.AppEnv))
		if serveErr := srv.ListenAndServe(); serveErr != nil && !errors.Is(serveErr, http.ErrServerClosed) {
			errCh <- serveErr
		}
		close(errCh)
	}()

	select {
	case <-ctx.Done():
		log.Info("shutting down http api server")
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		return srv.Shutdown(shutdownCtx)
	case serveErr := <-errCh:
		return serveErr
	}
}
