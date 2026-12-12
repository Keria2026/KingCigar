package pricing_test

import (
	"testing"

	"github.com/king-cigar/backend/internal/modules/pricing"
)

func TestFromHKDMinor(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name     string
		hkdMinor int64
		ratePPM  int64
		want     int64
	}{
		{name: "HKD parity", hkdMinor: 81400, ratePPM: pricing.HKDRatePPM, want: 81400},
		{name: "USD price", hkdMinor: 88000, ratePPM: 1_130_000, want: 11300},
		{name: "Half-up rounding", hkdMinor: 19800, ratePPM: 1_130_000, want: 2543},
		{name: "Zero input", hkdMinor: 0, ratePPM: 1_130_000, want: 0},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got := pricing.FromHKDMinor(tc.hkdMinor, tc.ratePPM)
			if got != tc.want {
				t.Fatalf("FromHKDMinor(%d, %d) = %d, want %d", tc.hkdMinor, tc.ratePPM, got, tc.want)
			}
		})
	}
}

func TestCalculateQuoteHaitaoRules(t *testing.T) {
	t.Parallel()

	t.Run("Single low-value cigar charges standard shipping", func(t *testing.T) {
		t.Parallel()
		q, err := pricing.CalculateQuote([]pricing.QuoteLineInput{
			{
				SKUID:             1,
				ProductSlug:       "test-single",
				ProductTitle:      "Test Single",
				PackagingLabel:    "Single",
				SticksCount:       1,
				BasePriceHKDMinor: 35860, // HK$358.60 -> below the free shipping threshold
				BundleQty:         1,
				Quantity:          1,
			},
		}, pricing.HKDRatePPM, "HKD")
		if err != nil {
			t.Fatalf("CalculateQuote error: %v", err)
		}
		if q.ShippingMinor != pricing.StandardShippingHKDMinor {
			t.Fatalf("ShippingMinor = %d, want %d", q.ShippingMinor, pricing.StandardShippingHKDMinor)
		}
		if q.FreeGiftIncluded {
			t.Fatal("expected FreeGiftIncluded = false for single low-value item")
		}
		wantTotal := int64(35860) + pricing.StandardShippingHKDMinor
		if q.TotalMinor != wantTotal {
			t.Fatalf("TotalMinor = %d, want %d", q.TotalMinor, wantTotal)
		}
	})

	t.Run("Two boxes unlock 3% bundle, 10% tier discount, free shipping, and free gift", func(t *testing.T) {
		t.Parallel()
		q, err := pricing.CalculateQuote([]pricing.QuoteLineInput{
			{
				SKUID:             2,
				ProductSlug:       "robusto-box",
				ProductTitle:      "Robusto Box",
				PackagingLabel:    "Box of 20",
				SticksCount:       20,
				BasePriceHKDMinor: 663410, // HK$6,634.10
				BundleQty:         2,
				Quantity:          1,
			},
		}, pricing.HKDRatePPM, "HKD")
		if err != nil {
			t.Fatalf("CalculateQuote error: %v", err)
		}
		if q.TierDiscountBPS != pricing.Tier2DiscountBPS {
			t.Fatalf("TierDiscountBPS = %d, want %d", q.TierDiscountBPS, pricing.Tier2DiscountBPS)
		}
		if q.ShippingMinor != 0 {
			t.Fatalf("ShippingMinor = %d, want 0 (free shipping)", q.ShippingMinor)
		}
		if !q.FreeGiftIncluded {
			t.Fatal("expected FreeGiftIncluded = true")
		}
		if q.TotalSticks != 40 || q.TotalUnits != 2 {
			t.Fatalf("TotalSticks=%d TotalUnits=%d, want 40/2", q.TotalSticks, q.TotalUnits)
		}
	})
}

func TestLargeIntegerQuotesAndPromotions(t *testing.T) {
	const large int64 = 100_000_000_000_000
	if got := pricing.FromHKDMinor(large, 1_130_000); got != 12_840_909_090_909 {
		t.Errorf("integer conversion overflow: %d", got)
	}
	if got := pricing.ConvertToCHFCents(815_000_000_000_000, 8_150_000); got != large {
		t.Errorf("reverse conversion overflow: %d", got)
	}
	if got := pricing.ConvertToCHFCents(1, 2_000_000); got != 1 {
		t.Errorf("half up: %d", got)
	}
	if got := pricing.ConvertToCHFCents(1, 0); got != 0 {
		t.Errorf("invalid rate: %d", got)
	}
	if pricing.DiscountPercent(-5, 1) != 0 || pricing.DiscountPercent(1, 0) != 0 {
		t.Error("invalid promotion displayed")
	}
	line := pricing.QuoteLineInput{SKUID: 1, BasePriceHKDMinor: large, BundleQty: 1, Quantity: 15}
	promo := pricing.PromoDiscount{Code: "BIG", Type: "percentage_bps", ValueInt: 9000}
	q, err := pricing.CalculateQuoteWithPromo([]pricing.QuoteLineInput{line}, pricing.HKDRatePPM, "HKD", &promo, promo.Code)
	if err != nil || q.TotalMinor != 135_000_000_000_000 || q.PromoDiscountMinor != 1_215_000_000_000_000 {
		t.Errorf("rounded percentage: %d / %d %v", q.TotalMinor, q.PromoDiscountMinor, err)
	}
	for _, bad := range []pricing.QuoteLineInput{
		{BundleQty: 1, Quantity: 0}, {BundleQty: 1, Quantity: 51, BasePriceHKDMinor: 1}, {BundleQty: 6, Quantity: 1}, {BundleQty: 1, Quantity: 1, BasePriceHKDMinor: -1}, {BundleQty: 5, Quantity: 50, BasePriceHKDMinor: large},
	} {
		if _, err := pricing.CalculateQuote([]pricing.QuoteLineInput{bad}, pricing.HKDRatePPM, "HKD"); err == nil {
			t.Errorf("accepted invalid line %+v", bad)
		}
	}
	if _, err := pricing.CalculateQuote(nil, 0, "HKD"); err == nil {
		t.Error("accepted zero rate")
	}
	line.BasePriceHKDMinor = 100
	for _, rule := range []pricing.PromoDiscount{{Code: "invalid", Type: "unknown"}, {Code: "invalid", Type: "percentage_bps", ValueInt: 10001}, {Code: "invalid", Type: "fixed_hkd_minor", ValueInt: -1}} {
		if _, err := pricing.CalculateQuoteWithPromo([]pricing.QuoteLineInput{line}, pricing.HKDRatePPM, "HKD", &rule, rule.Code); err == nil {
			t.Errorf("invalid discount %+v", rule)
		}
	}
}

func TestUSDPricingAndSettlementBounds(t *testing.T) {
	t.Parallel()
	const usd = 1_130_000
	line := pricing.QuoteLineInput{SKUID: 1, BasePriceHKDMinor: 88_000, CostHKDMinor: 22_000, BundleQty: 1, Quantity: 1}
	promo := pricing.PromoDiscount{Code: "FIXED", Type: "fixed_hkd_minor", ValueInt: 8_800, MinOrderHKDMinor: 88_000}
	q, err := pricing.CalculateQuoteWithPromo([]pricing.QuoteLineInput{line}, usd, "USD", &promo, promo.Code)
	if err != nil || q.SubtotalMinor != 11300 || q.ShippingMinor != 3161 || q.PromoDiscountMinor != 1130 || q.TotalMinor != 13331 || q.Lines[0].UnitCostHKDMinor != 22000 {
		t.Fatalf("wrong USD quote: %+v %v", q, err)
	}
	if pricing.UnitPriceMinor(1, usd) != 1 || pricing.UnitPriceMinor(0, usd) != 0 || pricing.FromHKDMinor(19800, usd) != 2543 || pricing.ToHKDMinor(8247, usd) != 64224 {
		t.Fatal("incorrect currency rounding")
	}
	line.Quantity = 2
	line.BasePriceHKDMinor = pricing.MaxExactMinor
	if _, err := pricing.CalculateQuote([]pricing.QuoteLineInput{line}, usd, "USD"); err == nil {
		t.Fatal("accepted USD total too large for HKD settlement")
	}
	line.Quantity = 1
	line.BasePriceHKDMinor = 100
	line.CostHKDMinor = pricing.MaxExactMinor
	if _, err := pricing.CalculateQuote([]pricing.QuoteLineInput{line, line}, usd, "USD"); err == nil {
		t.Fatal("accepted combined HKD costs above supported range")
	}
}

func TestMarginBPS(t *testing.T) {
	const sales int64 = 8_000_000_000_000_000
	if pricing.MarginBPS(sales/2, sales) != 5000 || pricing.MarginBPS(-sales/2, sales) != -5000 || pricing.MarginBPS(-1, 20000) != -1 || pricing.MarginBPS(1, 0) != 0 {
		t.Fatal("incorrect HKD profit margin")
	}
}

func TestQuoteShippingAndTierBoundaries(t *testing.T) {
	t.Parallel()
	const threshold = pricing.FreeShippingThresholdHKDMinor
	const shipping = pricing.StandardShippingHKDMinor
	voucher := pricing.PromoDiscount{Code: "SAVE10", Type: "fixed_hkd_minor", ValueInt: 1000}
	for _, tc := range []struct {
		name     string
		price    int64
		apply    bool
		fee, gap int64
		bps      int
	}{
		{"one cent below", threshold - 1, false, shipping, 1, 0},
		{"exact", threshold, false, 0, 0, 0},
		{"one cent over", threshold + 1, false, 0, 0, 0},
		{"voucher crosses threshold", threshold, true, shipping, 1000, 0},
		{"voucher leaves one cent short", threshold + 999, true, shipping, 1, 0},
		{"voucher keeps free shipping", threshold + 1000, true, 0, 0, 0},
		{"one cent below first tier", pricing.Tier1ThresholdHKDMinor - 1, false, 0, 0, 0},
		{"first tier", pricing.Tier1ThresholdHKDMinor, false, 0, 0, pricing.Tier1DiscountBPS},
		{"one cent below second tier", pricing.Tier2ThresholdHKDMinor - 1, false, 0, 0, pricing.Tier1DiscountBPS},
		{"second tier", pricing.Tier2ThresholdHKDMinor, false, 0, 0, pricing.Tier2DiscountBPS},
	} {
		t.Run(tc.name, func(t *testing.T) {
			line := pricing.QuoteLineInput{SKUID: 1, BasePriceHKDMinor: tc.price, BundleQty: 1, Quantity: 1}
			var code string
			var reduction int64
			if tc.apply {
				code = voucher.Code
				reduction = voucher.ValueInt
			}
			quote, err := pricing.CalculateQuoteWithPromo([]pricing.QuoteLineInput{line}, pricing.HKDRatePPM, "HKD", &voucher, code)
			if err != nil {
				t.Fatal(err)
			}
			if quote.ShippingMinor != tc.fee || quote.AmountToFreeShippingMinor != tc.gap || quote.TierDiscountBPS != tc.bps || quote.PromoDiscountMinor != reduction || quote.TotalMinor != tc.price-quote.TierDiscountMinor-reduction+tc.fee {
				t.Fatalf("incorrect quote at %d: %+v", tc.price, quote)
			}
		})
	}
}
