package admin

import (
	"context"

	"github.com/danielgtaylor/huma/v2"
	"github.com/king-cigar/backend/internal/modules/pricing"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// SKUPriceAmounts holds the three editable SKU amounts in one currency.
type SKUPriceAmounts struct {
	Currency     string `json:"currency" enum:"HKD,USD"`
	SaleMinor    int64  `json:"sale_minor" minimum:"0" maximum:"9007199254740991"`
	CompareMinor int64  `json:"compare_minor" minimum:"0" maximum:"9007199254740991"`
	CostMinor    int64  `json:"cost_minor" minimum:"0" maximum:"9007199254740991"`
}

// SKUPricePreviewInput carries an unsaved price draft. Zero represents an empty field.
type SKUPricePreviewInput struct {
	Body SKUPriceAmounts
}

// SKUPricePreviewResponse shows the same draft in the other checkout currency.
type SKUPricePreviewResponse struct {
	Body SKUPriceAmounts
}

func (h *Handler) previewSKUPrices(ctx context.Context, in *SKUPricePreviewInput) (*SKUPricePreviewResponse, error) {
	if h.svc.pool == nil {
		return nil, huma.Error503ServiceUnavailable("USD rate unavailable")
	}
	usd, err := sqlcgen.New(h.svc.pool).GetCurrencyByCode(ctx, "USD")
	if err != nil || usd.ExchangeRatePpm <= 0 {
		return nil, huma.Error503ServiceUnavailable("USD rate unavailable")
	}
	src := in.Body
	dst := SKUPriceAmounts{Currency: "USD"}
	convert := func(n int64) int64 { return pricing.UnitPriceMinor(n, usd.ExchangeRatePpm) }
	if src.Currency == "USD" {
		dst.Currency = "HKD"
		convert = func(n int64) int64 { return pricing.ToHKDMinor(n, usd.ExchangeRatePpm) }
	}
	dst.SaleMinor = convert(src.SaleMinor)
	dst.CompareMinor = convert(src.CompareMinor)
	dst.CostMinor = convert(src.CostMinor)
	if max(dst.SaleMinor, dst.CompareMinor, dst.CostMinor) > pricing.MaxExactMinor {
		return nil, huma.Error422UnprocessableEntity("Converted SKU price is too large")
	}
	return &SKUPricePreviewResponse{Body: dst}, nil
}
