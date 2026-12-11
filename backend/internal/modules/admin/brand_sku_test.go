package admin_test

import (
	"context"
	"errors"
	"os"
	"testing"

	"github.com/google/uuid"
	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/modules/catalog"
	"github.com/king-cigar/backend/internal/platform/db"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

func TestBrandSKUsHaveIndependentListings(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}
	pool, err := db.NewPool(t.Context(), dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skip("test database unavailable")
		}
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	ctx := t.Context()
	brand := "test-" + uuid.NewString()
	t.Cleanup(func() { _, _ = pool.Exec(context.Background(), "DELETE FROM catalog_brands WHERE name=$1", brand) })
	ops := admin.NewService(pool, nil, "test")
	shop := catalog.NewService(sqlcgen.New(pool), "zh", "CNY")
	items := make([]admin.SKUItem, 0, 2)
	for i, title := range []string{"单支", "原盒"} {
		input := admin.CreateSKUInput{
			Brand: brand, Title: title, SKUCode: uuid.NewString(), PackagingLabelZh: title,
			SticksCount: 1 + i*9, BasePriceCHFCents: int64(100 + i*100), CompareAtCHFCents: 300, AvailableStock: int32(4 + i),
		}
		if i == 0 {
			input.PackagingCode, input.Barcode = "single", "legacy-barcode"
		}
		sku, createErr := ops.CreateSKU(ctx, "zh", input)
		if createErr != nil {
			t.Fatal(createErr)
		}
		items = append(items, sku)
		t.Cleanup(func() { _, _ = pool.Exec(context.Background(), "DELETE FROM products WHERE id=$1", sku.ProductID) })
		detail, getErr := shop.GetProduct(ctx, sku.ProductSlug, "zh", "CNY")
		if getErr != nil || detail.Title != title || len(detail.SKUs) != 1 || detail.SKUs[0].ID != sku.ID || detail.SKUs[0].SalePriceMinor != sku.BasePriceCHFCents {
			t.Fatalf("unexpected detail for %s: %+v, %v", title, detail, getErr)
		}
	}
	_, err = sqlcgen.New(pool).UpdateCatalogBrandLabels(ctx, sqlcgen.UpdateCatalogBrandLabelsParams{
		Name: brand, NameZh: "寻货测试", NameEn: "Discovery Brand", Tags: []string{"珍藏"},
	})
	if err != nil {
		t.Fatal(err)
	}
	for _, query := range []string{"寻货测试", "discovery", "珍藏"} {
		result, searchErr := shop.SearchStore(ctx, "zh", "CNY", query+" "+items[1].SKUCode, 5)
		if searchErr != nil || len(result.Products) != 1 {
			t.Fatalf("unexpected search result for %s: %+v, %v", query, result, searchErr)
		}
		found := result.Products[0]
		if found.SKUCode != items[1].SKUCode || found.Slug != items[1].ProductSlug || found.PackagingLabel != "原盒" {
			t.Fatalf("incorrect SKU suggestion: %+v", found)
		}
	}
	list, _, _, err := shop.ListProducts(ctx, "zh", "CNY", catalog.ProductFilterOptions{Brand: brand})
	if err != nil || len(list) != 2 || list[0].Slug == list[1].Slug {
		t.Fatalf("expected two independent listings: %+v, %v", list, err)
	}
	t.Run("automatic storefront sections", func(t *testing.T) {
		tx, err := pool.Begin(ctx)
		if err != nil {
			t.Fatal(err)
		}
		defer func() { _ = tx.Rollback(ctx) }()
		catalogService := catalog.NewService(sqlcgen.New(tx), "zh", "CNY")
		update := func(sql string, args ...any) {
			t.Helper()
			if _, err := tx.Exec(ctx, sql, args...); err != nil {
				t.Fatal(err)
			}
		}
		check := func(opts catalog.ProductFilterOptions, ids ...int64) {
			t.Helper()
			opts.Brand = brand
			cards, _, _, err := catalogService.ListProducts(ctx, "zh", "CNY", opts)
			if err != nil || len(cards) != len(ids) {
				t.Fatalf("section %+v: got %d cards, want %d: %v", opts, len(cards), len(ids), err)
			}
			for i, id := range ids {
				if cards[i].DefaultSKUID != id || (opts.NewOnly && !cards[i].IsNewArrival) || (opts.OnSaleOnly && !cards[i].IsDiscounted) {
					t.Fatalf("unexpected section card %+v, want SKU %d", cards[i], id)
				}
			}
		}
		first, second := items[0].ID, items[1].ID
		newest := catalog.ProductFilterOptions{NewOnly: true}
		sale := catalog.ProductFilterOptions{OnSaleOnly: true}
		update("UPDATE product_skus SET listed_at=now()-interval '168 hours' WHERE id=$1", first)
		update("UPDATE product_skus SET listed_at=now()-interval '168 hours 1 second' WHERE id=$1", second)
		update("UPDATE product_skus SET available_stock=available_stock+1, is_active=true WHERE id=$1", second)
		check(newest, first)
		update("UPDATE product_skus SET is_active=false WHERE id=$1", second)
		update("UPDATE product_skus SET is_active=true WHERE id=$1", second)
		check(newest, second, first)
		// Both reductions display as 10%, but the second is the deeper discount.
		update("UPDATE product_skus SET base_price_chf_cents=CASE WHEN id=$1 THEN 899 ELSE 891 END, compare_at_chf_cents=1000 WHERE id IN ($1,$2)", first, second)
		check(sale, second, first)
		update("UPDATE product_skus SET compare_at_chf_cents=base_price_chf_cents WHERE id=$1", second)
		check(sale, first)
		update("UPDATE products SET status='draft' WHERE id=$1", items[0].ProductID)
		check(sale)
		update("UPDATE products SET status='active' WHERE id=$1", items[0].ProductID)
		check(sale, first)
	})
	off := false
	updated, err := ops.UpdateSKU(ctx, items[0].ID, "zh", admin.UpdateSKUInput{IsActive: &off})
	if err != nil {
		t.Fatal(err)
	}
	if updated.Barcode != "legacy-barcode" || updated.PackagingCode != "single" || items[1].Barcode != "" || items[1].PackagingCode != "standard" {
		t.Fatal("omitting optional SKU codes must preserve existing values or apply creation defaults")
	}
	if _, err = shop.GetProduct(ctx, items[0].ProductSlug, "zh", "CNY"); !errors.Is(err, catalog.ErrNotFound) {
		t.Fatalf("hidden SKU still public: %v", err)
	}
	list, _, _, err = shop.ListProducts(ctx, "zh", "CNY", catalog.ProductFilterOptions{Brand: brand})
	if err != nil || len(list) != 1 || list[0].DefaultSKUID != items[1].ID {
		t.Fatalf("unexpected remaining listings: %+v, %v", list, err)
	}
}

func TestSKUOriginFollowsCurrentBrand(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}
	ctx := t.Context()
	pool, err := db.NewPool(ctx, dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skip("test database unavailable")
		}
		t.Fatal(err)
	}
	t.Cleanup(pool.Close)
	q := sqlcgen.New(pool)
	shop := catalog.NewService(q, "zh", "CNY")
	ops := admin.NewService(pool, nil, "test")
	brand, other := uuid.NewString(), uuid.NewString()
	custom := "试验产地 & " + other
	for name, origin := range map[string]string{brand: "古巴", other: custom} {
		if err := q.CreateCatalogBrand(ctx, sqlcgen.CreateCatalogBrandParams{Name: name, NameZh: name, NameEn: name, Origin: origin, Tags: []string{}}); err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { _, _ = pool.Exec(context.Background(), "DELETE FROM catalog_brands WHERE name=$1", name) })
	}
	sku, err := ops.CreateSKU(ctx, "zh", admin.CreateSKUInput{
		Brand: brand, Title: "测试单支", SKUCode: uuid.NewString(), PackagingLabelZh: "单支",
		SticksCount: 1, BasePriceCHFCents: 100, CompareAtCHFCents: 100, AvailableStock: 1, IsActive: new(true),
	})
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _, _ = pool.Exec(context.Background(), "DELETE FROM products WHERE id=$1", sku.ProductID) })
	// Old catalog rows can still contain conflicting country and translation values.
	if _, err := pool.Exec(ctx, "UPDATE products SET origin_country='FR' WHERE id=$1", sku.ProductID); err != nil {
		t.Fatal(err)
	}
	if _, err := pool.Exec(ctx, "UPDATE product_translations SET origin_label='过时产地' WHERE product_id=$1", sku.ProductID); err != nil {
		t.Fatal(err)
	}
	assertOrigin := func(currentBrand, key, label string) {
		t.Helper()
		detail, err := shop.GetProduct(ctx, sku.ProductSlug, "zh", "CNY")
		if err != nil || detail.OriginCountry != key || detail.OriginLabel != label {
			t.Fatalf("detail origin: got %q/%q, want %q/%q: %v", detail.OriginCountry, detail.OriginLabel, key, label, err)
		}
		rows, facets, _, err := shop.ListProducts(ctx, "zh", "CNY", catalog.ProductFilterOptions{Brand: currentBrand, OriginCountry: key})
		if err != nil || len(rows) != 1 || rows[0].OriginCountry != key || rows[0].OriginLabel != label {
			t.Fatalf("unexpected listing: %+v, %v", rows, err)
		}
		if key == "" {
			if len(facets.Origins) != 0 {
				t.Fatalf("unexpected origin facets: %+v", facets.Origins)
			}
			return
		}
		if len(facets.Origins) != 1 || facets.Origins[0].Value != key || facets.Origins[0].Label != label || facets.Origins[0].Count != 1 {
			t.Fatalf("unexpected origin facets: %+v", facets.Origins)
		}
		hits, err := shop.SearchStore(ctx, "zh", "CNY", label+" "+sku.SKUCode, 3)
		if err != nil || len(hits.Products) != 1 || hits.Products[0].OriginCountry != key {
			t.Fatalf("unexpected search: %+v, %v", hits, err)
		}
	}
	assertOrigin(brand, "CU", "古巴")
	if _, err := q.UpdateCatalogBrandLabels(ctx, sqlcgen.UpdateCatalogBrandLabelsParams{Name: brand, NameZh: brand, NameEn: brand, Origin: "Nicaragua", Tags: []string{}}); err != nil {
		t.Fatal(err)
	}
	assertOrigin(brand, "NI", "尼加拉瓜")
	for _, oldKey := range []string{"CU", "FR"} {
		rows, _, _, err := shop.ListProducts(ctx, "zh", "CNY", catalog.ProductFilterOptions{Brand: brand, OriginCountry: oldKey})
		if err != nil || len(rows) != 0 {
			t.Fatalf("old origin %s still matches: %+v, %v", oldKey, rows, err)
		}
	}
	if _, err := ops.UpdateSKU(ctx, sku.ID, "zh", admin.UpdateSKUInput{Brand: &other}); err != nil {
		t.Fatal(err)
	}
	assertOrigin(other, custom, custom)
	result, err := shop.SearchStore(ctx, "zh", "CNY", custom, 3)
	if err != nil || len(result.Origins) != 1 || result.Origins[0].Code != custom || result.Origins[0].ProductCount != 1 {
		t.Fatalf("unexpected origin suggestion: %+v, %v", result.Origins, err)
	}
	if _, err := q.UpdateCatalogBrandLabels(ctx, sqlcgen.UpdateCatalogBrandLabelsParams{Name: other, NameZh: other, NameEn: other, Tags: []string{}}); err != nil {
		t.Fatal(err)
	}
	assertOrigin(other, "", "")
	result, err = shop.SearchStore(ctx, "zh", "CNY", custom, 3)
	if err != nil || len(result.Origins) != 0 || len(result.Products) != 0 {
		t.Fatalf("cleared origin still returned: %+v, %v", result, err)
	}
}
