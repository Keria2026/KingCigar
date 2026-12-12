package catalog_test

import (
	"os"
	"testing"

	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

const defaultTestDatabaseURL = "postgres://king_cigar:king_cigar_dev@localhost:15432/king_cigar?sslmode=disable"

func TestCatalogQueriesAndFilters(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}

	pool, err := db.NewPool(t.Context(), dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skipf("skipping catalog integration test (postgres unreachable): %v", err)
		}
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(pool.Close)

	svc := catalog.NewService(sqlcgen.New(pool), "zh", "CNY")

	products, facets, curr, err := svc.ListProducts(t.Context(), "zh", "CNY", catalog.ProductFilterOptions{
		OriginCountry: "CU",
		Sort:          "rating_desc",
	})
	if err != nil {
		t.Fatalf("ListProducts error: %v", err)
	}
	if curr != "CNY" || len(products) < 5 {
		t.Fatalf("unexpected Cuban catalog result: curr=%s count=%d", curr, len(products))
	}
	if len(facets.Brands) == 0 {
		t.Fatal("expected populated filter facets")
	}

	pdp, err := svc.GetProduct(t.Context(), "arturo-fuente-don-carlos-sangre-de-toro-robusto", "zh", "CNY")
	if err != nil {
		t.Fatalf("GetProduct error: %v", err)
	}
	if pdp.RingGauge != 50 || pdp.LengthMM != 127 || pdp.SKU.ID == 0 || len(pdp.RelatedProducts) == 0 {
		t.Fatalf("incomplete PDP data: %+v", pdp)
	}

	for _, card := range pdp.RelatedProducts {
		if card.SKUID == 0 || card.SKUCode == "" || card.PackagingLabel == "" {
			t.Fatalf("missing related SKU identity or packaging: %+v", card)
		}
	}
	enPDP, err := svc.GetProduct(t.Context(), "arturo-fuente-don-carlos-sangre-de-toro-robusto", "en", "CNY")
	if err != nil {
		t.Fatalf("GetProduct(en) error: %v", err)
	}
	for _, locale := range []string{"ja", "ko"} {
		localizedPDP, getErr := svc.GetProduct(t.Context(), "arturo-fuente-don-carlos-sangre-de-toro-robusto", locale, "CNY")
		if getErr != nil {
			t.Fatalf("GetProduct(%s) error: %v", locale, getErr)
		}
		if localizedPDP.Locale != locale || localizedPDP.Title != enPDP.Title {
			t.Fatalf("%s product should preserve its locale and fall back to English: got locale=%s title=%q, want %q", locale, localizedPDP.Locale, localizedPDP.Title, enPDP.Title)
		}
	}
}

func TestLocalizePackagingUsesEnglishForNonChineseLocales(t *testing.T) {
	for _, locale := range []string{"en", "ja", "ko", "fr", "de"} {
		if got := catalog.LocalizePackaging(locale, "中文包装", "English packaging"); got != "English packaging" {
			t.Fatalf("LocalizePackaging(%q) = %q, want English fallback", locale, got)
		}
	}
	if got := catalog.LocalizePackaging("zh", "中文包装", "English packaging"); got != "中文包装" {
		t.Fatalf("LocalizePackaging(zh) = %q", got)
	}
}

func TestSearchStoreMultiLayer(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}

	pool, err := db.NewPool(t.Context(), dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skipf("skipping store search integration test (postgres unreachable): %v", err)
		}
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(pool.Close)

	svc := catalog.NewService(sqlcgen.New(pool), "zh", "CNY")

	res, err := svc.SearchStore(t.Context(), "zh", "CNY", "Cohiba", 6)
	if err != nil {
		t.Fatalf("SearchStore(Cohiba) error: %v", err)
	}
	if res.Currency != "CNY" || len(res.Products) == 0 {
		t.Fatalf("expected CNY Cohiba search results, got %+v", res)
	}
	for _, item := range res.Products {
		if item.SalePriceMinor <= 0 || item.Currency != "CNY" {
			t.Fatalf("expected integer CNY price > 0, got %+v", item)
		}
	}

	allRes, err := svc.SearchStore(t.Context(), "zh", "CNY", "", 6)
	if err != nil {
		t.Fatalf("SearchStore empty query error: %v", err)
	}
	if len(allRes.Products) == 0 || len(allRes.Origins) == 0 {
		t.Fatalf("expected multi-layer browse results, got products=%d origins=%d", len(allRes.Products), len(allRes.Origins))
	}
}
