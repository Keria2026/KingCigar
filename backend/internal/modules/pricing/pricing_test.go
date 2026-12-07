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
