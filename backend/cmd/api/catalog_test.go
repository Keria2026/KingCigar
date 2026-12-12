package main

import (
	"encoding/json"
	"maps"
	"strconv"
	"strings"
	"testing"

	"github.com/google/uuid"
)

func exerciseCatalog(t *testing.T, public, admin session) {
	for _, path := range []string{"health", "store/config", "brands", "products?locale=en&sort=price_asc", "products/oliva-serie-v-melanio-no-4", "reviews", "store/search?q=Oliva"} {
		public.get(t, path)
	}
	public.call(t, "GET", "products/missing-slug", nil, 404)
	t.Run("catalog currency and authenticated price preview", func(t *testing.T) {
		config := public.get(t, "store/config")
		currencies := config["currencies"].([]any)
		if field(t, config, "default_currency") != "HKD" || len(currencies) != 2 ||
			field(t, currencies[0].(object), "code") != "HKD" || field(t, currencies[1].(object), "code") != "USD" {
			t.Fatalf("unexpected currencies: %v", currencies)
		}
		const preview = "admin/skus/price-preview"
		input := object{"currency": "USD", "sale_minor": 11300, "compare_minor": 22600, "cost_minor": 1130}
		public.call(t, "POST", preview, input, 401)
		hkd := admin.call(t, "POST", preview, input)
		if field(t, hkd, "currency") != "HKD" || field(t, hkd, "sale_minor") != "88000" || field(t, hkd, "compare_minor") != "176000" || field(t, hkd, "cost_minor") != "8800" {
			t.Fatalf("wrong USD conversion: %v", hkd)
		}
		input["currency"] = "HKD"
		input["sale_minor"] = 1
		usd := admin.call(t, "POST", preview, input)
		if field(t, usd, "currency") != "USD" || field(t, usd, "sale_minor") != "1" {
			t.Fatalf("positive price rounded to zero: %v", usd)
		}
		input["currency"] = "CNY"
		admin.call(t, "POST", preview, input, 422)
		input["currency"] = "USD"
		input["sale_minor"] = 9007199254740991
		admin.call(t, "POST", preview, input, 422)
	})
	for _, path := range []string{"me", "roles", "staff", "overview", "orders", "brands", "commissions", "customers", "channels", "agents", "audit-logs", "skus", "reports/operations", "discounts", "returns", "search?q=oliva", "payment-providers", "storefront/homepage"} {
		admin.get(t, "admin/"+path)
	}
	admin.call(t, "POST", "admin/media/complete", object{"object_key": "uploads/other/image.jpg", "width": 100, "height": 100}, 422)
	admin.call(t, "POST", "admin/media/presign", object{"content_type": "application/pdf", "size_bytes": 100, "scope": "sku"}, 422)
	admin.call(t, "POST", "admin/media/presign", object{"content_type": "image/png", "size_bytes": 512, "scope": "storefront"})
	presign := admin.call(t, "POST", "admin/media/presign", object{"content_type": "image/png", "size_bytes": 512, "scope": "sku"})
	key := field(t, presign, "object_key")
	if !strings.HasPrefix(key, "uploads/skus/") || !strings.Contains(field(t, presign, "upload_url"), "X-Amz-Signature=") {
		t.Fatal("invalid signed upload")
	}
	admin.call(t, "POST", "admin/media/complete", object{"object_key": key, "width": 400, "height": 400})
	brand := object{"name_en": "Spring Leaf", "name_zh": "春叶", "origin": "古巴", "tags": []string{"新货", "新货"}}
	admin.call(t, "POST", "admin/brands", brand)
	admin.call(t, "POST", "admin/brands", brand, 409)
	brand["name"] = "Spring Leaf"
	brand["origin"] = "洪都拉斯"
	admin.call(t, "PATCH", "admin/brands", brand)
	data := object{"title": "春叶测试", "brand": "Spring Leaf", "sku_code": "LEAF-01", "sticks_count": 20, "base_price_hkd_minor": 1000, "compare_at_hkd_minor": 1250, "cost_hkd_minor": 500, "is_active": true, "gallery_image_keys": []string{key}, "image_key": key, "image_width": 400, "image_height": 400, "available_stock": 6, "packaging_label_en": "Box", "packaging_label_zh": "盒装"}
	hondurasCount := func() int {
		t.Helper()
		for _, value := range public.get(t, "brands?locale=zh")["origins"].([]any) {
			row := value.(object)
			if field(t, row, "code") == "HN" {
				if field(t, row, "label") != "洪都拉斯" {
					t.Fatalf("wrong localized origin: %v", row)
				}
				count, err := strconv.Atoi(field(t, row, "product_count"))
				if err != nil {
					t.Fatal(err)
				}
				return count
			}
		}
		return 0
	}
	before := hondurasCount()
	sku := admin.call(t, "POST", "admin/skus", data)
	if got := hondurasCount(); got != before+1 {
		t.Fatalf("active SKU missing from its brand origin: before %d after %d", before, got)
	}
	for key, value := range map[string]any{"title": "   ", "sku_code": "   ", "packaging_label_zh": "   ", "brand": "no-such-brand", "compare_at_hkd_minor": 900, "cost_hkd_minor": 9007199254740992} {
		bad := maps.Clone(data)
		bad["sku_code"] = "NEW-LEAF"
		bad[key] = value
		admin.call(t, "POST", "admin/skus", bad, 422)
	}
	admin.call(t, "POST", "admin/skus", data, 409)
	path := "admin/skus/" + field(t, sku, "id")
	for key, value := range map[string]any{"title": "   ", "sku_code": "   ", "packaging_label_zh": "   ", "brand": "no-such-brand", "compare_at_hkd_minor": 900, "cost_hkd_minor": 9007199254740992} {
		admin.call(t, "PATCH", path, object{"expected_updated_at": sku["updated_at"], key: value}, 422)
	}
	delete(data, "available_stock")
	data["title"] = "春叶测试二"
	data["low_stock_threshold"] = 2
	data["expected_updated_at"] = sku["updated_at"]
	changed := admin.call(t, "PATCH", path, data)
	admin.call(t, "PATCH", path, object{"expected_updated_at": sku["updated_at"], "base_price_hkd_minor": 1070}, 409)
	admin.call(t, "POST", path+"/stock", object{"request_key": uuid.NewString(), "delta": -7, "reason": "reconciliation"}, 409)
	after := admin.call(t, "POST", path+"/stock", object{"request_key": uuid.NewString(), "expected_updated_at": changed["updated_at"], "quantity": 12, "reason": "reconciliation"})
	if field(t, after, "available_stock") != "12" {
		t.Fatal("wrong inventory")
	}
	adjustment := object{"request_key": uuid.NewString(), "delta": 3, "reason": "warehouse stock"}
	for range 3 {
		row := admin.call(t, "POST", path+"/stock", adjustment)
		if field(t, row, "available_stock") != "15" {
			t.Fatal("duplicate adjustment applied")
		}
	}
	adjustment["delta"] = 4
	admin.call(t, "POST", path+"/stock", adjustment, 409)
	adjustment["delta"] = 3
	adjustment["request_key"] = uuid.NewString()
	admin.call(t, "POST", path+"/stock", adjustment)
	if field(t, admin.get(t, path), "available_stock") != "18" {
		t.Fatal("distinct operation incorrectly deduplicated")
	}
	admin.call(t, "DELETE", path, nil)
	admin.call(t, "DELETE", path, nil, 404)
}

// Sales rank counts paid units, ignoring reservations and reversing full refunds.
func exerciseSalesRank(t *testing.T, public, admin session) {
	const path = "products?sort=best_selling"
	list := public.get(t, path)["products"].([]any)
	first := list[0].(object)["sku_id"]
	var selected any
	for _, product := range list[1:] {
		candidate := product.(object)
		if field(t, candidate, "total_available_stock") != "0" {
			selected = candidate["sku_id"]
			break
		}
	}
	if selected == nil {
		t.Fatal("need an in-stock runner-up")
	}
	body := checkoutBody(t, public)
	body["items"] = []object{{"sku_id": selected, "quantity": 1, "bundle_qty": 1}}
	number := field(t, public.call(t, "POST", "orders", body), "order_number")
	check := func(stage string, want any) {
		t.Helper()
		got := public.get(t, path)["products"].([]any)[0].(object)["sku_id"]
		if got != want {
			t.Errorf("%s: top SKU %v, want %v", stage, got, want)
		}
	}
	check("reserved", first)
	public.call(t, "POST", "orders/"+number+"/demo-confirm", object{"email": body["customer_email"]})
	check("paid", selected)
	admin.call(t, "PATCH", "admin/orders/"+number, object{"status": "refunded", "note": "QA"})
	check("refunded", first)
}

func exerciseCatalogFilters(t *testing.T, public session) {
	for _, endpoint := range []string{"products?currency=CHF", "products?currency=ZZZ", "products/oliva-serie-v-melanio-no-4?currency=ZZZ", "store/search?q=Oliva&currency=ZZZ"} {
		public.call(t, "GET", endpoint, nil, 422)
	}
	for _, query := range []string{"max_price_minor=1", "min_price_minor=9007199254740991"} {
		if got := public.get(t, "products?"+query)["products"].([]any); len(got) != 0 {
			t.Errorf("unexpected products at %s: %d", query, len(got))
		}
	}
	for _, sort := range []string{"alpha_asc", "alpha_desc", "price_asc", "price_desc", "date_asc", "date_desc"} {
		result := public.get(t, "products?currency=hkd&locale=en&sort="+sort)
		rows := result["products"].([]any)
		if result["currency"] != "HKD" || len(rows) < 2 {
			t.Fatalf("bad %s response", sort)
		}
		for i := 1; i < len(rows); i++ {
			a, b := rows[i-1].(object), rows[i].(object)
			if strings.HasSuffix(sort, "desc") {
				a, b = b, a
			}
			if strings.HasPrefix(sort, "alpha") && strings.ToLower(field(t, a, "title")) > strings.ToLower(field(t, b, "title")) {
				t.Fatalf("not sorted by %s at %d", sort, i)
			}
			if strings.HasPrefix(sort, "price") {
				left, le := a["sale_price_minor"].(json.Number).Int64()
				right, re := b["sale_price_minor"].(json.Number).Int64()
				if le != nil || re != nil || left > right {
					t.Fatalf("bad %s price order at %d", sort, i)
				}
			}
		}
	}
}
