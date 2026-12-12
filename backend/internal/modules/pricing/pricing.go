// Package pricing provides deterministic integer minor-unit pricing, currency conversion, shipping, and Haitao discount rules.
package pricing

import (
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"math"
	"math/big"
)

const (
	// MaxExactMinor is the largest integer the JSON consumer can represent exactly.
	MaxExactMinor int64 = (1 << 53) - 1
	// PPMScale represents 1.0 in parts per million for currency exchange rates (base currency = CHF).
	PPMScale int64 = 1_000_000
	// HKDRatePPM is the CHF-relative catalog denominator fixed by migration 30.
	HKDRatePPM int64 = 8_800_000
	// BPSScale represents 100% in basis points for percentage discounts.
	BPSScale int64 = 10_000

	// FreeShippingThresholdHKDMinor is HK$1,619.63 in HKD minor units for complimentary Swiss Registered Air Mail.
	FreeShippingThresholdHKDMinor int64 = 161_963
	// StandardShippingHKDMinor is HK$246.18 flat Swiss Post Priority / EMS insured shipping below the threshold.
	StandardShippingHKDMinor int64 = 24_618

	// Tier1ThresholdHKDMinor is HK$2,591.41 in HKD minor units for the 5% automatic Haitao order discount.
	Tier1ThresholdHKDMinor int64 = 259_141
	// Tier1DiscountBPS is 5% (500 bps).
	Tier1DiscountBPS = 500

	// Tier2ThresholdHKDMinor is HK$5,182.82 in HKD minor units for the 10% automatic Haitao order discount.
	Tier2ThresholdHKDMinor int64 = 518_282
	// Tier2DiscountBPS is 10% (1000 bps).
	Tier2DiscountBPS = 1_000

	// FreeGiftMinUnits is the minimum total SKU units (boxes/packs) unlocking the complimentary humidor gift pack.
	FreeGiftMinUnits = 2
)

// BundleTier represents a multi-unit purchase tier (1..5 boxes/packs) for a cigar SKU.
type BundleTier struct {
	BundleQty           int    `json:"bundle_qty" minimum:"1" maximum:"5" doc:"Number of units in this bundle tier"`
	Label               string `json:"label" doc:"Human-readable tier label"`
	UnitPriceMinor      int64  `json:"unit_price_minor" doc:"Effective per-unit price in minor units"`
	TotalPriceMinor     int64  `json:"total_price_minor" doc:"Bundle total price in minor units"`
	CompareAtTotalMinor int64  `json:"compare_at_total_minor" doc:"Original compare-at total before bundle & site savings"`
	BundleSavingMinor   int64  `json:"bundle_saving_minor" doc:"Extra bundle discount saved vs buying single units"`
	RebateBPS           int    `json:"rebate_bps" doc:"Bundle discount rate in basis points"`
	Currency            string `json:"currency" minLength:"3" maxLength:"3" doc:"ISO-4217 uppercase currency code"`
	IncludesFreeGift    bool   `json:"includes_free_gift" doc:"Whether this tier unlocks the complimentary Boveda & cedar spill gift"`
	IsPopular           bool   `json:"is_popular" doc:"Whether this bundle tier is highlighted"`
}

// QuoteLineInput describes one cigar SKU line item to price.
type QuoteLineInput struct {
	SKUID             int64
	ProductSlug       string
	ProductTitle      string
	PackagingLabel    string
	PrimaryImageKey   string
	SticksCount       int
	BasePriceHKDMinor int64
	CostHKDMinor      int64
	BundleQty         int
	Quantity          int
}

// QuotedLine contains the exact integer pricing breakdown for a single line item.
type QuotedLine struct {
	SKUID             int64  `json:"sku_id" doc:"Selected SKU identifier"`
	ProductSlug       string `json:"product_slug" doc:"Product URL slug"`
	ProductTitle      string `json:"product_title" doc:"Localized product title"`
	PackagingLabel    string `json:"packaging_label" doc:"Localized packaging option label"`
	PrimaryImageKey   string `json:"primary_image_key" doc:"Relative media object key"`
	SticksCount       int    `json:"sticks_count" doc:"Sticks per SKU packaging unit"`
	BundleQty         int    `json:"bundle_qty" minimum:"1" maximum:"5" doc:"Units per selected bundle tier"`
	Quantity          int    `json:"quantity" minimum:"1" doc:"Number of bundles ordered"`
	TotalUnits        int    `json:"total_units" minimum:"1" doc:"Total SKU units (bundle_qty * quantity)"`
	UnitPriceMinor    int64  `json:"unit_price_minor" doc:"Converted single-unit base price in minor units"`
	UnitCostHKDMinor  int64  `json:"-"`
	BundleSavingMinor int64  `json:"bundle_saving_minor" doc:"Bundle savings applied to this line"`
	LineTotalMinor    int64  `json:"line_total_minor" doc:"Line net total in minor units after bundle savings"`
	Currency          string `json:"currency" minLength:"3" maxLength:"3" doc:"ISO-4217 uppercase currency code"`
}

// CartQuote aggregates priced lines, automatic tier discounts, shipping, and gift eligibility.
type CartQuote struct {
	QuoteVersion               string       `json:"quote_version" doc:"Fingerprint of the displayed cart and amounts"`
	Currency                   string       `json:"currency" minLength:"3" maxLength:"3" doc:"ISO-4217 display currency code"`
	ExchangeRatePPM            int64        `json:"exchange_rate_ppm" minimum:"1" doc:"Exchange rate snapshot relative to CHF in ppm"`
	Lines                      []QuotedLine `json:"lines" nullable:"false" doc:"Priced cart items"`
	TotalUnits                 int          `json:"total_units" doc:"Total SKU units across all lines"`
	TotalSticks                int          `json:"total_sticks" doc:"Total cigar sticks across all lines"`
	SubtotalMinor              int64        `json:"subtotal_minor" doc:"Gross merchandise subtotal before bundle and tier savings"`
	BundleDiscountMinor        int64        `json:"bundle_discount_minor" doc:"Total multi-unit bundle savings"`
	TierDiscountBPS            int          `json:"tier_discount_bps" doc:"Applied automatic Haitao order tier discount in basis points (0, 500, or 1000)"`
	TierDiscountMinor          int64        `json:"tier_discount_minor" doc:"Automatic order tier discount amount in minor units"`
	AppliedDiscountCode        string       `json:"applied_discount_code" doc:"Applied promotional discount code if valid"`
	PromoDiscountMinor         int64        `json:"promo_discount_minor" doc:"Promotional coupon discount amount in minor units"`
	DiscountMessage            string       `json:"discount_message" doc:"Promotional code status message"`
	ShippingMinor              int64        `json:"shipping_minor" doc:"International shipping charge in minor units (0 = Free Swiss Registered Air Mail)"`
	FreeShippingThresholdMinor int64        `json:"free_shipping_threshold_minor" doc:"Threshold for free Swiss Registered Air Mail in minor units"`
	AmountToFreeShippingMinor  int64        `json:"amount_to_free_shipping_minor" doc:"Remaining spend needed to unlock free shipping"`
	TaxMinor                   int64        `json:"tax_minor" doc:"Estimated tax/duty charge in minor units"`
	TotalMinor                 int64        `json:"total_minor" doc:"Final payable amount in minor units"`
	FreeGiftIncluded           bool         `json:"free_gift_included" doc:"Whether complimentary Boveda 69% + cedar spill gift pack is included"`
	NextTierThresholdMinor     int64        `json:"next_tier_threshold_minor" doc:"Next order tier threshold in minor units (0 when highest tier reached)"`
	AmountToNextTierMinor      int64        `json:"amount_to_next_tier_minor" doc:"Remaining spend needed to unlock next tier discount"`
	NextTierDiscountBPS        int          `json:"next_tier_discount_bps" doc:"Discount bps unlocked at next threshold (0 when max reached)"`
}

// PromoDiscount represents an optional validated discount rule normalized in HKD minor units.
type PromoDiscount struct {
	Code             string
	Type             string
	ValueInt         int64
	MinOrderHKDMinor int64
}

// Use the fast path for ordinary amounts. Widen only when the intermediate
// product would overflow. Quotes reject results outside the exact JSON range.
func roundedProduct(value, multiplier, divisor int64) int64 {
	if value <= 0 || multiplier <= 0 || divisor <= 0 {
		return 0
	}
	half := divisor / 2
	if value <= (math.MaxInt64-half)/multiplier {
		return (value*multiplier + half) / divisor
	}
	result := big.NewInt(value)
	result.Mul(result, big.NewInt(multiplier))
	result.Add(result, big.NewInt(half))
	result.Quo(result, big.NewInt(divisor))
	if !result.IsInt64() {
		return math.MaxInt64
	}
	return result.Int64()
}

// ConvertToCHFCents converts a display currency minor-unit integer back into CHF cents using half-up integer rounding.
func ConvertToCHFCents(displayMinor int64, ratePPM int64) int64 {
	return roundedProduct(displayMinor, PPMScale, ratePPM)
}

// FromHKDMinor converts the entered HKD price to the requested currency
// directly, without first rounding the amount to whole CHF cents.
func FromHKDMinor(hkdMinor, ratePPM int64) int64 {
	return roundedProduct(hkdMinor, ratePPM, HKDRatePPM)
}

// ToHKDMinor converts a quoted amount back to the exact catalog denomination.
func ToHKDMinor(displayMinor, ratePPM int64) int64 {
	return roundedProduct(displayMinor, HKDRatePPM, ratePPM)
}

// UnitPriceMinor prevents a positive catalog price rounding to a free item.
func UnitPriceMinor(hkdMinor, ratePPM int64) int64 {
	if hkdMinor <= 0 || ratePPM <= 0 {
		return 0
	}
	return max(1, FromHKDMinor(hkdMinor, ratePPM))
}

// BundleRebateBPS returns the integer basis-point bundle discount for purchasing 1..5 units of a SKU.
func BundleRebateBPS(units int) (int, error) {
	switch units {
	case 1:
		return 0, nil
	case 2:
		return 300, nil
	case 3:
		return 500, nil
	case 4:
		return 650, nil
	case 5:
		return 800, nil
	default:
		return 0, fmt.Errorf("invalid bundle_qty %d: must be between 1 and 5", units)
	}
}

// MarginBPS calculates a signed margin without overflowing on large HKD totals.
func MarginBPS(profit, revenue int64) int64 {
	if revenue <= 0 {
		return 0
	}
	if profit < 0 {
		return -roundedProduct(-profit, BPSScale, revenue)
	}
	return roundedProduct(profit, BPSScale, revenue)
}

// DiscountPercent returns the integer discount percentage (0..100) relative to compare-at price.
func DiscountPercent(saleMinor, compareAtMinor int64) int {
	if saleMinor < 0 || compareAtMinor <= 0 || saleMinor >= compareAtMinor {
		return 0
	}
	delta := compareAtMinor - saleMinor
	if delta <= math.MaxInt64/100 {
		return int(delta * 100 / compareAtMinor)
	}
	percent := big.NewInt(delta)
	percent.Mul(percent, big.NewInt(100))
	return int(percent.Quo(percent, big.NewInt(compareAtMinor)).Int64())
}

// BuildBundleTiers computes all 5 multi-unit bundle tiers in the target currency.
func BuildBundleTiers(baseHKDMinor, compareAtHKDMinor, ratePPM int64, currency string, sticksCount int) []BundleTier {
	unitMinor := UnitPriceMinor(baseHKDMinor, ratePPM)
	compareUnitMinor := UnitPriceMinor(compareAtHKDMinor, ratePPM)

	tiers := make([]BundleTier, 0, 5)
	for qty := 1; qty <= 5; qty++ {
		bps, _ := BundleRebateBPS(qty)
		if unitMinor > MaxExactMinor/int64(qty) || compareUnitMinor > MaxExactMinor/int64(qty) {
			break
		}
		grossMinor := unitMinor * int64(qty)
		savingMinor := roundedProduct(grossMinor, int64(bps), BPSScale)
		totalMinor := max(grossMinor-savingMinor, 0)
		effUnitMinor := totalMinor / int64(qty)

		label := fmt.Sprintf("%d 件装", qty)
		if sticksCount > 1 {
			label = fmt.Sprintf("%d 盒 (%d 支)", qty, qty*sticksCount)
		} else if qty == 1 {
			label = "单件体验装"
		}

		tiers = append(tiers, BundleTier{
			BundleQty:           qty,
			Label:               label,
			UnitPriceMinor:      effUnitMinor,
			TotalPriceMinor:     totalMinor,
			CompareAtTotalMinor: compareUnitMinor * int64(qty),
			BundleSavingMinor:   savingMinor,
			RebateBPS:           bps,
			Currency:            currency,
			IncludesFreeGift:    qty >= FreeGiftMinUnits || totalMinor >= FromHKDMinor(Tier1ThresholdHKDMinor, ratePPM),
			IsPopular:           qty == 2,
		})
	}
	return tiers
}

// CalculateQuote computes the complete integer price, bundle savings, tiered Haitao discounts, and shipping breakdown.
func CalculateQuote(lines []QuoteLineInput, ratePPM int64, currency string) (CartQuote, error) {
	return CalculateQuoteWithPromo(lines, ratePPM, currency, nil, "")
}

// CalculateQuoteWithPromo computes integer cart pricing and optionally applies an active promotional discount code.
func CalculateQuoteWithPromo(
	lines []QuoteLineInput,
	ratePPM int64,
	currency string,
	promo *PromoDiscount,
	requestedCode string,
) (CartQuote, error) {
	if ratePPM <= 0 {
		return CartQuote{}, fmt.Errorf("invalid exchange rate %d: must be positive", ratePPM)
	}

	quoted := make([]QuotedLine, 0, len(lines))
	var subtotalMinor, totalCostHKDMinor int64
	var bundleDiscountMinor int64
	var totalUnits int
	var totalSticks int

	for _, line := range lines {
		if line.Quantity < 1 || line.Quantity > 50 {
			return CartQuote{}, fmt.Errorf("invalid quantity %d for sku %d", line.Quantity, line.SKUID)
		}
		bps, err := BundleRebateBPS(line.BundleQty)
		if err != nil {
			return CartQuote{}, err
		}

		unitMinor := UnitPriceMinor(line.BasePriceHKDMinor, ratePPM)
		lineUnits := line.BundleQty * line.Quantity
		if unitMinor <= 0 || unitMinor > (MaxExactMinor-subtotalMinor)/int64(lineUnits) || line.CostHKDMinor < 0 || line.CostHKDMinor > (MaxExactMinor-totalCostHKDMinor)/int64(lineUnits) {
			return CartQuote{}, fmt.Errorf("sku %d amount is outside the supported range", line.SKUID)
		}
		lineGross := unitMinor * int64(lineUnits)
		perBundleGross := unitMinor * int64(line.BundleQty)
		perBundleSaving := roundedProduct(perBundleGross, int64(bps), BPSScale)
		lineBundleSaving := perBundleSaving * int64(line.Quantity)
		if lineBundleSaving > lineGross {
			lineBundleSaving = lineGross
		}
		lineTotal := lineGross - lineBundleSaving

		sticks := line.SticksCount
		if sticks < 1 {
			sticks = 1
		}

		subtotalMinor += lineGross
		totalCostHKDMinor += line.CostHKDMinor * int64(lineUnits)
		bundleDiscountMinor += lineBundleSaving
		totalUnits += lineUnits
		totalSticks += lineUnits * sticks

		quoted = append(quoted, QuotedLine{
			SKUID:             line.SKUID,
			ProductSlug:       line.ProductSlug,
			ProductTitle:      line.ProductTitle,
			PackagingLabel:    line.PackagingLabel,
			PrimaryImageKey:   line.PrimaryImageKey,
			SticksCount:       sticks,
			BundleQty:         line.BundleQty,
			Quantity:          line.Quantity,
			TotalUnits:        lineUnits,
			UnitPriceMinor:    unitMinor,
			UnitCostHKDMinor:  line.CostHKDMinor,
			BundleSavingMinor: lineBundleSaving,
			LineTotalMinor:    lineTotal,
			Currency:          currency,
		})
	}

	afterBundleMinor := subtotalMinor - bundleDiscountMinor
	tier1Minor := FromHKDMinor(Tier1ThresholdHKDMinor, ratePPM)
	tier2Minor := FromHKDMinor(Tier2ThresholdHKDMinor, ratePPM)
	freeShipThreshold := FromHKDMinor(FreeShippingThresholdHKDMinor, ratePPM)
	stdShipMinor := FromHKDMinor(StandardShippingHKDMinor, ratePPM)

	tierBPS := 0
	var nextThreshold int64
	var nextBPS int

	switch {
	case afterBundleMinor >= tier2Minor && tier2Minor > 0:
		tierBPS = Tier2DiscountBPS
	case afterBundleMinor >= tier1Minor && tier1Minor > 0:
		tierBPS = Tier1DiscountBPS
		nextThreshold = tier2Minor
		nextBPS = Tier2DiscountBPS
	default:
		nextThreshold = tier1Minor
		nextBPS = Tier1DiscountBPS
	}

	tierDiscountMinor := roundedProduct(afterBundleMinor, int64(tierBPS), BPSScale)
	afterTierMinor := max(afterBundleMinor-tierDiscountMinor, 0)

	var appliedCode string
	var promoDiscountMinor int64
	var discountMsg string
	freeShippingOverride := false

	if requestedCode != "" {
		if promo == nil {
			discountMsg = "优惠码无效或已过期"
		} else {
			if promo.ValueInt < 0 || (promo.Type == "percentage_bps" && promo.ValueInt > BPSScale) || promo.MinOrderHKDMinor < 0 {
				return CartQuote{}, fmt.Errorf("invalid promotion value")
			}
			minOrderMinor := FromHKDMinor(promo.MinOrderHKDMinor, ratePPM)
			if afterTierMinor < minOrderMinor {
				discountMsg = "未满足该优惠码最低订单门槛"
			} else {
				appliedCode = promo.Code
				switch promo.Type {
				case "percentage_bps":
					promoDiscountMinor = min(afterTierMinor, roundedProduct(afterTierMinor, promo.ValueInt, BPSScale))
					discountMsg = fmt.Sprintf("已应用优惠码 %s", promo.Code)
				case "fixed_hkd_minor":
					promoDiscountMinor = min(afterTierMinor, FromHKDMinor(promo.ValueInt, ratePPM))
					discountMsg = fmt.Sprintf("已应用立减码 %s", promo.Code)
				case "free_shipping":
					freeShippingOverride = true
					discountMsg = fmt.Sprintf("已应用免运费码 %s", promo.Code)
				default:
					return CartQuote{}, fmt.Errorf("unknown promotion type %q", promo.Type)
				}
			}
		}
	}

	merchandiseNet := max(afterTierMinor-promoDiscountMinor, 0)

	var shippingMinor int64
	var amountToFreeShipping int64
	if len(quoted) > 0 && merchandiseNet < freeShipThreshold && !freeShippingOverride {
		shippingMinor = stdShipMinor
		amountToFreeShipping = freeShipThreshold - merchandiseNet
	}

	if shippingMinor > MaxExactMinor-merchandiseNet || tier2Minor > MaxExactMinor {
		return CartQuote{}, fmt.Errorf("quote exceeds supported amount")
	}
	totalMinor := merchandiseNet + shippingMinor
	if ToHKDMinor(totalMinor, ratePPM) > MaxExactMinor {
		return CartQuote{}, fmt.Errorf("HKD settlement exceeds supported amount")
	}

	var amountToNext int64
	if nextThreshold > afterBundleMinor {
		amountToNext = nextThreshold - afterBundleMinor
	}

	freeGift := len(quoted) > 0 && (totalUnits >= FreeGiftMinUnits || afterBundleMinor >= tier1Minor)

	quote := CartQuote{
		Currency:                   currency,
		ExchangeRatePPM:            ratePPM,
		Lines:                      quoted,
		TotalUnits:                 totalUnits,
		TotalSticks:                totalSticks,
		SubtotalMinor:              subtotalMinor,
		BundleDiscountMinor:        bundleDiscountMinor,
		TierDiscountBPS:            tierBPS,
		TierDiscountMinor:          tierDiscountMinor,
		AppliedDiscountCode:        appliedCode,
		PromoDiscountMinor:         promoDiscountMinor,
		DiscountMessage:            discountMsg,
		ShippingMinor:              shippingMinor,
		FreeShippingThresholdMinor: freeShipThreshold,
		AmountToFreeShippingMinor:  amountToFreeShipping,
		TaxMinor:                   0,
		TotalMinor:                 totalMinor,
		FreeGiftIncluded:           freeGift,
		NextTierThresholdMinor:     nextThreshold,
		AmountToNextTierMinor:      amountToNext,
		NextTierDiscountBPS:        nextBPS,
	}
	// Hash only the public quote. Internal costs never affect customer confirmation.
	payload, err := json.Marshal(quote)
	if err != nil {
		return CartQuote{}, fmt.Errorf("encode quote: %w", err)
	}
	quote.QuoteVersion = fmt.Sprintf("%x", sha256.Sum256(payload))
	return quote, nil
}
