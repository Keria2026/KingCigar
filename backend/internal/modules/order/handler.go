package order

import (
	"context"
	"errors"
	"log/slog"
	"net/http"
	"strings"

	"github.com/danielgtaylor/huma/v2"

	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/modules/pricing"
	"github.com/king-cigar/backend/internal/platform/auth"
)

// QuoteCartInput binds request payload for POST /v1/cart/quote.
type QuoteCartInput struct {
	Body struct {
		Locale       string          `json:"locale" default:"zh" doc:"BCP-47 locale"`
		Currency     string          `json:"currency" default:"HKD" minLength:"3" maxLength:"3" doc:"ISO-4217 currency"`
		DiscountCode string          `json:"discount_code" maxLength:"40" doc:"Optional promotional coupon code"`
		Items        []CartItemInput `json:"items" nullable:"false" maxItems:"25" doc:"Cart line items"`
	}
}

// QuoteCartResponse returns server-calculated integer pricing, Haitao shipping, and tier progress.
type QuoteCartResponse struct {
	Body pricing.CartQuote
}

// CreateOrderHTTPInput binds Idempotency-Key header, optional customer Authorization bearer token, and CreateOrderInput body.
type CreateOrderHTTPInput struct {
	IdempotencyKey string `header:"Idempotency-Key" required:"true" minLength:"8" maxLength:"128" doc:"Client-generated idempotency token"`
	Authorization  string `header:"Authorization" doc:"Optional customer Bearer JWT"`
	Body           CreateOrderInput
}

// Response returns a persisted order snapshot.
type Response struct {
	Body Detail
}

// GetOrderInput binds path and query parameters for GET /v1/orders/{order_number}.
type GetOrderInput struct {
	OrderNumber string `path:"order_number" minLength:"4" doc:"Order reference number"`
	Email       string `query:"email" required:"true" format:"email" doc:"Customer email proving order ownership"`
}

// PaymentWebhookInput binds provider path, signature header, and raw JSON bytes.
type PaymentWebhookInput struct {
	Provider        string `path:"provider" minLength:"2" doc:"Payment provider identifier"`
	Signature       string `header:"X-Webhook-Signature" doc:"HMAC-SHA256 webhook signature"`
	StripeSignature string `header:"Stripe-Signature" doc:"Stripe timestamp and v1 signatures"`
	Body            map[string]any
	RawBody         []byte
}

// WebhookAckResponse acknowledges verified payment webhook receipt.
type WebhookAckResponse struct {
	Body struct {
		Status string `json:"status" doc:"Processing status (processed or duplicate_ignored)"`
	}
}

// DemoConfirmInput binds order number and ownership email for local demo payment settlement.
type DemoConfirmInput struct {
	OrderNumber string `path:"order_number" minLength:"4" doc:"Order reference number"`
	Body        struct {
		Email string `json:"email" format:"email" doc:"Customer email proving order ownership"`
	}
}

// Handler mounts cart, order, and payment webhook endpoints onto a Huma API.
type Handler struct {
	svc  *Service
	auth *auth.Manager
	log  *slog.Logger
}

// NewHandler constructs an order Handler able to bind orders automatically to authenticated customers.
func NewHandler(svc *Service, authMgr *auth.Manager, log *slog.Logger) *Handler {
	return &Handler{
		svc:  svc,
		auth: authMgr,
		log:  log,
	}
}

// Register mounts order and cart endpoints onto the provided Huma API instance.
func (h *Handler) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "quote-cart",
		Method:      http.MethodPost,
		Path:        "/v1/cart/quote",
		Summary:     "Calculate authoritative cart quote",
		Description: "Computes integer minor-unit pricing, bundle rebates, automatic tier discounts, international shipping, and gift eligibility.",
		Tags:        []string{"Cart"},
	}, h.quoteCart)

	huma.Register(api, huma.Operation{
		OperationID: "lookup-order", Method: http.MethodPost, Path: "/v1/orders/lookup", Summary: "Recover an order without putting contact information in a URL", Tags: []string{"Orders"},
	}, h.lookup)
	huma.Register(api, huma.Operation{
		OperationID:   "create-order",
		Method:        http.MethodPost,
		Path:          "/v1/orders",
		DefaultStatus: http.StatusCreated,
		Summary:       "Create order with atomic stock reservation",
		Description:   "Atomically deducts SKU stock, freezes currency/price snapshots, stores Haitao shipping preference, and schedules River timeout cancellation.",
		Tags:          []string{"Orders"},
	}, h.createOrder)

	huma.Register(api, huma.Operation{
		OperationID: "get-order",
		Method:      http.MethodGet,
		Path:        "/v1/orders/{order_number}",
		Summary:     "Lookup order by number and customer email",
		Description: "Returns order state, snapshotted line items, and tracking information when customer_email matches.",
		Tags:        []string{"Orders"},
	}, h.getOrder)

	huma.Register(api, huma.Operation{
		OperationID: "handle-payment-webhook",
		Method:      http.MethodPost,
		Path:        "/v1/payments/webhooks/{provider}",
		Summary:     "Receive idempotent payment provider webhook",
		Description: "Verifies cryptographic signature, deduplicates (provider, event_id), and transitions order to paid.",
		Tags:        []string{"Payments"},
	}, h.handlePaymentWebhook)

	huma.Register(api, huma.Operation{
		OperationID: "confirm-demo-payment",
		Method:      http.MethodPost,
		Path:        "/v1/orders/{order_number}/demo-confirm",
		Summary:     "Confirm demo checkout payment (non-production only)",
		Description: "Transitions a pending_payment order to paid in development/staging environments.",
		Tags:        []string{"Orders"},
	}, h.confirmDemoPayment)
}

func (h *Handler) quoteCart(ctx context.Context, in *QuoteCartInput) (*QuoteCartResponse, error) {
	quote, err := h.svc.QuoteCart(ctx, in.Body.Locale, in.Body.Currency, in.Body.DiscountCode, in.Body.Items)
	if err != nil {
		if errors.Is(err, ErrInvalidInput) {
			return nil, huma.Error422UnprocessableEntity(err.Error())
		}
		if errors.Is(err, ErrInsufficientStock) {
			return nil, huma.Error409Conflict("insufficient stock for one or more selected items")
		}
		h.logError(ctx, "quote cart failed", err)
		return nil, huma.Error500InternalServerError("failed to quote cart")
	}
	return &QuoteCartResponse{Body: quote}, nil
}

func (h *Handler) createOrder(ctx context.Context, in *CreateOrderHTTPInput) (*Response, error) {
	input := in.Body
	if claims, ok := h.auth.OptionalCustomer(in.Authorization); ok {
		input.AuthenticatedCustomerID = claims.Subject
	} else if strings.TrimSpace(in.Authorization) != "" {
		return nil, huma.Error401Unauthorized("valid customer login required")
	}
	detail, err := h.svc.CreateOrder(ctx, in.IdempotencyKey, input)
	if err != nil {
		switch {
		case errors.Is(err, payment.ErrProviderNotFound), errors.Is(err, ErrUnsupportedProvider):
			return nil, huma.Error503ServiceUnavailable("no active payment channel is available")
		case errors.Is(err, ErrQuoteChanged):
			return nil, huma.Error412PreconditionFailed("checkout quote changed")
		case errors.Is(err, ErrIdempotencyRequired):
			return nil, huma.Error400BadRequest("Idempotency-Key header is required")
		case errors.Is(err, ErrInvalidInput):
			return nil, huma.Error422UnprocessableEntity(err.Error())
		case errors.Is(err, ErrInsufficientStock):
			return nil, huma.Error409Conflict("insufficient stock for one or more selected items")
		default:
			h.logError(ctx, "create order failed", err)
			return nil, huma.Error500InternalServerError("failed to create order")
		}
	}
	return &Response{Body: detail}, nil
}

func (h *Handler) getOrder(ctx context.Context, in *GetOrderInput) (*Response, error) {
	detail, err := h.svc.GetOrder(ctx, in.OrderNumber, in.Email)
	if err != nil {
		switch {
		case errors.Is(err, ErrInvalidInput):
			return nil, huma.Error400BadRequest(err.Error())
		case errors.Is(err, ErrNotFound):
			return nil, huma.Error404NotFound("order not found")
		default:
			h.logError(ctx, "get order failed", err)
			return nil, huma.Error500InternalServerError("failed to fetch order")
		}
	}
	return &Response{Body: detail}, nil
}

func (h *Handler) handlePaymentWebhook(ctx context.Context, in *PaymentWebhookInput) (*WebhookAckResponse, error) {
	signature := in.Signature
	if in.StripeSignature != "" {
		if signature != "" {
			return nil, huma.Error400BadRequest("ambiguous webhook signature")
		}
		signature = in.StripeSignature
	}
	if signature == "" {
		return nil, huma.Error401Unauthorized("missing webhook signature")
	}
	duplicate, err := h.svc.HandlePaymentWebhook(ctx, in.Provider, signature, in.RawBody)
	if err != nil {
		switch {
		case errors.Is(err, ErrUnsupportedProvider), errors.Is(err, ErrNotFound):
			return nil, huma.Error404NotFound(err.Error())
		case errors.Is(err, payment.ErrInvalidSignature):
			return nil, huma.Error401Unauthorized("invalid webhook signature")
		case errors.Is(err, payment.ErrInvalidPayload):
			return nil, huma.Error400BadRequest("malformed webhook payload")
		default:
			h.logError(ctx, "webhook processing failed", err)
			return nil, huma.Error500InternalServerError("failed to process webhook")
		}
	}

	resp := &WebhookAckResponse{}
	resp.Body.Status = "processed"
	if duplicate {
		resp.Body.Status = "duplicate_ignored"
	}
	return resp, nil
}

func (h *Handler) confirmDemoPayment(ctx context.Context, in *DemoConfirmInput) (*Response, error) {
	detail, err := h.svc.ConfirmDemoPayment(ctx, in.OrderNumber, in.Body.Email)
	if err != nil {
		switch {
		case errors.Is(err, ErrDemoDisabled):
			return nil, huma.Error403Forbidden("demo payment confirmation is disabled in production")
		case errors.Is(err, ErrInvalidInput):
			return nil, huma.Error400BadRequest(err.Error())
		case errors.Is(err, ErrNotFound):
			return nil, huma.Error404NotFound("order not found")
		case errors.Is(err, ErrInvalidOrderState):
			return nil, huma.Error409Conflict("order cannot transition to paid from its current state")
		default:
			h.logError(ctx, "confirm demo payment failed", err)
			return nil, huma.Error500InternalServerError("failed to confirm demo payment")
		}
	}
	return &Response{Body: detail}, nil
}

func (h *Handler) logError(ctx context.Context, msg string, err error) {
	if h.log != nil {
		h.log.ErrorContext(ctx, msg, slog.String("module", "order"), slog.Any("err", err))
	}
}
