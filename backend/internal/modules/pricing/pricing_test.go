package pricing_test

import (
	"testing"

	"github.com/king-cigar/backend/internal/modules/pricing"
)

func TestConvertFromCHFCents(t *testing.T) {
	t.Parallel()

	tests := []struct {
		name     string
		chfCents int64
		ratePPM  int64
		want     int64
	}{
		{name: "CHF parity", chfCents: 81400, ratePPM: 1_000_000, want: 81400},
		{name: "CNY conversion", chfCents: 81400, ratePPM: 8_150_000, want: 663410},
		{name: "Half-up rounding", chfCents: 1, ratePPM: 1_500_000, want: 2},
		{name: "Zero input", chfCents: 0, ratePPM: 8_150_000, want: 0},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			t.Parallel()
			got := pricing.ConvertFromCHFCents(tc.chfCents, tc.ratePPM)
			if got != tc.want {
				t.Fatalf("ConvertFromCHFCents(%d, %d) = %d, want %d", tc.chfCents, tc.ratePPM, got, tc.want)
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
				BasePriceCHFCents: 35860, // ¥358.60 -> below ¥1,500 free shipping
				BundleQty:         1,
				Quantity:          1,
			},
		}, pricing.PPMScale, "CNY")
		if err != nil {
			t.Fatalf("CalculateQuote error: %v", err)
		}
		if q.ShippingMinor != pricing.StandardShippingCHFCents {
			t.Fatalf("ShippingMinor = %d, want %d", q.ShippingMinor, pricing.StandardShippingCHFCents)
		}
		if q.FreeGiftIncluded {
			t.Fatal("expected FreeGiftIncluded = false for single low-value item")
		}
		wantTotal := int64(35860) + pricing.StandardShippingCHFCents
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
				BasePriceCHFCents: 663410, // ¥6,634.10
				BundleQty:         2,
				Quantity:          1,
			},
		}, pricing.PPMScale, "CNY")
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
	if got := pricing.ConvertFromCHFCents(large, 8_150_000); got != 815_000_000_000_000 {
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
	line := pricing.QuoteLineInput{SKUID: 1, BasePriceCHFCents: large, BundleQty: 1, Quantity: 15}
	promo := pricing.PromoDiscount{Code: "BIG", Type: "percentage_bps", ValueInt: 9000}
	q, err := pricing.CalculateQuoteWithPromo([]pricing.QuoteLineInput{line}, pricing.PPMScale, "CNY", &promo, promo.Code)
	if err != nil || q.TotalMinor != 135_000_000_000_000 || q.PromoDiscountMinor != 1_215_000_000_000_000 {
		t.Errorf("rounded percentage: %d / %d %v", q.TotalMinor, q.PromoDiscountMinor, err)
	}
	for _, bad := range []pricing.QuoteLineInput{
		{BundleQty: 1, Quantity: 0}, {BundleQty: 1, Quantity: 51, BasePriceCHFCents: 1}, {BundleQty: 6, Quantity: 1}, {BundleQty: 1, Quantity: 1, BasePriceCHFCents: -1}, {BundleQty: 5, Quantity: 50, BasePriceCHFCents: large},
	} {
		if _, err := pricing.CalculateQuote([]pricing.QuoteLineInput{bad}, pricing.PPMScale, "CNY"); err == nil {
			t.Errorf("accepted invalid line %+v", bad)
		}
	}
	if _, err := pricing.CalculateQuote(nil, 0, "CNY"); err == nil {
		t.Error("accepted zero rate")
	}
	line.BasePriceCHFCents = 100
	for _, rule := range []pricing.PromoDiscount{{Code: "invalid", Type: "unknown"}, {Code: "invalid", Type: "percentage_bps", ValueInt: 10001}, {Code: "invalid", Type: "fixed_chf_cents", ValueInt: -1}} {
		if _, err := pricing.CalculateQuoteWithPromo([]pricing.QuoteLineInput{line}, pricing.PPMScale, "CNY", &rule, rule.Code); err == nil {
			t.Errorf("invalid discount %+v", rule)
		}
	}
}
