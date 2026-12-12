package order

import (
	"cmp"
	"context"
	"crypto/rand"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"

	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/modules/pricing"
	"github.com/king-cigar/backend/internal/platform/events"
	"github.com/king-cigar/backend/internal/platform/i18n"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// EventPublisher emits order lifecycle updates to live subscribers.
type EventPublisher interface {
	Publish(ev events.OrderEvent)
}

const orderReservationTTL = 30 * time.Minute

var (
	// ErrNotFound indicates the requested order does not exist or does not match the caller email.
	ErrNotFound = errors.New("order not found")
	// ErrInvalidInput indicates request items or shipping details failed domain validation.
	ErrInvalidInput = errors.New("invalid order input")
	// ErrInsufficientStock indicates requested unit count exceeds available SKU stock.
	ErrInsufficientStock = errors.New("insufficient sku stock")
	// ErrIdempotencyRequired indicates Idempotency-Key header is missing.
	ErrIdempotencyRequired = errors.New("idempotency key is required")
	// ErrInvalidOrderState indicates an illegal order state machine transition was attempted.
	ErrInvalidOrderState = errors.New("invalid order state transition")
	// ErrUnsupportedProvider indicates the webhook provider name is unknown.
	ErrUnsupportedProvider = errors.New("unsupported payment provider")
	// ErrQuoteChanged requires the shopper to confirm a fresh quote before reserving.
	ErrQuoteChanged = errors.New("checkout quote changed")
	// ErrDemoDisabled indicates demo payment confirmation is disabled in production.
	ErrDemoDisabled = errors.New("demo payment confirmation is disabled in production")
)

// CartItemInput specifies a SKU, bundle tier (1..5 units), and quantity.
type CartItemInput struct {
	SKUID     int64 `json:"sku_id" minimum:"1" doc:"Target SKU ID"`
	BundleQty int   `json:"bundle_qty" minimum:"1" maximum:"5" default:"1" doc:"Selected bundle tier (1-5 units)"`
	Quantity  int   `json:"quantity" minimum:"1" maximum:"50" doc:"Number of bundles"`
}

// CreateOrderInput carries Chinese Haitao shipping info, fulfillment preferences, and cart items to place an order.
type CreateOrderInput struct {
	QuoteVersion            string          `json:"quote_version" minLength:"64" maxLength:"64" doc:"Confirmed quote fingerprint"`
	ReceiptKey              string          `json:"receipt_key,omitempty" minLength:"36" maxLength:"128" doc:"Random, per-tab secret for recovering this purchase"`
	Locale                  string          `json:"locale" default:"zh" doc:"Storefront BCP-47 locale"`
	Currency                string          `json:"currency" default:"HKD" minLength:"3" maxLength:"3" doc:"ISO-4217 currency code"`
	CustomerEmail           string          `json:"customer_email" format:"email" doc:"Customer email for order tracking & customs notices"`
	CustomerName            string          `json:"customer_name" minLength:"2" maxLength:"120" doc:"Recipient full name"`
	CustomerPhone           string          `json:"customer_phone" minLength:"6" maxLength:"32" doc:"Recipient mobile phone for EMS / SF domestic delivery"`
	Country                 string          `json:"shipping_country" default:"CN" minLength:"2" maxLength:"2" doc:"ISO-3166-1 alpha-2 country code"`
	State                   string          `json:"shipping_state" minLength:"1" maxLength:"80" doc:"Province or state"`
	City                    string          `json:"shipping_city" minLength:"1" maxLength:"80" doc:"Destination city"`
	AddressLine1            string          `json:"shipping_address_line1" minLength:"3" maxLength:"200" doc:"Street address"`
	PostalCode              string          `json:"shipping_postal_code" minLength:"2" maxLength:"32" doc:"Postal / ZIP code"`
	ShippingPreference      string          `json:"shipping_preference" default:"standard_sealed" enum:"standard_sealed,split_parcel,gift_humidified" doc:"Haitao packing & customs clearance preference"`
	OrderNote               string          `json:"order_note" maxLength:"300" doc:"Optional customs / humidor note"`
	DiscountCode            string          `json:"discount_code" maxLength:"40" doc:"Optional promotional coupon code"`
	ReferralCode            string          `json:"referral_code" maxLength:"40" doc:"Optional partner referral code from ?ref="`
	UTMSource               string          `json:"utm_source,omitempty" maxLength:"100" doc:"Sales channel URL source"`
	ChannelCode             string          `json:"channel_code" default:"online_store" maxLength:"40" doc:"Sales channel identifier"`
	AuthenticatedCustomerID int64           `json:"-"`
	Items                   []CartItemInput `json:"items" minItems:"1" maxItems:"25" nullable:"false" doc:"Items to purchase"`
}

// ItemDetail represents a persisted line item frozen at checkout time.
type ItemDetail struct {
	ID                int64  `json:"id" doc:"Order item identifier"`
	SKUID             int64  `json:"sku_id" doc:"Purchased SKU ID"`
	ProductSlug       string `json:"product_slug" doc:"Product slug"`
	ProductTitle      string `json:"product_title" doc:"Snapshotted localized product title"`
	PackagingLabel    string `json:"packaging_label" doc:"Snapshotted packaging label"`
	SticksCount       int    `json:"sticks_count" doc:"Sticks per unit"`
	BundleQty         int    `json:"bundle_qty" doc:"Units per bundle"`
	Quantity          int    `json:"quantity" doc:"Bundle quantity"`
	TotalUnits        int    `json:"total_units" doc:"Total SKU units deducted"`
	UnitPriceMinor    int64  `json:"unit_price_minor" doc:"Unit price snapshot in minor units"`
	BundleSavingMinor int64  `json:"bundle_saving_minor" doc:"Bundle savings snapshot"`
	LineTotalMinor    int64  `json:"line_total_minor" doc:"Line net total snapshot"`
}

// Detail is the full order record with frozen pricing snapshot and line items.
type Detail struct {
	ID                  int64             `json:"id" doc:"Internal order ID"`
	OrderNumber         string            `json:"order_number" doc:"Public order reference (e.g. KC-20261206-A1B2C3)"`
	Status              string            `json:"status" doc:"Current order state"`
	CustomerEmail       string            `json:"customer_email" doc:"Customer email"`
	CustomerName        string            `json:"customer_name" doc:"Recipient name"`
	CustomerPhone       string            `json:"customer_phone" doc:"Recipient mobile phone"`
	ShippingCountry     string            `json:"shipping_country" doc:"ISO-3166-1 alpha-2 country"`
	ShippingState       string            `json:"shipping_state" doc:"Province or state"`
	ShippingCity        string            `json:"shipping_city" doc:"City"`
	ShippingAddress     string            `json:"shipping_address_line1" doc:"Street address"`
	ShippingPostalCode  string            `json:"shipping_postal_code" doc:"Postal code"`
	ShippingPreference  string            `json:"shipping_preference" doc:"Haitao packing & clearance mode"`
	OrderNote           string            `json:"order_note" doc:"Customer order remarks"`
	DisplayCurrency     string            `json:"display_currency" doc:"ISO-4217 currency code"`
	SettlementCurrency  string            `json:"settlement_currency" doc:"ISO-4217 settlement currency code"`
	ExchangeRatePPM     int64             `json:"exchange_rate_ppm" doc:"Exchange rate snapshot in ppm"`
	SubtotalMinor       int64             `json:"subtotal_minor" doc:"Gross subtotal in minor units"`
	BundleDiscountMinor int64             `json:"bundle_discount_minor" doc:"Bundle savings in minor units"`
	TierDiscountMinor   int64             `json:"tier_discount_minor" doc:"Automatic cart tier discount in minor units"`
	ShippingMinor       int64             `json:"shipping_minor" doc:"Shipping fee in minor units"`
	TaxMinor            int64             `json:"tax_minor" doc:"Tax amount in minor units"`
	TotalMinor          int64             `json:"total_minor" doc:"Payable total in minor units"`
	SettlementHKDMinor  int64             `json:"settlement_hkd_minor" doc:"Amount in HKD cents"`
	FreeGiftIncluded    bool              `json:"free_gift_included" doc:"Whether complimentary humidor gift pack is included"`
	PaymentProvider     string            `json:"payment_provider" doc:"Assigned payment provider"`
	PaymentSessionURL   string            `json:"payment_session_url" doc:"Hosted payment or order tracking URL"`
	PaymentContacts     []payment.Contact `json:"payment_contacts" nullable:"false" doc:"Customer service IM entry points for manual payment channels (empty otherwise)"`
	TrackingCarrier     string            `json:"tracking_carrier" doc:"Shipping carrier"`
	TrackingNumber      string            `json:"tracking_number" doc:"Carrier tracking code when shipped"`
	CustomerID          int64             `json:"customer_id" doc:"Linked customer account ID (0 when guest)"`
	AgentID             int64             `json:"agent_id" doc:"Attributed affiliate agent ID (0 when organic)"`
	ReferralCode        string            `json:"referral_code" doc:"Attributed partner referral code"`
	DiscountCode        string            `json:"discount_code" doc:"Applied promotional coupon code"`
	PromoDiscountMinor  int64             `json:"promo_discount_minor" doc:"Coupon discount deducted in minor units"`
	ChannelCode         string            `json:"channel_code" doc:"Originating sales channel"`
	ExpiresAt           time.Time         `json:"expires_at" doc:"Pending payment reservation expiration UTC timestamp"`
	CreatedAt           time.Time         `json:"created_at" doc:"Order creation UTC timestamp"`
	UpdatedAt           time.Time         `json:"updated_at" doc:"Order last update UTC timestamp"`
	Items               []ItemDetail      `json:"items" nullable:"false" doc:"Snapshotted order items"`
}

// Service orchestrates cart pricing, order creation, payment webhooks, and demo settlement.
type Service struct {
	pool             *pgxpool.Pool
	pay              payment.Resolver
	scheduler        TimeoutScheduler
	events           EventPublisher
	defaultLocale    string
	defaultCurrency  string
	allowDemoConfirm bool
}

// NewService constructs an order Service with explicit dependencies.
func NewService(
	pool *pgxpool.Pool,
	pay payment.Resolver,
	scheduler TimeoutScheduler,
	defaultLocale string,
	defaultCurrency string,
	allowDemoConfirm bool,
	pub EventPublisher,
) *Service {
	return &Service{
		pool:             pool,
		pay:              pay,
		scheduler:        scheduler,
		events:           pub,
		defaultLocale:    i18n.NormalizeLocale(defaultLocale),
		defaultCurrency:  normalizeCurrencyCode(defaultCurrency, "HKD"),
		allowDemoConfirm: allowDemoConfirm,
	}
}

// QuoteCart calculates server-authoritative pricing including optional promotional codes.
func (s *Service) QuoteCart(
	ctx context.Context,
	locale, currency, discountCode string,
	items []CartItemInput,
) (pricing.CartQuote, error) {
	if s.pool == nil {
		return pricing.CartQuote{Lines: make([]pricing.QuotedLine, 0)}, nil
	}

	loc := i18n.NormalizeLocale(locale)
	queries := sqlcgen.New(s.pool)
	currCode, ratePPM, err := s.resolveCurrency(ctx, queries, currency)
	if err != nil {
		return pricing.CartQuote{}, err
	}

	cleanedPromoCode := strings.ToUpper(strings.TrimSpace(discountCode))
	if len(items) == 0 {
		return pricing.CalculateQuoteWithPromo(nil, ratePPM, currCode, nil, cleanedPromoCode)
	}

	skuMap, err := s.fetchSKUs(ctx, queries, loc, items)
	if err != nil {
		return pricing.CartQuote{}, err
	}

	quoteLines, _, err := buildQuoteLines(loc, items, skuMap)
	if err != nil {
		return pricing.CartQuote{}, err
	}

	var promo *pricing.PromoDiscount
	if cleanedPromoCode != "" {
		row, lookupErr := queries.GetActiveDiscountByCode(ctx, cleanedPromoCode)
		if lookupErr == nil {
			promo = promoFromDiscount(row)
		} else if !errors.Is(lookupErr, pgx.ErrNoRows) {
			return pricing.CartQuote{}, fmt.Errorf("load cart discount: %w", lookupErr)
		}
	}
	quote, err := pricing.CalculateQuoteWithPromo(quoteLines, ratePPM, currCode, promo, cleanedPromoCode)
	if err != nil {
		return pricing.CartQuote{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
	}
	return quote, nil
}

func matchesCheckout(in CreateOrderInput, saved sqlcgen.Order, items []sqlcgen.OrderItem, currency string) bool {
	pref := strings.TrimSpace(in.ShippingPreference)
	if pref == "" {
		pref = "standard_sealed"
	}
	if !strings.EqualFold(strings.TrimSpace(in.CustomerEmail), saved.CustomerEmail) ||
		(in.AuthenticatedCustomerID != 0 && (saved.CustomerID == nil || *saved.CustomerID != in.AuthenticatedCustomerID)) ||
		strings.TrimSpace(in.CustomerName) != saved.CustomerName || strings.TrimSpace(in.CustomerPhone) != saved.CustomerPhone ||
		strings.ToUpper(strings.TrimSpace(in.Country)) != saved.ShippingCountry || strings.TrimSpace(in.State) != saved.ShippingState ||
		strings.TrimSpace(in.City) != saved.ShippingCity || strings.TrimSpace(in.AddressLine1) != saved.ShippingAddressLine1 ||
		strings.TrimSpace(in.PostalCode) != saved.ShippingPostalCode || pref != saved.ShippingPreference ||
		strings.TrimSpace(in.OrderNote) != saved.OrderNote || normalizeCurrencyCode(in.Currency, currency) != saved.DisplayCurrency ||
		!strings.EqualFold(strings.TrimSpace(in.DiscountCode), saved.DiscountCode) || len(in.Items) != len(items) {
		return false
	}
	for i, line := range in.Items {
		bundle := line.BundleQty
		if bundle == 0 {
			bundle = 1
		}
		if line.SKUID != items[i].SkuID || line.Quantity != int(items[i].Quantity) || bundle != int(items[i].BundleQty) {
			return false
		}
	}
	return true
}

// CreateOrder atomically deducts SKU stock, freezes currency/price snapshots, inserts the order, and schedules expiration.
func (s *Service) CreateOrder(ctx context.Context, idempotencyKey string, in CreateOrderInput) (Detail, error) {
	trimmedKey := strings.TrimSpace(idempotencyKey)
	if trimmedKey == "" {
		return Detail{}, ErrIdempotencyRequired
	}
	if s.pool == nil {
		return Detail{}, ErrNotFound
	}
	if err := validateCreateInput(in); err != nil {
		return Detail{}, err
	}

	// The provider resolver may need a pool connection of its own. Resolve
	// before acquiring the transaction connection, but never block a replay
	// just because today's gateway is unavailable.
	var provider payment.Provider
	var providerErr error
	if s.pay != nil {
		provider, providerErr = s.pay.ActiveProvider(ctx)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Detail{}, fmt.Errorf("begin create order tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	if err := qtx.LockCheckoutKey(ctx, trimmedKey); err != nil {
		return Detail{}, fmt.Errorf("lock checkout: %w", err)
	}
	existing, err := qtx.GetOrderByIdempotencyKey(ctx, trimmedKey)
	if err == nil {
		items, itemsErr := qtx.ListOrderItemsByOrderID(ctx, existing.ID)
		if itemsErr != nil {
			return Detail{}, fmt.Errorf("list idempotent order items: %w", itemsErr)
		}
		if !matchesCheckout(in, existing, items, s.defaultCurrency) {
			return Detail{}, fmt.Errorf("%w: idempotency key belongs to a different order", ErrInvalidInput)
		}
		if in.ReceiptKey != "" {
			if err := issueReceipt(ctx, qtx, in, existing.ID); err != nil {
				return Detail{}, err
			}
			if err := tx.Commit(ctx); err != nil {
				return Detail{}, fmt.Errorf("commit receipt: %w", err)
			}
		}
		return MapOrderDetail(existing, items), nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return Detail{}, fmt.Errorf("check idempotency key: %w", err)
	}
	if providerErr != nil {
		return Detail{}, fmt.Errorf("resolve active payment provider: %w", providerErr)
	}
	if provider == nil {
		return Detail{}, ErrUnsupportedProvider
	}
	loc := i18n.NormalizeLocale(in.Locale)
	currCode, ratePPM, err := s.resolveCurrency(ctx, qtx, in.Currency)
	if err != nil {
		return Detail{}, err
	}
	ids := make([]int64, 0, len(in.Items))
	for _, item := range in.Items {
		ids = append(ids, item.SKUID)
	}
	if _, err := qtx.LockCheckoutSKUs(ctx, ids); err != nil {
		return Detail{}, fmt.Errorf("lock checkout items: %w", err)
	}
	skuMap, err := s.fetchSKUs(ctx, qtx, loc, in.Items)
	if err != nil {
		return Detail{}, err
	}

	quoteLines, skuDeductions, err := buildQuoteLines(loc, in.Items, skuMap)
	if err != nil {
		return Detail{}, err
	}

	orderNumber, err := generateOrderNumber(time.Now().UTC())
	if err != nil {
		return Detail{}, fmt.Errorf("generate order number: %w", err)
	}

	// Deduct inventory in deterministic ascending SKU ID order and log movements.
	for _, ded := range skuDeductions {
		stockAfter, dedErr := qtx.DeductSKUStock(ctx, sqlcgen.DeductSKUStockParams{
			Qty:   ded.units,
			SkuID: ded.skuID,
		})
		if dedErr != nil {
			if errors.Is(dedErr, pgx.ErrNoRows) {
				return Detail{}, fmt.Errorf("%w: sku %d", ErrInsufficientStock, ded.skuID)
			}
			return Detail{}, fmt.Errorf("deduct stock sku %d: %w", ded.skuID, dedErr)
		}
		if mvErr := qtx.InsertInventoryMovement(ctx, sqlcgen.InsertInventoryMovementParams{
			SkuID:         ded.skuID,
			LocationCode:  "GENEVA_BONDED",
			MovementType:  "order_reserved",
			DeltaQty:      -ded.units,
			StockAfter:    stockAfter,
			ReferenceCode: orderNumber,
			Actor:         strings.TrimSpace(in.CustomerEmail),
			Reason:        "Order checkout reservation",
		}); mvErr != nil {
			return Detail{}, fmt.Errorf("record inventory movement sku %d: %w", ded.skuID, mvErr)
		}
	}

	cleanedDiscountCode := strings.ToUpper(strings.TrimSpace(in.DiscountCode))
	var promo *pricing.PromoDiscount
	var discountID *int64
	if cleanedDiscountCode != "" {
		// Reserve and price the same version. A failed minimum or checkout rolls back the reservation.
		row, reserveErr := qtx.ReserveCheckoutDiscount(ctx, cleanedDiscountCode)
		if errors.Is(reserveErr, pgx.ErrNoRows) {
			return Detail{}, fmt.Errorf("%w: discount code is unavailable", ErrInvalidInput)
		}
		if reserveErr != nil {
			return Detail{}, fmt.Errorf("reserve checkout discount: %w", reserveErr)
		}
		promo, discountID = promoFromDiscount(row), &row.ID
	}
	quote, err := pricing.CalculateQuoteWithPromo(quoteLines, ratePPM, currCode, promo, cleanedDiscountCode)
	if err != nil {
		return Detail{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
	}
	if cleanedDiscountCode != "" && quote.AppliedDiscountCode == "" {
		return Detail{}, fmt.Errorf("%w: discount code is unavailable or the order minimum was not met", ErrInvalidInput)
	}
	if quote.QuoteVersion != in.QuoteVersion {
		return Detail{}, ErrQuoteChanged
	}
	attr, err := s.resolveCustomerAndAgent(ctx, qtx, in)
	if err != nil {
		return Detail{}, err
	}

	channelCode, err := s.resolveSalesAttribution(ctx, qtx, in, attr)
	if err != nil {
		return Detail{}, err
	}

	session, err := provider.CreateSession(ctx, payment.SessionRequest{
		OrderNumber:   orderNumber,
		AmountMinor:   quote.TotalMinor,
		Currency:      quote.Currency,
		CustomerEmail: strings.TrimSpace(in.CustomerEmail),
		Locale:        loc,
	})
	if err != nil {
		return Detail{}, fmt.Errorf("create payment session: %w", err)
	}

	shippingPref := strings.TrimSpace(in.ShippingPreference)
	if shippingPref == "" {
		shippingPref = "standard_sealed"
	}

	// Bind the customer service destination to this order so later channel edits cannot redirect pending transfers.
	contacts := paymentContactsOf(provider)
	if len(contacts) == 0 && ((session.Provider == payment.TypeHostedDemo && !s.allowDemoConfirm) || (session.Provider != payment.TypeHostedDemo && !payment.ValidCheckoutURL(session.SessionURL))) {
		return Detail{}, ErrUnsupportedProvider
	}
	contactsJSON, err := json.Marshal(contacts)
	if err != nil {
		return Detail{}, fmt.Errorf("marshal payment contacts: %w", err)
	}

	expiresAt := time.Now().UTC().Add(orderReservationTTL)
	insertedOrder, err := qtx.InsertOrder(ctx, sqlcgen.InsertOrderParams{
		OrderNumber:          orderNumber,
		IdempotencyKey:       trimmedKey,
		Status:               StatusPendingPayment,
		CustomerEmail:        strings.TrimSpace(in.CustomerEmail),
		CustomerName:         strings.TrimSpace(in.CustomerName),
		CustomerPhone:        strings.TrimSpace(in.CustomerPhone),
		ShippingCountry:      strings.ToUpper(strings.TrimSpace(in.Country)),
		ShippingState:        strings.TrimSpace(in.State),
		ShippingCity:         strings.TrimSpace(in.City),
		ShippingAddressLine1: strings.TrimSpace(in.AddressLine1),
		ShippingPostalCode:   strings.TrimSpace(in.PostalCode),
		ShippingPreference:   shippingPref,
		OrderNote:            strings.TrimSpace(in.OrderNote),
		DisplayCurrency:      quote.Currency,
		SettlementCurrency:   quote.Currency,
		ExchangeRatePpm:      quote.ExchangeRatePPM,
		SubtotalMinor:        quote.SubtotalMinor,
		BundleDiscountMinor:  quote.BundleDiscountMinor,
		TierDiscountMinor:    quote.TierDiscountMinor,
		ShippingMinor:        quote.ShippingMinor,
		TaxMinor:             quote.TaxMinor,
		TotalMinor:           quote.TotalMinor,
		FreeGiftIncluded:     quote.FreeGiftIncluded,
		PaymentProvider:      session.Provider,
		PaymentSessionUrl:    session.SessionURL,
		PaymentContacts:      contactsJSON,
		TrackingCarrier:      "Swiss Post Priority / EMS 国际特快",
		TrackingNumber:       "",
		CustomerID:           attr.customerID,
		AgentID:              attr.agentID,
		ReferralCode:         attr.referralCode,
		DiscountID:           discountID,
		DiscountCode:         quote.AppliedDiscountCode,
		PromoDiscountMinor:   quote.PromoDiscountMinor,
		ChannelCode:          channelCode,
		ExpiresAt:            expiresAt,
	})
	if err != nil {
		return Detail{}, fmt.Errorf("insert order: %w", err)
	}

	if err := issueReceipt(ctx, qtx, in, insertedOrder.ID); err != nil {
		return Detail{}, err
	}
	if err := qtx.IncrementSalesChannelOrders(ctx, channelCode); err != nil {
		return Detail{}, fmt.Errorf("increment channel count: %w", err)
	}

	if err := s.recordOrderCommissions(ctx, qtx, insertedOrder, quote, attr); err != nil {
		return Detail{}, err
	}

	insertedItems := make([]sqlcgen.OrderItem, 0, len(quote.Lines))
	for _, ql := range quote.Lines {
		// #nosec G115 -- BundleQty (1..5), Quantity (1..50), and TotalUnits (1..250) are strictly bounded.
		itemRow, itemErr := qtx.InsertOrderItem(ctx, sqlcgen.InsertOrderItemParams{
			OrderID:           insertedOrder.ID,
			SkuID:             ql.SKUID,
			ProductSlug:       ql.ProductSlug,
			ProductTitle:      ql.ProductTitle,
			PackagingLabel:    ql.PackagingLabel,
			SticksCount:       int32(ql.SticksCount),
			BundleQty:         int32(ql.BundleQty),
			Quantity:          int32(ql.Quantity),
			TotalUnits:        int32(ql.TotalUnits),
			UnitPriceMinor:    ql.UnitPriceMinor,
			BundleSavingMinor: ql.BundleSavingMinor,
			LineTotalMinor:    ql.LineTotalMinor,
			UnitCostHkdMinor:  ql.UnitCostHKDMinor,
			LineCostHkdMinor:  ql.UnitCostHKDMinor * int64(ql.TotalUnits),
		})
		if itemErr != nil {
			return Detail{}, fmt.Errorf("insert order item sku %d: %w", ql.SKUID, itemErr)
		}
		insertedItems = append(insertedItems, itemRow)
	}

	if s.scheduler != nil {
		if err := s.scheduler.ScheduleOrderExpiration(ctx, tx, insertedOrder.ID, insertedOrder.OrderNumber, expiresAt); err != nil {
			return Detail{}, err
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return Detail{}, fmt.Errorf("commit order tx: %w", err)
	}

	detail := MapOrderDetail(insertedOrder, insertedItems)
	if s.events != nil {
		s.events.Publish(events.OrderEvent{
			Type:            "order.created",
			OrderNumber:     detail.OrderNumber,
			Status:          detail.Status,
			TotalMinor:      detail.TotalMinor,
			DisplayCurrency: detail.DisplayCurrency,
			PaymentProvider: detail.PaymentProvider,
		})
	}

	return detail, nil
}

// GetOrder retrieves an order verifying ownership via matching customer email (IDOR protection).
func (s *Service) GetOrder(ctx context.Context, orderNumber, email string) (Detail, error) {
	if s.pool == nil {
		return Detail{}, ErrNotFound
	}

	cleanedNum := strings.TrimSpace(orderNumber)
	cleanedEmail := strings.TrimSpace(email)
	if cleanedNum == "" || cleanedEmail == "" {
		return Detail{}, ErrInvalidInput
	}

	queries := sqlcgen.New(s.pool)
	ord, err := queries.GetOrderByNumberAndEmail(ctx, sqlcgen.GetOrderByNumberAndEmailParams{
		OrderNumber:   cleanedNum,
		CustomerEmail: cleanedEmail,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return Detail{}, ErrNotFound
		}
		return Detail{}, fmt.Errorf("get order %s: %w", cleanedNum, err)
	}

	items, err := queries.ListOrderItemsByOrderID(ctx, ord.ID)
	if err != nil {
		return Detail{}, fmt.Errorf("list order items %d: %w", ord.ID, err)
	}
	return MapOrderDetail(ord, items), nil
}

func paymentContactsOf(p payment.Provider) []payment.Contact {
	if cp, ok := p.(payment.ContactProvider); ok {
		return cp.PaymentContacts()
	}
	return []payment.Contact{}
}

// HandlePaymentWebhook verifies cryptographic signatures, deduplicates (provider, event_id), and transitions paid orders.
func (s *Service) HandlePaymentWebhook(ctx context.Context, providerName, signature string, payload []byte) (bool, error) {
	if s.pool == nil || s.pay == nil {
		return false, ErrNotFound
	}
	cleanedProvider := strings.ToLower(strings.TrimSpace(providerName))
	payProvider, err := s.pay.ProviderByCode(ctx, cleanedProvider)
	if err != nil {
		if errors.Is(err, payment.ErrProviderNotFound) {
			return false, ErrUnsupportedProvider
		}
		return false, fmt.Errorf("resolve payment provider %s: %w", cleanedProvider, err)
	}

	ev, err := payProvider.VerifyWebhook(signature, payload)
	if err != nil {
		return false, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return false, fmt.Errorf("begin webhook tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	_, err = qtx.InsertPaymentWebhookEvent(ctx, sqlcgen.InsertPaymentWebhookEventParams{
		Provider:    payProvider.Name(),
		EventID:     ev.EventID,
		OrderNumber: ev.OrderNumber,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return true, nil
		}
		return false, fmt.Errorf("record webhook event: %w", err)
	}

	var (
		markedPaid   bool
		paidTotal    int64
		paidCurrency string
	)
	if ev.Paid {
		ord, ordErr := qtx.GetOrderByNumberForUpdate(ctx, ev.OrderNumber)
		if ordErr != nil {
			if errors.Is(ordErr, pgx.ErrNoRows) {
				return false, ErrNotFound
			}
			return false, fmt.Errorf("lock order %s: %w", ev.OrderNumber, ordErr)
		}

		if ord.PaymentProvider != cleanedProvider || payProvider.Name() != cleanedProvider {
			return false, ErrUnsupportedProvider
		}
		if ev.AmountMinor != nil && (*ev.AmountMinor != ord.TotalMinor || ev.Currency != ord.DisplayCurrency) {
			return false, payment.ErrInvalidPayload
		}
		if (ord.Status == StatusPendingPayment && !time.Now().Before(ord.ExpiresAt)) || ord.Status == StatusCancelled {
			if err := qtx.ReportDelayedPayment(ctx, ord.ID); err != nil {
				return false, fmt.Errorf("flag late payment: %w", err)
			}
		} else if CanTransition(ord.Status, StatusPaid) {
			if err := qtx.UpdateOrderStatus(ctx, sqlcgen.UpdateOrderStatusParams{
				Status: StatusPaid,
				ID:     ord.ID,
			}); err != nil {
				return false, fmt.Errorf("mark order %d paid: %w", ord.ID, err)
			}
			if commErr := qtx.UpdateCommissionsStatusByOrder(ctx, sqlcgen.UpdateCommissionsStatusByOrderParams{
				OrderID: ord.ID,
				Status:  "available",
			}); commErr != nil {
				return false, fmt.Errorf("activate order %d commissions: %w", ord.ID, commErr)
			}
			markedPaid = true
			paidTotal = ord.TotalMinor
			paidCurrency = strings.TrimSpace(ord.DisplayCurrency)
		}
	}

	if err := tx.Commit(ctx); err != nil {
		return false, fmt.Errorf("commit webhook tx: %w", err)
	}

	if s.events != nil && markedPaid {
		s.events.Publish(events.OrderEvent{
			Type:            "order.paid",
			OrderNumber:     ev.OrderNumber,
			Status:          StatusPaid,
			TotalMinor:      paidTotal,
			DisplayCurrency: paidCurrency,
			PaymentProvider: payProvider.Name(),
		})
	}

	return false, nil
}

// ConfirmDemoPayment transitions a pending_payment order to paid in non-production environments after ownership check.
func (s *Service) ConfirmDemoPayment(ctx context.Context, orderNumber, email string) (Detail, error) {
	if !s.allowDemoConfirm {
		return Detail{}, ErrDemoDisabled
	}
	if s.pool == nil {
		return Detail{}, ErrNotFound
	}

	cleanedNum := strings.TrimSpace(orderNumber)
	cleanedEmail := strings.TrimSpace(email)
	if cleanedNum == "" || cleanedEmail == "" {
		return Detail{}, ErrInvalidInput
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return Detail{}, fmt.Errorf("begin demo confirm tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	ord, err := qtx.GetOrderByNumberForUpdate(ctx, cleanedNum)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return Detail{}, ErrNotFound
		}
		return Detail{}, fmt.Errorf("lock order %s: %w", cleanedNum, err)
	}

	if !strings.EqualFold(ord.CustomerEmail, cleanedEmail) {
		return Detail{}, ErrNotFound
	}
	if ord.PaymentProvider != "hosted_demo" {
		return Detail{}, ErrDemoDisabled
	}
	if !time.Now().Before(ord.ExpiresAt) {
		return Detail{}, fmt.Errorf("%w: expired reservation requires manual verification", ErrInvalidOrderState)
	}
	if err := ValidateTransition(ord.Status, StatusPaid); err != nil {
		return Detail{}, err
	}

	if err := qtx.UpdateOrderStatus(ctx, sqlcgen.UpdateOrderStatusParams{
		Status: StatusPaid,
		ID:     ord.ID,
	}); err != nil {
		return Detail{}, fmt.Errorf("update order paid: %w", err)
	}
	if err := qtx.UpdateCommissionsStatusByOrder(ctx, sqlcgen.UpdateCommissionsStatusByOrderParams{
		OrderID: ord.ID,
		Status:  "available",
	}); err != nil {
		return Detail{}, fmt.Errorf("activate commissions %d: %w", ord.ID, err)
	}

	if err := tx.Commit(ctx); err != nil {
		return Detail{}, fmt.Errorf("commit demo confirm tx: %w", err)
	}

	detail, err := s.GetOrder(ctx, cleanedNum, cleanedEmail)
	if err != nil {
		return Detail{}, err
	}
	if s.events != nil {
		s.events.Publish(events.OrderEvent{
			Type:            "order.paid",
			OrderNumber:     detail.OrderNumber,
			Status:          detail.Status,
			TotalMinor:      detail.TotalMinor,
			DisplayCurrency: detail.DisplayCurrency,
			PaymentProvider: detail.PaymentProvider,
		})
	}
	return detail, nil
}

func (s *Service) resolveCurrency(ctx context.Context, queries *sqlcgen.Queries, raw string) (string, int64, error) {
	requested := normalizeCurrencyCode(raw, s.defaultCurrency)
	row, err := queries.GetCurrencyByCode(ctx, requested)
	if err == nil {
		return strings.ToUpper(strings.TrimSpace(row.Code)), row.ExchangeRatePpm, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return "", 0, fmt.Errorf("lookup currency %s: %w", requested, err)
	}

	return "", 0, fmt.Errorf("%w: currency %s is unavailable", ErrInvalidInput, requested)
}

func (s *Service) fetchSKUs(
	ctx context.Context,
	queries *sqlcgen.Queries,
	locale string,
	items []CartItemInput,
) (map[int64]sqlcgen.GetSKUsByIDsRow, error) {
	idSet := make(map[int64]struct{}, len(items))
	skuIDs := make([]int64, 0, len(items))
	for _, item := range items {
		if item.SKUID <= 0 {
			return nil, fmt.Errorf("%w: invalid sku_id %d", ErrInvalidInput, item.SKUID)
		}
		if _, seen := idSet[item.SKUID]; !seen {
			idSet[item.SKUID] = struct{}{}
			skuIDs = append(skuIDs, item.SKUID)
		}
	}

	rows, err := queries.GetSKUsByIDs(ctx, sqlcgen.GetSKUsByIDsParams{
		Locale: locale,
		SkuIds: skuIDs,
	})
	if err != nil {
		return nil, fmt.Errorf("lookup skus: %w", err)
	}

	skuMap := make(map[int64]sqlcgen.GetSKUsByIDsRow, len(rows))
	for _, row := range rows {
		skuMap[row.ID] = row
	}
	for _, id := range skuIDs {
		if _, ok := skuMap[id]; !ok {
			return nil, fmt.Errorf("%w: sku %d does not exist or is inactive", ErrInvalidInput, id)
		}
	}
	return skuMap, nil
}

type skuDeduction struct {
	skuID int64
	units int32
}

func buildQuoteLines(
	locale string,
	items []CartItemInput,
	skuMap map[int64]sqlcgen.GetSKUsByIDsRow,
) ([]pricing.QuoteLineInput, []skuDeduction, error) {
	lines := make([]pricing.QuoteLineInput, 0, len(items))
	unitsBySKU := make(map[int64]int32, len(items))

	for _, item := range items {
		bundleQty := item.BundleQty
		if bundleQty == 0 {
			bundleQty = 1
		}
		if bundleQty < 1 || bundleQty > 5 {
			return nil, nil, fmt.Errorf("%w: bundle_qty must be 1..5", ErrInvalidInput)
		}
		if item.Quantity < 1 || item.Quantity > 50 {
			return nil, nil, fmt.Errorf("%w: quantity must be 1..50", ErrInvalidInput)
		}
		sku, ok := skuMap[item.SKUID]
		if !ok {
			return nil, nil, fmt.Errorf("%w: unknown sku %d", ErrInvalidInput, item.SKUID)
		}

		lines = append(lines, pricing.QuoteLineInput{
			SKUID:             sku.ID,
			ProductSlug:       sku.ProductSlug,
			ProductTitle:      sku.ProductTitle,
			PackagingLabel:    catalog.LocalizePackaging(locale, sku.PackagingLabelZh, sku.PackagingLabelEn),
			PrimaryImageKey:   sku.PrimaryImageKey,
			SticksCount:       int(sku.SticksCount),
			BasePriceHKDMinor: sku.BasePriceHkdMinor,
			CostHKDMinor:      sku.CostHkdMinor,
			BundleQty:         bundleQty,
			Quantity:          item.Quantity,
		})

		// #nosec G115 -- BundleQty (1..5) * Quantity (1..50) <= 250.
		unitsBySKU[sku.ID] += int32(bundleQty * item.Quantity)
	}

	deductions := make([]skuDeduction, 0, len(unitsBySKU))
	for skuID, units := range unitsBySKU {
		if units > skuMap[skuID].AvailableStock {
			return nil, nil, fmt.Errorf("%w: sku %d", ErrInsufficientStock, skuID)
		}
		deductions = append(deductions, skuDeduction{skuID: skuID, units: units})
	}
	slices.SortFunc(deductions, func(a, b skuDeduction) int {
		return cmp.Compare(a.skuID, b.skuID)
	})

	return lines, deductions, nil
}

func validateCreateInput(in CreateOrderInput) error {
	if len(in.Items) == 0 {
		return fmt.Errorf("%w: at least one item is required", ErrInvalidInput)
	}
	if strings.TrimSpace(in.CustomerEmail) == "" || !strings.Contains(in.CustomerEmail, "@") {
		return fmt.Errorf("%w: valid customer_email is required", ErrInvalidInput)
	}
	if strings.TrimSpace(in.CustomerName) == "" {
		return fmt.Errorf("%w: customer_name is required", ErrInvalidInput)
	}
	if len(strings.TrimSpace(in.CustomerPhone)) < 6 {
		return fmt.Errorf("%w: valid customer_phone is required", ErrInvalidInput)
	}
	country := strings.ToUpper(strings.TrimSpace(in.Country))
	if len(country) != 2 || country[0] < 'A' || country[0] > 'Z' || country[1] < 'A' || country[1] > 'Z' {
		return fmt.Errorf("%w: shipping_country must be 2-letter ISO-3166-1 alpha-2 code", ErrInvalidInput)
	}
	if strings.TrimSpace(in.State) == "" || strings.TrimSpace(in.AddressLine1) == "" ||
		strings.TrimSpace(in.City) == "" || strings.TrimSpace(in.PostalCode) == "" {
		return fmt.Errorf("%w: complete shipping address is required", ErrInvalidInput)
	}
	return nil
}

func normalizeCurrencyCode(raw, fallback string) string {
	cleaned := strings.ToUpper(strings.TrimSpace(raw))
	if len(cleaned) != 3 {
		return fallback
	}
	return cleaned
}

func generateOrderNumber(now time.Time) (string, error) {
	buf := make([]byte, 3)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return fmt.Sprintf("KC-%s-%s", now.Format("20060102"), strings.ToUpper(hex.EncodeToString(buf))), nil
}

func decodePaymentContacts(raw []byte) []payment.Contact {
	if len(raw) == 0 {
		return []payment.Contact{}
	}
	var contacts []payment.Contact
	if err := json.Unmarshal(raw, &contacts); err != nil || contacts == nil {
		return []payment.Contact{}
	}
	return contacts
}

// MapOrderDetail maps persisted sqlcgen.Order and sqlcgen.OrderItem slices into an order Detail DTO.
func MapOrderDetail(ord sqlcgen.Order, items []sqlcgen.OrderItem) Detail {
	outItems := make([]ItemDetail, 0, len(items))
	for _, it := range items {
		outItems = append(outItems, ItemDetail{
			ID:                it.ID,
			SKUID:             it.SkuID,
			ProductSlug:       it.ProductSlug,
			ProductTitle:      it.ProductTitle,
			PackagingLabel:    it.PackagingLabel,
			SticksCount:       int(it.SticksCount),
			BundleQty:         int(it.BundleQty),
			Quantity:          int(it.Quantity),
			TotalUnits:        int(it.TotalUnits),
			UnitPriceMinor:    it.UnitPriceMinor,
			BundleSavingMinor: it.BundleSavingMinor,
			LineTotalMinor:    it.LineTotalMinor,
		})
	}

	var custID int64
	if ord.CustomerID != nil {
		custID = *ord.CustomerID
	}
	var agID int64
	if ord.AgentID != nil {
		agID = *ord.AgentID
	}

	return Detail{
		ID:                  ord.ID,
		OrderNumber:         ord.OrderNumber,
		Status:              ord.Status,
		CustomerEmail:       ord.CustomerEmail,
		CustomerName:        ord.CustomerName,
		CustomerPhone:       ord.CustomerPhone,
		ShippingCountry:     strings.TrimSpace(ord.ShippingCountry),
		ShippingState:       ord.ShippingState,
		ShippingCity:        ord.ShippingCity,
		ShippingAddress:     ord.ShippingAddressLine1,
		ShippingPostalCode:  ord.ShippingPostalCode,
		ShippingPreference:  ord.ShippingPreference,
		OrderNote:           ord.OrderNote,
		DisplayCurrency:     strings.TrimSpace(ord.DisplayCurrency),
		SettlementCurrency:  strings.TrimSpace(ord.SettlementCurrency),
		ExchangeRatePPM:     ord.ExchangeRatePpm,
		SubtotalMinor:       ord.SubtotalMinor,
		BundleDiscountMinor: ord.BundleDiscountMinor,
		TierDiscountMinor:   ord.TierDiscountMinor,
		ShippingMinor:       ord.ShippingMinor,
		TaxMinor:            ord.TaxMinor,
		TotalMinor:          ord.TotalMinor,
		SettlementHKDMinor:  ord.SettlementHkdMinor,
		FreeGiftIncluded:    ord.FreeGiftIncluded,
		PaymentProvider:     ord.PaymentProvider,
		PaymentSessionURL:   ord.PaymentSessionUrl,
		PaymentContacts:     decodePaymentContacts(ord.PaymentContacts),
		TrackingCarrier:     ord.TrackingCarrier,
		TrackingNumber:      ord.TrackingNumber,
		CustomerID:          custID,
		AgentID:             agID,
		ReferralCode:        ord.ReferralCode,
		DiscountCode:        ord.DiscountCode,
		PromoDiscountMinor:  ord.PromoDiscountMinor,
		ChannelCode:         ord.ChannelCode,
		ExpiresAt:           ord.ExpiresAt.UTC(),
		CreatedAt:           ord.CreatedAt.UTC(),
		UpdatedAt:           ord.UpdatedAt.UTC(),
		Items:               outItems,
	}
}
