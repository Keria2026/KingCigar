// Package catalog manages storefront localized products, specs, SKUs, and verified reviews.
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

// ErrNotFound indicates a requested product does not exist.
var ErrNotFound = errors.New("catalog resource not found")

// Repository defines the consumer-side persistence contract for the catalog module.
type Repository interface {
	CountActiveSKUsByOrigin(ctx context.Context, arg sqlcgen.CountActiveSKUsByOriginParams) ([]sqlcgen.CountActiveSKUsByOriginRow, error)
	SearchProducts(ctx context.Context, arg sqlcgen.SearchProductsParams) ([]sqlcgen.SearchProductsRow, error)
	GetProductBySlug(ctx context.Context, arg sqlcgen.GetProductBySlugParams) (sqlcgen.GetProductBySlugRow, error)
	ListRelatedProducts(ctx context.Context, arg sqlcgen.ListRelatedProductsParams) ([]sqlcgen.ListRelatedProductsRow, error)
	ListProductSKUsByProductID(ctx context.Context, productID int64) ([]sqlcgen.ListProductSKUsByProductIDRow, error)
	ListProductReviewsByProductID(ctx context.Context, productID int64) ([]sqlcgen.ProductReview, error)
	ListRecentVerifiedReviews(ctx context.Context, arg sqlcgen.ListRecentVerifiedReviewsParams) ([]sqlcgen.ListRecentVerifiedReviewsRow, error)
	GetCurrencyByCode(ctx context.Context, code string) (sqlcgen.GetCurrencyByCodeRow, error)
}

// ProductCard holds storefront listing, cigar specs, rating badges, and pricing fields for a product.
type ProductCard struct {
	SKUCode             string `json:"sku_code,omitempty"`
	PackagingLabel      string `json:"packaging_label,omitempty"`
	ID                  int64  `json:"id" doc:"Product identifier"`
	Slug                string `json:"slug" doc:"URL slug"`
	Brand               string `json:"brand" doc:"Cigar brand name"`
	Manufacturer        string `json:"manufacturer" doc:"Cigar factory or manufacturer"`
	OriginCountry       string `json:"origin_country" doc:"Brand origin filter key (country code or custom origin)"`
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
	IsDiscounted        bool   `json:"is_discounted" doc:"SKU price is below its compare-at price"`
	SaveAmountMinor     int64  `json:"save_amount_minor" doc:"Discount saved vs compare-at price in minor units"`
	DiscountPercent     int    `json:"discount_percent" doc:"Integer percentage off compare-at price"`
	Currency            string `json:"currency" minLength:"3" maxLength:"3" doc:"ISO-4217 uppercase currency code"`
	TotalAvailableStock int32  `json:"total_available_stock" doc:"Aggregate available units across active SKUs"`
	IsFeatured          bool   `json:"is_featured" doc:"Whether product is highlighted in featured sections"`
	IsNewArrival        bool   `json:"is_new_arrival" doc:"Whether product is highlighted as new arrival"`

	listedAt time.Time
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
	Label string `json:"label,omitempty" doc:"Localized display label when different from the filter key"`
	Count int    `json:"count" doc:"Matching active products count"`
}

// FilterFacets summarizes available Shop sidebar filter values and price bounds.
type FilterFacets struct {
	Brands        []FacetCount `json:"brands" nullable:"false" doc:"Available cigar brands"`
	Origins       []FacetCount `json:"origins" nullable:"false" doc:"Available brand origins"`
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

// StoreSearchProduct summarizes one matching cigar product for quick multi-layer storefront search.
type StoreSearchProduct struct {
	SKUCode         string `json:"sku_code"`
	PackagingLabel  string `json:"packaging_label"`
	ID              int64  `json:"id" doc:"Product identifier"`
	Slug            string `json:"slug" doc:"URL slug"`
	Title           string `json:"title" doc:"Localized product title"`
	Brand           string `json:"brand" doc:"Cigar brand name"`
	Vitola          string `json:"vitola" doc:"Cigar vitola / format"`
	OriginCountry   string `json:"origin_country" doc:"Brand origin filter key (country code or custom origin)"`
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
	Code         string `json:"code" doc:"Brand origin filter key (country code or custom origin)"`
	Label        string `json:"label" doc:"Localized origin display label"`
	ProductCount int64  `json:"product_count" doc:"Active product count for this origin"`
}

// StoreSearchResult bundles multi-layer storefront search results (products and origins).
type StoreSearchResult struct {
	Query    string               `json:"query" doc:"Trimmed search query"`
	Currency string               `json:"currency" minLength:"3" maxLength:"3" doc:"Resolved ISO-4217 currency"`
	Products []StoreSearchProduct `json:"products" nullable:"false" doc:"Matching cigars and accessories"`
	Origins  []StoreSearchOrigin  `json:"origins" nullable:"false" doc:"Matching cigar origin regions"`
}

// ProductDetail provides full PDP details matching Mister Cigar's 14-row spec table, SKUs, bundle pricing, reviews, and related products.
type ProductDetail struct {
	ID               int64         `json:"id" doc:"Product identifier"`
	Slug             string        `json:"slug" doc:"URL slug"`
	Brand            string        `json:"brand" doc:"Brand name"`
	Manufacturer     string        `json:"manufacturer" doc:"Manufacturer / Factory"`
	OriginCountry    string        `json:"origin_country" doc:"Brand origin filter key (country code or custom origin)"`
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

// Service serves catalog products, localized SKUs, and verified reviews.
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

// LocalizePackaging returns Chinese packaging for zh and English packaging for the other supported locales, with Chinese as the final fallback.
// The last two parameters retain the legacy database shape; French and German are no longer storefront locales.
func LocalizePackaging(locale, zh, en, _, _ string) string {
	if locale == "zh" && strings.TrimSpace(zh) != "" {
		return zh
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

	sortKey := opts.Sort
	if sortKey == "" {
		switch {
		case opts.OnSaleOnly:
			sortKey = "discount_desc"
		case opts.NewOnly:
			sortKey = "date_desc"
		}
	}

	// #nosec G115 -- strength is clamped 0..5.
	strengthParam := int16(max(0, min(5, opts.Strength)))

	rows, err := s.repo.SearchProducts(ctx, sqlcgen.SearchProductsParams{
		Locale:       loc,
		FeaturedOnly: opts.FeaturedOnly,
		NewOnly:      opts.NewOnly,
		OnSaleOnly:   opts.OnSaleOnly,
		DiscountSort: sortKey == "discount_desc",
		Brand:        strings.TrimSpace(opts.Brand),

		Vitola:   strings.TrimSpace(opts.Vitola),
		Strength: strengthParam,
		Query:    strings.TrimSpace(opts.Query),
	})
	if err != nil {
		return nil, FilterFacets{}, "", fmt.Errorf("search products: %w", err)
	}

	allCards := make([]ProductCard, 0, len(rows))
	// Count the alternative origins before applying the selected origin so shoppers can switch directly.
	selectedOrigin := strings.TrimSpace(opts.OriginCountry)
	originCounts := make(map[string]int)
	originLabels := make(map[string]string)
	for _, r := range rows {
		if r.OriginCountry != "" {
			originCounts[r.OriginCountry]++
			originLabels[r.OriginCountry] = r.OriginLabel
		}
		if selectedOrigin != "" && !strings.EqualFold(selectedOrigin, r.OriginCountry) {
			continue
		}
		card := toProductCard(
			r.ID, r.Slug, r.Brand, r.Manufacturer, r.OriginCountry, r.Vitola,
			r.LengthMm, r.DiameterTenthsMm, r.RingGauge, r.StrengthLevel, r.SmokingDuration,
			r.AficionadoScore, r.JournalScore, r.Title, r.ShortDescription, r.OriginLabel,
			r.PrimaryImageKey, r.ImageWidth, r.ImageHeight, r.RatingTenths, r.ReviewCount,
			r.DefaultSkuID, r.SticksCount, r.BasePriceChfCents, r.CompareAtChfCents,
			r.TotalAvailableStock, r.IsFeatured, r.IsNewArrival, r.ListedAt, curr,
		)
		card.SKUCode = r.SkuCode
		card.PackagingLabel = LocalizePackaging(loc, r.PackagingLabelZh, r.PackagingLabelEn, "", "")
		allCards = append(allCards, card)
	}

	facets := buildFacets(allCards, originCounts, originLabels)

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

	sortProductCards(filtered, sortKey)
	return filtered, facets, curr.code, nil
}

// SearchStore performs a multi-layer search across SKUs and origins using integer pricing.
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
			SKUCode: p.SKUCode, PackagingLabel: p.PackagingLabel,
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

	originOut := []StoreSearchOrigin{}
	if s.repo != nil {
		rows, countErr := s.repo.CountActiveSKUsByOrigin(ctx, sqlcgen.CountActiveSKUsByOriginParams{
			Locale: loc, Query: q, RowLimit: int32(maxItems), // #nosec G115 -- clamped to 15 above.
		})
		if countErr != nil {
			return StoreSearchResult{}, fmt.Errorf("count SKUs by origin: %w", countErr)
		}
		for _, row := range rows {
			originOut = append(originOut, StoreSearchOrigin{Code: row.OriginCountry, Label: row.Label, ProductCount: row.SkuCount})
		}
	}

	return StoreSearchResult{
		Query:    q,
		Currency: resolvedCurr,
		Products: productOut,
		Origins:  originOut,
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

	if len(skuRows) == 0 {
		return ProductDetail{}, ErrNotFound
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
			DiscountPercent:     pricing.DiscountPercent(sr.BasePriceChfCents, sr.CompareAtChfCents),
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
			r.TotalAvailableStock, r.IsFeatured, r.IsNewArrival, r.ListedAt, curr,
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
	listedAt time.Time,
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
		IsDiscounted:        baseCHFCents < compareAtCHFCents,
		SaveAmountMinor:     saveMinor,
		DiscountPercent:     pricing.DiscountPercent(baseCHFCents, compareAtCHFCents),
		Currency:            curr.code,
		TotalAvailableStock: totalStock,
		IsFeatured:          isFeatured,
		IsNewArrival:        isNewArrival,
		listedAt:            listedAt,
	}
}

func buildFacets(cards []ProductCard, originCounts map[string]int, originLabels map[string]string) FilterFacets {
	brandCounts := make(map[string]int)
	vitolaCounts := make(map[string]int)

	var minPrice int64
	var maxPrice int64
	for i, c := range cards {
		if c.Brand != "" {
			brandCounts[c.Brand]++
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

	origins := mapToSortedFacets(originCounts)
	for i, origin := range origins {
		origins[i].Label = originLabels[origin.Value]
	}
	return FilterFacets{
		Brands:        mapToSortedFacets(brandCounts),
		Origins:       origins,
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
			return a.listedAt.Compare(b.listedAt)
		})
	case "date_desc":
		slices.SortStableFunc(cards, func(a, b ProductCard) int {
			return b.listedAt.Compare(a.listedAt)
		})
	default:
		// Preserve repository ordering.
	}
}
