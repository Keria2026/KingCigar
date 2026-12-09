// Package catalog manages storefront cigar collections, localized products, specs, SKUs, and verified reviews.
package catalog

import (
	"cmp"
	"context"
	"errors"
	"fmt"
	"slices"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/modules/pricing"
	"github.com/king-cigar/backend/internal/platform/i18n"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// ErrNotFound indicates a requested collection or product does not exist.
var ErrNotFound = errors.New("catalog resource not found")

// Repository defines the consumer-side persistence contract for the catalog module.
type Repository interface {
	ListCollectionsWithCount(ctx context.Context, locale string) ([]sqlcgen.ListCollectionsWithCountRow, error)
	GetCollectionBySlug(ctx context.Context, arg sqlcgen.GetCollectionBySlugParams) (sqlcgen.GetCollectionBySlugRow, error)
	ListCollectionProducts(ctx context.Context, arg sqlcgen.ListCollectionProductsParams) ([]sqlcgen.ListCollectionProductsRow, error)
	SearchProducts(ctx context.Context, arg sqlcgen.SearchProductsParams) ([]sqlcgen.SearchProductsRow, error)
	GetProductBySlug(ctx context.Context, arg sqlcgen.GetProductBySlugParams) (sqlcgen.GetProductBySlugRow, error)
	ListRelatedProducts(ctx context.Context, arg sqlcgen.ListRelatedProductsParams) ([]sqlcgen.ListRelatedProductsRow, error)
	ListProductSKUsByProductID(ctx context.Context, productID int64) ([]sqlcgen.ListProductSKUsByProductIDRow, error)
	ListProductReviewsByProductID(ctx context.Context, productID int64) ([]sqlcgen.ProductReview, error)
	ListRecentVerifiedReviews(ctx context.Context, arg sqlcgen.ListRecentVerifiedReviewsParams) ([]sqlcgen.ListRecentVerifiedReviewsRow, error)
	GetCurrencyByCode(ctx context.Context, code string) (sqlcgen.GetCurrencyByCodeRow, error)
}

// CollectionSummary summarizes a storefront collection with localized metadata and product count.
type CollectionSummary struct {
	ID           int64  `json:"id" doc:"Collection identifier"`
	Slug         string `json:"slug" doc:"URL slug"`
	Title        string `json:"title" doc:"Localized collection title"`
	Description  string `json:"description" doc:"Localized collection description"`
	ProductCount int64  `json:"product_count" doc:"Number of active products in collection"`
}

// ProductCard holds storefront listing, cigar specs, rating badges, and pricing fields for a product.
type ProductCard struct {
	ID                  int64  `json:"id" doc:"Product identifier"`
	Slug                string `json:"slug" doc:"URL slug"`
	Brand               string `json:"brand" doc:"Cigar brand name"`
	Manufacturer        string `json:"manufacturer" doc:"Cigar factory or manufacturer"`
	OriginCountry       string `json:"origin_country" doc:"ISO-3166-1 alpha-2 origin country (CU, DO, NI, HN, FR)"`
	Vitola              string `json:"vitola" doc:"Cigar format / vitola"`
	LengthMM            int    `json:"length_mm" doc:"Cigar length in millimeters"`
	DiameterTenthsMM    int    `json:"diameter_tenths_mm" doc:"Diameter in tenths of a millimeter (e.g. 198 = 19.8mm)"`
	RingGauge           int    `json:"ring_gauge" doc:"Cigar ring gauge"`
	StrengthLevel       int    `json:"strength_level" doc:"Strength level 1-5 (0 for accessories)"`
	SmokingDuration     string `json:"smoking_duration" doc:"Recommended smoking duration"`
	AficionadoScore     int    `json:"aficionado_score" doc:"Cigar Aficionado rating score (0 if unrated)"`
	JournalScore        int    `json:"journal_score" doc:"Cigar Journal rating score (0 if unrated)"`
	Title               string `json:"title" doc:"Localized product title"`
	ShortDescription    string `json:"short_description" doc:"Localized short summary / packaging hint"`
	OriginLabel         string `json:"origin_label" doc:"Localized category / origin label"`
	PrimaryImageKey     string `json:"primary_image_key" doc:"Relative media object key"`
	ImageWidth          int32  `json:"image_width" doc:"Intrinsic image width in pixels"`
	ImageHeight         int32  `json:"image_height" doc:"Intrinsic image height in pixels"`
	RatingTenths        int    `json:"rating_tenths" doc:"Average rating in tenths of a star (e.g. 49 = 4.9)"`
	ReviewCount         int32  `json:"review_count" doc:"Verified review count"`
	DefaultSKUID        int64  `json:"default_sku_id" doc:"Default selectable SKU ID"`
	SticksCount         int    `json:"sticks_count" doc:"Sticks count of default SKU"`
	SalePriceMinor      int64  `json:"sale_price_minor" doc:"Active price in minor units"`
	CompareAtPriceMinor int64  `json:"compare_at_price_minor" doc:"Original compare-at price in minor units"`
	SaveAmountMinor     int64  `json:"save_amount_minor" doc:"Discount saved vs compare-at price in minor units"`
	DiscountPercent     int    `json:"discount_percent" doc:"Integer percentage off compare-at price"`
	Currency            string `json:"currency" minLength:"3" maxLength:"3" doc:"ISO-4217 uppercase currency code"`
	TotalAvailableStock int32  `json:"total_available_stock" doc:"Aggregate available units across active SKUs"`
	IsFeatured          bool   `json:"is_featured" doc:"Whether product is highlighted in featured sections"`
	IsNewArrival        bool   `json:"is_new_arrival" doc:"Whether product is highlighted as new arrival"`

	createdAt time.Time
}

// ProductSKU describes one selectable packaging SKU and its multi-unit bundle tiers.
type ProductSKU struct {
	ID                  int64                `json:"id" doc:"SKU identifier"`
	SKUCode             string               `json:"sku_code" doc:"Unique internal SKU code"`
	PackagingCode       string               `json:"packaging_code" doc:"Packaging variant key (box_25, box_20, tin_3, single, accessory)"`
	SticksCount         int                  `json:"sticks_count" doc:"Cigars included per unit"`
	PackagingLabel      string               `json:"packaging_label" doc:"Localized packaging label"`
	SalePriceMinor      int64                `json:"sale_price_minor" doc:"Single-unit sale price in minor units"`
	CompareAtPriceMinor int64                `json:"compare_at_price_minor" doc:"Compare-at retail price in minor units"`
	DiscountPercent     int                  `json:"discount_percent" doc:"Discount percentage off compare-at price"`
	Currency            string               `json:"currency" minLength:"3" maxLength:"3" doc:"ISO-4217 uppercase currency code"`
	AvailableStock      int32                `json:"available_stock" doc:"Available units in Swiss bonded stock"`
	ImageKey            string               `json:"image_key" doc:"Optional SKU override image relative object key"`
	GalleryImageKeys    []string             `json:"gallery_image_keys" nullable:"false" doc:"Ordered SKU gallery relative object keys"`
	ImageWidth          int32                `json:"image_width" doc:"SKU image width in pixels"`
	ImageHeight         int32                `json:"image_height" doc:"SKU image height in pixels"`
	IsDefault           bool                 `json:"is_default" doc:"Whether this SKU is selected by default"`
	BundleTiers         []pricing.BundleTier `json:"bundle_tiers" nullable:"false" doc:"1-5 unit bundle pricing options"`
}

// Review represents a verified customer review.
type Review struct {
	ID              int64     `json:"id" doc:"Review identifier"`
	ProductID       int64     `json:"product_id" doc:"Reviewed product ID"`
	ProductSlug     string    `json:"product_slug" doc:"Reviewed product slug"`
	ProductTitle    string    `json:"product_title" doc:"Localized product title"`
	ProductImageKey string    `json:"product_image_key" doc:"Product thumbnail object key"`
	AuthorMasked    string    `json:"author_masked" doc:"Privacy-masked customer display name and region"`
	Rating          int       `json:"rating" minimum:"1" maximum:"5" doc:"Star rating 1-5"`
	Headline        string    `json:"headline" doc:"Short review headline"`
	Body            string    `json:"body" doc:"Review content"`
	IsVerified      bool      `json:"is_verified" doc:"Whether purchase is verified"`
	CreatedAt       time.Time `json:"created_at" doc:"UTC review timestamp"`
}

// FacetCount pairs one filter option value with its matching active product count.
type FacetCount struct {
	Value string `json:"value" doc:"Filter value"`
	Count int    `json:"count" doc:"Matching active products count"`
}

// FilterFacets summarizes available Shop sidebar filter values and price bounds.
type FilterFacets struct {
	Brands        []FacetCount `json:"brands" nullable:"false" doc:"Available cigar brands"`
	Origins       []FacetCount `json:"origins" nullable:"false" doc:"Available ISO-3166-1 origin countries"`
	Vitolas       []FacetCount `json:"vitolas" nullable:"false" doc:"Available cigar vitolas"`
	MinPriceMinor int64        `json:"min_price_minor" doc:"Lowest active product price in minor units"`
	MaxPriceMinor int64        `json:"max_price_minor" doc:"Highest active product price in minor units"`
}

// ProductFilterOptions defines query filters for listing storefront cigars.
type ProductFilterOptions struct {
	Query         string
	Brand         string
	OriginCountry string
	Vitola        string
	Strength      int
	MinPriceMinor int64
	MaxPriceMinor int64
	OnSaleOnly    bool
	NewOnly       bool
	FeaturedOnly  bool
	Sort          string
}

// CollectionDetail bundles a collection header and its sorted products.
type CollectionDetail struct {
	Collection CollectionSummary `json:"collection" doc:"Collection metadata"`
	Currency   string            `json:"currency" minLength:"3" maxLength:"3" doc:"Active display ISO-4217 currency"`
	Locale     string            `json:"locale" doc:"Resolved BCP-47 locale"`
	Products   []ProductCard     `json:"products" nullable:"false" doc:"Sorted products in collection"`
}

// StoreSearchProduct summarizes one matching cigar product for quick multi-layer storefront search.
type StoreSearchProduct struct {
	ID              int64  `json:"id" doc:"Product identifier"`
	Slug            string `json:"slug" doc:"URL slug"`
	Title           string `json:"title" doc:"Localized product title"`
	Brand           string `json:"brand" doc:"Cigar brand name"`
	Vitola          string `json:"vitola" doc:"Cigar vitola / format"`
	OriginCountry   string `json:"origin_country" doc:"ISO-3166-1 alpha-2 origin country"`
	OriginLabel     string `json:"origin_label" doc:"Localized origin label"`
	RingGauge       int    `json:"ring_gauge" doc:"Cigar ring gauge"`
	StrengthLevel   int    `json:"strength_level" doc:"Cigar strength level (0-5)"`
	SalePriceMinor  int64  `json:"sale_price_minor" doc:"Active unit price in requested integer minor units"`
	Currency        string `json:"currency" minLength:"3" maxLength:"3" doc:"Resolved ISO-4217 uppercase currency"`
	PrimaryImageKey string `json:"primary_image_key" doc:"Relative media object key"`
	InStock         bool   `json:"in_stock" doc:"Whether any active SKU has available stock"`
}

// StoreSearchOrigin represents an active cigar producing region or atelier layer result.
type StoreSearchOrigin struct {
	Code           string `json:"code" doc:"ISO-3166-1 alpha-2 origin code"`
	Label          string `json:"label" doc:"Localized origin display label"`
	CollectionSlug string `json:"collection_slug" doc:"Primary storefront collection slug"`
	ProductCount   int64  `json:"product_count" doc:"Active product count for this origin"`
}

// StoreSearchResult bundles multi-layer storefront search results (products, collections, origins).
type StoreSearchResult struct {
	Query       string               `json:"query" doc:"Trimmed search query"`
	Currency    string               `json:"currency" minLength:"3" maxLength:"3" doc:"Resolved ISO-4217 currency"`
	Products    []StoreSearchProduct `json:"products" nullable:"false" doc:"Matching cigars and accessories"`
	Collections []CollectionSummary  `json:"collections" nullable:"false" doc:"Matching storefront collections"`
	Origins     []StoreSearchOrigin  `json:"origins" nullable:"false" doc:"Matching cigar origin regions"`
}

// ProductDetail provides full PDP details matching Mister Cigar's 14-row spec table, SKUs, bundle pricing, reviews, and related products.
type ProductDetail struct {
	ID               int64         `json:"id" doc:"Product identifier"`
	Slug             string        `json:"slug" doc:"URL slug"`
	Brand            string        `json:"brand" doc:"Brand name"`
	Manufacturer     string        `json:"manufacturer" doc:"Manufacturer / Factory"`
	OriginCountry    string        `json:"origin_country" doc:"ISO-3166-1 alpha-2 origin country"`
	Vitola           string        `json:"vitola" doc:"Cigar vitola / format"`
	LengthMM         int           `json:"length_mm" doc:"Length in mm"`
	DiameterTenthsMM int           `json:"diameter_tenths_mm" doc:"Diameter in tenths of mm"`
	RingGauge        int           `json:"ring_gauge" doc:"Ring gauge"`
	StrengthLevel    int           `json:"strength_level" doc:"Strength level 0-5"`
	SmokingDuration  string        `json:"smoking_duration" doc:"Estimated smoking duration"`
	WrapperOrigin    string        `json:"wrapper_origin" doc:"Wrapper tobacco origin"`
	BinderOrigin     string        `json:"binder_origin" doc:"Binder tobacco origin"`
	FillerOrigin     string        `json:"filler_origin" doc:"Filler tobacco origin"`
	AficionadoScore  int           `json:"aficionado_score" doc:"Cigar Aficionado rating"`
	JournalScore     int           `json:"journal_score" doc:"Cigar Journal rating"`
	Title            string        `json:"title" doc:"Localized product title"`
	ShortDescription string        `json:"short_description" doc:"Localized short summary"`
	Description      string        `json:"description" doc:"Localized full product description"`
	OriginLabel      string        `json:"origin_label" doc:"Localized origin/category badge"`
	TerroirLabel     string        `json:"terroir_label" doc:"Localized terroir / country label"`
	PrimaryImageKey  string        `json:"primary_image_key" doc:"Primary media object key"`
	GalleryImageKeys []string      `json:"gallery_image_keys" nullable:"false" doc:"Ordered gallery media object keys"`
	ImageWidth       int32         `json:"image_width" doc:"Intrinsic image width in pixels"`
	ImageHeight      int32         `json:"image_height" doc:"Intrinsic image height in pixels"`
	RatingTenths     int           `json:"rating_tenths" doc:"Average rating in tenths of a star"`
	ReviewCount      int32         `json:"review_count" doc:"Verified review count"`
	Locale           string        `json:"locale" doc:"Resolved BCP-47 locale"`
	Currency         string        `json:"currency" minLength:"3" maxLength:"3" doc:"Resolved ISO-4217 currency"`
	SKUs             []ProductSKU  `json:"skus" nullable:"false" doc:"Selectable packaging SKUs"`
	Reviews          []Review      `json:"reviews" nullable:"false" doc:"Verified customer reviews"`
	RelatedProducts  []ProductCard `json:"related_products" nullable:"false" doc:"Related cigars from same brand or origin"`
}

// Service serves catalog collections, products, localized SKUs, and verified reviews.
type Service struct {
	repo            Repository
	defaultLocale   string
	defaultCurrency string
}

// NewService constructs a catalog Service with explicit dependencies.
func NewService(repo Repository, defaultLocale, defaultCurrency string) *Service {
	return &Service{
		repo:            repo,
		defaultLocale:   i18n.NormalizeLocale(defaultLocale),
		defaultCurrency: normalizeCurrency(defaultCurrency, "CNY"),
	}
}

// LocalizePackaging returns the requested SKU packaging label with Simplified Chinese/English fallback.
func LocalizePackaging(locale, zh, en, fr, de string) string {
	switch locale {
	case "zh":
		if strings.TrimSpace(zh) != "" {
			return zh
		}
	case "fr":
		if strings.TrimSpace(fr) != "" {
			return fr
		}
	case "de":
		if strings.TrimSpace(de) != "" {
			return de
		}
	}
	if strings.TrimSpace(en) != "" {
		return en
	}
	return zh
}

func normalizeCurrency(raw, fallback string) string {
	cleaned := strings.ToUpper(strings.TrimSpace(raw))
	if len(cleaned) != 3 {
		return fallback
	}
	return cleaned
}

type resolvedCurrency struct {
	code    string
	ratePPM int64
}

func (s *Service) resolveCurrency(ctx context.Context, raw string) (resolvedCurrency, error) {
	requested := normalizeCurrency(raw, s.defaultCurrency)
	if s.repo == nil {
		return resolvedCurrency{code: "CNY", ratePPM: pricing.PPMScale}, nil
	}

	row, err := s.repo.GetCurrencyByCode(ctx, requested)
	if err == nil {
		return resolvedCurrency{
			code:    strings.ToUpper(strings.TrimSpace(row.Code)),
			ratePPM: row.ExchangeRatePpm,
		}, nil
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return resolvedCurrency{}, fmt.Errorf("lookup currency %s: %w", requested, err)
	}

	fallbackRow, fbErr := s.repo.GetCurrencyByCode(ctx, s.defaultCurrency)
	if fbErr != nil {
		if errors.Is(fbErr, pgx.ErrNoRows) {
			return resolvedCurrency{code: "CNY", ratePPM: pricing.PPMScale}, nil
		}
		return resolvedCurrency{}, fmt.Errorf("lookup fallback currency %s: %w", s.defaultCurrency, fbErr)
	}
	return resolvedCurrency{
		code:    strings.ToUpper(strings.TrimSpace(fallbackRow.Code)),
		ratePPM: fallbackRow.ExchangeRatePpm,
	}, nil
}

// ListCollections returns all active storefront collections with localized titles and product counts.
func (s *Service) ListCollections(ctx context.Context, locale string) ([]CollectionSummary, error) {
	if s.repo == nil {
		return make([]CollectionSummary, 0), nil
	}

	loc := i18n.NormalizeLocale(locale)
	rows, err := s.repo.ListCollectionsWithCount(ctx, loc)
	if err != nil {
		return nil, fmt.Errorf("list collections: %w", err)
	}

	out := make([]CollectionSummary, 0, len(rows))
	for _, row := range rows {
		out = append(out, CollectionSummary{
			ID:           row.ID,
			Slug:         row.Slug,
			Title:        row.Title,
			Description:  row.Description,
			ProductCount: row.ProductCount,
		})
	}
	return out, nil
}

// GetCollection returns a collection's localized metadata and sorted product cards.
func (s *Service) GetCollection(ctx context.Context, slug, locale, currency, sortKey string) (CollectionDetail, error) {
	if s.repo == nil {
		return CollectionDetail{}, ErrNotFound
	}

	loc := i18n.NormalizeLocale(locale)
	curr, err := s.resolveCurrency(ctx, currency)
	if err != nil {
		return CollectionDetail{}, err
	}

	colRow, err := s.repo.GetCollectionBySlug(ctx, sqlcgen.GetCollectionBySlugParams{
		Locale: loc,
		Slug:   slug,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CollectionDetail{}, ErrNotFound
		}
		return CollectionDetail{}, fmt.Errorf("get collection %s: %w", slug, err)
	}

	prodRows, err := s.repo.ListCollectionProducts(ctx, sqlcgen.ListCollectionProductsParams{
		Locale:         loc,
		CollectionSlug: slug,
	})
	if err != nil {
		return CollectionDetail{}, fmt.Errorf("list collection products %s: %w", slug, err)
	}

	cards := make([]ProductCard, 0, len(prodRows))
	for _, r := range prodRows {
		cards = append(cards, toProductCard(
			r.ID, r.Slug, r.Brand, r.Manufacturer, r.OriginCountry, r.Vitola,
			r.LengthMm, r.DiameterTenthsMm, r.RingGauge, r.StrengthLevel, r.SmokingDuration,
			r.AficionadoScore, r.JournalScore, r.Title, r.ShortDescription, r.OriginLabel,
			r.PrimaryImageKey, r.ImageWidth, r.ImageHeight, r.RatingTenths, r.ReviewCount,
			r.DefaultSkuID, r.SticksCount, r.BasePriceChfCents, r.CompareAtChfCents,
			r.TotalAvailableStock, r.IsFeatured, r.IsNewArrival, r.CreatedAt, curr,
		))
	}

	sortProductCards(cards, sortKey)

	return CollectionDetail{
		Collection: CollectionSummary{
			ID:           colRow.ID,
			Slug:         colRow.Slug,
			Title:        colRow.Title,
			Description:  colRow.Description,
			ProductCount: int64(len(cards)),
		},
		Currency: curr.code,
		Locale:   loc,
		Products: cards,
	}, nil
}

// ListProducts searches, filters, and sorts active cigars alongside computed filter facets.
func (s *Service) ListProducts(ctx context.Context, locale, currency string, opts ProductFilterOptions) ([]ProductCard, FilterFacets, string, error) {
	loc := i18n.NormalizeLocale(locale)
	curr, err := s.resolveCurrency(ctx, currency)
	if err != nil {
		return nil, FilterFacets{}, "", err
	}
	if s.repo == nil {
		return make([]ProductCard, 0), FilterFacets{
			Brands:  make([]FacetCount, 0),
			Origins: make([]FacetCount, 0),
			Vitolas: make([]FacetCount, 0),
		}, curr.code, nil
	}

	// #nosec G115 -- strength is clamped 0..5.
	strengthParam := int16(max(0, min(5, opts.Strength)))

	rows, err := s.repo.SearchProducts(ctx, sqlcgen.SearchProductsParams{
		Locale:        loc,
		FeaturedOnly:  opts.FeaturedOnly,
		NewOnly:       opts.NewOnly,
		OnSaleOnly:    opts.OnSaleOnly,
		Brand:         strings.TrimSpace(opts.Brand),
		OriginCountry: strings.TrimSpace(opts.OriginCountry),
		Vitola:        strings.TrimSpace(opts.Vitola),
		Strength:      strengthParam,
		Query:         strings.TrimSpace(opts.Query),
	})
	if err != nil {
		return nil, FilterFacets{}, "", fmt.Errorf("search products: %w", err)
	}

	allCards := make([]ProductCard, 0, len(rows))
	for _, r := range rows {
		allCards = append(allCards, toProductCard(
			r.ID, r.Slug, r.Brand, r.Manufacturer, r.OriginCountry, r.Vitola,
			r.LengthMm, r.DiameterTenthsMm, r.RingGauge, r.StrengthLevel, r.SmokingDuration,
			r.AficionadoScore, r.JournalScore, r.Title, r.ShortDescription, r.OriginLabel,
			r.PrimaryImageKey, r.ImageWidth, r.ImageHeight, r.RatingTenths, r.ReviewCount,
			r.DefaultSkuID, r.SticksCount, r.BasePriceChfCents, r.CompareAtChfCents,
			r.TotalAvailableStock, r.IsFeatured, r.IsNewArrival, r.CreatedAt, curr,
		))
	}

	facets := buildFacets(allCards)

	filtered := make([]ProductCard, 0, len(allCards))
	for _, c := range allCards {
		if opts.MinPriceMinor > 0 && c.SalePriceMinor < opts.MinPriceMinor {
			continue
		}
		if opts.MaxPriceMinor > 0 && c.SalePriceMinor > opts.MaxPriceMinor {
			continue
		}
		filtered = append(filtered, c)
	}

	sortProductCards(filtered, opts.Sort)
	return filtered, facets, curr.code, nil
}

type originDescriptor struct {
	code           string
	collectionSlug string
	labels         map[string]string
	keywords       string
}

var originCatalog = []originDescriptor{
	{
		code:           "CU",
		collectionSlug: "cuban-cigars",
		labels: map[string]string{
			"zh": "古巴产区",
			"en": "Cuba (Habanos)",
			"ja": "キューバ（ハバノス）",
			"ko": "쿠바 (하바노스)",
			"fr": "Cuba (Habanos)",
			"de": "Kuba (Habanos)",
		},
		keywords: "cu cuba habanos 古巴 哈瓦那",
	},
	{
		code:           "DO",
		collectionSlug: "dominican-cigars",
		labels: map[string]string{
			"zh": "多米尼加产区",
			"en": "Dominican Republic",
			"ja": "ドミニカ共和国",
			"ko": "도미니카 공화국",
			"fr": "République dominicaine",
			"de": "Dominikanische Republik",
		},
		keywords: "do dominican santiago 多米尼加",
	},
	{
		code:           "NI",
		collectionSlug: "nicaraguan-cigars",
		labels: map[string]string{
			"zh": "尼加拉瓜产区",
			"en": "Nicaragua",
			"ja": "ニカラグア",
			"ko": "니카라과",
			"fr": "Nicaragua",
			"de": "Nicaragua",
		},
		keywords: "ni nicaragua esteli 尼加拉瓜",
	},
	{
		code:           "HN",
		collectionSlug: "honduran-cigars",
		labels: map[string]string{
			"zh": "洪都拉斯产区",
			"en": "Honduras",
			"ja": "ホンジュラス",
			"ko": "온두라스",
			"fr": "Honduras",
			"de": "Honduras",
		},
		keywords: "hn honduras danli 洪都拉斯",
	},
	{
		code:           "FR",
		collectionSlug: "accessories",
		labels: map[string]string{
			"zh": "法国工坊配件",
			"en": "France Atelier",
			"ja": "フランス・アトリエ",
			"ko": "프랑스 아틀리에",
			"fr": "Atelier France",
			"de": "Frankreich Atelier",
		},
		keywords: "fr france elie bleu 法国 配件 保湿盒",
	},
}

// SearchStore performs a multi-layer search across cigars, collections, and origins using integer pricing.
func (s *Service) SearchStore(ctx context.Context, locale, currency, query string, limit int) (StoreSearchResult, error) {
	loc := i18n.NormalizeLocale(locale)
	curr, err := s.resolveCurrency(ctx, currency)
	if err != nil {
		return StoreSearchResult{}, err
	}

	q := strings.TrimSpace(query)
	maxItems := min(max(limit, 1), 15)
	if limit <= 0 {
		maxItems = 6
	}

	products, _, resolvedCurr, err := s.ListProducts(ctx, loc, curr.code, ProductFilterOptions{
		Query: q,
		Sort:  "featured",
	})
	if err != nil {
		return StoreSearchResult{}, err
	}

	productOut := make([]StoreSearchProduct, 0, min(len(products), maxItems))
	for _, p := range products {
		if len(productOut) >= maxItems {
			break
		}
		productOut = append(productOut, StoreSearchProduct{
			ID:              p.ID,
			Slug:            p.Slug,
			Title:           p.Title,
			Brand:           p.Brand,
			Vitola:          p.Vitola,
			OriginCountry:   p.OriginCountry,
			OriginLabel:     p.OriginLabel,
			RingGauge:       p.RingGauge,
			StrengthLevel:   p.StrengthLevel,
			SalePriceMinor:  p.SalePriceMinor,
			Currency:        p.Currency,
			PrimaryImageKey: p.PrimaryImageKey,
			InStock:         p.TotalAvailableStock > 0,
		})
	}

	collections, err := s.ListCollections(ctx, loc)
	if err != nil {
		return StoreSearchResult{}, err
	}

	qLower := strings.ToLower(q)
	collectionBySlug := make(map[string]CollectionSummary, len(collections))
	matchedCollections := make([]CollectionSummary, 0, maxItems)
	for _, col := range collections {
		collectionBySlug[col.Slug] = col
		if qLower == "" ||
			strings.Contains(strings.ToLower(col.Title), qLower) ||
			strings.Contains(strings.ToLower(col.Description), qLower) ||
			strings.Contains(strings.ToLower(col.Slug), qLower) {
			if len(matchedCollections) < maxItems {
				matchedCollections = append(matchedCollections, col)
			}
		}
	}

	originOut := make([]StoreSearchOrigin, 0, min(len(originCatalog), maxItems))
	for _, desc := range originCatalog {
		if len(originOut) >= maxItems {
			break
		}
		label := desc.labels[loc]
		if label == "" {
			label = desc.labels["en"]
		}
		col := collectionBySlug[desc.collectionSlug]
		if qLower != "" &&
			!strings.Contains(strings.ToLower(label), qLower) &&
			!strings.Contains(desc.keywords, qLower) &&
			!strings.Contains(strings.ToLower(col.Title), qLower) {
			continue
		}
		originOut = append(originOut, StoreSearchOrigin{
			Code:           desc.code,
			Label:          label,
			CollectionSlug: desc.collectionSlug,
			ProductCount:   col.ProductCount,
		})
	}

	return StoreSearchResult{
		Query:       q,
		Currency:    resolvedCurr,
		Products:    productOut,
		Collections: matchedCollections,
		Origins:     originOut,
	}, nil
}

// GetProduct returns complete localized cigar details, 14-row spec fields, SKUs with bundle tiers, reviews, and related cigars.
func (s *Service) GetProduct(ctx context.Context, slug, locale, currency string) (ProductDetail, error) {
	if s.repo == nil {
		return ProductDetail{}, ErrNotFound
	}

	loc := i18n.NormalizeLocale(locale)
	curr, err := s.resolveCurrency(ctx, currency)
	if err != nil {
		return ProductDetail{}, err
	}

	pRow, err := s.repo.GetProductBySlug(ctx, sqlcgen.GetProductBySlugParams{
		Locale: loc,
		Slug:   slug,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ProductDetail{}, ErrNotFound
		}
		return ProductDetail{}, fmt.Errorf("get product %s: %w", slug, err)
	}

	skuRows, err := s.repo.ListProductSKUsByProductID(ctx, pRow.ID)
	if err != nil {
		return ProductDetail{}, fmt.Errorf("list product skus %d: %w", pRow.ID, err)
	}

	reviewRows, err := s.repo.ListProductReviewsByProductID(ctx, pRow.ID)
	if err != nil {
		return ProductDetail{}, fmt.Errorf("list product reviews %d: %w", pRow.ID, err)
	}

	relatedRows, err := s.repo.ListRelatedProducts(ctx, sqlcgen.ListRelatedProductsParams{
		Locale:           loc,
		ExcludeProductID: pRow.ID,
		Brand:            pRow.Brand,
		OriginCountry:    pRow.OriginCountry,
		RowLimit:         4,
	})
	if err != nil {
		return ProductDetail{}, fmt.Errorf("list related products %d: %w", pRow.ID, err)
	}

	skus := make([]ProductSKU, 0, len(skuRows))
	for _, sr := range skuRows {
		saleMinor := pricing.ConvertFromCHFCents(sr.BasePriceChfCents, curr.ratePPM)
		compareMinor := pricing.ConvertFromCHFCents(sr.CompareAtChfCents, curr.ratePPM)

		skuGallery := make([]string, 0, len(sr.GalleryImageKeys))
		skuGallery = append(skuGallery, sr.GalleryImageKeys...)
		if len(skuGallery) == 0 && sr.ImageKey != "" {
			skuGallery = append(skuGallery, sr.ImageKey)
		}

		skus = append(skus, ProductSKU{
			ID:                  sr.ID,
			SKUCode:             sr.SkuCode,
			PackagingCode:       sr.PackagingCode,
			SticksCount:         int(sr.SticksCount),
			PackagingLabel:      LocalizePackaging(loc, sr.PackagingLabelZh, sr.PackagingLabelEn, sr.PackagingLabelFr, sr.PackagingLabelDe),
			SalePriceMinor:      saleMinor,
			CompareAtPriceMinor: compareMinor,
			DiscountPercent:     pricing.DiscountPercent(saleMinor, compareMinor),
			Currency:            curr.code,
			AvailableStock:      sr.AvailableStock,
			ImageKey:            sr.ImageKey,
			GalleryImageKeys:    skuGallery,
			ImageWidth:          sr.ImageWidth,
			ImageHeight:         sr.ImageHeight,
			IsDefault:           sr.IsDefault,
			BundleTiers:         pricing.BuildBundleTiers(sr.BasePriceChfCents, sr.CompareAtChfCents, curr.ratePPM, curr.code, int(sr.SticksCount)),
		})
	}

	reviews := make([]Review, 0, len(reviewRows))
	for _, rr := range reviewRows {
		reviews = append(reviews, Review{
			ID:              rr.ID,
			ProductID:       rr.ProductID,
			ProductSlug:     pRow.Slug,
			ProductTitle:    pRow.Title,
			ProductImageKey: pRow.PrimaryImageKey,
			AuthorMasked:    rr.AuthorMasked,
			Rating:          int(rr.Rating),
			Headline:        rr.Headline,
			Body:            rr.Body,
			IsVerified:      rr.IsVerified,
			CreatedAt:       rr.CreatedAt.UTC(),
		})
	}

	related := make([]ProductCard, 0, len(relatedRows))
	for _, r := range relatedRows {
		related = append(related, toProductCard(
			r.ID, r.Slug, r.Brand, r.Manufacturer, r.OriginCountry, r.Vitola,
			r.LengthMm, r.DiameterTenthsMm, r.RingGauge, r.StrengthLevel, r.SmokingDuration,
			r.AficionadoScore, r.JournalScore, r.Title, r.ShortDescription, r.OriginLabel,
			r.PrimaryImageKey, r.ImageWidth, r.ImageHeight, r.RatingTenths, r.ReviewCount,
			r.DefaultSkuID, r.SticksCount, r.BasePriceChfCents, r.CompareAtChfCents,
			r.TotalAvailableStock, r.IsFeatured, r.IsNewArrival, r.CreatedAt, curr,
		))
	}

	gallery := make([]string, 0, len(pRow.GalleryImageKeys))
	gallery = append(gallery, pRow.GalleryImageKeys...)
	if len(gallery) == 0 && pRow.PrimaryImageKey != "" {
		gallery = append(gallery, pRow.PrimaryImageKey)
	}

	return ProductDetail{
		ID:               pRow.ID,
		Slug:             pRow.Slug,
		Brand:            pRow.Brand,
		Manufacturer:     pRow.Manufacturer,
		OriginCountry:    strings.TrimSpace(pRow.OriginCountry),
		Vitola:           pRow.Vitola,
		LengthMM:         int(pRow.LengthMm),
		DiameterTenthsMM: int(pRow.DiameterTenthsMm),
		RingGauge:        int(pRow.RingGauge),
		StrengthLevel:    int(pRow.StrengthLevel),
		SmokingDuration:  pRow.SmokingDuration,
		WrapperOrigin:    pRow.WrapperOrigin,
		BinderOrigin:     pRow.BinderOrigin,
		FillerOrigin:     pRow.FillerOrigin,
		AficionadoScore:  int(pRow.AficionadoScore),
		JournalScore:     int(pRow.JournalScore),
		Title:            pRow.Title,
		ShortDescription: pRow.ShortDescription,
		Description:      pRow.Description,
		OriginLabel:      pRow.OriginLabel,
		TerroirLabel:     pRow.TerroirLabel,
		PrimaryImageKey:  pRow.PrimaryImageKey,
		GalleryImageKeys: gallery,
		ImageWidth:       pRow.ImageWidth,
		ImageHeight:      pRow.ImageHeight,
		RatingTenths:     int(pRow.RatingTenths),
		ReviewCount:      pRow.ReviewCount,
		Locale:           loc,
		Currency:         curr.code,
		SKUs:             skus,
		Reviews:          reviews,
		RelatedProducts:  related,
	}, nil
}

// ListReviews returns recent verified customer reviews for storefront social proof sections.
func (s *Service) ListReviews(ctx context.Context, locale string, limit int) ([]Review, error) {
	if s.repo == nil {
		return make([]Review, 0), nil
	}

	loc := i18n.NormalizeLocale(locale)
	if limit <= 0 || limit > 50 {
		limit = 12
	}

	// #nosec G115 -- limit is bounded to 1..50 above.
	rows, err := s.repo.ListRecentVerifiedReviews(ctx, sqlcgen.ListRecentVerifiedReviewsParams{
		Locale:   loc,
		RowLimit: int32(limit),
	})
	if err != nil {
		return nil, fmt.Errorf("list recent reviews: %w", err)
	}

	out := make([]Review, 0, len(rows))
	for _, r := range rows {
		out = append(out, Review{
			ID:              r.ID,
			ProductID:       r.ProductID,
			ProductSlug:     r.ProductSlug,
			ProductTitle:    r.ProductTitle,
			ProductImageKey: r.ProductImageKey,
			AuthorMasked:    r.AuthorMasked,
			Rating:          int(r.Rating),
			Headline:        r.Headline,
			Body:            r.Body,
			IsVerified:      r.IsVerified,
			CreatedAt:       r.CreatedAt.UTC(),
		})
	}
	return out, nil
}

func toProductCard(
	id int64,
	slug, brand, manufacturer, originCountry, vitola string,
	lengthMM, diameterTenthsMM, ringGauge, strengthLevel int16,
	smokingDuration string,
	aficionadoScore, journalScore int16,
	title, shortDesc, originLabel, imageKey string,
	imgW, imgH int32,
	ratingTenths int16,
	reviewCount int32,
	defaultSKUID int64,
	sticksCount int16,
	baseCHFCents, compareAtCHFCents int64,
	totalStock int32,
	isFeatured, isNewArrival bool,
	createdAt time.Time,
	curr resolvedCurrency,
) ProductCard {
	saleMinor := pricing.ConvertFromCHFCents(baseCHFCents, curr.ratePPM)
	compareMinor := pricing.ConvertFromCHFCents(compareAtCHFCents, curr.ratePPM)
	saveMinor := max(compareMinor-saleMinor, 0)

	return ProductCard{
		ID:                  id,
		Slug:                slug,
		Brand:               brand,
		Manufacturer:        manufacturer,
		OriginCountry:       strings.TrimSpace(originCountry),
		Vitola:              vitola,
		LengthMM:            int(lengthMM),
		DiameterTenthsMM:    int(diameterTenthsMM),
		RingGauge:           int(ringGauge),
		StrengthLevel:       int(strengthLevel),
		SmokingDuration:     smokingDuration,
		AficionadoScore:     int(aficionadoScore),
		JournalScore:        int(journalScore),
		Title:               title,
		ShortDescription:    shortDesc,
		OriginLabel:         originLabel,
		PrimaryImageKey:     imageKey,
		ImageWidth:          imgW,
		ImageHeight:         imgH,
		RatingTenths:        int(ratingTenths),
		ReviewCount:         reviewCount,
		DefaultSKUID:        defaultSKUID,
		SticksCount:         int(sticksCount),
		SalePriceMinor:      saleMinor,
		CompareAtPriceMinor: compareMinor,
		SaveAmountMinor:     saveMinor,
		DiscountPercent:     pricing.DiscountPercent(saleMinor, compareMinor),
		Currency:            curr.code,
		TotalAvailableStock: totalStock,
		IsFeatured:          isFeatured,
		IsNewArrival:        isNewArrival,
		createdAt:           createdAt,
	}
}

func buildFacets(cards []ProductCard) FilterFacets {
	brandCounts := make(map[string]int)
	originCounts := make(map[string]int)
	vitolaCounts := make(map[string]int)

	var minPrice int64
	var maxPrice int64
	for i, c := range cards {
		if c.Brand != "" {
			brandCounts[c.Brand]++
		}
		if c.OriginCountry != "" {
			originCounts[c.OriginCountry]++
		}
		if c.Vitola != "" {
			vitolaCounts[c.Vitola]++
		}
		if i == 0 || c.SalePriceMinor < minPrice {
			minPrice = c.SalePriceMinor
		}
		if c.SalePriceMinor > maxPrice {
			maxPrice = c.SalePriceMinor
		}
	}

	return FilterFacets{
		Brands:        mapToSortedFacets(brandCounts),
		Origins:       mapToSortedFacets(originCounts),
		Vitolas:       mapToSortedFacets(vitolaCounts),
		MinPriceMinor: minPrice,
		MaxPriceMinor: maxPrice,
	}
}

func mapToSortedFacets(counts map[string]int) []FacetCount {
	out := make([]FacetCount, 0, len(counts))
	for k, v := range counts {
		out = append(out, FacetCount{Value: k, Count: v})
	}
	slices.SortFunc(out, func(a, b FacetCount) int {
		if c := cmp.Compare(b.Count, a.Count); c != 0 {
			return c
		}
		return cmp.Compare(a.Value, b.Value)
	})
	return out
}

func sortProductCards(cards []ProductCard, sortKey string) {
	switch sortKey {
	case "best_selling":
		slices.SortStableFunc(cards, func(a, b ProductCard) int {
			if c := cmp.Compare(b.ReviewCount, a.ReviewCount); c != 0 {
				return c
			}
			return cmp.Compare(b.RatingTenths, a.RatingTenths)
		})
	case "rating_desc":
		slices.SortStableFunc(cards, func(a, b ProductCard) int {
			if c := cmp.Compare(b.AficionadoScore, a.AficionadoScore); c != 0 {
				return c
			}
			return cmp.Compare(b.RatingTenths, a.RatingTenths)
		})
	case "alpha_asc":
		slices.SortStableFunc(cards, func(a, b ProductCard) int {
			return cmp.Compare(strings.ToLower(a.Title), strings.ToLower(b.Title))
		})
	case "alpha_desc":
		slices.SortStableFunc(cards, func(a, b ProductCard) int {
			return cmp.Compare(strings.ToLower(b.Title), strings.ToLower(a.Title))
		})
	case "price_asc":
		slices.SortStableFunc(cards, func(a, b ProductCard) int {
			return cmp.Compare(a.SalePriceMinor, b.SalePriceMinor)
		})
	case "price_desc":
		slices.SortStableFunc(cards, func(a, b ProductCard) int {
			return cmp.Compare(b.SalePriceMinor, a.SalePriceMinor)
		})
	case "date_asc":
		slices.SortStableFunc(cards, func(a, b ProductCard) int {
			return a.createdAt.Compare(b.createdAt)
		})
	case "date_desc":
		slices.SortStableFunc(cards, func(a, b ProductCard) int {
			return b.createdAt.Compare(a.createdAt)
		})
	default:
		// Preserve repository featured/collection ordering.
	}
}
