package admin

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgtype"

	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/store"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// EnhancedProductItem exposes Shopify-style product status, tags, scores, and stock rollups.
type EnhancedProductItem struct {
	ID              int64     `json:"id" doc:"Product ID"`
	Slug            string    `json:"slug" doc:"URL slug"`
	Brand           string    `json:"brand" doc:"Brand name"`
	Manufacturer    string    `json:"manufacturer" doc:"Manufacturer"`
	OriginCountry   string    `json:"origin_country" doc:"ISO-3166-1 alpha-2 origin country"`
	Vitola          string    `json:"vitola" doc:"Cigar vitola"`
	RingGauge       int       `json:"ring_gauge" doc:"Ring gauge"`
	StrengthLevel   int       `json:"strength_level" doc:"Strength level 0-5"`
	AficionadoScore int       `json:"aficionado_score" doc:"Cigar Aficionado rating"`
	JournalScore    int       `json:"journal_score" doc:"Cigar Journal rating"`
	Title           string    `json:"title" doc:"Localized title"`
	ShortDesc       string    `json:"short_description" doc:"Short summary"`
	PrimaryImageKey string    `json:"primary_image_key" doc:"Primary image object key"`
	IsActive        bool      `json:"is_active" doc:"Derived active flag"`
	Status          string    `json:"status" doc:"active, draft, or archived"`
	Tags            []string  `json:"tags" nullable:"false" doc:"Product labels/tags"`
	IsFeatured      bool      `json:"is_featured" doc:"Featured highlight flag"`
	IsNewArrival    bool      `json:"is_new_arrival" doc:"New arrival highlight flag"`
	SKUCount        int64     `json:"sku_count" doc:"SKU variant count"`
	TotalStock      int64     `json:"total_stock" doc:"Aggregate available units"`
	UpdatedAt       time.Time `json:"updated_at" doc:"Last update UTC timestamp"`
}

// CreateProductInput creates a new parent cigar product plus default initial SKU.
type CreateProductInput struct {
	Slug                string   `json:"slug" minLength:"3" maxLength:"120" doc:"Unique URL slug"`
	Brand               string   `json:"brand" minLength:"1" maxLength:"80" doc:"Brand"`
	Manufacturer        string   `json:"manufacturer" minLength:"1" maxLength:"100" doc:"Factory/manufacturer"`
	OriginCountry       string   `json:"origin_country" minLength:"2" maxLength:"2" doc:"ISO country"`
	Vitola              string   `json:"vitola" minLength:"1" maxLength:"60" doc:"Format"`
	RingGauge           int      `json:"ring_gauge" minimum:"0" maximum:"90" default:"50"`
	StrengthLevel       int      `json:"strength_level" minimum:"0" maximum:"5" default:"3"`
	WrapperOrigin       string   `json:"wrapper_origin" default:"Ecuador" doc:"Wrapper origin"`
	BinderOrigin        string   `json:"binder_origin" default:"Dominican Republic" doc:"Binder origin"`
	FillerOrigin        string   `json:"filler_origin" default:"Dominican Republic" doc:"Filler origin"`
	SmokingDuration     string   `json:"smoking_duration" default:"45 - 60 分钟"`
	AficionadoScore     int      `json:"aficionado_score" minimum:"0" maximum:"100" default:"0"`
	JournalScore        int      `json:"journal_score" minimum:"0" maximum:"100" default:"0"`
	TitleZh             string   `json:"title_zh" minLength:"2" maxLength:"160" doc:"Simplified Chinese title"`
	TitleEn             string   `json:"title_en" maxLength:"160" doc:"English title"`
	ShortDescZh         string   `json:"short_description_zh" maxLength:"300"`
	DescriptionZh       string   `json:"description_zh" maxLength:"2000"`
	OriginLabelZh       string   `json:"origin_label_zh" default:"精选产区"`
	TerroirLabelZh      string   `json:"terroir_label_zh" default:"多米尼加"`
	PrimaryImageKey     string   `json:"primary_image_key" default:"products/fuente-sangre-de-toro-robusto.svg"`
	Status              string   `json:"status" enum:"active,draft,archived" default:"active"`
	Tags                []string `json:"tags" nullable:"false"`
	IsFeatured          bool     `json:"is_featured"`
	IsNewArrival        bool     `json:"is_new_arrival"`
	DefaultSKUCode      string   `json:"default_sku_code" minLength:"2" maxLength:"64" default:"KC-NEW-BOX-20"`
	DefaultPriceCHFCent int64    `json:"default_price_chf_cents" minimum:"100" default:"35000"`
	DefaultStock        int32    `json:"default_stock" minimum:"0" default:"10"`
}

// UpdateProductInput updates product metadata, status, and labels.
type UpdateProductInput struct {
	Brand           string   `json:"brand" minLength:"1" maxLength:"80"`
	Manufacturer    string   `json:"manufacturer" minLength:"1" maxLength:"100"`
	OriginCountry   string   `json:"origin_country" minLength:"2" maxLength:"2"`
	Vitola          string   `json:"vitola" minLength:"1" maxLength:"60"`
	RingGauge       int      `json:"ring_gauge" minimum:"0" maximum:"90"`
	StrengthLevel   int      `json:"strength_level" minimum:"0" maximum:"5"`
	WrapperOrigin   string   `json:"wrapper_origin"`
	BinderOrigin    string   `json:"binder_origin"`
	FillerOrigin    string   `json:"filler_origin"`
	AficionadoScore int      `json:"aficionado_score" minimum:"0" maximum:"100"`
	JournalScore    int      `json:"journal_score" minimum:"0" maximum:"100"`
	Status          string   `json:"status" enum:"active,draft,archived"`
	Tags            []string `json:"tags" nullable:"false"`
	IsFeatured      bool     `json:"is_featured"`
	IsNewArrival    bool     `json:"is_new_arrival"`
	TitleZh         string   `json:"title_zh" minLength:"1" maxLength:"160"`
	ShortDescZh     string   `json:"short_description_zh"`
}

// BulkProductActionInput applies batch Shopify catalog edits across multiple product IDs.
type BulkProductActionInput struct {
	ProductIDs   []int64 `json:"product_ids" minItems:"1" maxItems:"100"`
	Action       string  `json:"action" enum:"publish,draft,archive,add_tag,remove_tag,edit_metadata"`
	Tag          string  `json:"tag" maxLength:"40"`
	Brand        string  `json:"brand,omitempty" maxLength:"80"`
	Manufacturer string  `json:"manufacturer,omitempty" maxLength:"100"`
	Vitola       string  `json:"vitola,omitempty" maxLength:"60"`
}

// CollectionRule defines one automated smart-collection matching condition.
type CollectionRule struct {
	Field    string `json:"field" enum:"origin_country,brand,tag,min_aficionado_score,max_price_chf_cents,on_sale,is_new_arrival,is_featured"`
	Operator string `json:"operator" enum:"equals,contains,gte,lte"`
	Value    string `json:"value"`
}

// CollectionItem represents a manual or smart automated Shopify collection.
type CollectionItem struct {
	ID             int64            `json:"id"`
	Slug           string           `json:"slug"`
	Title          string           `json:"title"`
	Description    string           `json:"description"`
	SortOrder      int              `json:"sort_order"`
	IsActive       bool             `json:"is_active"`
	CollectionType string           `json:"collection_type"`
	RuleMatch      string           `json:"rule_match"`
	Rules          []CollectionRule `json:"rules" nullable:"false"`
	ProductIDs     []int64          `json:"product_ids" nullable:"false"`
	ProductCount   int64            `json:"product_count"`
}

// UpsertCollectionInput creates or updates a collection and syncs either manual product IDs or smart rules.
type UpsertCollectionInput struct {
	Slug           string           `json:"slug" minLength:"2" maxLength:"80"`
	TitleZh        string           `json:"title_zh" minLength:"1" maxLength:"120"`
	DescriptionZh  string           `json:"description_zh" maxLength:"500"`
	SortOrder      int              `json:"sort_order" default:"10"`
	IsActive       bool             `json:"is_active" default:"true"`
	CollectionType string           `json:"collection_type" enum:"manual,automated" default:"manual"`
	RuleMatch      string           `json:"rule_match" enum:"all,any" default:"all"`
	Rules          []CollectionRule `json:"rules" nullable:"false"`
	ProductIDs     []int64          `json:"product_ids" nullable:"false"`
}

// InventoryLocationItem represents one warehouse / bonded vault node.
type InventoryLocationItem struct {
	ID                 int64  `json:"id"`
	Code               string `json:"code"`
	Name               string `json:"name"`
	Country            string `json:"country"`
	IsPrimary          bool   `json:"is_primary"`
	ChannelSyncEnabled bool   `json:"channel_sync_enabled"`
	IsActive           bool   `json:"is_active"`
}

// InventoryMovementItem logs an immutable stock ledger delta.
type InventoryMovementItem struct {
	ID            int64     `json:"id"`
	SKUID         int64     `json:"sku_id"`
	SKUCode       string    `json:"sku_code"`
	LocationCode  string    `json:"location_code"`
	MovementType  string    `json:"movement_type"`
	DeltaQty      int32     `json:"delta_qty"`
	StockAfter    int32     `json:"stock_after"`
	ReferenceCode string    `json:"reference_code"`
	Actor         string    `json:"actor"`
	Reason        string    `json:"reason"`
	CreatedAt     time.Time `json:"created_at"`
}

// PurchaseOrderLine represents one SKU line inside a supplier PO.
type PurchaseOrderLine struct {
	ID               int64  `json:"id"`
	SKUID            int64  `json:"sku_id"`
	SKUCode          string `json:"sku_code"`
	ProductTitle     string `json:"product_title"`
	OrderedQty       int32  `json:"ordered_qty"`
	ReceivedQty      int32  `json:"received_qty"`
	UnitCostCHFCents int64  `json:"unit_cost_chf_cents"`
}

// PurchaseOrderSummary represents one incoming supplier purchase order.
type PurchaseOrderSummary struct {
	ID                int64               `json:"id"`
	PONumber          string              `json:"po_number"`
	SupplierName      string              `json:"supplier_name"`
	LocationCode      string              `json:"location_code"`
	Status            string              `json:"status"`
	TotalCostCHFCents int64               `json:"total_cost_chf_cents"`
	ExpectedAt        *time.Time          `json:"expected_at,omitempty"`
	ReceivedAt        *time.Time          `json:"received_at,omitempty"`
	Notes             string              `json:"notes"`
	Items             []PurchaseOrderLine `json:"items" nullable:"false"`
	CreatedAt         time.Time           `json:"created_at"`
}

// CreatePOInput creates a supplier purchase order.
type CreatePOInput struct {
	SupplierName string `json:"supplier_name" minLength:"2" maxLength:"120"`
	LocationCode string `json:"location_code" default:"GENEVA_BONDED"`
	SKUID        int64  `json:"sku_id" minimum:"1"`
	OrderedQty   int32  `json:"ordered_qty" minimum:"1" maximum:"10000"`
	Notes        string `json:"notes" maxLength:"300"`
}

// InventoryTransferItem records a warehouse stock transfer.
type InventoryTransferItem struct {
	ID               int64     `json:"id"`
	TransferNumber   string    `json:"transfer_number"`
	SKUID            int64     `json:"sku_id"`
	SKUCode          string    `json:"sku_code"`
	FromLocationCode string    `json:"from_location_code"`
	ToLocationCode   string    `json:"to_location_code"`
	Quantity         int32     `json:"quantity"`
	Status           string    `json:"status"`
	Notes            string    `json:"notes"`
	CreatedAt        time.Time `json:"created_at"`
}

// CreateTransferInput logs a warehouse allocation transfer.
type CreateTransferInput struct {
	SKUID            int64  `json:"sku_id" minimum:"1"`
	FromLocationCode string `json:"from_location_code" minLength:"2"`
	ToLocationCode   string `json:"to_location_code" minLength:"2"`
	Quantity         int32  `json:"quantity" minimum:"1"`
	Notes            string `json:"notes" maxLength:"240"`
}

// StocktakeInput sets the physical counted inventory for a SKU and writes a movement audit row.
type StocktakeInput struct {
	SKUID        int64  `json:"sku_id" minimum:"1"`
	LocationCode string `json:"location_code" default:"GENEVA_BONDED"`
	CountedQty   int32  `json:"counted_qty" minimum:"0"`
	Reason       string `json:"reason" minLength:"2" maxLength:"240"`
}

// InventoryOverviewResult aggregates locations, POs, transfers, and movement logs.
type InventoryOverviewResult struct {
	Balances  []WarehouseBalance      `json:"balances" nullable:"false"`
	Locations []InventoryLocationItem `json:"locations" nullable:"false"`
	Movements []InventoryMovementItem `json:"movements" nullable:"false"`
	POs       []PurchaseOrderSummary  `json:"purchase_orders" nullable:"false"`
	Transfers []InventoryTransferItem `json:"transfers" nullable:"false"`
}

// ReturnItem represents an order RMA refund or exchange ticket.
type ReturnItem struct {
	ID             int64     `json:"id"`
	ReturnNumber   string    `json:"return_number"`
	OrderID        int64     `json:"order_id"`
	OrderNumber    string    `json:"order_number"`
	CustomerEmail  string    `json:"customer_email"`
	ReturnType     string    `json:"return_type"`
	Reason         string    `json:"reason"`
	Status         string    `json:"status"`
	RefundMinor    int64     `json:"refund_minor"`
	RefundCNYMinor int64     `json:"refund_cny_minor" doc:"Refund amount in CNY fen"`
	Currency       string    `json:"currency"`
	RestockItems   bool      `json:"restock_items"`
	AdminNote      string    `json:"admin_note"`
	CreatedAt      time.Time `json:"created_at"`
}

// UpdateReturnInput approves, completes, or rejects an RMA ticket.
type UpdateReturnInput struct {
	Status       string `json:"status" enum:"requested,approved,completed,rejected"`
	RestockItems bool   `json:"restock_items"`
	AdminNote    string `json:"admin_note" maxLength:"300"`
}

// CustomerSummary lists CRM members/buyers, lifetime spend, and bound agent info.
type CustomerSummary struct {
	ID                int64     `json:"id"`
	Email             string    `json:"email"`
	FullName          string    `json:"full_name"`
	Phone             string    `json:"phone"`
	DefaultCountry    string    `json:"default_country"`
	DefaultState      string    `json:"default_state"`
	DefaultCity       string    `json:"default_city"`
	Tags              []string  `json:"tags" nullable:"false"`
	Notes             string    `json:"notes"`
	AssignedAgentID   int64     `json:"assigned_agent_id"`
	AssignedAgentCode string    `json:"assigned_agent_code"`
	AssignedAgentName string    `json:"assigned_agent_name"`
	ReferredByCode    string    `json:"referred_by_code"`
	MarketingOptIn    bool      `json:"marketing_opt_in"`
	IsActive          bool      `json:"is_active"`
	OrdersCount       int64     `json:"orders_count"`
	LifetimeCHFCents  int64     `json:"lifetime_chf_cents"`
	LifetimeCNYMinor  int64     `json:"lifetime_cny_minor" doc:"Amount in CNY fen"`
	CreatedAt         time.Time `json:"created_at"`
}

// CustomerOrderMini summarizes one order in Customer 360.
type CustomerOrderMini struct {
	ID              int64     `json:"id"`
	OrderNumber     string    `json:"order_number"`
	Status          string    `json:"status"`
	ShippingCountry string    `json:"shipping_country"`
	ShippingCity    string    `json:"shipping_city"`
	DisplayCurrency string    `json:"display_currency"`
	TotalMinor      int64     `json:"total_minor"`
	TrackingNumber  string    `json:"tracking_number"`
	ReferralCode    string    `json:"referral_code"`
	DiscountCode    string    `json:"discount_code"`
	CreatedAt       time.Time `json:"created_at"`
}

// CustomerDetail provides full CRM profile plus order history.
type CustomerDetail struct {
	Customer CustomerSummary     `json:"customer"`
	Orders   []CustomerOrderMini `json:"orders" nullable:"false"`
}

// UpdateCustomerCRMInput updates customer CRM tags, notes, bound agent, and active status.
type UpdateCustomerCRMInput struct {
	Tags            []string `json:"tags" nullable:"false"`
	Notes           string   `json:"notes" maxLength:"1000"`
	AssignedAgentID *int64   `json:"assigned_agent_id,omitempty"`
	IsActive        bool     `json:"is_active"`
}

// DiscountItem represents a Shopify discount rule / coupon code.
type DiscountItem struct {
	ID               int64     `json:"id"`
	Code             string    `json:"code"`
	Title            string    `json:"title"`
	DiscountType     string    `json:"discount_type"`
	ValueInt         int64     `json:"value_int"`
	MinOrderCHFCents int64     `json:"min_order_chf_cents"`
	MaxUses          int32     `json:"max_uses"`
	UsedCount        int32     `json:"used_count"`
	IsAutomatic      bool      `json:"is_automatic"`
	Status           string    `json:"status"`
	CreatedAt        time.Time `json:"created_at"`
}

// UpsertDiscountInput creates or updates a promotional coupon or automatic discount.
type UpsertDiscountInput struct {
	Code             string `json:"code" minLength:"2" maxLength:"40"`
	Title            string `json:"title" minLength:"2" maxLength:"120"`
	DiscountType     string `json:"discount_type" enum:"percentage_bps,fixed_chf_cents,free_shipping"`
	ValueInt         int64  `json:"value_int" minimum:"0"`
	MinOrderCHFCents int64  `json:"min_order_chf_cents" minimum:"0"`
	MaxUses          int32  `json:"max_uses" minimum:"0"`
	IsAutomatic      bool   `json:"is_automatic"`
	Status           string `json:"status" enum:"active,disabled" default:"active"`
}

// CampaignItem represents a marketing campaign tracked via UTM & sales channel.
type CampaignItem struct {
	ID                        int64     `json:"id"`
	Name                      string    `json:"name"`
	ChannelCode               string    `json:"channel_code"`
	DiscountCode              string    `json:"discount_code"`
	UTMCampaign               string    `json:"utm_campaign"`
	Status                    string    `json:"status"`
	BudgetCHFCents            int64     `json:"budget_chf_cents"`
	AttributedOrders          int32     `json:"attributed_orders"`
	AttributedRevenueCHFCents int64     `json:"attributed_revenue_chf_cents"`
	AttributedRevenueCNYMinor int64     `json:"attributed_revenue_cny_minor" doc:"Amount in CNY fen"`
	BannerTitle               string    `json:"banner_title"`
	CreatedAt                 time.Time `json:"created_at"`
}

// UpsertCampaignInput creates or updates a marketing campaign.
type UpsertCampaignInput struct {
	Name           string `json:"name" minLength:"2" maxLength:"120"`
	ChannelCode    string `json:"channel_code" default:"online_store"`
	DiscountCode   string `json:"discount_code" maxLength:"40"`
	UTMCampaign    string `json:"utm_campaign" maxLength:"80"`
	Status         string `json:"status" enum:"active,paused,completed" default:"active"`
	BudgetCHFCents int64  `json:"budget_chf_cents" minimum:"0"`
	BannerTitle    string `json:"banner_title" maxLength:"200"`
}

// SalesChannelItem represents a connected online, social, POS, or affiliate channel.
type SalesChannelItem struct {
	ID             int64     `json:"id"`
	Code           string    `json:"code"`
	Name           string    `json:"name"`
	ChannelType    string    `json:"channel_type"`
	IsEnabled      bool      `json:"is_enabled"`
	AutoSyncStock  bool      `json:"auto_sync_stock"`
	CustomUTMParam string    `json:"custom_utm_param"`
	OrdersCount    int32     `json:"orders_count"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// UpdateChannelInput updates sales channel status and stock synchronization settings.
type UpdateChannelInput struct {
	IsEnabled      bool   `json:"is_enabled"`
	AutoSyncStock  bool   `json:"auto_sync_stock"`
	CustomUTMParam string `json:"custom_utm_param" maxLength:"120"`
}

// ListProductsEnhanced returns products filtered by Shopify status & search query.
func (s *Service) ListProductsEnhanced(ctx context.Context, locale, status, query string) ([]EnhancedProductItem, error) {
	if s.pool == nil {
		return make([]EnhancedProductItem, 0), nil
	}
	queries := sqlcgen.New(s.pool)
	rows, err := queries.ListAdminProductsEnhanced(ctx, sqlcgen.ListAdminProductsEnhancedParams{
		Locale: locale,
		Status: strings.TrimSpace(status),
		Query:  strings.TrimSpace(query),
	})
	if err != nil {
		return nil, fmt.Errorf("list enhanced admin products: %w", err)
	}
	out := make([]EnhancedProductItem, 0, len(rows))
	for _, r := range rows {
		tags := r.Tags
		if tags == nil {
			tags = make([]string, 0)
		}
		out = append(out, EnhancedProductItem{
			ID:              r.ID,
			Slug:            r.Slug,
			Brand:           r.Brand,
			Manufacturer:    r.Manufacturer,
			OriginCountry:   strings.TrimSpace(r.OriginCountry),
			Vitola:          r.Vitola,
			RingGauge:       int(r.RingGauge),
			StrengthLevel:   int(r.StrengthLevel),
			AficionadoScore: int(r.AficionadoScore),
			JournalScore:    int(r.JournalScore),
			Title:           r.Title,
			ShortDesc:       r.ShortDescription,
			PrimaryImageKey: r.PrimaryImageKey,
			IsActive:        r.IsActive,
			Status:          r.Status,
			Tags:            tags,
			IsFeatured:      r.IsFeatured,
			IsNewArrival:    r.IsNewArrival,
			SKUCount:        r.SkuCount,
			TotalStock:      r.TotalStock,
			UpdatedAt:       r.UpdatedAt.UTC(),
		})
	}
	return out, nil
}

// CreateProduct creates a parent cigar product, translations, and an initial default SKU atomically.
func (s *Service) CreateProduct(ctx context.Context, in CreateProductInput) (EnhancedProductItem, error) {
	if s.pool == nil {
		return EnhancedProductItem{}, ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return EnhancedProductItem{}, fmt.Errorf("begin create product tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	tags := in.Tags
	if tags == nil {
		tags = make([]string, 0)
	}
	// #nosec G115 -- Bounded by Huma validation rules (0..100 / 0..5).
	prodID, err := qtx.InsertAdminProduct(ctx, sqlcgen.InsertAdminProductParams{
		Slug:             strings.ToLower(strings.TrimSpace(in.Slug)),
		Brand:            strings.TrimSpace(in.Brand),
		Manufacturer:     strings.TrimSpace(in.Manufacturer),
		OriginCountry:    strings.ToUpper(strings.TrimSpace(in.OriginCountry)),
		Vitola:           strings.TrimSpace(in.Vitola),
		LengthMm:         127,
		DiameterTenthsMm: 198,
		RingGauge:        int16(in.RingGauge),
		StrengthLevel:    int16(in.StrengthLevel),
		SmokingDuration:  strings.TrimSpace(in.SmokingDuration),
		WrapperOrigin:    strings.TrimSpace(in.WrapperOrigin),
		BinderOrigin:     strings.TrimSpace(in.BinderOrigin),
		FillerOrigin:     strings.TrimSpace(in.FillerOrigin),
		AficionadoScore:  int16(in.AficionadoScore),
		JournalScore:     int16(in.JournalScore),
		PrimaryImageKey:  strings.TrimSpace(in.PrimaryImageKey),
		GalleryImageKeys: []string{strings.TrimSpace(in.PrimaryImageKey)},
		IsFeatured:       in.IsFeatured,
		IsNewArrival:     in.IsNewArrival,
		Status:           in.Status,
		Tags:             tags,
	})
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return EnhancedProductItem{}, ErrConflict
		}
		return EnhancedProductItem{}, fmt.Errorf("insert admin product: %w", err)
	}

	titleEn := strings.TrimSpace(in.TitleEn)
	if titleEn == "" {
		titleEn = strings.TrimSpace(in.TitleZh)
	}
	for _, tr := range []struct{ locale, title string }{
		{"zh", strings.TrimSpace(in.TitleZh)},
		{"en", titleEn},
	} {
		if trErr := qtx.UpsertProductTranslation(ctx, sqlcgen.UpsertProductTranslationParams{
			ProductID:        prodID,
			Locale:           tr.locale,
			Title:            tr.title,
			ShortDescription: strings.TrimSpace(in.ShortDescZh),
			Description:      strings.TrimSpace(in.DescriptionZh),
			OriginLabel:      strings.TrimSpace(in.OriginLabelZh),
			TerroirLabel:     strings.TrimSpace(in.TerroirLabelZh),
		}); trErr != nil {
			return EnhancedProductItem{}, fmt.Errorf("upsert translation %s: %w", tr.locale, trErr)
		}
	}

	if _, skuErr := qtx.InsertAdminSKU(ctx, sqlcgen.InsertAdminSKUParams{
		ProductID:         prodID,
		SkuCode:           strings.ToUpper(strings.TrimSpace(in.DefaultSKUCode)),
		Barcode:           "",
		PackagingCode:     "box_20",
		SticksCount:       20,
		PackagingLabelZh:  "原装 20 支木盒",
		PackagingLabelEn:  "Box of 20",
		PackagingLabelFr:  "Coffret 20",
		PackagingLabelDe:  "20er Kiste",
		BasePriceChfCents: in.DefaultPriceCHFCent,
		CompareAtChfCents: in.DefaultPriceCHFCent,
		CostChfCents:      (in.DefaultPriceCHFCent * 6) / 10,
		AvailableStock:    in.DefaultStock,
		LowStockThreshold: 5,
		WeightGrams:       620,
		SpecAttributes:    []byte("{}"),
		ImageKey:          strings.TrimSpace(in.PrimaryImageKey),
		GalleryImageKeys:  []string{strings.TrimSpace(in.PrimaryImageKey)},
		ImageWidth:        800,
		ImageHeight:       800,
		IsDefault:         true,
		IsActive:          true,
	}); skuErr != nil {
		return EnhancedProductItem{}, fmt.Errorf("insert initial product sku: %w", skuErr)
	}

	_ = recordAudit(ctx, qtx, "product.created", "product", fmt.Sprintf("%d", prodID), "Created product "+in.Slug, map[string]string{"slug": in.Slug})

	if err := tx.Commit(ctx); err != nil {
		return EnhancedProductItem{}, fmt.Errorf("commit create product: %w", err)
	}

	list, _ := s.ListProductsEnhanced(ctx, "zh", "", in.Slug)
	for _, item := range list {
		if item.ID == prodID {
			return item, nil
		}
	}
	return EnhancedProductItem{ID: prodID, Slug: in.Slug, Title: in.TitleZh, Tags: tags, Status: in.Status}, nil
}

// UpdateProduct updates product attributes, Shopify lifecycle status, and Chinese metadata.
func (s *Service) UpdateProduct(ctx context.Context, productID int64, in UpdateProductInput) (EnhancedProductItem, error) {
	if s.pool == nil {
		return EnhancedProductItem{}, ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return EnhancedProductItem{}, fmt.Errorf("begin update product: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	tags := in.Tags
	if tags == nil {
		tags = make([]string, 0)
	}
	// #nosec G115 -- Validated ring_gauge, strength, and scores.
	if err := qtx.UpdateAdminProduct(ctx, sqlcgen.UpdateAdminProductParams{
		Brand:           strings.TrimSpace(in.Brand),
		Manufacturer:    strings.TrimSpace(in.Manufacturer),
		OriginCountry:   strings.ToUpper(strings.TrimSpace(in.OriginCountry)),
		Vitola:          strings.TrimSpace(in.Vitola),
		RingGauge:       int16(in.RingGauge),
		StrengthLevel:   int16(in.StrengthLevel),
		WrapperOrigin:   strings.TrimSpace(in.WrapperOrigin),
		BinderOrigin:    strings.TrimSpace(in.BinderOrigin),
		FillerOrigin:    strings.TrimSpace(in.FillerOrigin),
		AficionadoScore: int16(in.AficionadoScore),
		JournalScore:    int16(in.JournalScore),
		Status:          in.Status,
		Tags:            tags,
		IsFeatured:      in.IsFeatured,
		IsNewArrival:    in.IsNewArrival,
		ID:              productID,
	}); err != nil {
		return EnhancedProductItem{}, fmt.Errorf("update product %d: %w", productID, err)
	}

	if err := qtx.UpdateProductTranslationSummary(ctx, sqlcgen.UpdateProductTranslationSummaryParams{
		ProductID: productID, Title: strings.TrimSpace(in.TitleZh), ShortDescription: strings.TrimSpace(in.ShortDescZh),
	}); err != nil {
		return EnhancedProductItem{}, fmt.Errorf("update product translation %d: %w", productID, err)
	}

	_ = recordAudit(ctx, qtx, "product.updated", "product", fmt.Sprintf("%d", productID), "Updated product status/tags", map[string]string{"status": in.Status})

	if err := tx.Commit(ctx); err != nil {
		return EnhancedProductItem{}, fmt.Errorf("commit update product: %w", err)
	}

	list, _ := s.ListProductsEnhanced(ctx, "zh", "", "")
	for _, item := range list {
		if item.ID == productID {
			return item, nil
		}
	}
	return EnhancedProductItem{}, ErrNotFound
}

// BulkUpdateProducts executes batch Shopify publish/draft/archive or tag updates.
func (s *Service) BulkUpdateProducts(ctx context.Context, in BulkProductActionInput) error {
	if s.pool == nil {
		return ErrNotFound
	}
	if len(in.ProductIDs) == 0 {
		return ErrInvalidInput
	}
	queries := sqlcgen.New(s.pool)
	switch in.Action {
	case "edit_metadata":
		brand, manufacturer, vitola := strings.TrimSpace(in.Brand), strings.TrimSpace(in.Manufacturer), strings.TrimSpace(in.Vitola)
		if brand == "" && manufacturer == "" && vitola == "" {
			return ErrInvalidInput
		}
		return queries.BulkUpdateProductMetadata(ctx, sqlcgen.BulkUpdateProductMetadataParams{
			Brand: brand, Manufacturer: manufacturer, Vitola: vitola, ProductIds: in.ProductIDs,
		})
	case "publish":
		return queries.BulkUpdateProductStatus(ctx, sqlcgen.BulkUpdateProductStatusParams{Status: "active", ProductIds: in.ProductIDs})
	case "draft":
		return queries.BulkUpdateProductStatus(ctx, sqlcgen.BulkUpdateProductStatusParams{Status: "draft", ProductIds: in.ProductIDs})
	case "archive":
		return queries.BulkUpdateProductStatus(ctx, sqlcgen.BulkUpdateProductStatusParams{Status: "archived", ProductIds: in.ProductIDs})
	case "add_tag":
		tag := strings.TrimSpace(in.Tag)
		if tag == "" {
			return ErrInvalidInput
		}
		return queries.BulkAddProductTag(ctx, sqlcgen.BulkAddProductTagParams{Tag: tag, ProductIds: in.ProductIDs})
	case "remove_tag":
		tag := strings.TrimSpace(in.Tag)
		if tag == "" {
			return ErrInvalidInput
		}
		return queries.BulkRemoveProductTag(ctx, sqlcgen.BulkRemoveProductTagParams{Tag: tag, ProductIds: in.ProductIDs})
	default:
		return ErrInvalidInput
	}
}

// ListAdminCollections returns manual and automated rule-based collections with member IDs.
func (s *Service) ListAdminCollections(ctx context.Context, locale string) ([]CollectionItem, error) {
	if s.pool == nil {
		return make([]CollectionItem, 0), nil
	}
	queries := sqlcgen.New(s.pool)
	rows, err := queries.ListAdminCollections(ctx, locale)
	if err != nil {
		return nil, fmt.Errorf("list admin collections: %w", err)
	}
	out := make([]CollectionItem, 0, len(rows))
	for _, r := range rows {
		var rules []CollectionRule
		if len(r.RulesJson) > 0 {
			_ = json.Unmarshal(r.RulesJson, &rules)
		}
		if rules == nil {
			rules = make([]CollectionRule, 0)
		}
		ids, _ := queries.ListCollectionProductIDs(ctx, r.ID)
		if ids == nil {
			ids = make([]int64, 0)
		}
		out = append(out, CollectionItem{
			ID:             r.ID,
			Slug:           r.Slug,
			Title:          r.Title,
			Description:    r.Description,
			SortOrder:      int(r.SortOrder),
			IsActive:       r.IsActive,
			CollectionType: r.CollectionType,
			RuleMatch:      r.RuleMatch,
			Rules:          rules,
			ProductIDs:     ids,
			ProductCount:   r.ProductCount,
		})
	}
	return out, nil
}

// UpsertCollection saves a collection (create if id==0, update otherwise) and syncs products manually or via smart rules.
func (s *Service) UpsertCollection(ctx context.Context, id int64, in UpsertCollectionInput) (CollectionItem, error) {
	if s.pool == nil {
		return CollectionItem{}, ErrNotFound
	}
	rulesJSON, err := json.Marshal(in.Rules)
	if err != nil {
		return CollectionItem{}, ErrInvalidInput
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return CollectionItem{}, fmt.Errorf("begin upsert collection tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	targetID := id
	if targetID == 0 {
		// #nosec G115 -- Bounded sort order.
		newID, cErr := qtx.InsertAdminCollection(ctx, sqlcgen.InsertAdminCollectionParams{
			Slug:           strings.ToLower(strings.TrimSpace(in.Slug)),
			SortOrder:      int32(in.SortOrder),
			IsActive:       in.IsActive,
			CollectionType: in.CollectionType,
			RuleMatch:      in.RuleMatch,
			RulesJson:      rulesJSON,
		})
		if cErr != nil {
			var pgErr *pgconn.PgError
			if errors.As(cErr, &pgErr) && pgErr.Code == "23505" {
				return CollectionItem{}, ErrConflict
			}
			return CollectionItem{}, fmt.Errorf("insert collection: %w", cErr)
		}
		targetID = newID
	} else {
		// #nosec G115 -- Bounded sort order.
		if uErr := qtx.UpdateAdminCollection(ctx, sqlcgen.UpdateAdminCollectionParams{
			SortOrder:      int32(in.SortOrder),
			IsActive:       in.IsActive,
			CollectionType: in.CollectionType,
			RuleMatch:      in.RuleMatch,
			RulesJson:      rulesJSON,
			ID:             targetID,
		}); uErr != nil {
			return CollectionItem{}, fmt.Errorf("update collection %d: %w", targetID, uErr)
		}
	}

	for _, loc := range []string{"zh", "en"} {
		if tErr := qtx.UpsertCollectionTranslation(ctx, sqlcgen.UpsertCollectionTranslationParams{
			CollectionID: targetID,
			Locale:       loc,
			Title:        strings.TrimSpace(in.TitleZh),
			Description:  strings.TrimSpace(in.DescriptionZh),
		}); tErr != nil {
			return CollectionItem{}, fmt.Errorf("upsert collection translation: %w", tErr)
		}
	}

	matchedIDs := in.ProductIDs
	if in.CollectionType == "automated" {
		matchedIDs = nil
	}

	if err := qtx.ClearCollectionProducts(ctx, targetID); err != nil {
		return CollectionItem{}, fmt.Errorf("clear collection products: %w", err)
	}
	for idx, pid := range matchedIDs {
		// #nosec G115 -- Small product position list.
		if err := qtx.AddCollectionProduct(ctx, sqlcgen.AddCollectionProductParams{
			CollectionID: targetID,
			ProductID:    pid,
			Position:     int32(idx + 1),
		}); err != nil {
			return CollectionItem{}, fmt.Errorf("add collection product %d: %w", pid, err)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return CollectionItem{}, fmt.Errorf("commit collection tx: %w", err)
	}

	cols, _ := s.ListAdminCollections(ctx, "zh")
	for _, c := range cols {
		if c.ID == targetID {
			return c, nil
		}
	}
	return CollectionItem{ID: targetID, Slug: in.Slug, Title: in.TitleZh}, nil
}

// GetInventoryOverview returns bonded warehouse locations, ledger movements, POs, and transfers.
func (s *Service) GetInventoryOverview(ctx context.Context) (InventoryOverviewResult, error) {
	if s.pool == nil {
		return InventoryOverviewResult{
			Locations: make([]InventoryLocationItem, 0),
			Balances:  make([]WarehouseBalance, 0),
			Movements: make([]InventoryMovementItem, 0),
			POs:       make([]PurchaseOrderSummary, 0),
			Transfers: make([]InventoryTransferItem, 0),
		}, nil
	}

	queries := sqlcgen.New(s.pool)
	locRows, err := queries.ListInventoryLocations(ctx)
	if err != nil {
		return InventoryOverviewResult{}, fmt.Errorf("list inventory locations: %w", err)
	}
	mvRows, err := queries.ListInventoryMovements(ctx, 80)
	if err != nil {
		return InventoryOverviewResult{}, fmt.Errorf("list inventory movements: %w", err)
	}
	poRows, err := queries.ListPurchaseOrders(ctx)
	if err != nil {
		return InventoryOverviewResult{}, fmt.Errorf("list purchase orders: %w", err)
	}
	trRows, err := queries.ListInventoryTransfers(ctx)
	if err != nil {
		return InventoryOverviewResult{}, fmt.Errorf("list transfers: %w", err)
	}

	locs := make([]InventoryLocationItem, 0, len(locRows))
	for _, l := range locRows {
		locs = append(locs, InventoryLocationItem{
			ID:                 l.ID,
			Code:               l.Code,
			Name:               l.Name,
			Country:            strings.TrimSpace(l.Country),
			IsPrimary:          l.IsPrimary,
			ChannelSyncEnabled: l.ChannelSyncEnabled,
			IsActive:           l.IsActive,
		})
	}

	mvs := make([]InventoryMovementItem, 0, len(mvRows))
	for _, m := range mvRows {
		mvs = append(mvs, InventoryMovementItem{
			ID:            m.ID,
			SKUID:         m.SkuID,
			SKUCode:       m.SkuCode,
			LocationCode:  m.LocationCode,
			MovementType:  m.MovementType,
			DeltaQty:      m.DeltaQty,
			StockAfter:    m.StockAfter,
			ReferenceCode: m.ReferenceCode,
			Actor:         m.Actor,
			Reason:        m.Reason,
			CreatedAt:     m.CreatedAt.UTC(),
		})
	}

	pos := make([]PurchaseOrderSummary, 0, len(poRows))
	for _, p := range poRows {
		itemRows, _ := queries.ListPurchaseOrderItems(ctx, p.ID)
		lines := make([]PurchaseOrderLine, 0, len(itemRows))
		for _, it := range itemRows {
			lines = append(lines, PurchaseOrderLine{
				ID:               it.ID,
				SKUID:            it.SkuID,
				SKUCode:          it.SkuCode,
				ProductTitle:     it.ProductTitle,
				OrderedQty:       it.OrderedQty,
				ReceivedQty:      it.ReceivedQty,
				UnitCostCHFCents: it.UnitCostChfCents,
			})
		}
		var expPtr, recPtr *time.Time
		if p.ExpectedAt.Valid {
			t := p.ExpectedAt.Time.UTC()
			expPtr = &t
		}
		if p.ReceivedAt.Valid {
			t := p.ReceivedAt.Time.UTC()
			recPtr = &t
		}
		pos = append(pos, PurchaseOrderSummary{
			ID:                p.ID,
			PONumber:          p.PoNumber,
			SupplierName:      p.SupplierName,
			LocationCode:      p.LocationCode,
			Status:            p.Status,
			TotalCostCHFCents: p.TotalCostChfCents,
			ExpectedAt:        expPtr,
			ReceivedAt:        recPtr,
			Notes:             p.Notes,
			Items:             lines,
			CreatedAt:         p.CreatedAt.UTC(),
		})
	}

	transfers := make([]InventoryTransferItem, 0, len(trRows))
	for _, t := range trRows {
		transfers = append(transfers, InventoryTransferItem{
			ID:               t.ID,
			TransferNumber:   t.TransferNumber,
			SKUID:            t.SkuID,
			SKUCode:          t.SkuCode,
			FromLocationCode: t.FromLocationCode,
			ToLocationCode:   t.ToLocationCode,
			Quantity:         t.Quantity,
			Status:           t.Status,
			Notes:            t.Notes,
			CreatedAt:        t.CreatedAt.UTC(),
		})
	}

	balanceRows, err := queries.ListWarehouseSKUQuantity(ctx)
	if err != nil {
		return InventoryOverviewResult{}, fmt.Errorf("list warehouse balances: %w", err)
	}
	balances := make([]WarehouseBalance, 0, len(balanceRows))
	for _, row := range balanceRows {
		balances = append(balances, WarehouseBalance{
			SKUID: row.SkuID, SKUCode: row.SkuCode, LocationCode: row.LocationCode, Quantity: row.Quantity,
		})
	}

	return InventoryOverviewResult{
		Locations: locs,
		Balances:  balances,
		Movements: mvs,
		POs:       pos,
		Transfers: transfers,
	}, nil
}

// CreatePurchaseOrder records a new supplier procurement order for Geneva/Basel stock replenishment.
func (s *Service) CreatePurchaseOrder(ctx context.Context, in CreatePOInput) (PurchaseOrderSummary, error) {
	if s.pool == nil {
		return PurchaseOrderSummary{}, ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return PurchaseOrderSummary{}, fmt.Errorf("begin create po tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	sku, err := qtx.GetAdminSKUByID(ctx, sqlcgen.GetAdminSKUByIDParams{ID: in.SKUID, Locale: "zh"})
	if err != nil {
		return PurchaseOrderSummary{}, ErrNotFound
	}

	poNum := generateRefCode("PO")
	unitCost := sku.CostChfCents
	if unitCost <= 0 {
		unitCost = (sku.BasePriceChfCents * 6) / 10
	}
	totalCost := unitCost * int64(in.OrderedQty)
	expectedAt := time.Now().UTC().Add(7 * 24 * time.Hour)

	poRow, err := qtx.InsertPurchaseOrder(ctx, sqlcgen.InsertPurchaseOrderParams{
		PoNumber:          poNum,
		SupplierName:      strings.TrimSpace(in.SupplierName),
		LocationCode:      strings.TrimSpace(in.LocationCode),
		TotalCostChfCents: totalCost,
		ExpectedAt:        pgtype.Timestamptz{Time: expectedAt, Valid: true},
		Notes:             strings.TrimSpace(in.Notes),
	})
	if err != nil {
		return PurchaseOrderSummary{}, fmt.Errorf("insert purchase order: %w", err)
	}

	lineRow, err := qtx.InsertPurchaseOrderItem(ctx, sqlcgen.InsertPurchaseOrderItemParams{
		PoID:             poRow.ID,
		SkuID:            sku.SkuID,
		SkuCode:          sku.SkuCode,
		ProductTitle:     sku.ProductTitle,
		OrderedQty:       in.OrderedQty,
		UnitCostChfCents: unitCost,
	})
	if err != nil {
		return PurchaseOrderSummary{}, fmt.Errorf("insert purchase order item: %w", err)
	}

	_ = recordAudit(ctx, qtx, "inventory.po_created", "purchase_order", poNum, "Created purchase order "+poNum, map[string]string{"sku_code": sku.SkuCode})

	if err := tx.Commit(ctx); err != nil {
		return PurchaseOrderSummary{}, fmt.Errorf("commit create po: %w", err)
	}

	return PurchaseOrderSummary{
		ID:                poRow.ID,
		PONumber:          poRow.PoNumber,
		SupplierName:      poRow.SupplierName,
		LocationCode:      poRow.LocationCode,
		Status:            poRow.Status,
		TotalCostCHFCents: poRow.TotalCostChfCents,
		Notes:             poRow.Notes,
		Items: []PurchaseOrderLine{{
			ID:               lineRow.ID,
			SKUID:            lineRow.SkuID,
			SKUCode:          lineRow.SkuCode,
			ProductTitle:     lineRow.ProductTitle,
			OrderedQty:       lineRow.OrderedQty,
			ReceivedQty:      lineRow.ReceivedQty,
			UnitCostCHFCents: lineRow.UnitCostChfCents,
		}},
		CreatedAt: poRow.CreatedAt.UTC(),
	}, nil
}

// ReceivePurchaseOrder marks an ordered PO received and atomically increments SKU stock + ledger movements.
func (s *Service) ReceivePurchaseOrder(ctx context.Context, poID int64) (PurchaseOrderSummary, error) {
	if s.pool == nil {
		return PurchaseOrderSummary{}, ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return PurchaseOrderSummary{}, fmt.Errorf("begin receive po tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	po, err := qtx.GetPurchaseOrderForUpdate(ctx, poID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return PurchaseOrderSummary{}, ErrNotFound
		}
		return PurchaseOrderSummary{}, fmt.Errorf("lock po %d: %w", poID, err)
	}
	if po.Status == "received" || po.Status == "cancelled" {
		return PurchaseOrderSummary{}, fmt.Errorf("%w: purchase order already %s", ErrConflict, po.Status)
	}

	items, err := qtx.ListPurchaseOrderItems(ctx, po.ID)
	if err != nil {
		return PurchaseOrderSummary{}, fmt.Errorf("list po items: %w", err)
	}

	for _, it := range items {
		sku, err := qtx.GetAdminSKUByIDForUpdate(ctx, it.SkuID)
		if err != nil {
			return PurchaseOrderSummary{}, fmt.Errorf("lock purchase SKU: %w", err)
		}
		if _, _, err := warehouseChange(ctx, qtx, sku, sqlcgen.InsertInventoryMovementParams{
			LocationCode: po.LocationCode, MovementType: "po_received", DeltaQty: it.OrderedQty,
			ReferenceCode: po.PoNumber, Actor: "super_admin", Reason: "Supplier purchase order received",
		}, nil); err != nil {
			return PurchaseOrderSummary{}, fmt.Errorf("record purchase receipt: %w", err)
		}
		if err := qtx.MarkPurchaseOrderItemReceived(ctx, it.ID); err != nil {
			return PurchaseOrderSummary{}, fmt.Errorf("mark PO item received: %w", err)
		}
	}

	updatedPO, err := qtx.MarkPurchaseOrderReceived(ctx, po.ID)
	if err != nil {
		return PurchaseOrderSummary{}, fmt.Errorf("mark po received: %w", err)
	}

	_ = recordAudit(ctx, qtx, "inventory.po_received", "purchase_order", po.PoNumber, "Received purchase order "+po.PoNumber, map[string]string{"po_number": po.PoNumber})

	if err := tx.Commit(ctx); err != nil {
		return PurchaseOrderSummary{}, fmt.Errorf("commit receive po: %w", err)
	}

	res, _ := s.GetInventoryOverview(ctx)
	for _, p := range res.POs {
		if p.ID == updatedPO.ID {
			return p, nil
		}
	}
	return PurchaseOrderSummary{ID: updatedPO.ID, PONumber: updatedPO.PoNumber, Status: updatedPO.Status, Items: make([]PurchaseOrderLine, 0)}, nil
}

// CreateTransfer records an inter-warehouse inventory transfer plus movement ledger entry.
func (s *Service) CreateTransfer(ctx context.Context, in CreateTransferInput) (InventoryTransferItem, error) {
	if s.pool == nil {
		return InventoryTransferItem{}, ErrNotFound
	}
	if strings.EqualFold(strings.TrimSpace(in.FromLocationCode), strings.TrimSpace(in.ToLocationCode)) {
		return InventoryTransferItem{}, fmt.Errorf("%w: origin and destination warehouse must differ", ErrInvalidInput)
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return InventoryTransferItem{}, fmt.Errorf("begin transfer tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	sku, err := qtx.GetAdminSKUByIDForUpdate(ctx, in.SKUID)
	if err != nil {
		return InventoryTransferItem{}, ErrNotFound
	}

	trNum := generateRefCode("TRF")
	trRow, err := qtx.InsertInventoryTransfer(ctx, sqlcgen.InsertInventoryTransferParams{
		TransferNumber:   trNum,
		SkuID:            sku.ID,
		FromLocationCode: strings.TrimSpace(in.FromLocationCode),
		ToLocationCode:   strings.TrimSpace(in.ToLocationCode),
		Quantity:         in.Quantity,
		Notes:            strings.TrimSpace(in.Notes),
	})
	if err != nil {
		return InventoryTransferItem{}, fmt.Errorf("insert transfer: %w", err)
	}

	movement := sqlcgen.InsertInventoryMovementParams{
		LocationCode: trRow.FromLocationCode, MovementType: "transfer", DeltaQty: -in.Quantity,
		ReferenceCode: trNum, Actor: "super_admin", Reason: "Transfer to " + trRow.ToLocationCode,
	}
	if _, _, err := warehouseChange(ctx, qtx, sku, movement, nil); err != nil {
		return InventoryTransferItem{}, fmt.Errorf("debit origin warehouse: %w", err)
	}
	movement.LocationCode = trRow.ToLocationCode
	movement.DeltaQty = in.Quantity
	movement.Reason = "Transfer from " + trRow.FromLocationCode
	if _, _, err := warehouseChange(ctx, qtx, sku, movement, nil); err != nil {
		return InventoryTransferItem{}, fmt.Errorf("credit destination warehouse: %w", err)
	}

	_ = recordAudit(ctx, qtx, "inventory.transfer", "inventory_transfer", trNum, trNum, map[string]string{"sku_code": sku.SkuCode})

	if err := tx.Commit(ctx); err != nil {
		return InventoryTransferItem{}, fmt.Errorf("commit transfer tx: %w", err)
	}

	return InventoryTransferItem{
		ID:               trRow.ID,
		TransferNumber:   trRow.TransferNumber,
		SKUID:            trRow.SkuID,
		SKUCode:          sku.SkuCode,
		FromLocationCode: trRow.FromLocationCode,
		ToLocationCode:   trRow.ToLocationCode,
		Quantity:         trRow.Quantity,
		Status:           trRow.Status,
		Notes:            trRow.Notes,
		CreatedAt:        trRow.CreatedAt.UTC(),
	}, nil
}

// PerformStocktake reconciles physical warehouse count against database stock and writes a stocktake ledger entry.
func (s *Service) PerformStocktake(ctx context.Context, in StocktakeInput) (InventoryMovementItem, error) {
	if s.pool == nil {
		return InventoryMovementItem{}, ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return InventoryMovementItem{}, fmt.Errorf("begin stocktake tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminSKUByIDForUpdate(ctx, in.SKUID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return InventoryMovementItem{}, ErrNotFound
		}
		return InventoryMovementItem{}, fmt.Errorf("lock sku %d: %w", in.SKUID, err)
	}

	refCode := generateRefCode("CHK")
	location := strings.TrimSpace(in.LocationCode)
	afterStock, delta, err := warehouseChange(ctx, qtx, curr, sqlcgen.InsertInventoryMovementParams{
		LocationCode: location, MovementType: "stocktake", ReferenceCode: refCode,
		Actor: "super_admin", Reason: strings.TrimSpace(in.Reason),
	}, &in.CountedQty)
	if err != nil {
		return InventoryMovementItem{}, fmt.Errorf("record stocktake: %w", err)
	}

	_ = recordAudit(ctx, qtx, "inventory.stocktake", "sku", curr.SkuCode, "Physical stocktake "+curr.SkuCode, map[string]string{"delta": fmt.Sprintf("%d", delta), "after": fmt.Sprintf("%d", afterStock)})

	if err := tx.Commit(ctx); err != nil {
		return InventoryMovementItem{}, fmt.Errorf("commit stocktake tx: %w", err)
	}

	return InventoryMovementItem{
		SKUID:         curr.ID,
		SKUCode:       curr.SkuCode,
		LocationCode:  in.LocationCode,
		MovementType:  "stocktake",
		DeltaQty:      delta,
		StockAfter:    afterStock,
		ReferenceCode: refCode,
		Actor:         "super_admin",
		Reason:        in.Reason,
		CreatedAt:     time.Now().UTC(),
	}, nil
}

// ListReturns lists all customer and operator RMA return tickets.
func (s *Service) ListReturns(ctx context.Context) ([]ReturnItem, error) {
	if s.pool == nil {
		return make([]ReturnItem, 0), nil
	}
	queries := sqlcgen.New(s.pool)
	rows, err := queries.ListAdminOrderReturns(ctx)
	if err != nil {
		return nil, fmt.Errorf("list admin returns: %w", err)
	}
	out := make([]ReturnItem, 0, len(rows))
	for _, r := range rows {
		out = append(out, ReturnItem{
			ID:             r.ID,
			ReturnNumber:   r.ReturnNumber,
			OrderID:        r.OrderID,
			OrderNumber:    r.OrderNumber,
			CustomerEmail:  r.CustomerEmail,
			ReturnType:     r.ReturnType,
			Reason:         r.Reason,
			Status:         r.Status,
			RefundMinor:    r.RefundMinor,
			RefundCNYMinor: r.RefundCnyMinor,
			Currency:       strings.TrimSpace(r.Currency),
			RestockItems:   r.RestockItems,
			AdminNote:      r.AdminNote,
			CreatedAt:      r.CreatedAt.UTC(),
		})
	}
	return out, nil
}

// UpdateReturn processes an RMA ticket, optionally restocking items and transitioning paid/processing orders to refunded.
func (s *Service) UpdateReturn(ctx context.Context, returnID int64, in UpdateReturnInput) (ReturnItem, error) {
	if s.pool == nil {
		return ReturnItem{}, ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return ReturnItem{}, fmt.Errorf("begin update return tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminOrderReturnForUpdate(ctx, returnID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ReturnItem{}, ErrNotFound
		}
		return ReturnItem{}, fmt.Errorf("lock return %d: %w", returnID, err)
	}
	if curr.Status == "completed" || curr.Status == "rejected" {
		return ReturnItem{}, fmt.Errorf("%w: return already finalized as %s", ErrConflict, curr.Status)
	}

	if in.Status == "completed" && curr.Status != "approved" {
		return ReturnItem{}, fmt.Errorf("%w: approve the return before completion", ErrConflict)
	}
	if in.Status == "completed" {
		ord, err := qtx.GetOrderByNumberForUpdate(ctx, curr.OrderNumber)
		if err != nil {
			return ReturnItem{}, fmt.Errorf("lock return order: %w", err)
		}
		if err := order.ValidateTransition(ord.Status, order.StatusRefunded); err != nil {
			return ReturnItem{}, fmt.Errorf("%w: %w", ErrConflict, err)
		}
	}

	updated, err := qtx.UpdateAdminOrderReturn(ctx, sqlcgen.UpdateAdminOrderReturnParams{
		Status:       in.Status,
		AdminNote:    strings.TrimSpace(in.AdminNote),
		RestockItems: in.RestockItems,
		ID:           curr.ID,
	})
	if err != nil {
		return ReturnItem{}, fmt.Errorf("update return %d: %w", curr.ID, err)
	}

	if in.Status == "completed" {
		if in.RestockItems {
			items, iErr := qtx.ListOrderItemsByOrderID(ctx, curr.OrderID)
			if iErr != nil {
				return ReturnItem{}, fmt.Errorf("list items for restock: %w", iErr)
			}
			for _, it := range items {
				afterStock, rErr := qtx.RestoreSKUStockReturning(ctx, sqlcgen.RestoreSKUStockReturningParams{
					Qty:   it.TotalUnits,
					SkuID: it.SkuID,
				})
				if rErr != nil {
					return ReturnItem{}, fmt.Errorf("restock sku %d: %w", it.SkuID, rErr)
				}
				if err := qtx.InsertInventoryMovement(ctx, sqlcgen.InsertInventoryMovementParams{
					SkuID:         it.SkuID,
					LocationCode:  "GENEVA_BONDED",
					MovementType:  "return_restock",
					DeltaQty:      it.TotalUnits,
					StockAfter:    afterStock,
					ReferenceCode: curr.ReturnNumber,
					Actor:         "super_admin",
					Reason:        "Restocked from completed RMA " + curr.ReturnNumber,
				}); err != nil {
					return ReturnItem{}, fmt.Errorf("record return restock: %w", err)
				}
			}
		}

		if curr.ReturnType == "refund" {
			if err := qtx.UpdateOrderStatus(ctx, sqlcgen.UpdateOrderStatusParams{
				Status: order.StatusRefunded,
				ID:     curr.OrderID,
			}); err != nil {
				return ReturnItem{}, fmt.Errorf("mark order refunded: %w", err)
			}
			if err := qtx.UpdateCommissionsStatusByOrder(ctx, sqlcgen.UpdateCommissionsStatusByOrderParams{
				OrderID: curr.OrderID,
				Status:  "cancelled",
			}); err != nil {
				return ReturnItem{}, fmt.Errorf("cancel refunded commissions: %w", err)
			}
		}
	}

	_ = recordAudit(ctx, qtx, "return.updated", "order_return", curr.ReturnNumber, fmt.Sprintf("RMA %s -> %s", curr.ReturnNumber, in.Status), map[string]string{"order_number": curr.OrderNumber})

	if err := tx.Commit(ctx); err != nil {
		return ReturnItem{}, fmt.Errorf("commit update return: %w", err)
	}

	return ReturnItem{
		ID:             updated.ID,
		ReturnNumber:   updated.ReturnNumber,
		OrderID:        updated.OrderID,
		OrderNumber:    updated.OrderNumber,
		CustomerEmail:  updated.CustomerEmail,
		ReturnType:     updated.ReturnType,
		Reason:         updated.Reason,
		Status:         updated.Status,
		RefundMinor:    updated.RefundMinor,
		RefundCNYMinor: updated.RefundCnyMinor,
		Currency:       strings.TrimSpace(updated.Currency),
		RestockItems:   updated.RestockItems,
		AdminNote:      updated.AdminNote,
		CreatedAt:      updated.CreatedAt.UTC(),
	}, nil
}

// ListCustomers lists CRM member records with aggregated repeat order spend and partner binding.
func (s *Service) ListCustomers(ctx context.Context, query string) ([]CustomerSummary, error) {
	if s.pool == nil {
		return make([]CustomerSummary, 0), nil
	}
	queries := sqlcgen.New(s.pool)
	rows, err := queries.ListAdminCustomers(ctx, strings.TrimSpace(query))
	if err != nil {
		return nil, fmt.Errorf("list admin customers: %w", err)
	}
	out := make([]CustomerSummary, 0, len(rows))
	for _, r := range rows {
		tags := r.Tags
		if tags == nil {
			tags = make([]string, 0)
		}
		var agID int64
		if r.AssignedAgentID != nil {
			agID = *r.AssignedAgentID
		}
		out = append(out, CustomerSummary{
			ID:                r.ID,
			Email:             r.Email,
			FullName:          r.FullName,
			Phone:             r.Phone,
			DefaultCountry:    strings.TrimSpace(r.DefaultCountry),
			DefaultState:      r.DefaultState,
			DefaultCity:       r.DefaultCity,
			Tags:              tags,
			Notes:             r.Notes,
			AssignedAgentID:   agID,
			AssignedAgentCode: r.AssignedAgentCode,
			AssignedAgentName: r.AssignedAgentName,
			ReferredByCode:    r.ReferredByCode,
			MarketingOptIn:    r.MarketingOptIn,
			IsActive:          r.IsActive,
			OrdersCount:       r.OrdersCount,
			LifetimeCHFCents:  r.LifetimeChfCents,
			LifetimeCNYMinor:  r.LifetimeCnyMinor,
			CreatedAt:         r.CreatedAt.UTC(),
		})
	}
	return out, nil
}

// GetCustomerDetail loads customer CRM fields plus complete order history.
func (s *Service) GetCustomerDetail(ctx context.Context, customerID int64) (CustomerDetail, error) {
	if s.pool == nil {
		return CustomerDetail{}, ErrNotFound
	}
	queries := sqlcgen.New(s.pool)
	row, err := queries.GetAdminCustomerByID(ctx, customerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CustomerDetail{}, ErrNotFound
		}
		return CustomerDetail{}, fmt.Errorf("get customer %d: %w", customerID, err)
	}
	ordRows, err := queries.ListAdminCustomerOrders(ctx, sqlcgen.ListAdminCustomerOrdersParams{
		CustomerID: &row.ID,
		Email:      row.Email,
	})
	if err != nil {
		return CustomerDetail{}, fmt.Errorf("list customer %d orders: %w", customerID, err)
	}

	tags := row.Tags
	if tags == nil {
		tags = make([]string, 0)
	}
	var agID int64
	if row.AssignedAgentID != nil {
		agID = *row.AssignedAgentID
	}

	orders := make([]CustomerOrderMini, 0, len(ordRows))
	for _, o := range ordRows {
		orders = append(orders, CustomerOrderMini{
			ID:              o.ID,
			OrderNumber:     o.OrderNumber,
			Status:          o.Status,
			ShippingCountry: strings.TrimSpace(o.ShippingCountry),
			ShippingCity:    o.ShippingCity,
			DisplayCurrency: strings.TrimSpace(o.DisplayCurrency),
			TotalMinor:      o.TotalMinor,
			TrackingNumber:  o.TrackingNumber,
			ReferralCode:    o.ReferralCode,
			DiscountCode:    o.DiscountCode,
			CreatedAt:       o.CreatedAt.UTC(),
		})
	}

	return CustomerDetail{
		Customer: CustomerSummary{
			ID:                row.ID,
			Email:             row.Email,
			FullName:          row.FullName,
			Phone:             row.Phone,
			DefaultCountry:    strings.TrimSpace(row.DefaultCountry),
			DefaultState:      row.DefaultState,
			DefaultCity:       row.DefaultCity,
			Tags:              tags,
			Notes:             row.Notes,
			AssignedAgentID:   agID,
			AssignedAgentCode: row.AssignedAgentCode,
			AssignedAgentName: row.AssignedAgentName,
			ReferredByCode:    row.ReferredByCode,
			MarketingOptIn:    row.MarketingOptIn,
			IsActive:          row.IsActive,
			OrdersCount:       int64(len(orders)),
			CreatedAt:         row.CreatedAt.UTC(),
		},
		Orders: orders,
	}, nil
}

// UpdateCustomerCRM saves tags, internal notes, and permanent partner assignment.
func (s *Service) UpdateCustomerCRM(ctx context.Context, customerID int64, in UpdateCustomerCRMInput) (CustomerDetail, error) {
	if s.pool == nil {
		return CustomerDetail{}, ErrNotFound
	}
	queries := sqlcgen.New(s.pool)
	tags := in.Tags
	if tags == nil {
		tags = make([]string, 0)
	}
	var agID *int64
	if in.AssignedAgentID != nil && *in.AssignedAgentID > 0 {
		val := *in.AssignedAgentID
		agID = &val
	}
	if _, err := queries.UpdateAdminCustomerCRM(ctx, sqlcgen.UpdateAdminCustomerCRMParams{
		Tags:            tags,
		Notes:           strings.TrimSpace(in.Notes),
		AssignedAgentID: agID,
		IsActive:        in.IsActive,
		ID:              customerID,
	}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CustomerDetail{}, ErrNotFound
		}
		return CustomerDetail{}, fmt.Errorf("update customer crm %d: %w", customerID, err)
	}
	_ = queries.InsertAuditLog(ctx, sqlcgen.InsertAuditLogParams{
		Actor:      "super_admin",
		Action:     "customer.updated",
		EntityType: "customer",
		EntityID:   fmt.Sprintf("%d", customerID),
		Summary:    "Updated customer CRM notes and agent assignment",
		Metadata:   []byte("{}"),
	})
	return s.GetCustomerDetail(ctx, customerID)
}

// ListDiscounts lists configured storefront promo codes.
func (s *Service) ListDiscounts(ctx context.Context) ([]DiscountItem, error) {
	if s.pool == nil {
		return make([]DiscountItem, 0), nil
	}
	queries := sqlcgen.New(s.pool)
	rows, err := queries.ListAdminDiscounts(ctx)
	if err != nil {
		return nil, fmt.Errorf("list admin discounts: %w", err)
	}
	out := make([]DiscountItem, 0, len(rows))
	for _, r := range rows {
		out = append(out, DiscountItem{
			ID:               r.ID,
			Code:             r.Code,
			Title:            r.Title,
			DiscountType:     r.DiscountType,
			ValueInt:         r.ValueInt,
			MinOrderCHFCents: r.MinOrderChfCents,
			MaxUses:          r.MaxUses,
			UsedCount:        r.UsedCount,
			IsAutomatic:      r.IsAutomatic,
			Status:           r.Status,
			CreatedAt:        r.CreatedAt.UTC(),
		})
	}
	return out, nil
}

// UpsertDiscount creates or updates a discount code.
func (s *Service) UpsertDiscount(ctx context.Context, id int64, in UpsertDiscountInput) (DiscountItem, error) {
	if in.DiscountType == "percentage_bps" && in.ValueInt > 10000 {
		return DiscountItem{}, ErrInvalidInput
	}
	if s.pool == nil {
		return DiscountItem{}, ErrNotFound
	}
	queries := sqlcgen.New(s.pool)
	if id == 0 {
		r, err := queries.InsertAdminDiscount(ctx, sqlcgen.InsertAdminDiscountParams{
			Code:             strings.ToUpper(strings.TrimSpace(in.Code)),
			Title:            strings.TrimSpace(in.Title),
			DiscountType:     in.DiscountType,
			ValueInt:         in.ValueInt,
			MinOrderChfCents: in.MinOrderCHFCents,
			MaxUses:          in.MaxUses,
			IsAutomatic:      in.IsAutomatic,
			Status:           in.Status,
		})
		if err != nil {
			var pgErr *pgconn.PgError
			if errors.As(err, &pgErr) && pgErr.Code == "23505" {
				return DiscountItem{}, ErrConflict
			}
			return DiscountItem{}, fmt.Errorf("insert discount: %w", err)
		}
		return DiscountItem{
			ID:               r.ID,
			Code:             r.Code,
			Title:            r.Title,
			DiscountType:     r.DiscountType,
			ValueInt:         r.ValueInt,
			MinOrderCHFCents: r.MinOrderChfCents,
			MaxUses:          r.MaxUses,
			UsedCount:        r.UsedCount,
			IsAutomatic:      r.IsAutomatic,
			Status:           r.Status,
			CreatedAt:        r.CreatedAt.UTC(),
		}, nil
	}

	r, err := queries.UpdateAdminDiscount(ctx, sqlcgen.UpdateAdminDiscountParams{
		Code:             in.Code,
		Title:            strings.TrimSpace(in.Title),
		DiscountType:     in.DiscountType,
		ValueInt:         in.ValueInt,
		MinOrderChfCents: in.MinOrderCHFCents,
		MaxUses:          in.MaxUses,
		IsAutomatic:      in.IsAutomatic,
		Status:           in.Status,
		ID:               id,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return DiscountItem{}, ErrNotFound
		}
		return DiscountItem{}, fmt.Errorf("update discount %d: %w", id, err)
	}
	return DiscountItem{
		ID:               r.ID,
		Code:             r.Code,
		Title:            r.Title,
		DiscountType:     r.DiscountType,
		ValueInt:         r.ValueInt,
		MinOrderCHFCents: r.MinOrderChfCents,
		MaxUses:          r.MaxUses,
		UsedCount:        r.UsedCount,
		IsAutomatic:      r.IsAutomatic,
		Status:           r.Status,
		CreatedAt:        r.CreatedAt.UTC(),
	}, nil
}

// DeleteDiscount removes a discount rule by ID.
func (s *Service) DeleteDiscount(ctx context.Context, id int64) error {
	if s.pool == nil {
		return ErrNotFound
	}
	return sqlcgen.New(s.pool).DeleteAdminDiscount(ctx, id)
}

// ListCampaigns lists marketing campaigns.
func (s *Service) ListCampaigns(ctx context.Context) ([]CampaignItem, error) {
	if s.pool == nil {
		return make([]CampaignItem, 0), nil
	}
	rows, err := sqlcgen.New(s.pool).ListMarketingCampaigns(ctx)
	if err != nil {
		return nil, fmt.Errorf("list campaigns: %w", err)
	}
	out := make([]CampaignItem, 0, len(rows))
	for _, r := range rows {
		out = append(out, CampaignItem{
			ID:                        r.ID,
			Name:                      r.Name,
			ChannelCode:               r.ChannelCode,
			DiscountCode:              r.DiscountCode,
			UTMCampaign:               r.UtmCampaign,
			Status:                    r.Status,
			BudgetCHFCents:            r.BudgetChfCents,
			AttributedOrders:          r.AttributedOrders,
			AttributedRevenueCHFCents: r.AttributedRevenueChfCents,
			AttributedRevenueCNYMinor: r.AttributedRevenueCnyMinor,
			BannerTitle:               r.BannerTitle,
			CreatedAt:                 r.CreatedAt.UTC(),
		})
	}
	return out, nil
}

// UpsertCampaign creates or updates a marketing campaign.
func (s *Service) UpsertCampaign(ctx context.Context, id int64, in UpsertCampaignInput) (CampaignItem, error) {
	if s.pool == nil {
		return CampaignItem{}, ErrNotFound
	}
	queries := sqlcgen.New(s.pool)
	if id == 0 {
		r, err := queries.InsertMarketingCampaign(ctx, sqlcgen.InsertMarketingCampaignParams{
			Name:           strings.TrimSpace(in.Name),
			ChannelCode:    strings.TrimSpace(in.ChannelCode),
			DiscountCode:   strings.ToUpper(strings.TrimSpace(in.DiscountCode)),
			UtmCampaign:    strings.TrimSpace(in.UTMCampaign),
			Status:         in.Status,
			BudgetChfCents: in.BudgetCHFCents,
			BannerTitle:    strings.TrimSpace(in.BannerTitle),
		})
		if err != nil {
			return CampaignItem{}, fmt.Errorf("insert campaign: %w", err)
		}
		return CampaignItem{
			ID:                        r.ID,
			Name:                      r.Name,
			ChannelCode:               r.ChannelCode,
			DiscountCode:              r.DiscountCode,
			UTMCampaign:               r.UtmCampaign,
			Status:                    r.Status,
			BudgetCHFCents:            r.BudgetChfCents,
			AttributedOrders:          r.AttributedOrders,
			AttributedRevenueCHFCents: r.AttributedRevenueChfCents,
			AttributedRevenueCNYMinor: r.AttributedRevenueCnyMinor,
			BannerTitle:               r.BannerTitle,
			CreatedAt:                 r.CreatedAt.UTC(),
		}, nil
	}

	r, err := queries.UpdateMarketingCampaign(ctx, sqlcgen.UpdateMarketingCampaignParams{
		Name:           strings.TrimSpace(in.Name),
		ChannelCode:    strings.TrimSpace(in.ChannelCode),
		DiscountCode:   strings.TrimSpace(in.DiscountCode),
		UtmCampaign:    strings.TrimSpace(in.UTMCampaign),
		Status:         in.Status,
		BudgetChfCents: in.BudgetCHFCents,
		BannerTitle:    strings.TrimSpace(in.BannerTitle),
		ID:             id,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CampaignItem{}, ErrNotFound
		}
		return CampaignItem{}, fmt.Errorf("update campaign %d: %w", id, err)
	}
	return CampaignItem{
		ID:                        r.ID,
		Name:                      r.Name,
		ChannelCode:               r.ChannelCode,
		DiscountCode:              r.DiscountCode,
		UTMCampaign:               r.UtmCampaign,
		Status:                    r.Status,
		BudgetCHFCents:            r.BudgetChfCents,
		AttributedOrders:          r.AttributedOrders,
		AttributedRevenueCHFCents: r.AttributedRevenueChfCents,
		AttributedRevenueCNYMinor: r.AttributedRevenueCnyMinor,
		BannerTitle:               r.BannerTitle,
		CreatedAt:                 r.CreatedAt.UTC(),
	}, nil
}

// GetStorefrontSettings retrieves theme appearance and section toggle configuration.
func (s *Service) GetStorefrontSettings(ctx context.Context) (store.ThemeSettings, error) {
	if s.pool == nil {
		return store.ThemeSettings{
			ThemePreset:    "classic_navy_gold",
			AccentGoldHex:  "#dcba83",
			ShowQuickStrip: true,
			ShowEditorial:  true,
			ShowReviews:    true,
			ShowJournal:    true,
		}, nil
	}
	row, err := sqlcgen.New(s.pool).GetStoreThemeSettings(ctx)
	if err != nil {
		return store.ThemeSettings{}, fmt.Errorf("get store theme settings: %w", err)
	}
	return store.ThemeSettings{
		ThemePreset:          row.ThemePreset,
		TopbarZh:             row.TopbarZh,
		TopbarEn:             row.TopbarEn,
		HeroHeadlineOverride: row.HeroHeadlineOverride,
		AccentGoldHex:        row.AccentGoldHex,
		ShowQuickStrip:       row.ShowQuickStrip,
		ShowEditorial:        row.ShowEditorial,
		ShowReviews:          row.ShowReviews,
		ShowJournal:          row.ShowJournal,
	}, nil
}

// UpdateStorefrontSettings updates storefront appearance preset, announcements, and section visibility.
func (s *Service) UpdateStorefrontSettings(ctx context.Context, in store.ThemeSettings) (store.ThemeSettings, error) {
	if s.pool == nil {
		return in, nil
	}
	row, err := sqlcgen.New(s.pool).UpdateStoreThemeSettings(ctx, sqlcgen.UpdateStoreThemeSettingsParams{
		ThemePreset:          strings.TrimSpace(in.ThemePreset),
		TopbarZh:             strings.TrimSpace(in.TopbarZh),
		TopbarEn:             strings.TrimSpace(in.TopbarEn),
		HeroHeadlineOverride: strings.TrimSpace(in.HeroHeadlineOverride),
		AccentGoldHex:        strings.TrimSpace(in.AccentGoldHex),
		ShowQuickStrip:       in.ShowQuickStrip,
		ShowEditorial:        in.ShowEditorial,
		ShowReviews:          in.ShowReviews,
		ShowJournal:          in.ShowJournal,
	})
	if err != nil {
		return store.ThemeSettings{}, fmt.Errorf("update store theme settings: %w", err)
	}
	return store.ThemeSettings{
		ThemePreset:          row.ThemePreset,
		TopbarZh:             row.TopbarZh,
		TopbarEn:             row.TopbarEn,
		HeroHeadlineOverride: row.HeroHeadlineOverride,
		AccentGoldHex:        row.AccentGoldHex,
		ShowQuickStrip:       row.ShowQuickStrip,
		ShowEditorial:        row.ShowEditorial,
		ShowReviews:          row.ShowReviews,
		ShowJournal:          row.ShowJournal,
	}, nil
}

// ListChannels lists enabled and paused sales channels.
func (s *Service) ListChannels(ctx context.Context) ([]SalesChannelItem, error) {
	if s.pool == nil {
		return make([]SalesChannelItem, 0), nil
	}
	rows, err := sqlcgen.New(s.pool).ListSalesChannels(ctx)
	if err != nil {
		return nil, fmt.Errorf("list channels: %w", err)
	}
	out := make([]SalesChannelItem, 0, len(rows))
	for _, r := range rows {
		out = append(out, SalesChannelItem{
			ID:             r.ID,
			Code:           r.Code,
			Name:           r.Name,
			ChannelType:    r.ChannelType,
			IsEnabled:      r.IsEnabled,
			AutoSyncStock:  r.AutoSyncStock,
			CustomUTMParam: r.CustomUtmParam,
			OrdersCount:    r.OrdersCount,
			UpdatedAt:      r.UpdatedAt.UTC(),
		})
	}
	return out, nil
}

// UpdateChannel toggles channel status, stock sync flag, or UTM param.
func (s *Service) UpdateChannel(ctx context.Context, code string, in UpdateChannelInput) (SalesChannelItem, error) {
	if s.pool == nil {
		return SalesChannelItem{}, ErrNotFound
	}
	r, err := sqlcgen.New(s.pool).UpdateSalesChannel(ctx, sqlcgen.UpdateSalesChannelParams{
		IsEnabled:      in.IsEnabled,
		AutoSyncStock:  in.AutoSyncStock,
		CustomUtmParam: strings.TrimSpace(in.CustomUTMParam),
		Code:           strings.TrimSpace(code),
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return SalesChannelItem{}, ErrNotFound
		}
		return SalesChannelItem{}, fmt.Errorf("update channel %s: %w", code, err)
	}
	return SalesChannelItem{
		ID:             r.ID,
		Code:           r.Code,
		Name:           r.Name,
		ChannelType:    r.ChannelType,
		IsEnabled:      r.IsEnabled,
		AutoSyncStock:  r.AutoSyncStock,
		CustomUTMParam: r.CustomUtmParam,
		OrdersCount:    r.OrdersCount,
		UpdatedAt:      r.UpdatedAt.UTC(),
	}, nil
}

func generateRefCode(prefix string) string {
	buf := make([]byte, 3)
	_, _ = rand.Read(buf)
	return fmt.Sprintf("%s-%s-%s", prefix, time.Now().UTC().Format("20060102"), strings.ToUpper(hex.EncodeToString(buf)))
}
