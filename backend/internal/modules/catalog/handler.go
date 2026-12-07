package catalog

import (
	"context"
	"errors"
	"log/slog"
	"net/http"

	"github.com/danielgtaylor/huma/v2"
)

// ListCollectionsInput binds query options for GET /v1/collections.
type ListCollectionsInput struct {
	Locale string `query:"locale" default:"zh" doc:"Requested BCP-47 locale code"`
}

// ListCollectionsResponse returns active storefront collections.
type ListCollectionsResponse struct {
	Body struct {
		Collections []CollectionSummary `json:"collections" nullable:"false" doc:"Active collections"`
	}
}

// GetCollectionInput binds path and query parameters for GET /v1/collections/{slug}.
type GetCollectionInput struct {
	Slug     string `path:"slug" minLength:"1" doc:"Collection slug"`
	Locale   string `query:"locale" default:"zh" doc:"Requested BCP-47 locale code"`
	Currency string `query:"currency" default:"CNY" doc:"Requested ISO-4217 currency code"`
	Sort     string `query:"sort" default:"featured" enum:"featured,best_selling,rating_desc,alpha_asc,alpha_desc,price_asc,price_desc,date_asc,date_desc" doc:"Product sort order"`
}

// GetCollectionResponse returns a localized collection and sorted product cards.
type GetCollectionResponse struct {
	Body CollectionDetail
}

// ListProductsInput binds search and filter parameters for GET /v1/products.
type ListProductsInput struct {
	Locale        string `query:"locale" default:"zh" doc:"Requested BCP-47 locale code"`
	Currency      string `query:"currency" default:"CNY" doc:"Requested ISO-4217 currency code"`
	Query         string `query:"q" default:"" doc:"Optional search term matching title, brand, vitola, or slug"`
	Brand         string `query:"brand" default:"" doc:"Filter by exact cigar brand"`
	OriginCountry string `query:"origin" default:"" doc:"Filter by ISO-3166-1 origin country (CU, DO, NI, HN, FR)"`
	Vitola        string `query:"vitola" default:"" doc:"Filter by cigar vitola / format"`
	Strength      int    `query:"strength" default:"0" minimum:"0" maximum:"5" doc:"Filter by cigar strength level (1-5; 0 = any)"`
	MinPriceMinor int64  `query:"min_price_minor" default:"0" minimum:"0" doc:"Minimum price filter in minor units"`
	MaxPriceMinor int64  `query:"max_price_minor" default:"0" minimum:"0" doc:"Maximum price filter in minor units"`
	OnSale        bool   `query:"on_sale" default:"false" doc:"Filter to discounted promotional items"`
	NewOnly       bool   `query:"new_only" default:"false" doc:"Filter to newly arrived cigars"`
	Featured      bool   `query:"featured" default:"false" doc:"Filter to featured cigars"`
	Sort          string `query:"sort" default:"featured" enum:"featured,best_selling,rating_desc,alpha_asc,alpha_desc,price_asc,price_desc,date_asc,date_desc" doc:"Product sort order"`
}

// ListProductsResponse returns filtered products and live sidebar facets in the active currency.
type ListProductsResponse struct {
	Body struct {
		Currency string        `json:"currency" minLength:"3" maxLength:"3" doc:"Resolved ISO-4217 currency code"`
		Products []ProductCard `json:"products" nullable:"false" doc:"Matching products"`
		Facets   FilterFacets  `json:"facets" doc:"Sidebar filter counts and price bounds"`
	}
}

// GetProductInput binds path and query parameters for GET /v1/products/{slug}.
type GetProductInput struct {
	Slug     string `path:"slug" minLength:"1" doc:"Product slug"`
	Locale   string `query:"locale" default:"zh" doc:"Requested BCP-47 locale code"`
	Currency string `query:"currency" default:"CNY" doc:"Requested ISO-4217 currency code"`
}

// GetProductResponse returns complete localized cigar details, specs, SKUs, and related products.
type GetProductResponse struct {
	Body ProductDetail
}

// ListReviewsInput binds query parameters for GET /v1/reviews.
type ListReviewsInput struct {
	Locale string `query:"locale" default:"zh" doc:"Requested BCP-47 locale code"`
	Limit  int    `query:"limit" default:"12" minimum:"1" maximum:"50" doc:"Maximum number of reviews to return"`
}

// ListReviewsResponse returns verified customer reviews.
type ListReviewsResponse struct {
	Body struct {
		Reviews []Review `json:"reviews" nullable:"false" doc:"Recent verified customer reviews"`
	}
}

// SearchStoreInput binds query parameters for GET /v1/store/search.
type SearchStoreInput struct {
	Query    string `query:"q" default:"" maxLength:"100" doc:"Search term for cigars, brands, vitolas, collections, or origins"`
	Locale   string `query:"locale" default:"zh" doc:"Requested BCP-47 locale code"`
	Currency string `query:"currency" default:"CNY" doc:"Requested ISO-4217 currency code"`
	Limit    int    `query:"limit" default:"6" minimum:"1" maximum:"15" doc:"Maximum items returned per search layer"`
}

// SearchStoreResponse wraps multi-layer storefront search results.
type SearchStoreResponse struct {
	Body StoreSearchResult
}

// Handler mounts catalog HTTP endpoints onto a Huma API.
type Handler struct {
	svc *Service
	log *slog.Logger
}

// NewHandler constructs a catalog Handler.
func NewHandler(svc *Service, log *slog.Logger) *Handler {
	return &Handler{
		svc: svc,
		log: log,
	}
}

// Register mounts all catalog endpoints onto the given Huma API instance.
func (h *Handler) Register(api huma.API) {
	huma.Register(api, huma.Operation{
		OperationID: "list-collections",
		Method:      http.MethodGet,
		Path:        "/v1/collections",
		Summary:     "List active collections",
		Description: "Returns localized storefront collections with active product counts.",
		Tags:        []string{"Catalog"},
	}, h.listCollections)

	huma.Register(api, huma.Operation{
		OperationID: "get-collection",
		Method:      http.MethodGet,
		Path:        "/v1/collections/{slug}",
		Summary:     "Get collection with sorted products",
		Description: "Returns a localized collection and its active products converted into the requested currency.",
		Tags:        []string{"Catalog"},
	}, h.getCollection)

	huma.Register(api, huma.Operation{
		OperationID: "list-products",
		Method:      http.MethodGet,
		Path:        "/v1/products",
		Summary:     "Search and filter cigars and accessories",
		Description: "Returns active cigars filtered by query, brand, origin country, vitola, strength, price range, sale/new flags, and sidebar facets.",
		Tags:        []string{"Catalog"},
	}, h.listProducts)

	huma.Register(api, huma.Operation{
		OperationID: "get-product",
		Method:      http.MethodGet,
		Path:        "/v1/products/{slug}",
		Summary:     "Get product detail with 14-row specs, SKUs, bundle tiers, and related cigars",
		Description: "Returns localized cigar details, packaging SKUs, bundle pricing tiers, verified reviews, and related products.",
		Tags:        []string{"Catalog"},
	}, h.getProduct)

	huma.Register(api, huma.Operation{
		OperationID: "list-reviews",
		Method:      http.MethodGet,
		Path:        "/v1/reviews",
		Summary:     "List recent verified customer reviews",
		Description: "Returns verified buyer reviews joined with localized product references.",
		Tags:        []string{"Catalog"},
	}, h.listReviews)

	huma.Register(api, huma.Operation{
		OperationID: "search-store",
		Method:      http.MethodGet,
		Path:        "/v1/store/search",
		Summary:     "Multi-layer storefront search across cigars, collections, and origins",
		Description: "Returns matching cigars with converted integer pricing alongside curated collections and origin regions.",
		Tags:        []string{"Catalog"},
	}, h.searchStore)
}

func (h *Handler) listCollections(ctx context.Context, in *ListCollectionsInput) (*ListCollectionsResponse, error) {
	items, err := h.svc.ListCollections(ctx, in.Locale)
	if err != nil {
		h.logError(ctx, "list collections failed", err)
		return nil, huma.Error500InternalServerError("failed to list collections")
	}
	resp := &ListCollectionsResponse{}
	resp.Body.Collections = items
	return resp, nil
}

func (h *Handler) getCollection(ctx context.Context, in *GetCollectionInput) (*GetCollectionResponse, error) {
	detail, err := h.svc.GetCollection(ctx, in.Slug, in.Locale, in.Currency, in.Sort)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, huma.Error404NotFound("collection not found")
		}
		h.logError(ctx, "get collection failed", err)
		return nil, huma.Error500InternalServerError("failed to load collection")
	}
	return &GetCollectionResponse{Body: detail}, nil
}

func (h *Handler) listProducts(ctx context.Context, in *ListProductsInput) (*ListProductsResponse, error) {
	products, facets, curr, err := h.svc.ListProducts(ctx, in.Locale, in.Currency, ProductFilterOptions{
		Query:         in.Query,
		Brand:         in.Brand,
		OriginCountry: in.OriginCountry,
		Vitola:        in.Vitola,
		Strength:      in.Strength,
		MinPriceMinor: in.MinPriceMinor,
		MaxPriceMinor: in.MaxPriceMinor,
		OnSaleOnly:    in.OnSale,
		NewOnly:       in.NewOnly,
		FeaturedOnly:  in.Featured,
		Sort:          in.Sort,
	})
	if err != nil {
		h.logError(ctx, "list products failed", err)
		return nil, huma.Error500InternalServerError("failed to search products")
	}
	resp := &ListProductsResponse{}
	resp.Body.Currency = curr
	resp.Body.Products = products
	resp.Body.Facets = facets
	return resp, nil
}

func (h *Handler) getProduct(ctx context.Context, in *GetProductInput) (*GetProductResponse, error) {
	detail, err := h.svc.GetProduct(ctx, in.Slug, in.Locale, in.Currency)
	if err != nil {
		if errors.Is(err, ErrNotFound) {
			return nil, huma.Error404NotFound("product not found")
		}
		h.logError(ctx, "get product failed", err)
		return nil, huma.Error500InternalServerError("failed to load product")
	}
	return &GetProductResponse{Body: detail}, nil
}

func (h *Handler) listReviews(ctx context.Context, in *ListReviewsInput) (*ListReviewsResponse, error) {
	reviews, err := h.svc.ListReviews(ctx, in.Locale, in.Limit)
	if err != nil {
		h.logError(ctx, "list reviews failed", err)
		return nil, huma.Error500InternalServerError("failed to list reviews")
	}
	resp := &ListReviewsResponse{}
	resp.Body.Reviews = reviews
	return resp, nil
}

func (h *Handler) searchStore(ctx context.Context, in *SearchStoreInput) (*SearchStoreResponse, error) {
	result, err := h.svc.SearchStore(ctx, in.Locale, in.Currency, in.Query, in.Limit)
	if err != nil {
		h.logError(ctx, "search store failed", err)
		return nil, huma.Error500InternalServerError("failed to search store catalog")
	}
	return &SearchStoreResponse{Body: result}, nil
}

func (h *Handler) logError(ctx context.Context, msg string, err error) {
	if h.log != nil {
		h.log.ErrorContext(ctx, msg, slog.String("module", "catalog"), slog.Any("err", err))
	}
}
