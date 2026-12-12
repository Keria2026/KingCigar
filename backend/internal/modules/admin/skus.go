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

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/modules/media"
	"github.com/king-cigar/backend/internal/modules/pricing"
	"github.com/king-cigar/backend/internal/platform/i18n"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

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
	ProductSlug       string            `json:"product_slug" doc:"Listing slug"`
	ProductTitle      string            `json:"product_title" doc:"Localized listing title"`
	ProductBrand      string            `json:"product_brand" doc:"Listing brand"`
	ProductImageKey   string            `json:"product_image_key" doc:"Listing image object key"`
	ImageKey          string            `json:"image_key" doc:"SKU primary image relative object key"`
	GalleryImageKeys  []string          `json:"gallery_image_keys" nullable:"false" doc:"Ordered SKU gallery relative object keys"`
	ImageWidth        int32             `json:"image_width" doc:"Primary image width in pixels"`
	ImageHeight       int32             `json:"image_height" doc:"Primary image height in pixels"`
	SKUCode           string            `json:"sku_code" doc:"Unique internal SKU code"`
	SticksCount       int               `json:"sticks_count" doc:"Cigars per unit"`
	PackagingLabel    string            `json:"packaging_label" doc:"Localized active packaging label"`
	PackagingLabelZh  string            `json:"packaging_label_zh" doc:"Simplified Chinese packaging label"`
	PackagingLabelEn  string            `json:"packaging_label_en" doc:"English packaging label"`
	BasePriceHKDMinor int64             `json:"base_price_hkd_minor" doc:"Sale price in HKD cents"`
	CompareAtHKDMinor int64             `json:"compare_at_hkd_minor" doc:"Compare-at retail price in HKD cents"`
	CostHKDMinor      int64             `json:"cost_hkd_minor" doc:"Unit cost in HKD cents"`
	DiscountPercent   int               `json:"discount_percent" doc:"Calculated retail discount percentage"`
	AvailableStock    int32             `json:"available_stock" doc:"Current sellable units in stock"`
	LowStockThreshold int32             `json:"low_stock_threshold" doc:"Alert threshold for low stock"`
	IsLowStock        bool              `json:"is_low_stock" doc:"True when active and available stock <= threshold"`
	IsActive          bool              `json:"is_active" doc:"Whether SKU is sellable"`
	CreatedAt         time.Time         `json:"created_at" doc:"Creation UTC timestamp"`
	UpdatedAt         time.Time         `json:"updated_at" doc:"Last update UTC timestamp"`
}

// CreateSKUInput validates fields for creating a new independently listed SKU.
type CreateSKUInput struct {
	Specifications    *SKUSpecifications `json:"specifications,omitempty" doc:"Replace the technical details; omitted preserves existing values"`
	Brand             string             `json:"brand" minLength:"1" maxLength:"80" doc:"Brand for the new SKU"`
	Title             string             `json:"title" minLength:"1" maxLength:"160" doc:"Localized SKU listing title"`
	SKUCode           string             `json:"sku_code" minLength:"2" maxLength:"64" doc:"Unique uppercase SKU code"`
	SticksCount       int                `json:"sticks_count" minimum:"1" maximum:"500" default:"1" doc:"Cigars included per SKU unit"`
	PackagingLabelZh  string             `json:"packaging_label_zh" minLength:"1" maxLength:"120" doc:"Simplified Chinese packaging label"`
	PackagingLabelEn  string             `json:"packaging_label_en" maxLength:"120" doc:"English packaging label (defaults to Chinese)"`
	BasePriceHKDMinor int64              `json:"base_price_hkd_minor" minimum:"1" doc:"Sale price in HKD cents"`
	CompareAtHKDMinor int64              `json:"compare_at_hkd_minor" minimum:"1" doc:"Compare-at retail price in HKD cents"`
	CostHKDMinor      int64              `json:"cost_hkd_minor" minimum:"0" doc:"Cost per unit in HKD cents"`
	AvailableStock    int32              `json:"available_stock" minimum:"0" doc:"Initial available stock count"`
	LowStockThreshold *int32             `json:"low_stock_threshold,omitempty" nullable:"false" minimum:"0" default:"5" doc:"Low stock alert threshold"`
	ImageKey          string             `json:"image_key" maxLength:"255" doc:"Optional SKU cover image relative object key"`
	GalleryImageKeys  []string           `json:"gallery_image_keys" maxItems:"8" doc:"Optional ordered SKU gallery object keys"`
	ImageWidth        int32              `json:"image_width" minimum:"0" maximum:"20000" doc:"Primary image width in pixels"`
	ImageHeight       int32              `json:"image_height" minimum:"0" maximum:"20000" doc:"Primary image height in pixels"`
	IsActive          *bool              `json:"is_active,omitempty" nullable:"false" default:"true" doc:"Enable SKU for storefront purchase"`
}

// UpdateSKUInput selectively updates pricing, labels, specs, stock, or flags on an existing SKU.
type UpdateSKUInput struct {
	ExpectedUpdatedAt time.Time          `json:"expected_updated_at" doc:"Version of the SKU fields being edited"`
	Specifications    *SKUSpecifications `json:"specifications,omitempty" doc:"Replace the technical details; omitted preserves existing values"`
	Brand             *string            `json:"brand,omitempty" minLength:"1" maxLength:"80"`
	Title             *string            `json:"title,omitempty" minLength:"1" maxLength:"160"`
	SKUCode           *string            `json:"sku_code,omitempty" minLength:"2" maxLength:"64" doc:"Updated SKU code"`
	SticksCount       *int               `json:"sticks_count,omitempty" minimum:"1" maximum:"500" doc:"Updated cigar sticks count"`
	PackagingLabelZh  *string            `json:"packaging_label_zh,omitempty" minLength:"1" maxLength:"120" doc:"Updated Chinese packaging label"`
	PackagingLabelEn  *string            `json:"packaging_label_en,omitempty" maxLength:"120" doc:"Updated English packaging label"`
	BasePriceHKDMinor *int64             `json:"base_price_hkd_minor,omitempty" minimum:"1" doc:"Updated sale price in HKD cents"`
	CompareAtHKDMinor *int64             `json:"compare_at_hkd_minor,omitempty" minimum:"1" doc:"Updated compare-at price in HKD cents"`
	CostHKDMinor      *int64             `json:"cost_hkd_minor,omitempty" minimum:"0" doc:"Updated cost in HKD cents"`
	AvailableStock    *int32             `json:"available_stock,omitempty" minimum:"0" doc:"Updated available stock"`
	LowStockThreshold *int32             `json:"low_stock_threshold,omitempty" minimum:"0" doc:"Updated low stock alert threshold"`
	ImageKey          *string            `json:"image_key,omitempty" maxLength:"255" doc:"Updated SKU cover image relative object key"`
	GalleryImageKeys  *[]string          `json:"gallery_image_keys,omitempty" maxItems:"8" doc:"Replacement ordered SKU gallery object keys"`
	ImageWidth        *int32             `json:"image_width,omitempty" minimum:"0" maximum:"20000" doc:"Updated primary image width in pixels"`
	ImageHeight       *int32             `json:"image_height,omitempty" minimum:"0" maximum:"20000" doc:"Updated primary image height in pixels"`
	IsActive          *bool              `json:"is_active,omitempty" doc:"Toggle SKU availability"`
}

// AdjustStockInput adjusts inventory either by signed delta or explicit absolute quantity.
type AdjustStockInput struct {
	RequestKey        uuid.UUID  `json:"request_key" format:"uuid" doc:"Stable operation identifier, reused for all delivery retries"`
	ExpectedUpdatedAt *time.Time `json:"expected_updated_at,omitempty" doc:"Required for absolute inventory counts"`
	Delta             *int32     `json:"delta,omitempty" doc:"Signed stock delta (e.g. +10 or -1)"`
	Quantity          *int32     `json:"quantity,omitempty" minimum:"0" doc:"Absolute stock quantity override"`
	Reason            string     `json:"reason" maxLength:"160" doc:"Audit reason for adjustment"`
}

// ListSKUs lists SKUs with optional text search, status filter, and stock state filter.
func (s *Service) ListSKUs(
	ctx context.Context,
	locale string,
	query string,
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

func listingError(err error) error {
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) && pgErr.ConstraintName == "products_catalog_brand_fk" {
		return fmt.Errorf("%w: select an existing brand", ErrInvalidInput)
	}
	return fmt.Errorf("save SKU listing: %w", err)
}

// CreateSKU creates an independent brand listing, SKU and audit entry in one transaction.
func (s *Service) CreateSKU(ctx context.Context, locale string, in CreateSKUInput) (SKUItem, error) {
	if s.pool == nil {
		return SKUItem{}, ErrNotFound
	}

	skuCode := strings.ToUpper(strings.TrimSpace(in.SKUCode))
	labelZh := strings.TrimSpace(in.PackagingLabelZh)
	labelEn := strings.TrimSpace(in.PackagingLabelEn)
	if labelEn == "" {
		labelEn = labelZh
	}
	if skuCode == "" || labelZh == "" {
		return SKUItem{}, fmt.Errorf("%w: sku_code and packaging_label_zh are required", ErrInvalidInput)
	}
	if in.CompareAtHKDMinor > pricing.MaxExactMinor/5 || in.CostHKDMinor > pricing.MaxExactMinor || in.BasePriceHKDMinor <= 0 || in.CompareAtHKDMinor < in.BasePriceHKDMinor || in.CostHKDMinor < 0 {
		return SKUItem{}, fmt.Errorf("%w: invalid or out-of-range sale price, compare-at price or unit cost", ErrInvalidInput)
	}
	threshold := int32(5)
	if in.LowStockThreshold != nil {
		threshold = *in.LowStockThreshold
	}
	if in.AvailableStock < 0 || threshold < 0 {
		return SKUItem{}, fmt.Errorf("%w: stock and threshold cannot be negative", ErrInvalidInput)
	}

	sticksCount := in.SticksCount
	if sticksCount < 1 {
		sticksCount = 1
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
	brand, title := strings.TrimSpace(in.Brand), strings.TrimSpace(in.Title)
	if brand == "" || title == "" {
		return SKUItem{}, fmt.Errorf("%w: brand and title are required", ErrInvalidInput)
	}
	listingID, err := qtx.CreateSKUListing(ctx, sqlcgen.CreateSKUListingParams{Brand: brand, ImageKey: imageKey})
	if err != nil {
		return SKUItem{}, listingError(err)
	}
	for _, language := range slices.Compact([]string{"zh", i18n.NormalizeLocale(locale)}) {
		if err = qtx.SetSKUListingTitle(ctx, sqlcgen.SetSKUListingTitleParams{ProductID: listingID, Locale: language, Title: title}); err != nil {
			return SKUItem{}, err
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
		SticksCount:       int16(sticksCount),
		PackagingLabelZh:  labelZh,
		PackagingLabelEn:  labelEn,
		BasePriceHkdMinor: in.BasePriceHKDMinor,
		CompareAtHkdMinor: in.CompareAtHKDMinor,
		CostHkdMinor:      in.CostHKDMinor,
		AvailableStock:    in.AvailableStock,
		LowStockThreshold: threshold,
		ImageKey:          imageKey,
		GalleryImageKeys:  galleryKeys,
		ImageWidth:        imageWidth,
		ImageHeight:       imageHeight,
		IsActive:          isActive,
	})
	if err != nil {
		if isUniqueViolation(err) {
			return SKUItem{}, fmt.Errorf("%w: sku_code %q already exists", ErrConflict, skuCode)
		}
		return SKUItem{}, fmt.Errorf("insert sku: %w", err)
	}
	if err := recordManualStock(ctx, qtx, skuID, 0, in.AvailableStock, uuid.NewString(), "Initial stock"); err != nil {
		return SKUItem{}, err
	}

	auditMeta := map[string]string{
		"sku_code":             skuCode,
		"product_id":           strconv.FormatInt(listingID, 10),
		"base_price_hkd_minor": strconv.FormatInt(in.BasePriceHKDMinor, 10),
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

	if !curr.UpdatedAt.Equal(in.ExpectedUpdatedAt) {
		return SKUItem{}, fmt.Errorf("%w: SKU 已更新，请核对最新内容后保存", ErrConflict)
	}
	skuCode := curr.SkuCode
	if in.SKUCode != nil {
		skuCode = strings.ToUpper(strings.TrimSpace(*in.SKUCode))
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
	if skuCode == "" || labelZh == "" {
		return SKUItem{}, fmt.Errorf("%w: sku_code and packaging_label_zh cannot be empty", ErrInvalidInput)
	}

	basePrice := curr.BasePriceHkdMinor
	if in.BasePriceHKDMinor != nil {
		basePrice = *in.BasePriceHKDMinor
	}
	compareAt := curr.CompareAtHkdMinor
	if in.CompareAtHKDMinor != nil {
		compareAt = *in.CompareAtHKDMinor
	}
	cost := curr.CostHkdMinor
	if in.CostHKDMinor != nil {
		cost = *in.CostHKDMinor
	}
	if compareAt > pricing.MaxExactMinor/5 || cost > pricing.MaxExactMinor || basePrice <= 0 || compareAt < basePrice || cost < 0 {
		return SKUItem{}, fmt.Errorf("%w: invalid or out-of-range sale price, compare-at price or unit cost", ErrInvalidInput)
	}

	stock := curr.AvailableStock
	if in.AvailableStock != nil {
		stock = *in.AvailableStock
	}
	threshold := curr.LowStockThreshold
	if in.LowStockThreshold != nil {
		threshold = *in.LowStockThreshold
	}
	if stock < 0 || threshold < 0 {
		return SKUItem{}, fmt.Errorf("%w: stock and threshold cannot be negative", ErrInvalidInput)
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
			return SKUItem{}, listingError(err)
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
		SticksCount:       sticksCount,
		PackagingLabelZh:  labelZh,
		PackagingLabelEn:  labelEn,
		BasePriceHkdMinor: basePrice,
		CompareAtHkdMinor: compareAt,
		CostHkdMinor:      cost,
		AvailableStock:    stock,
		LowStockThreshold: threshold,
		ImageKey:          imageKey,
		GalleryImageKeys:  galleryKeys,
		ImageWidth:        imageWidth,
		ImageHeight:       imageHeight,
		IsActive:          isActive,
	}); err != nil {
		if isUniqueViolation(err) {
			return SKUItem{}, fmt.Errorf("%w: sku_code %q already exists", ErrConflict, skuCode)
		}
		return SKUItem{}, fmt.Errorf("update sku %d: %w", skuID, err)
	}
	if err := recordManualStock(ctx, qtx, skuID, curr.AvailableStock, stock, uuid.NewString(), "SKU stock count edited"); err != nil {
		return SKUItem{}, err
	}

	auditMeta := map[string]string{
		"sku_code":             skuCode,
		"base_price_hkd_minor": strconv.FormatInt(basePrice, 10),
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

	if in.RequestKey == uuid.Nil {
		return SKUItem{}, fmt.Errorf("%w: missing stock operation key", ErrInvalidInput)
	}
	receipt := sqlcgen.RegisterStockAdjustmentParams{RequestKey: in.RequestKey, SkuID: skuID, OperatorEmail: operatorEmail(ctx), Reason: strings.TrimSpace(in.Reason), Relative: in.Delta != nil}
	if in.Delta != nil {
		receipt.Adjustment = *in.Delta
	} else {
		receipt.Adjustment = *in.Quantity
	}
	previous, err := qtx.FindStockAdjustment(ctx, sqlcgen.FindStockAdjustmentParams{SkuID: skuID, RequestKey: in.RequestKey})
	if err == nil {
		if previous.OperatorEmail != receipt.OperatorEmail || previous.Adjustment != receipt.Adjustment || previous.Relative != receipt.Relative || previous.Reason != receipt.Reason {
			return SKUItem{}, fmt.Errorf("%w: 该库存操作单号已用于不同操作", ErrConflict)
		}
		if err := tx.Commit(ctx); err != nil {
			return SKUItem{}, fmt.Errorf("read original adjustment: %w", err)
		}
		return s.getSKU(ctx, skuID, locale)
	}
	if !errors.Is(err, pgx.ErrNoRows) {
		return SKUItem{}, fmt.Errorf("check existing stock adjustment: %w", err)
	}
	if in.Quantity != nil && (in.ExpectedUpdatedAt == nil || !curr.UpdatedAt.Equal(*in.ExpectedUpdatedAt)) {
		return SKUItem{}, fmt.Errorf("%w: 请依据最新库存进行盘点", ErrConflict)
	}
	if in.Delta != nil && *in.Delta == 0 {
		return SKUItem{}, fmt.Errorf("%w: adjustment must be nonzero", ErrInvalidInput)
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

	receipt.StockAfter = nextStock
	if err := qtx.RegisterStockAdjustment(ctx, receipt); err != nil {
		return SKUItem{}, fmt.Errorf("record stock adjustment: %w", err)
	}
	if err := recordManualStock(ctx, qtx, skuID, curr.AvailableStock, nextStock, in.RequestKey.String(), receipt.Reason); err != nil {
		return SKUItem{}, err
	}
	meta := map[string]string{
		"request_key": in.RequestKey.String(),
		"sku_code":    curr.SkuCode,
		"prev_stock":  strconv.FormatInt(int64(curr.AvailableStock), 10),
		"next_stock":  strconv.FormatInt(int64(nextStock), 10),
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

func recordManualStock(ctx context.Context, qtx *sqlcgen.Queries, id int64, before, after int32, ref, reason string) error {
	if before == after {
		return nil
	}
	if err := qtx.InsertInventoryMovement(ctx, sqlcgen.InsertInventoryMovementParams{
		SkuID: id, LocationCode: "GENEVA_BONDED", MovementType: "manual_adjust", DeltaQty: after - before, StockAfter: after, ReferenceCode: ref, Actor: operatorEmail(ctx), Reason: reason,
	}); err != nil {
		return fmt.Errorf("record manual stock movement: %w", err)
	}
	return nil
}

// DeleteSKU removes an independent SKU that has no historical order item references.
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
	if s.pool == nil {
		return SKUItem{}, ErrNotFound
	}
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
	gallery := make([]string, 0, len(r.GalleryImageKeys))
	gallery = append(gallery, r.GalleryImageKeys...)
	if len(gallery) == 0 && r.ImageKey != "" {
		gallery = append(gallery, r.ImageKey)
	}

	return SKUItem{
		Specifications: SKUSpecifications{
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
		ID:                r.SkuID,
		ProductSlug:       r.ProductSlug,
		ProductTitle:      r.ProductTitle,
		ProductBrand:      r.ProductBrand,
		ProductImageKey:   r.ProductImageKey,
		ImageKey:          r.ImageKey,
		GalleryImageKeys:  gallery,
		ImageWidth:        r.ImageWidth,
		ImageHeight:       r.ImageHeight,
		SKUCode:           r.SkuCode,
		SticksCount:       int(r.SticksCount),
		PackagingLabel:    catalog.LocalizePackaging(locale, r.PackagingLabelZh, r.PackagingLabelEn),
		PackagingLabelZh:  r.PackagingLabelZh,
		PackagingLabelEn:  r.PackagingLabelEn,
		BasePriceHKDMinor: r.BasePriceHkdMinor,
		CompareAtHKDMinor: r.CompareAtHkdMinor,
		CostHKDMinor:      r.CostHkdMinor,
		DiscountPercent:   pricing.DiscountPercent(r.BasePriceHkdMinor, r.CompareAtHkdMinor),
		AvailableStock:    r.AvailableStock,
		LowStockThreshold: r.LowStockThreshold,
		IsLowStock:        r.IsActive && r.AvailableStock <= r.LowStockThreshold,
		IsActive:          r.IsActive,
		CreatedAt:         r.CreatedAt.UTC(),
		UpdatedAt:         r.UpdatedAt.UTC(),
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
	if !media.ValidImageKey(key) || !validSKUMediaKeyRe.MatchString(key) {
		return fmt.Errorf("%w: invalid media object_key %q (must be a relative storage key without protocol or traversal)", ErrInvalidInput, key)
	}
	return nil
}

func matchesSKUQuery(item SKUItem, query string) bool {
	for _, value := range []string{item.SKUCode, item.ProductTitle, item.ProductBrand, item.PackagingLabelZh, item.PackagingLabelEn} {
		if strings.Contains(strings.ToLower(value), query) {
			return true
		}
	}
	return false
}
