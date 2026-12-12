// Package admin provides store operations reporting, SKU/inventory control, real-time order fulfillment, and payment channel management.
package admin

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/events"
	"github.com/king-cigar/backend/internal/platform/i18n"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

var (
	// ErrNotFound indicates the requested admin resource does not exist.
	ErrNotFound = errors.New("admin resource not found")
	// ErrInvalidInput indicates a submitted payload failed domain validation.
	ErrInvalidInput = errors.New("invalid admin input")
	// ErrConflict indicates a state constraint or uniqueness conflict prevented the mutation.
	ErrConflict = errors.New("admin state conflict")
)

// OverviewStats aggregates catalog, stock, and order KPIs using integer minor units.
type OverviewStats struct {
	TotalProducts       int64 `json:"total_products" doc:"Count of active storefront products"`
	TotalOrders         int64 `json:"total_orders" doc:"Total orders placed"`
	PendingOrders       int64 `json:"pending_orders" doc:"Orders currently awaiting payment"`
	PaidRevenueCHFCents int64 `json:"paid_revenue_chf_cents" doc:"Settled revenue normalized to CHF cents"`
	PaidRevenueHKDMinor int64 `json:"paid_revenue_hkd_minor" doc:"Amount in HKD cents"`
	ActiveSKUs          int64 `json:"active_skus" doc:"Number of active SKUs"`
	LowStockSKUs        int64 `json:"low_stock_skus" doc:"Active SKUs at or below low stock threshold"`
}

// SKUInventoryItem represents one SKU stock row in the operations dashboard.
type SKUInventoryItem struct {
	SKUID             int64  `json:"sku_id" doc:"SKU identifier"`
	SKUCode           string `json:"sku_code" doc:"Internal SKU code"`
	ProductSlug       string `json:"product_slug" doc:"Product slug"`
	ProductTitle      string `json:"product_title" doc:"Localized product title"`
	PackagingLabel    string `json:"packaging_label" doc:"Packaging variant label"`
	SticksCount       int    `json:"sticks_count" doc:"Cigars included per SKU unit"`
	BasePriceHKDMinor int64  `json:"base_price_hkd_minor" doc:"Base single-unit price in HKD cents"`
	AvailableStock    int32  `json:"available_stock" doc:"Current sellable unit count"`
	LowStockThreshold int32  `json:"low_stock_threshold" doc:"Configured low stock warning threshold"`
	IsActive          bool   `json:"is_active" doc:"Whether SKU is active"`
}

// RecentOrderSummary summarizes an order for the admin operations overview.
type RecentOrderSummary struct {
	ID                 int64     `json:"id" doc:"Internal order ID"`
	OrderNumber        string    `json:"order_number" doc:"Public order reference"`
	Status             string    `json:"status" doc:"Order state"`
	CustomerEmail      string    `json:"customer_email" doc:"Customer email"`
	CustomerName       string    `json:"customer_name" doc:"Recipient name"`
	CustomerPhone      string    `json:"customer_phone" doc:"Recipient phone"`
	ShippingCountry    string    `json:"shipping_country" doc:"ISO-3166-1 alpha-2 country"`
	ShippingPreference string    `json:"shipping_preference" doc:"Haitao packing mode"`
	DisplayCurrency    string    `json:"display_currency" doc:"ISO-4217 currency code"`
	TotalMinor         int64     `json:"total_minor" doc:"Order total in minor currency units"`
	SettlementHKDMinor int64     `json:"settlement_hkd_minor" doc:"Amount in HKD cents"`
	FreeGiftIncluded   bool      `json:"free_gift_included" doc:"Whether complimentary humidor gift was included"`
	PaymentProvider    string    `json:"payment_provider" doc:"Payment provider identifier"`
	CreatedAt          time.Time `json:"created_at" doc:"Creation UTC timestamp"`
}

// ActiveGatewaySummary identifies the currently active payment gateway without secrets.
type ActiveGatewaySummary struct {
	Code         string `json:"code" doc:"Active payment provider code"`
	DisplayName  string `json:"display_name" doc:"Gateway display name"`
	ProviderType string `json:"provider_type" doc:"Provider driver identifier"`
	Mode         string `json:"mode" doc:"Gateway mode (sandbox or live)"`
}

// OverviewResponseBody aggregates KPIs, active gateway metadata, SKU inventory, and recent orders.
type OverviewResponseBody struct {
	Stats                 OverviewStats         `json:"stats" doc:"Store KPI summary"`
	ActivePaymentProvider *ActiveGatewaySummary `json:"active_payment_provider,omitempty" doc:"Active checkout gateway"`
	Inventory             []SKUInventoryItem    `json:"inventory" nullable:"false" doc:"Active and inactive SKU inventory"`
	RecentOrders          []RecentOrderSummary  `json:"recent_orders" nullable:"false" doc:"Most recent orders"`
}

// AuditLogEntry records one administrative mutation without exposing secret values.
type AuditLogEntry struct {
	ID         int64             `json:"id" doc:"Audit log entry ID"`
	Actor      string            `json:"actor" doc:"Operator identifier"`
	Action     string            `json:"action" doc:"Mutation action identifier"`
	EntityType string            `json:"entity_type" doc:"Affected domain entity type"`
	EntityID   string            `json:"entity_id" doc:"Affected entity identifier"`
	Summary    string            `json:"summary" doc:"Human-readable audit summary"`
	Metadata   map[string]string `json:"metadata" nullable:"false" doc:"Structured non-secret mutation metadata"`
	CreatedAt  time.Time         `json:"created_at" doc:"UTC audit event timestamp"`
}

// Service coordinates admin CRUD, stock adjustments, fulfillment transitions, and payment channels.
type Service struct {
	pool                  *pgxpool.Pool
	hub                   *events.OrderHub
	fallbackWebhookSecret string
}

// NewService constructs an admin Service with PostgreSQL pool, event hub, and webhook secret fallback.
func NewService(pool *pgxpool.Pool, hub *events.OrderHub, fallbackWebhookSecret string) *Service {
	return &Service{
		pool:                  pool,
		hub:                   hub,
		fallbackWebhookSecret: fallbackWebhookSecret,
	}
}

// HasDB reports whether the admin service has a backing database pool for live account verification.
func (s *Service) HasDB() bool {
	return s != nil && s.pool != nil
}

// SubscribeOrderEvents registers an SSE consumer for real-time order updates.
func (s *Service) SubscribeOrderEvents(ctx context.Context) <-chan events.OrderEvent {
	if s.hub == nil {
		ch := make(chan events.OrderEvent)
		go func() {
			<-ctx.Done()
			close(ch)
		}()
		return ch
	}
	return s.hub.Subscribe(ctx)
}

// GetOverview returns KPI totals, active payment gateway info, SKU inventory, and the latest orders.
func (s *Service) GetOverview(ctx context.Context, locale string) (OverviewResponseBody, error) {
	if s.pool == nil {
		return OverviewResponseBody{
			Inventory:    make([]SKUInventoryItem, 0),
			RecentOrders: make([]RecentOrderSummary, 0),
		}, nil
	}

	queries := sqlcgen.New(s.pool)
	statsRow, err := queries.GetAdminOverviewStats(ctx)
	if err != nil {
		return OverviewResponseBody{}, fmt.Errorf("load admin overview stats: %w", err)
	}

	loc := i18n.NormalizeLocale(locale)
	invRows, err := queries.ListAdminSKUInventory(ctx, loc)
	if err != nil {
		return OverviewResponseBody{}, fmt.Errorf("load sku inventory: %w", err)
	}

	orderRows, err := queries.ListAdminRecentOrders(ctx, 25)
	if err != nil {
		return OverviewResponseBody{}, fmt.Errorf("load recent orders: %w", err)
	}

	var activeGateway *ActiveGatewaySummary
	if payRow, payErr := queries.GetActivePaymentProviderSummary(ctx); payErr == nil {
		activeGateway = &ActiveGatewaySummary{
			Code:         payRow.Code,
			DisplayName:  payRow.DisplayName,
			ProviderType: payRow.ProviderType,
			Mode:         payRow.Mode,
		}
	} else if !errors.Is(payErr, pgx.ErrNoRows) {
		return OverviewResponseBody{}, fmt.Errorf("load active payment provider: %w", payErr)
	}

	inventory := make([]SKUInventoryItem, 0, len(invRows))
	for _, r := range invRows {
		inventory = append(inventory, SKUInventoryItem{
			SKUID:             r.SkuID,
			SKUCode:           r.SkuCode,
			ProductSlug:       r.ProductSlug,
			ProductTitle:      r.ProductTitle,
			PackagingLabel:    catalog.LocalizePackaging(loc, r.PackagingLabelZh, r.PackagingLabelEn),
			SticksCount:       int(r.SticksCount),
			BasePriceHKDMinor: r.BasePriceHkdMinor,
			AvailableStock:    r.AvailableStock,
			LowStockThreshold: r.LowStockThreshold,
			IsActive:          r.IsActive,
		})
	}

	orders := make([]RecentOrderSummary, 0, len(orderRows))
	for _, r := range orderRows {
		orders = append(orders, RecentOrderSummary{
			ID:                 r.ID,
			OrderNumber:        r.OrderNumber,
			Status:             r.Status,
			CustomerEmail:      r.CustomerEmail,
			CustomerName:       r.CustomerName,
			CustomerPhone:      r.CustomerPhone,
			ShippingCountry:    strings.TrimSpace(r.ShippingCountry),
			ShippingPreference: r.ShippingPreference,
			DisplayCurrency:    strings.TrimSpace(r.DisplayCurrency),
			TotalMinor:         r.TotalMinor,
			SettlementHKDMinor: r.SettlementHkdMinor,
			FreeGiftIncluded:   r.FreeGiftIncluded,
			PaymentProvider:    r.PaymentProvider,
			CreatedAt:          r.CreatedAt.UTC(),
		})
	}

	return OverviewResponseBody{
		Stats: OverviewStats{
			TotalProducts:       statsRow.TotalProducts,
			TotalOrders:         statsRow.TotalOrders,
			PendingOrders:       statsRow.PendingOrders,
			PaidRevenueCHFCents: statsRow.PaidRevenueChfCents,
			PaidRevenueHKDMinor: statsRow.PaidRevenueHkdMinor,
			ActiveSKUs:          statsRow.ActiveSkus,
			LowStockSKUs:        statsRow.LowStockSkus,
		},
		ActivePaymentProvider: activeGateway,
		Inventory:             inventory,
		RecentOrders:          orders,
	}, nil
}

// ListAuditLogs returns recent administrative audit records filtered optionally by entity_type.
func (s *Service) ListAuditLogs(ctx context.Context, entityType string, limit int32) ([]AuditLogEntry, error) {
	if s.pool == nil {
		return make([]AuditLogEntry, 0), nil
	}
	if limit <= 0 || limit > 200 {
		limit = 50
	}

	rows, err := sqlcgen.New(s.pool).ListAuditLogs(ctx, sqlcgen.ListAuditLogsParams{
		EntityType: strings.TrimSpace(entityType),
		RowLimit:   limit,
	})
	if err != nil {
		return nil, fmt.Errorf("list audit logs: %w", err)
	}

	out := make([]AuditLogEntry, 0, len(rows))
	for _, r := range rows {
		out = append(out, AuditLogEntry{
			ID:         r.ID,
			Actor:      r.Actor,
			Action:     r.Action,
			EntityType: r.EntityType,
			EntityID:   r.EntityID,
			Summary:    r.Summary,
			Metadata:   payment.ParseStringMapJSON(r.Metadata),
			CreatedAt:  r.CreatedAt.UTC(),
		})
	}
	return out, nil
}

func recordAudit(
	ctx context.Context,
	qtx *sqlcgen.Queries,
	action string,
	entityType string,
	entityID string,
	summary string,
	meta map[string]string,
) error {
	payload, err := marshalStringMap(meta)
	if err != nil {
		return fmt.Errorf("marshal audit metadata: %w", err)
	}

	actor := operatorEmail(ctx)

	if err := qtx.InsertAuditLog(ctx, sqlcgen.InsertAuditLogParams{
		Actor:      actor,
		Action:     action,
		EntityType: entityType,
		EntityID:   entityID,
		Summary:    summary,
		Metadata:   payload,
	}); err != nil {
		return fmt.Errorf("insert audit log: %w", err)
	}
	return nil
}

func marshalStringMap(in map[string]string) ([]byte, error) {
	cleaned := make(map[string]string, len(in))
	for k, v := range in {
		trimmedKey := strings.TrimSpace(k)
		if trimmedKey == "" {
			continue
		}
		cleaned[trimmedKey] = strings.TrimSpace(v)
	}
	data, err := json.Marshal(cleaned)
	if err != nil {
		return nil, err
	}
	return data, nil
}

func operatorEmail(ctx context.Context) string {
	if claims, ok := auth.ClaimsFromContext(ctx); ok && strings.TrimSpace(claims.Email) != "" {
		return claims.Email
	}
	return "admin"
}

func isUniqueViolation(err error) bool {
	var pgErr *pgconn.PgError
	return errors.As(err, &pgErr) && pgErr.Code == "23505"
}
