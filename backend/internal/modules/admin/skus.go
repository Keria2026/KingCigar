package admin

import (
	"context"
	"errors"
	"fmt"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/modules/pricing"
	"github.com/king-cigar/backend/internal/platform/i18n"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// ProductSummary describes a parent storefront cigar product available when creating SKUs.
type ProductSummary struct {
	ID              int64  `json:"id" doc:"Product ID"`
	Slug            string `json:"slug" doc:"URL slug"`
	Brand           string `json:"brand" doc:"Brand name"`
	OriginCountry   string `json:"origin_country" doc:"Brand origin filter key"`
	Vitola          string `json:"vitola" doc:"Cigar vitola"`
	RingGauge       int    `json:"ring_gauge" doc:"Ring gauge"`
	StrengthLevel   int    `json:"strength_level" doc:"Strength level 0-5"`
	Title           string `json:"title" doc:"Localized product title"`
	PrimaryImageKey string `json:"primary_image_key" doc:"Primary image object key"`
	IsActive        bool   `json:"is_active" doc:"Whether product is active"`
	SKUCount        int64  `json:"sku_count" doc:"Count of SKUs attached to this product"`
}

// SKUSpecifications holds the technical details shown on the storefront listing.
type SKUSpecifications struct {
	Manufacturer     string `json:"manufacturer" maxLength:"250"`
	WrapperOrigin    string `json:"wrapper_origin" maxLength:"250"`
	BinderOrigin     string `json:"binder_origin" maxLength:"250"`
	FillerOrigin     string `json:"filler_origin" maxLength:"250"`
	Vitola           string `json:"vitola" maxLength:"250"`
	LengthMm         int16  `json:"length_mm" minimum:"0"`
	DiameterTenthsMm int16  `json:"diameter_tenths_mm" minimum:"0"`
	RingGauge        int16  `json:"ring_gauge" minimum:"0"`
	SmokingDuration  string `json:"smoking_duration" maxLength:"250"`
	TerroirLabel     string `json:"terroir_label" maxLength:"250"`
}

// SKUItem exposes complete editable SKU pricing, packaging, spec attributes, and stock details.
type SKUItem struct {
	Specifications    SKUSpecifications `json:"specifications"`
	ID                int64             `json:"id" doc:"SKU ID"`
	ProductID         int64             `json:"product_id" doc:"Parent product ID"`
	ProductSlug       string            `json:"product_slug" doc:"Parent product slug"`
	ProductTitle      string            `json:"product_title" doc:"Localized parent product title"`
	ProductBrand      string            `json:"product_brand" doc:"Parent product brand"`
	ProductImageKey   string            `json:"product_image_key" doc:"Parent product image object key"`
	ImageKey          string            `json:"image_key" doc:"SKU primary image relative object key"`
	GalleryImageKeys  []string          `json:"gallery_image_keys" nullable:"false" doc:"Ordered SKU gallery relative object keys"`
	ImageWidth        int32             `json:"image_width" doc:"Primary image width in pixels"`
	ImageHeight       int32             `json:"image_height" doc:"Primary image height in pixels"`
	SKUCode           string            `json:"sku_code" doc:"Unique internal SKU code"`
	Barcode           string            `json:"barcode" doc:"EAN/UPC barcode or warehouse label"`
	PackagingCode     string            `json:"packaging_code" doc:"Packaging variant key"`
	SticksCount       int               `json:"sticks_count" doc:"Cigars per unit"`
	PackagingLabel    string            `json:"packaging_label" doc:"Localized active packaging label"`
	PackagingLabelZh  string            `json:"packaging_label_zh" doc:"Simplified Chinese packaging label"`
	PackagingLabelEn  string            `json:"packaging_label_en" doc:"English packaging label"`
	PackagingLabelFr  string            `json:"packaging_label_fr" doc:"French packaging label"`
	PackagingLabelDe  string            `json:"packaging_label_de" doc:"German packaging label"`
	BasePriceCHFCents int64             `json:"base_price_chf_cents" doc:"Sale price in CHF cents"`
	CompareAtCHFCents int64             `json:"compare_at_chf_cents" doc:"Compare-at retail price in CHF cents"`
	CostCHFCents      int64             `json:"cost_chf_cents" doc:"Unit cost in CHF cents"`
	DiscountPercent   int               `json:"discount_percent" doc:"Calculated retail discount percentage"`
	AvailableStock    int32             `json:"available_stock" doc:"Current sellable units in stock"`
	LowStockThreshold int32             `json:"low_stock_threshold" doc:"Alert threshold for low stock"`
	IsLowStock        bool              `json:"is_low_stock" doc:"True when active and available stock <= threshold"`
	WeightGrams       int32             `json:"weight_grams" doc:"Parcel shipping weight per unit in grams"`
	SpecAttributes    map[string]string `json:"spec_attributes" nullable:"false" doc:"Custom specification key-value attributes"`
	IsDefault         bool              `json:"is_default" doc:"Whether this SKU is the product default"`
	IsActive          bool              `json:"is_active" doc:"Whether SKU is sellable"`
	CreatedAt         time.Time         `json:"created_at" doc:"Creation UTC timestamp"`
	UpdatedAt         time.Time         `json:"updated_at" doc:"Last update UTC timestamp"`
}

// CreateSKUInput validates fields for creating a new product SKU variant.
type CreateSKUInput struct {
	Specifications    *SKUSpecifications `json:"specifications,omitempty" doc:"Replace the technical details; omitted preserves existing values"`
	ProductID         int64              `json:"product_id,omitempty" minimum:"1" doc:"Optional legacy listing used as a metadata template"`
	Brand             string             `json:"brand,omitempty" maxLength:"80" doc:"Brand for the new SKU"`
	Title             string             `json:"title,omitempty" maxLength:"160" doc:"Localized SKU listing title"`
	SKUCode           string             `json:"sku_code" minLength:"2" maxLength:"64" doc:"Unique uppercase SKU code"`
	Barcode           string             `json:"barcode,omitempty" maxLength:"64" doc:"Optional barcode/EAN"`
	PackagingCode     string             `json:"packaging_code,omitempty" maxLength:"40" doc:"Optional packaging code; defaults to standard"`
	SticksCount       int                `json:"sticks_count" minimum:"1" maximum:"500" default:"1" doc:"Cigars included per SKU unit"`
	PackagingLabelZh  string             `json:"packaging_label_zh" minLength:"1" maxLength:"120" doc:"Simplified Chinese packaging label"`
	PackagingLabelEn  string             `json:"packaging_label_en" maxLength:"120" doc:"English packaging label (defaults to Chinese)"`
	PackagingLabelFr  string             `json:"packaging_label_fr" maxLength:"120" doc:"French packaging label"`
	PackagingLabelDe  string             `json:"packaging_label_de" maxLength:"120" doc:"German packaging label"`
	BasePriceCHFCents int64              `json:"base_price_chf_cents" minimum:"1" doc:"Sale price in CHF cents"`
	CompareAtCHFCents int64              `json:"compare_at_chf_cents" minimum:"1" doc:"Compare-at retail price in CHF cents"`
	CostCHFCents      int64              `json:"cost_chf_cents" minimum:"0" doc:"Cost per unit in CHF cents"`
	AvailableStock    int32              `json:"available_stock" minimum:"0" doc:"Initial available stock count"`
	LowStockThreshold *int32             `json:"low_stock_threshold,omitempty" nullable:"false" minimum:"0" default:"5" doc:"Low stock alert threshold"`
	WeightGrams       int32              `json:"weight_grams" minimum:"0" default:"320" doc:"Shipping weight in grams"`
	SpecAttributes    map[string]string  `json:"spec_attributes" doc:"Custom key-value specifications"`
	ImageKey          string             `json:"image_key" maxLength:"255" doc:"Optional SKU cover image relative object key"`
	GalleryImageKeys  []string           `json:"gallery_image_keys" maxItems:"8" doc:"Optional ordered SKU gallery object keys"`
	ImageWidth        int32              `json:"image_width" minimum:"0" maximum:"20000" doc:"Primary image width in pixels"`
	ImageHeight       int32              `json:"image_height" minimum:"0" maximum:"20000" doc:"Primary image height in pixels"`
	IsDefault         bool               `json:"is_default,omitempty" doc:"Legacy compatibility flag; every SKU has its own listing"`
	IsActive          *bool              `json:"is_active,omitempty" nullable:"false" default:"true" doc:"Enable SKU for storefront purchase"`
}

// UpdateSKUInput selectively updates pricing, labels, specs, stock, or flags on an existing SKU.
type UpdateSKUInput struct {
	Specifications    *SKUSpecifications `json:"specifications,omitempty" doc:"Replace the technical details; omitted preserves existing values"`
	Brand             *string            `json:"brand,omitempty" minLength:"1" maxLength:"80"`
	Title             *string            `json:"title,omitempty" minLength:"1" maxLength:"160"`
	SKUCode           *string            `json:"sku_code,omitempty" minLength:"2" maxLength:"64" doc:"Updated SKU code"`
	Barcode           *string            `json:"barcode,omitempty" maxLength:"64" doc:"Updated barcode"`
	PackagingCode     *string            `json:"packaging_code,omitempty" minLength:"1" maxLength:"40" doc:"Updated packaging code"`
	SticksCount       *int               `json:"sticks_count,omitempty" minimum:"1" maximum:"500" doc:"Updated cigar sticks count"`
	PackagingLabelZh  *string            `json:"packaging_label_zh,omitempty" minLength:"1" maxLength:"120" doc:"Updated Chinese packaging label"`
	PackagingLabelEn  *string            `json:"packaging_label_en,omitempty" maxLength:"120" doc:"Updated English packaging label"`
	PackagingLabelFr  *string            `json:"packaging_label_fr,omitempty" maxLength:"120" doc:"Updated French packaging label"`
	PackagingLabelDe  *string            `json:"packaging_label_de,omitempty" maxLength:"120" doc:"Updated German packaging label"`
	BasePriceCHFCents *int64             `json:"base_price_chf_cents,omitempty" minimum:"1" doc:"Updated sale price in CHF cents"`
	CompareAtCHFCents *int64             `json:"compare_at_chf_cents,omitempty" minimum:"1" doc:"Updated compare-at price in CHF cents"`
	CostCHFCents      *int64             `json:"cost_chf_cents,omitempty" minimum:"0" doc:"Updated cost in CHF cents"`
	AvailableStock    *int32             `json:"available_stock,omitempty" minimum:"0" doc:"Updated available stock"`
	LowStockThreshold *int32             `json:"low_stock_threshold,omitempty" minimum:"0" doc:"Updated low stock alert threshold"`
	WeightGrams       *int32             `json:"weight_grams,omitempty" minimum:"0" doc:"Updated shipping weight in grams"`
	SpecAttributes    *map[string]string `json:"spec_attributes,omitempty" doc:"Replacement custom specification map"`
	ImageKey          *string            `json:"image_key,omitempty" maxLength:"255" doc:"Updated SKU cover image relative object key"`
	GalleryImageKeys  *[]string          `json:"gallery_image_keys,omitempty" maxItems:"8" doc:"Replacement ordered SKU gallery object keys"`
	ImageWidth        *int32             `json:"image_width,omitempty" minimum:"0" maximum:"20000" doc:"Updated primary image width in pixels"`
	ImageHeight       *int32             `json:"image_height,omitempty" minimum:"0" maximum:"20000" doc:"Updated primary image height in pixels"`
	IsDefault         *bool              `json:"is_default,omitempty" doc:"Promote SKU to default"`
	IsActive          *bool              `json:"is_active,omitempty" doc:"Toggle SKU availability"`
}

// AdjustStockInput adjusts inventory either by signed delta or explicit absolute quantity.
type AdjustStockInput struct {
	Delta    *int32 `json:"delta,omitempty" doc:"Signed stock delta (e.g. +10 or -1)"`
	Quantity *int32 `json:"quantity,omitempty" minimum:"0" doc:"Absolute stock quantity override"`
	Reason   string `json:"reason" maxLength:"160" doc:"Audit reason for adjustment"`
}

// ListProducts returns parent products with active SKU counts for SKU filtering and creation.
func (s *Service) ListProducts(ctx context.Context, locale string) ([]ProductSummary, error) {
	if s.pool == nil {
		return make([]ProductSummary, 0), nil
	}

	loc := i18n.NormalizeLocale(locale)
	rows, err := sqlcgen.New(s.pool).ListAdminProducts(ctx, loc)
	if err != nil {
		return nil, fmt.Errorf("list admin products: %w", err)
	}

	out := make([]ProductSummary, 0, len(rows))
	for _, r := range rows {
		out = append(out, ProductSummary{
			ID:              r.ID,
			Slug:            r.Slug,
			Brand:           r.Brand,
			OriginCountry:   strings.TrimSpace(r.OriginCountry),
			Vitola:          r.Vitola,
			RingGauge:       int(r.RingGauge),
			StrengthLevel:   int(r.StrengthLevel),
			Title:           r.Title,
			PrimaryImageKey: r.PrimaryImageKey,
			IsActive:        r.IsActive,
			SKUCount:        r.SkuCount,
		})
	}
	return out, nil
}

// ListSKUs lists SKUs with optional text search, parent product filter, status filter, and stock state filter.
func (s *Service) ListSKUs(
	ctx context.Context,
	locale string,
	query string,
	productID int64,
	statusFilter string,
	stockFilter string,
) ([]SKUItem, error) {
	if s.pool == nil {
		return make([]SKUItem, 0), nil
	}

	loc := i18n.NormalizeLocale(locale)
	rows, err := sqlcgen.New(s.pool).ListAdminSKUs(ctx, loc)
	if err != nil {
		return nil, fmt.Errorf("list admin skus: %w", err)
	}

	cleanedQ := strings.ToLower(strings.TrimSpace(query))
	cleanedStatus := strings.ToLower(strings.TrimSpace(statusFilter))
	cleanedStock := strings.ToLower(strings.TrimSpace(stockFilter))

	out := make([]SKUItem, 0, len(rows))
	for _, r := range rows {
		item := mapGetSKUItem(loc, sqlcgen.GetAdminSKUByIDRow(r))
		if productID > 0 && item.ProductID != productID {
			continue
		}
		if cleanedStatus == "active" && !item.IsActive {
			continue
		}
		if cleanedStatus == "inactive" && item.IsActive {
			continue
		}
		if cleanedStock == "low" && (item.AvailableStock <= 0 || !item.IsLowStock) {
			continue
		}
		if cleanedStock == "out" && item.AvailableStock != 0 {
			continue
		}
		if cleanedQ != "" && !matchesSKUQuery(item, cleanedQ) {
			continue
		}
		out = append(out, item)
	}
	return out, nil
}

func saveSKUSpecifications(ctx context.Context, q *sqlcgen.Queries, productID int64, locale string, spec *SKUSpecifications) error {
	if spec == nil {
		return nil
	}
	if spec.LengthMm < 0 || spec.DiameterTenthsMm < 0 || spec.RingGauge < 0 {
		return fmt.Errorf("%w: SKU dimensions cannot be negative", ErrInvalidInput)
	}
	err := q.SetSKUListingSpecifications(ctx, sqlcgen.SetSKUListingSpecificationsParams{
		ID:               productID,
		Manufacturer:     strings.TrimSpace(spec.Manufacturer),
		WrapperOrigin:    strings.TrimSpace(spec.WrapperOrigin),
		BinderOrigin:     strings.TrimSpace(spec.BinderOrigin),
		FillerOrigin:     strings.TrimSpace(spec.FillerOrigin),
		Vitola:           strings.TrimSpace(spec.Vitola),
		LengthMm:         spec.LengthMm,
		DiameterTenthsMm: spec.DiameterTenthsMm,
		RingGauge:        spec.RingGauge,
		SmokingDuration:  strings.TrimSpace(spec.SmokingDuration),
	})
	if err != nil {
		return err
	}
	return q.SetSKUListingTerroir(ctx, sqlcgen.SetSKUListingTerroirParams{ProductID: productID, Locale: i18n.NormalizeLocale(locale), TerroirLabel: strings.TrimSpace(spec.TerroirLabel)})
}

// CreateSKU creates an independent brand listing, SKU and audit entry in one transaction.
func (s *Service) CreateSKU(ctx context.Context, locale string, in CreateSKUInput) (SKUItem, error) {
	if s.pool == nil {
		return SKUItem{}, ErrNotFound
	}

	skuCode := strings.ToUpper(strings.TrimSpace(in.SKUCode))
	pkgCode := strings.ToLower(strings.TrimSpace(in.PackagingCode))
	if pkgCode == "" {
		pkgCode = "standard"
	}
	labelZh := strings.TrimSpace(in.PackagingLabelZh)
	labelEn := strings.TrimSpace(in.PackagingLabelEn)
	if labelEn == "" {
		labelEn = labelZh
	}
	labelFr := strings.TrimSpace(in.PackagingLabelFr)
	if labelFr == "" {
		labelFr = labelEn
	}
	labelDe := strings.TrimSpace(in.PackagingLabelDe)
	if labelDe == "" {
		labelDe = labelEn
	}
	if skuCode == "" || labelZh == "" {
		return SKUItem{}, fmt.Errorf("%w: sku_code and packaging_label_zh are required", ErrInvalidInput)
	}
	if in.BasePriceCHFCents <= 0 || in.CompareAtCHFCents < in.BasePriceCHFCents || in.CostCHFCents < 0 {
		return SKUItem{}, fmt.Errorf("%w: base price must be > 0, compare-at >= price, and cost >= 0", ErrInvalidInput)
	}
	threshold := int32(5)
	if in.LowStockThreshold != nil {
		threshold = *in.LowStockThreshold
	}
	if in.AvailableStock < 0 || threshold < 0 || in.WeightGrams < 0 {
		return SKUItem{}, fmt.Errorf("%w: stock, threshold, and weight cannot be negative", ErrInvalidInput)
	}

	sticksCount := in.SticksCount
	if sticksCount < 1 {
		sticksCount = 1
	}

	specBytes, err := marshalStringMap(in.SpecAttributes)
	if err != nil {
		return SKUItem{}, fmt.Errorf("%w: invalid spec_attributes", ErrInvalidInput)
	}

	imageKey, galleryKeys, imageWidth, imageHeight, err := normalizeAndValidateMedia(
		in.ImageKey,
		in.GalleryImageKeys,
		in.ImageWidth,
		in.ImageHeight,
	)
	if err != nil {
		return SKUItem{}, err
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return SKUItem{}, fmt.Errorf("begin create sku tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	var listingID int64
	if in.ProductID > 0 {
		exists, lookupErr := qtx.ProductExists(ctx, in.ProductID)
		if lookupErr != nil {
			return SKUItem{}, lookupErr
		}
		if !exists {
			return SKUItem{}, ErrNotFound
		}
		listingID, err = qtx.CopySKUListing(ctx, in.ProductID)
	} else {
		if strings.TrimSpace(in.Brand) == "" || strings.TrimSpace(in.Title) == "" {
			return SKUItem{}, fmt.Errorf("%w: brand and title are required", ErrInvalidInput)
		}
		listingID, err = qtx.CreateSKUListing(ctx, sqlcgen.CreateSKUListingParams{Brand: strings.TrimSpace(in.Brand), ImageKey: imageKey})
	}
	if err != nil {
		return SKUItem{}, fmt.Errorf("create SKU listing: %w", err)
	}
	if in.Title != "" {
		for _, language := range []string{"zh", i18n.NormalizeLocale(locale)} {
			if err = qtx.SetSKUListingTitle(ctx, sqlcgen.SetSKUListingTitleParams{ProductID: listingID, Locale: language, Title: strings.TrimSpace(in.Title)}); err != nil {
				return SKUItem{}, err
			}
		}
	}
	if err = saveSKUSpecifications(ctx, qtx, listingID, locale, in.Specifications); err != nil {
		return SKUItem{}, err
	}
	isActive := in.IsActive == nil || *in.IsActive
	if err = qtx.SetSKUListingAvailability(ctx, sqlcgen.SetSKUListingAvailabilityParams{ID: listingID, Active: isActive}); err != nil {
		return SKUItem{}, err
	}

	// #nosec G115 -- sticksCount is clamped 1..500 by Huma schema validation.
	skuID, err := qtx.InsertAdminSKU(ctx, sqlcgen.InsertAdminSKUParams{
		ProductID:         listingID,
		SkuCode:           skuCode,
		Barcode:           strings.TrimSpace(in.Barcode),
		PackagingCode:     pkgCode,
		SticksCount:       int16(sticksCount),
		PackagingLabelZh:  labelZh,
		PackagingLabelEn:  labelEn,
		PackagingLabelFr:  labelFr,
		PackagingLabelDe:  labelDe,
		BasePriceChfCents: in.BasePriceCHFCents,
		CompareAtChfCents: in.CompareAtCHFCents,
		CostChfCents:      in.CostCHFCents,
		AvailableStock:    in.AvailableStock,
		LowStockThreshold: threshold,
		WeightGrams:       in.WeightGrams,
		SpecAttributes:    specBytes,
		ImageKey:          imageKey,
		GalleryImageKeys:  galleryKeys,
		ImageWidth:        imageWidth,
		ImageHeight:       imageHeight,
		IsDefault:         true,
		IsActive:          isActive,
	})
	if err != nil {
		if isUniqueViolation(err) {
			return SKUItem{}, fmt.Errorf("%w: sku_code %q already exists", ErrConflict, skuCode)
		}
		return SKUItem{}, fmt.Errorf("insert sku: %w", err)
	}

	auditMeta := map[string]string{
		"sku_code":             skuCode,
		"product_id":           strconv.FormatInt(listingID, 10),
		"base_price_chf_cents": strconv.FormatInt(in.BasePriceCHFCents, 10),
		"available_stock":      strconv.FormatInt(int64(in.AvailableStock), 10),
	}
	if imageKey != "" {
		auditMeta["image_key"] = imageKey
	}

	if err := recordAudit(
		ctx,
		qtx,
		"sku.created",
		"sku",
		strconv.FormatInt(skuID, 10),
		"Created SKU "+skuCode,
		auditMeta,
	); err != nil {
		return SKUItem{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return SKUItem{}, fmt.Errorf("commit create sku tx: %w", err)
	}

	return s.getSKU(ctx, skuID, locale)
}

// UpdateSKU updates a listing and its SKU pricing, packaging, inventory and availability.
func (s *Service) UpdateSKU(ctx context.Context, skuID int64, locale string, in UpdateSKUInput) (SKUItem, error) {
	if s.pool == nil {
		return SKUItem{}, ErrNotFound
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return SKUItem{}, fmt.Errorf("begin update sku tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminSKUByIDForUpdate(ctx, skuID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return SKUItem{}, ErrNotFound
		}
		return SKUItem{}, fmt.Errorf("lock sku %d: %w", skuID, err)
	}

	skuCode := curr.SkuCode
	if in.SKUCode != nil {
		skuCode = strings.ToUpper(strings.TrimSpace(*in.SKUCode))
	}
	barcode := curr.Barcode
	if in.Barcode != nil {
		barcode = strings.TrimSpace(*in.Barcode)
	}
	pkgCode := curr.PackagingCode
	if in.PackagingCode != nil {
		pkgCode = strings.ToLower(strings.TrimSpace(*in.PackagingCode))
	}
	sticksCount := curr.SticksCount
	if in.SticksCount != nil && *in.SticksCount >= 1 {
		// #nosec G115 -- SticksCount bounded 1..500.
		sticksCount = int16(*in.SticksCount)
	}
	labelZh := curr.PackagingLabelZh
	if in.PackagingLabelZh != nil {
		labelZh = strings.TrimSpace(*in.PackagingLabelZh)
	}
	labelEn := curr.PackagingLabelEn
	if in.PackagingLabelEn != nil {
		trimmed := strings.TrimSpace(*in.PackagingLabelEn)
		if trimmed != "" {
			labelEn = trimmed
		} else {
			labelEn = labelZh
		}
	}
	labelFr := curr.PackagingLabelFr
	if in.PackagingLabelFr != nil {
		labelFr = strings.TrimSpace(*in.PackagingLabelFr)
	}
	labelDe := curr.PackagingLabelDe
	if in.PackagingLabelDe != nil {
		labelDe = strings.TrimSpace(*in.PackagingLabelDe)
	}

	if skuCode == "" || pkgCode == "" || labelZh == "" {
		return SKUItem{}, fmt.Errorf("%w: sku_code, packaging_code, and packaging_label_zh cannot be empty", ErrInvalidInput)
	}

	basePrice := curr.BasePriceChfCents
	if in.BasePriceCHFCents != nil {
		basePrice = *in.BasePriceCHFCents
	}
	compareAt := curr.CompareAtChfCents
	if in.CompareAtCHFCents != nil {
		compareAt = *in.CompareAtCHFCents
	}
	cost := curr.CostChfCents
	if in.CostCHFCents != nil {
		cost = *in.CostCHFCents
	}
	if basePrice <= 0 || compareAt < basePrice || cost < 0 {
		return SKUItem{}, fmt.Errorf("%w: base price must be > 0, compare-at >= price, and cost >= 0", ErrInvalidInput)
	}

	stock := curr.AvailableStock
	if in.AvailableStock != nil {
		stock = *in.AvailableStock
	}
	threshold := curr.LowStockThreshold
	if in.LowStockThreshold != nil {
		threshold = *in.LowStockThreshold
	}
	weight := curr.WeightGrams
	if in.WeightGrams != nil {
		weight = *in.WeightGrams
	}
	if stock < 0 || threshold < 0 || weight < 0 {
		return SKUItem{}, fmt.Errorf("%w: stock, threshold, and weight cannot be negative", ErrInvalidInput)
	}

	specBytes := curr.SpecAttributes
	if in.SpecAttributes != nil {
		encoded, encErr := marshalStringMap(*in.SpecAttributes)
		if encErr != nil {
			return SKUItem{}, fmt.Errorf("%w: invalid spec_attributes", ErrInvalidInput)
		}
		specBytes = encoded
	}

	rawImageKey := curr.ImageKey
	rawGallery := slices.Clone(curr.GalleryImageKeys)
	if in.GalleryImageKeys != nil {
		rawGallery = *in.GalleryImageKeys
		if in.ImageKey == nil {
			if len(rawGallery) > 0 {
				rawImageKey = rawGallery[0]
			} else {
				rawImageKey = ""
			}
		}
	}
	if in.ImageKey != nil {
		rawImageKey = *in.ImageKey
		if in.GalleryImageKeys == nil && strings.TrimSpace(rawImageKey) == "" {
			rawGallery = []string{}
		}
	}
	rawWidth := curr.ImageWidth
	if in.ImageWidth != nil {
		rawWidth = *in.ImageWidth
	}
	rawHeight := curr.ImageHeight
	if in.ImageHeight != nil {
		rawHeight = *in.ImageHeight
	}
	imageKey, galleryKeys, imageWidth, imageHeight, mediaErr := normalizeAndValidateMedia(
		rawImageKey,
		rawGallery,
		rawWidth,
		rawHeight,
	)
	if mediaErr != nil {
		return SKUItem{}, mediaErr
	}

	if in.Brand != nil {
		brand := strings.TrimSpace(*in.Brand)
		if brand == "" {
			return SKUItem{}, ErrInvalidInput
		}
		if err = qtx.ChangeSKUBrand(ctx, sqlcgen.ChangeSKUBrandParams{ID: curr.ProductID, Brand: brand}); err != nil {
			return SKUItem{}, err
		}
	}
	if in.Title != nil {
		title := strings.TrimSpace(*in.Title)
		if title == "" {
			return SKUItem{}, ErrInvalidInput
		}
		if err = qtx.SetSKUListingTitle(ctx, sqlcgen.SetSKUListingTitleParams{ProductID: curr.ProductID, Locale: i18n.NormalizeLocale(locale), Title: title}); err != nil {
			return SKUItem{}, err
		}
	}
	if err = saveSKUSpecifications(ctx, qtx, curr.ProductID, locale, in.Specifications); err != nil {
		return SKUItem{}, err
	}
	isActive := curr.IsActive
	if in.IsActive != nil {
		isActive = *in.IsActive
		if err = qtx.SetSKUListingAvailability(ctx, sqlcgen.SetSKUListingAvailabilityParams{ID: curr.ProductID, Active: isActive}); err != nil {
			return SKUItem{}, err
		}
	}
	if _, err := qtx.UpdateAdminSKU(ctx, sqlcgen.UpdateAdminSKUParams{
		ID:                skuID,
		SkuCode:           skuCode,
		Barcode:           barcode,
		PackagingCode:     pkgCode,
		SticksCount:       sticksCount,
		PackagingLabelZh:  labelZh,
		PackagingLabelEn:  labelEn,
		PackagingLabelFr:  labelFr,
		PackagingLabelDe:  labelDe,
		BasePriceChfCents: basePrice,
		CompareAtChfCents: compareAt,
		CostChfCents:      cost,
		AvailableStock:    stock,
		LowStockThreshold: threshold,
		WeightGrams:       weight,
		SpecAttributes:    specBytes,
		ImageKey:          imageKey,
		GalleryImageKeys:  galleryKeys,
		ImageWidth:        imageWidth,
		ImageHeight:       imageHeight,
		IsDefault:         true,
		IsActive:          isActive,
	}); err != nil {
		if isUniqueViolation(err) {
			return SKUItem{}, fmt.Errorf("%w: sku_code %q already exists", ErrConflict, skuCode)
		}
		return SKUItem{}, fmt.Errorf("update sku %d: %w", skuID, err)
	}

	auditMeta := map[string]string{
		"sku_code":             skuCode,
		"base_price_chf_cents": strconv.FormatInt(basePrice, 10),
		"available_stock":      strconv.FormatInt(int64(stock), 10),
		"is_active":            strconv.FormatBool(isActive),
	}
	if imageKey != "" {
		auditMeta["image_key"] = imageKey
	}

	if err := recordAudit(
		ctx,
		qtx,
		"sku.updated",
		"sku",
		strconv.FormatInt(skuID, 10),
		"Updated SKU "+skuCode,
		auditMeta,
	); err != nil {
		return SKUItem{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return SKUItem{}, fmt.Errorf("commit update sku tx: %w", err)
	}

	return s.getSKU(ctx, skuID, locale)
}

// AdjustSKUStock atomically applies a relative delta or explicit quantity override with audit logging.
func (s *Service) AdjustSKUStock(ctx context.Context, skuID int64, locale string, in AdjustStockInput) (SKUItem, error) {
	if s.pool == nil {
		return SKUItem{}, ErrNotFound
	}
	if (in.Delta == nil && in.Quantity == nil) || (in.Delta != nil && in.Quantity != nil) {
		return SKUItem{}, fmt.Errorf("%w: provide exactly one of delta or quantity", ErrInvalidInput)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return SKUItem{}, fmt.Errorf("begin stock adjust tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminSKUByIDForUpdate(ctx, skuID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return SKUItem{}, ErrNotFound
		}
		return SKUItem{}, fmt.Errorf("lock sku %d: %w", skuID, err)
	}

	var nextStock int32
	if in.Delta != nil {
		updated, adjErr := qtx.AdjustAdminSKUStockDelta(ctx, sqlcgen.AdjustAdminSKUStockDeltaParams{
			Delta: *in.Delta,
			ID:    skuID,
		})
		if adjErr != nil {
			if errors.Is(adjErr, pgx.ErrNoRows) {
				return SKUItem{}, fmt.Errorf("%w: adjustment would make stock negative", ErrConflict)
			}
			return SKUItem{}, fmt.Errorf("adjust sku stock delta: %w", adjErr)
		}
		nextStock = updated
	} else {
		if *in.Quantity < 0 {
			return SKUItem{}, fmt.Errorf("%w: quantity cannot be negative", ErrInvalidInput)
		}
		updated, setErr := qtx.SetAdminSKUStock(ctx, sqlcgen.SetAdminSKUStockParams{
			Quantity: *in.Quantity,
			ID:       skuID,
		})
		if setErr != nil {
			return SKUItem{}, fmt.Errorf("set sku stock: %w", setErr)
		}
		nextStock = updated
	}

	meta := map[string]string{
		"sku_code":   curr.SkuCode,
		"prev_stock": strconv.FormatInt(int64(curr.AvailableStock), 10),
		"next_stock": strconv.FormatInt(int64(nextStock), 10),
	}
	if reason := strings.TrimSpace(in.Reason); reason != "" {
		meta["reason"] = reason
	}

	if err := recordAudit(
		ctx,
		qtx,
		"sku.stock_adjusted",
		"sku",
		strconv.FormatInt(skuID, 10),
		fmt.Sprintf("Adjusted %s stock %d -> %d", curr.SkuCode, curr.AvailableStock, nextStock),
		meta,
	); err != nil {
		return SKUItem{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return SKUItem{}, fmt.Errorf("commit stock adjust tx: %w", err)
	}

	return s.getSKU(ctx, skuID, locale)
}

// DeleteSKU removes a non-default SKU that has no historical order item references.
func (s *Service) DeleteSKU(ctx context.Context, skuID int64) error {
	if s.pool == nil {
		return ErrNotFound
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete sku tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminSKUByIDForUpdate(ctx, skuID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lock sku %d: %w", skuID, err)
	}
	refs, err := qtx.CountOrderItemsBySKUID(ctx, skuID)
	if err != nil {
		return fmt.Errorf("count sku order references: %w", err)
	}
	if refs > 0 {
		return fmt.Errorf("%w: 该 SKU 存在历史订单明细，为保障售后追溯不可删除，请改为下架", ErrConflict)
	}

	if _, err := qtx.DeleteAdminProduct(ctx, curr.ProductID); err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23503" {
			return fmt.Errorf("%w: SKU is referenced", ErrConflict)
		}
		return fmt.Errorf("delete sku %d: %w", skuID, err)
	}

	if err := recordAudit(
		ctx,
		qtx,
		"sku.deleted",
		"sku",
		strconv.FormatInt(skuID, 10),
		"Deleted SKU "+curr.SkuCode,
		map[string]string{"sku_code": curr.SkuCode},
	); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete sku tx: %w", err)
	}
	return nil
}

func (s *Service) getSKU(ctx context.Context, skuID int64, locale string) (SKUItem, error) {
	loc := i18n.NormalizeLocale(locale)
	row, err := sqlcgen.New(s.pool).GetAdminSKUByID(ctx, sqlcgen.GetAdminSKUByIDParams{
		Locale: loc,
		ID:     skuID,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return SKUItem{}, ErrNotFound
		}
		return SKUItem{}, fmt.Errorf("get sku %d: %w", skuID, err)
	}
	return mapGetSKUItem(loc, row), nil
}

func mapGetSKUItem(locale string, r sqlcgen.GetAdminSKUByIDRow) SKUItem {
	return buildSKUItem(
		locale, r.SkuID, r.ProductID, r.ProductSlug, r.ProductTitle, r.ProductBrand, r.ProductImageKey,
		r.ImageKey, r.GalleryImageKeys, r.ImageWidth, r.ImageHeight,
		r.SkuCode, r.Barcode, r.PackagingCode, r.SticksCount,
		r.PackagingLabelZh, r.PackagingLabelEn, r.PackagingLabelFr, r.PackagingLabelDe,
		r.BasePriceChfCents, r.CompareAtChfCents, r.CostChfCents,
		r.AvailableStock, r.LowStockThreshold, r.WeightGrams, r.SpecAttributes,
		r.IsDefault, r.IsActive, r.CreatedAt, r.UpdatedAt,
		SKUSpecifications{
			Manufacturer:     r.Manufacturer,
			WrapperOrigin:    r.WrapperOrigin,
			BinderOrigin:     r.BinderOrigin,
			FillerOrigin:     r.FillerOrigin,
			Vitola:           r.Vitola,
			LengthMm:         r.LengthMm,
			DiameterTenthsMm: r.DiameterTenthsMm,
			RingGauge:        r.RingGauge,
			SmokingDuration:  r.SmokingDuration,
			TerroirLabel:     r.TerroirLabel,
		},
	)
}

func buildSKUItem(
	locale string,
	skuID, productID int64,
	productSlug, productTitle, productBrand, productImageKey string,
	imageKey string,
	galleryKeys []string,
	imageWidth, imageHeight int32,
	skuCode, barcode, packagingCode string,
	sticksCount int16,
	labelZh, labelEn, labelFr, labelDe string,
	basePrice, compareAt, cost int64,
	availableStock, lowStockThreshold, weightGrams int32,
	specRaw []byte,
	isDefault, isActive bool,
	createdAt, updatedAt time.Time,
	specifications SKUSpecifications,
) SKUItem {
	gallery := make([]string, 0, len(galleryKeys))
	gallery = append(gallery, galleryKeys...)
	if len(gallery) == 0 && imageKey != "" {
		gallery = append(gallery, imageKey)
	}

	return SKUItem{
		Specifications:    specifications,
		ID:                skuID,
		ProductID:         productID,
		ProductSlug:       productSlug,
		ProductTitle:      productTitle,
		ProductBrand:      productBrand,
		ProductImageKey:   productImageKey,
		ImageKey:          imageKey,
		GalleryImageKeys:  gallery,
		ImageWidth:        imageWidth,
		ImageHeight:       imageHeight,
		SKUCode:           skuCode,
		Barcode:           barcode,
		PackagingCode:     packagingCode,
		SticksCount:       int(sticksCount),
		PackagingLabel:    catalog.LocalizePackaging(locale, labelZh, labelEn, labelFr, labelDe),
		PackagingLabelZh:  labelZh,
		PackagingLabelEn:  labelEn,
		PackagingLabelFr:  labelFr,
		PackagingLabelDe:  labelDe,
		BasePriceCHFCents: basePrice,
		CompareAtCHFCents: compareAt,
		CostCHFCents:      cost,
		DiscountPercent:   pricing.DiscountPercent(basePrice, compareAt),
		AvailableStock:    availableStock,
		LowStockThreshold: lowStockThreshold,
		IsLowStock:        isActive && availableStock <= lowStockThreshold,
		WeightGrams:       weightGrams,
		SpecAttributes:    payment.ParseStringMapJSON(specRaw),
		IsDefault:         isDefault,
		IsActive:          isActive,
		CreatedAt:         createdAt.UTC(),
		UpdatedAt:         updatedAt.UTC(),
	}
}

const maxSKUGalleryImages = 8

var validSKUMediaKeyRe = regexp.MustCompile(
	`^(uploads|products|warehouse)/[a-zA-Z0-9/_-]+\.(jpg|jpeg|png|webp|avif|svg)$`,
)

func normalizeAndValidateMedia(
	rawImageKey string,
	rawGallery []string,
	width, height int32,
) (string, []string, int32, int32, error) {
	if width < 0 || height < 0 {
		return "", nil, 0, 0, fmt.Errorf("%w: image dimensions cannot be negative", ErrInvalidInput)
	}

	cleanedCover := strings.TrimSpace(rawImageKey)
	if cleanedCover != "" {
		if err := validateRelativeMediaKey(cleanedCover); err != nil {
			return "", nil, 0, 0, err
		}
	}

	seen := make(map[string]struct{}, len(rawGallery)+1)
	gallery := make([]string, 0, len(rawGallery)+1)

	if cleanedCover != "" {
		seen[cleanedCover] = struct{}{}
		gallery = append(gallery, cleanedCover)
	}

	for _, item := range rawGallery {
		cleaned := strings.TrimSpace(item)
		if cleaned == "" {
			continue
		}
		if err := validateRelativeMediaKey(cleaned); err != nil {
			return "", nil, 0, 0, err
		}
		if _, exists := seen[cleaned]; !exists {
			seen[cleaned] = struct{}{}
			gallery = append(gallery, cleaned)
		}
	}

	if len(gallery) > maxSKUGalleryImages {
		return "", nil, 0, 0, fmt.Errorf("%w: at most %d SKU images allowed", ErrInvalidInput, maxSKUGalleryImages)
	}

	if cleanedCover == "" && len(gallery) > 0 {
		cleanedCover = gallery[0]
	}

	if cleanedCover == "" && len(gallery) == 0 {
		return "", []string{}, 0, 0, nil
	}

	return cleanedCover, gallery, width, height, nil
}

func validateRelativeMediaKey(key string) error {
	if strings.Contains(key, "://") || strings.Contains(key, "..") || strings.HasPrefix(key, "/") || !validSKUMediaKeyRe.MatchString(key) {
		return fmt.Errorf("%w: invalid media object_key %q (must be a relative storage key without protocol or traversal)", ErrInvalidInput, key)
	}
	return nil
}

func matchesSKUQuery(item SKUItem, query string) bool {
	if strings.Contains(strings.ToLower(item.SKUCode), query) ||
		strings.Contains(strings.ToLower(item.Barcode), query) ||
		strings.Contains(strings.ToLower(item.ProductTitle), query) ||
		strings.Contains(strings.ToLower(item.ProductBrand), query) ||
		strings.Contains(strings.ToLower(item.PackagingLabel), query) ||
		strings.Contains(strings.ToLower(item.PackagingCode), query) {
		return true
	}
	for k, v := range item.SpecAttributes {
		if strings.Contains(strings.ToLower(k), query) || strings.Contains(strings.ToLower(v), query) {
			return true
		}
	}
	return false
}
