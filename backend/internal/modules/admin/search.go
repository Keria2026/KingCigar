package admin

import (
	"context"
	"fmt"
	"net/http"
	"strings"

	"github.com/danielgtaylor/huma/v2"

	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/i18n"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// SearchOrderItem represents one matching order summary for admin command search.
type SearchOrderItem struct {
	ID                 int64  `json:"id" doc:"Order ID"`
	OrderNumber        string `json:"order_number" doc:"Public order reference"`
	Status             string `json:"status" doc:"Order fulfillment status"`
	CustomerName       string `json:"customer_name" doc:"Recipient full name"`
	CustomerEmail      string `json:"customer_email" doc:"Customer email address"`
	CustomerPhone      string `json:"customer_phone" doc:"Recipient phone number"`
	DisplayCurrency    string `json:"display_currency" doc:"ISO-4217 checkout currency"`
	TotalMinor         int64  `json:"total_minor" doc:"Order total in checkout minor units"`
	SettlementCNYMinor int64  `json:"settlement_cny_minor" doc:"Order settlement total in CNY fen"`
}

// SearchProductItem represents one matching parent cigar product for admin command search.
type SearchProductItem struct {
	ID            int64  `json:"id" doc:"Product ID"`
	Slug          string `json:"slug" doc:"URL slug"`
	Title         string `json:"title" doc:"Localized product title"`
	Brand         string `json:"brand" doc:"Brand name"`
	Vitola        string `json:"vitola" doc:"Cigar vitola / format"`
	OriginCountry string `json:"origin_country" doc:"ISO-3166-1 alpha-2 origin country"`
	Status        string `json:"status" doc:"Product editorial status"`
	IsActive      bool   `json:"is_active" doc:"Whether product is active"`
}

// SearchSKUItem represents one matching SKU variant for admin command search.
type SearchSKUItem struct {
	ID                int64  `json:"id" doc:"SKU ID"`
	SKUCode           string `json:"sku_code" doc:"Internal SKU code"`
	ProductID         int64  `json:"product_id" doc:"Parent product ID"`
	ProductTitle      string `json:"product_title" doc:"Localized parent product title"`
	PackagingLabel    string `json:"packaging_label" doc:"Localized packaging label"`
	AvailableStock    int32  `json:"available_stock" doc:"Current sellable stock"`
	BasePriceCHFCents int64  `json:"base_price_chf_cents" doc:"Single-unit base price in CHF cents"`
	IsActive          bool   `json:"is_active" doc:"Whether SKU is active"`
}

// SearchCustomerItem represents one matching CRM customer record for admin command search.
type SearchCustomerItem struct {
	ID          int64  `json:"id" doc:"Customer ID"`
	Email       string `json:"email" doc:"Customer email"`
	FullName    string `json:"full_name" doc:"Customer display name"`
	Phone       string `json:"phone" doc:"Customer phone"`
	DefaultCity string `json:"default_city" doc:"Default shipping city"`
	IsActive    bool   `json:"is_active" doc:"Whether customer account is active"`
}

// SearchAgentItem represents one matching partner agent for admin command search.
type SearchAgentItem struct {
	ID          int64  `json:"id" doc:"Agent ID"`
	AgentCode   string `json:"agent_code" doc:"Referral agent code"`
	DisplayName string `json:"display_name" doc:"Agent display name"`
	Email       string `json:"email" doc:"Agent login email"`
	Phone       string `json:"phone" doc:"Agent contact phone"`
	Level       int32  `json:"level" doc:"Affiliate tier level (1 or 2)"`
	Status      string `json:"status" doc:"Agent account status"`
}

// SearchResult bundles RBAC-filtered admin search hits across operational entities.
type SearchResult struct {
	Query         string               `json:"query" doc:"Trimmed search query"`
	AllowedLayers []string             `json:"allowed_layers" nullable:"false" doc:"Entity layers permitted for current operator"`
	Orders        []SearchOrderItem    `json:"orders" nullable:"false" doc:"Matching orders (requires orders:read)"`
	Products      []SearchProductItem  `json:"products" nullable:"false" doc:"Matching products (requires products:read)"`
	SKUs          []SearchSKUItem      `json:"skus" nullable:"false" doc:"Matching SKUs (requires skus:read or inventory:read)"`
	Customers     []SearchCustomerItem `json:"customers" nullable:"false" doc:"Matching customers (requires customers:read)"`
	Agents        []SearchAgentItem    `json:"agents" nullable:"false" doc:"Matching agents (requires agents:read)"`
}

// SearchScope controls which layers SearchAdmin is authorized to query for an operator.
type SearchScope struct {
	Orders    bool
	Products  bool
	SKUs      bool
	Customers bool
	Agents    bool
}

// SearchScopeFromClaims derives per-layer search visibility from authenticated admin claims.
func SearchScopeFromClaims(claims auth.Claims) SearchScope {
	super := claims.IsSuperAdmin || claims.Role == auth.RoleSuperAdmin
	perms := claims.Permissions
	return SearchScope{
		Orders:    auth.HasAnyPermission(super, perms, []string{"orders:read"}),
		Products:  auth.HasAnyPermission(super, perms, []string{"products:read"}),
		SKUs:      auth.HasAnyPermission(super, perms, []string{"skus:read", "inventory:read"}),
		Customers: auth.HasAnyPermission(super, perms, []string{"customers:read"}),
		Agents:    auth.HasAnyPermission(super, perms, []string{"agents:read"}),
	}
}

// SearchAdminInput binds query parameters for GET /v1/admin/search.
type SearchAdminInput struct {
	Query  string `query:"q" default:"" maxLength:"100" doc:"Search term for order number, phone, SKU code, product, customer, or agent"`
	Locale string `query:"locale" default:"zh" doc:"Requested BCP-47 locale code"`
	Limit  int32  `query:"limit" default:"6" minimum:"1" maximum:"15" doc:"Maximum hits returned per permitted layer"`
}

// SearchAdminResponse wraps RBAC-filtered admin command search hits.
type SearchAdminResponse struct {
	Body SearchResult
}

func (h *Handler) registerSearchRoutes(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "search-admin",
		Method:      http.MethodGet,
		Path:        "/v1/admin/search",
		Summary:     "RBAC-scoped admin command search",
		Description: "Searches orders, products, SKUs, customers, and partner agents strictly filtered by the operator's live permissions.",
		Tags:        []string{"Admin"},
	}, h.searchAdmin)
}

func (h *Handler) searchAdmin(ctx context.Context, in *SearchAdminInput) (*SearchAdminResponse, error) {
	var scope SearchScope
	if claims, ok := auth.ClaimsFromContext(ctx); ok {
		scope = SearchScopeFromClaims(claims)
	}
	res, err := h.svc.SearchAdmin(ctx, in.Locale, in.Query, in.Limit, scope)
	if err != nil {
		h.logError(ctx, "admin search failed", err)
		return nil, huma.Error500InternalServerError("failed to search admin workspace")
	}
	return &SearchAdminResponse{Body: res}, nil
}

// SearchAdmin queries PostgreSQL layers allowed by scope and omits unauthorized entities cleanly.
func (s *Service) SearchAdmin(ctx context.Context, locale, query string, limit int32, scope SearchScope) (SearchResult, error) {
	q := strings.TrimSpace(query)
	loc := i18n.NormalizeLocale(locale)
	rowLimit := limit
	if rowLimit <= 0 {
		rowLimit = 6
	} else if rowLimit > 15 {
		rowLimit = 15
	}

	result := SearchResult{
		Query:         q,
		AllowedLayers: make([]string, 0, 5),
		Orders:        make([]SearchOrderItem, 0),
		Products:      make([]SearchProductItem, 0),
		SKUs:          make([]SearchSKUItem, 0),
		Customers:     make([]SearchCustomerItem, 0),
		Agents:        make([]SearchAgentItem, 0),
	}

	if scope.Orders {
		result.AllowedLayers = append(result.AllowedLayers, "orders")
	}
	if scope.Products {
		result.AllowedLayers = append(result.AllowedLayers, "products")
	}
	if scope.SKUs {
		result.AllowedLayers = append(result.AllowedLayers, "skus")
	}
	if scope.Customers {
		result.AllowedLayers = append(result.AllowedLayers, "customers")
	}
	if scope.Agents {
		result.AllowedLayers = append(result.AllowedLayers, "agents")
	}

	if s.pool == nil {
		return result, nil
	}
	queries := sqlcgen.New(s.pool)

	if scope.Orders {
		rows, err := queries.SearchAdminOrders(ctx, sqlcgen.SearchAdminOrdersParams{
			Query:    q,
			RowLimit: rowLimit,
		})
		if err != nil {
			return SearchResult{}, fmt.Errorf("search admin orders: %w", err)
		}
		for _, r := range rows {
			result.Orders = append(result.Orders, SearchOrderItem{
				ID:                 r.ID,
				OrderNumber:        r.OrderNumber,
				Status:             r.Status,
				CustomerName:       r.CustomerName,
				CustomerEmail:      r.CustomerEmail,
				CustomerPhone:      r.CustomerPhone,
				DisplayCurrency:    r.DisplayCurrency,
				TotalMinor:         r.TotalMinor,
				SettlementCNYMinor: r.SettlementCnyMinor,
			})
		}
	}

	if scope.Products {
		rows, err := queries.SearchAdminProducts(ctx, sqlcgen.SearchAdminProductsParams{
			Locale:   loc,
			Query:    q,
			RowLimit: rowLimit,
		})
		if err != nil {
			return SearchResult{}, fmt.Errorf("search admin products: %w", err)
		}
		for _, r := range rows {
			result.Products = append(result.Products, SearchProductItem{
				ID:            r.ID,
				Slug:          r.Slug,
				Title:         r.Title,
				Brand:         r.Brand,
				Vitola:        r.Vitola,
				OriginCountry: r.OriginCountry,
				Status:        r.Status,
				IsActive:      r.IsActive,
			})
		}
	}

	if scope.SKUs {
		rows, err := queries.SearchAdminSKUs(ctx, sqlcgen.SearchAdminSKUsParams{
			Locale:   loc,
			Query:    q,
			RowLimit: rowLimit,
		})
		if err != nil {
			return SearchResult{}, fmt.Errorf("search admin skus: %w", err)
		}
		for _, r := range rows {
			result.SKUs = append(result.SKUs, SearchSKUItem{
				ID:                r.ID,
				SKUCode:           r.SkuCode,
				ProductID:         r.ProductID,
				ProductTitle:      r.ProductTitle,
				PackagingLabel:    r.PackagingLabel,
				AvailableStock:    r.AvailableStock,
				BasePriceCHFCents: r.BasePriceChfCents,
				IsActive:          r.IsActive,
			})
		}
	}

	if scope.Customers {
		rows, err := queries.SearchAdminCustomers(ctx, sqlcgen.SearchAdminCustomersParams{
			Query:    q,
			RowLimit: rowLimit,
		})
		if err != nil {
			return SearchResult{}, fmt.Errorf("search admin customers: %w", err)
		}
		for _, r := range rows {
			result.Customers = append(result.Customers, SearchCustomerItem{
				ID:          r.ID,
				Email:       r.Email,
				FullName:    r.FullName,
				Phone:       r.Phone,
				DefaultCity: r.DefaultCity,
				IsActive:    r.IsActive,
			})
		}
	}

	if scope.Agents {
		rows, err := queries.SearchAdminAgents(ctx, sqlcgen.SearchAdminAgentsParams{
			Query:    q,
			RowLimit: rowLimit,
		})
		if err != nil {
			return SearchResult{}, fmt.Errorf("search admin agents: %w", err)
		}
		for _, r := range rows {
			result.Agents = append(result.Agents, SearchAgentItem{
				ID:          r.ID,
				AgentCode:   r.AgentCode,
				DisplayName: r.DisplayName,
				Email:       r.Email,
				Phone:       r.Phone,
				Level:       int32(r.Level),
				Status:      r.Status,
			})
		}
	}

	return result, nil
}
