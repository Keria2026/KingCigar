package main

import (
	"encoding/json"
	"maps"
	"strings"
	"testing"
)

func exerciseCatalog(t *testing.T, public, admin session) {
	for _, path := range []string{"health", "store/config", "brands", "products?locale=en&sort=price_asc", "products/oliva-serie-v-melanio-no-4", "reviews", "store/search?q=Oliva"} {
		public.get(t, path)
	}
	public.call(t, "GET", "products/missing-slug", nil, 404)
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
	data := object{"title": "春叶测试", "brand": "Spring Leaf", "sku_code": "LEAF-01", "sticks_count": 20, "base_price_chf_cents": 1000, "compare_at_chf_cents": 1250, "cost_chf_cents": 500, "is_active": true, "gallery_image_keys": []string{key}, "image_key": key, "image_width": 400, "image_height": 400, "available_stock": 6, "packaging_label_en": "Box", "packaging_label_zh": "盒装"}
	sku := admin.call(t, "POST", "admin/skus", data)
	for key, value := range map[string]any{"title": "   ", "sku_code": "   ", "packaging_label_zh": "   ", "brand": "no-such-brand", "compare_at_chf_cents": 900, "cost_chf_cents": 9007199254740992} {
		bad := maps.Clone(data)
		bad["sku_code"] = "NEW-LEAF"
		bad[key] = value
		admin.call(t, "POST", "admin/skus", bad, 422)
	}
	admin.call(t, "POST", "admin/skus", data, 409)
	path := "admin/skus/" + field(t, sku, "id")
	for key, value := range map[string]any{"title": "   ", "sku_code": "   ", "packaging_label_zh": "   ", "brand": "no-such-brand", "compare_at_chf_cents": 900, "cost_chf_cents": 9007199254740992} {
		admin.call(t, "PATCH", path, object{key: value}, 422)
	}
	delete(data, "available_stock")
	data["title"] = "春叶测试二"
	data["low_stock_threshold"] = 2
	admin.call(t, "PATCH", path, data)
	admin.call(t, "POST", path+"/stock", object{"delta": -7, "reason": "reconciliation"}, 409)
	after := admin.call(t, "POST", path+"/stock", object{"quantity": 12, "reason": "reconciliation"})
	if field(t, after, "available_stock") != "12" {
		t.Fatal("wrong inventory")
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
		result := public.get(t, "products?currency=cny&locale=en&sort="+sort)
		rows := result["products"].([]any)
		if result["currency"] != "CNY" || len(rows) < 2 {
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
