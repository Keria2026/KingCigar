package main

import (
	"maps"
	"net/http"
	"strings"
	"testing"
)

func exerciseBoundaries(t *testing.T, public, admin session) {
	const absent = "999999999"
	t.Run("unknown resources", func(t *testing.T) {
		admin.call(t, "POST", "admin/commissions/"+absent+"/settle", nil, 409)
		cases := []struct {
			method, path string
			body         object
		}{
			{"GET", "customers/" + absent, nil}, {"DELETE", "customers/" + absent, nil},
			{"PATCH", "customers/" + absent, object{"notes": "", "is_active": false, "tags": []string{}}},
			{"GET", "agents/" + absent + "/report", nil}, {"GET", "agents/" + absent + "/settlements", nil},
			{"PATCH", "agents/" + absent, object{"display_name": "Test partner", "status": "active", "new_password": "", "direct_commission_bps": 100, "phone": "", "wechat_id": "", "payout_account": ""}},
			{"DELETE", "agents/" + absent, nil},

			{"PATCH", "skus/" + absent, object{"available_stock": 2, "expected_updated_at": "2026-01-01T00:00:00Z"}}, {"POST", "skus/" + absent + "/stock", object{"request_key": "8beda576-baa0-46a4-a6c5-2ab6629f418e", "delta": 1, "reason": "missing"}},
			{"DELETE", "skus/" + absent, nil},
			{"GET", "orders/KC-UNKNOWN", nil}, {"PATCH", "orders/KC-UNKNOWN", object{"note": "", "status": "paid"}}, {"DELETE", "orders/KC-UNKNOWN", nil},
			{"PATCH", "returns/" + absent, object{"status": "approved", "admin_note": "", "restock_items": false}},
			{"PATCH", "discounts/" + absent, object{"code": "CLOSED", "title": "Closed", "discount_type": "fixed_hkd_minor", "value_int": 10, "min_order_hkd_minor": 0, "max_uses": 0, "status": "disabled", "is_automatic": false}},
			{"DELETE", "discounts/" + absent, nil}, {"PATCH", "channels/unknown", object{"is_enabled": false, "auto_sync_stock": true, "custom_utm_param": ""}},
			{"PATCH", "roles/" + absent, object{"name": "Tester", "description": "", "permissions": []string{"orders:read"}}}, {"DELETE", "roles/" + absent, nil},
			{"PATCH", "staff/" + absent, object{"role_id": 1, "display_name": "Tester", "new_password": "", "is_active": true}}, {"DELETE", "staff/" + absent, nil},
			{"PATCH", "payment-providers/unknown", object{"display_name": "Unknown"}}, {"DELETE", "payment-providers/unknown", nil},
			{"POST", "payment-providers/unknown/activate", nil},
		}
		for _, tc := range cases {
			t.Run(tc.method+" "+tc.path, func(t *testing.T) { admin.call(t, tc.method, "admin/"+tc.path, tc.body, 404) })
		}
	})
	t.Run("credentials", func(t *testing.T) {
		for _, who := range []string{"agent", "admin", "customer"} {
			public.call(t, "POST", "auth/"+who+"/login", object{"email": "unknown@example.test", "password": "incorrect"}, 401)
		}
		for _, path := range []string{"customer/me", "customer/orders", "agent/overview", "agent/customers", "agent/orders", "agent/commissions", "agent/settlements", "agent/sub-agents"} {
			admin.call(t, "GET", path, nil, 401)
		}
		public.call(t, "GET", "admin/orders/stream", nil, 401)
		public.call(t, "GET", "admin/staff", nil, 401)
		admin.call(t, "POST", "customer/orders/KC-UNKNOWN/returns", object{"return_type": "refund", "reason": "damaged"}, 401)
		admin.call(t, "PATCH", "customer/me", object{"full_name": "Example", "phone": "1234567890", "default_country": "CN", "default_state": "GD", "default_city": "SZ", "default_address_line1": "Example", "default_postal_code": "518000", "marketing_opt_in": false}, 401)
	})
	t.Run("role and staff safeguards", func(t *testing.T) {
		admin.call(t, "POST", "admin/roles", object{"code": "invalid_qa", "name": "Demo", "description": "", "permissions": []string{"other:write"}}, 422)
		admin.call(t, "POST", "admin/roles", object{"code": "blank_qa", "name": "   ", "description": "", "permissions": []string{"orders:read"}}, 422)
		me := admin.get(t, "admin/me")
		admin.call(t, "DELETE", "admin/staff/"+field(t, me, "id"), nil, 409)
		admin.call(t, "DELETE", "admin/roles/"+field(t, me, "role_id"), nil, 409)
	})
	t.Run("pricing and stock", func(t *testing.T) {
		product := public.get(t, "products/oliva-serie-v-melanio-no-4")["sku"].(object)
		params := object{"locale": "zh", "currency": "HKD", "discount_code": "", "items": []object{{"sku_id": product["id"], "quantity": 1, "bundle_qty": 1}}}
		params["currency"] = "ZZZ"
		public.call(t, "POST", "cart/quote", params, 422)
		params["currency"] = "HKD"
		for _, code := range []string{"VIP200", "FREESHIP", "GENEVA88", "NOT-A-COUPON"} {
			params["discount_code"] = code
			quote := public.call(t, "POST", "cart/quote", params, 200)
			if code == "FREESHIP" && field(t, quote, "shipping_minor") != "0" {
				t.Error("shipping discount lost")
			}
			if code == "NOT-A-COUPON" && quote["applied_discount_code"] != "" {
				t.Error("applied unknown coupon")
			}
		}
		params["items"] = []object{{"sku_id": 999999999, "quantity": 1, "bundle_qty": 1}}
		public.call(t, "POST", "cart/quote", params, 422)
		params["items"] = []object{{"sku_id": product["id"], "quantity": 50, "bundle_qty": 5}}
		public.call(t, "POST", "cart/quote", params, 409)
		excess := checkoutBody(t, public)
		excess["items"] = params["items"]
		public.call(t, "POST", "orders", excess, 409)
		admin.call(t, "POST", "orders", checkoutBody(t, public), 401)
		params["items"] = []object{}
		public.call(t, "POST", "cart/quote", params, 200)
		admin.call(t, "POST", "admin/skus/"+field(t, product, "id")+"/stock", object{"quantity": 1, "delta": 1, "reason": "invalid"}, 422)
	})
	t.Run("webhook failures", func(t *testing.T) {
		for _, tc := range []struct {
			standard, stripe string
			status           int
		}{
			{"", "", 401}, {"invalid", "", 401}, {"", "invalid", 401}, {"invalid", "invalid", 400},
		} {
			request, err := http.NewRequestWithContext(t.Context(), "POST", public.base+"/v1/payments/webhooks/hosted_demo", strings.NewReader(`{"event_id":"qa"}`))
			if err != nil {
				t.Fatal(err)
			}
			request.Header.Set("Content-Type", "application/json")
			request.Header.Set("X-Webhook-Signature", tc.standard)
			request.Header.Set("Stripe-Signature", tc.stripe)
			response, err := http.DefaultClient.Do(request)
			if err != nil {
				t.Fatal(err)
			}
			_ = response.Body.Close()
			if response.StatusCode != tc.status {
				t.Errorf("signature headers %+v returned %d", tc, response.StatusCode)
			}
		}
		public.call(t, "POST", "payments/webhooks/hosted_demo", object{"event_id": "no-order"}, 400)
		event := object{"event_id": "event-absent", "order_number": "KC-UNKNOWN", "event_type": "payment.succeeded"}
		public.call(t, "POST", "payments/webhooks/unknown", event, 404)
		public.call(t, "POST", "payments/webhooks/hosted_demo", event, 404)
		public.call(t, "POST", "orders/KC-UNKNOWN/demo-confirm", object{"email": "buyer@example.test"}, 404)
	})
	t.Run("homepage", func(t *testing.T) {
		const home = "admin/storefront/homepage"
		base := admin.get(t, home)
		draft := object{"expected_revision": base["revision"], "revision": base["draft"]}
		saved := admin.call(t, "PUT", home, draft)
		admin.call(t, "PUT", home, draft, 409)
		draft["expected_revision"] = saved["revision"]
		pub := admin.call(t, "POST", home+"/publish", draft)
		admin.call(t, "POST", home+"/reset", object{"expected_revision": pub["revision"]})
	})
	t.Run("checkout address and limits", func(t *testing.T) {
		valid := checkoutBody(t, public)
		for key, bad := range map[string]string{
			"customer_name": "  ", "customer_phone": "      ", "shipping_country": "12", "shipping_state": "  ",
			"shipping_city": " ", "shipping_address_line1": "   ", "shipping_postal_code": "  ",
			"currency": "ZZZ", "channel_code": "unknown_channel",
		} {
			t.Run(key, func(t *testing.T) {
				input := maps.Clone(valid)
				input[key] = bad
				public.call(t, "POST", "orders", input, 422)
			})
		}
	})
	t.Run("discount caps", func(t *testing.T) {
		payload := object{"code": "QA_INVALID", "title": "Welcome", "discount_type": "percentage_bps", "value_int": 10001, "min_order_hkd_minor": 0, "max_uses": 1, "is_automatic": false, "status": "active"}
		admin.call(t, "POST", "admin/discounts", payload, 422)
		bad := maps.Clone(payload)
		bad["code"] = strings.Repeat(" ", 5)
		bad["value_int"] = 1000
		admin.call(t, "POST", "admin/discounts", bad, 422)
	})
}
