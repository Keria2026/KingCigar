package main

import (
	"fmt"
	"maps"
	"strings"
	"testing"
)

func exerciseOperations(t *testing.T, public, admin session) {
	t.Run("roles", func(t *testing.T) {
		role := object{"code": "qa_stock", "name": "QA Operator", "description": "stock access", "permissions": []string{"skus:read"}}
		def := admin.call(t, "POST", "admin/roles", role)
		admin.call(t, "POST", "admin/roles", role, 409)
		roleURL := "admin/roles/" + field(t, def, "id")
		staff := object{"email": "clerk@example.test", "password": password, "display_name": "Stock clerk", "role_id": def["id"], "is_active": true}
		clerk := admin.call(t, "POST", "admin/staff", staff)
		admin.call(t, "POST", "admin/staff", staff, 409)
		admin.call(t, "DELETE", roleURL, nil, 409)
		for k, v := range map[string]any{"display_name": "   ", "role_id": 999999999} {
			bad := maps.Clone(staff)
			bad["email"] = "other-clerk@example.test"
			bad[k] = v
			admin.call(t, "POST", "admin/staff", bad, 422)
		}
		staffURL := "admin/staff/" + field(t, clerk, "id")
		user := public.login(t, "admin", "clerk@example.test")
		user.get(t, "admin/skus")
		user.call(t, "GET", "admin/orders", nil, 403)
		user.call(t, "GET", "admin/orders/stream", nil, 403)
		delete(role, "code")
		role["permissions"] = []string{"skus:write"}
		admin.call(t, "PATCH", roleURL, role)
		user.call(t, "POST", "admin/media/presign", object{"content_type": "image/png", "size_bytes": 512, "scope": "sku"})
		user.call(t, "POST", "admin/media/presign", object{"content_type": "image/png", "size_bytes": 512, "scope": "storefront"}, 403)
		user.call(t, "POST", "admin/media/complete", object{"object_key": "/uploads/storefront/test.png", "width": 1, "height": 1}, 403)
		role["permissions"] = []string{"orders:read"}
		for k, v := range map[string]any{"name": "   ", "permissions": []string{"unknown:scope"}} {
			bad := maps.Clone(role)
			bad[k] = v
			admin.call(t, "PATCH", roleURL, bad, 422)
		}
		me := admin.get(t, "admin/me")
		admin.call(t, "PATCH", "admin/roles/"+field(t, me, "role_id"), role, 409)
		admin.call(t, "PATCH", roleURL, role)
		user.call(t, "GET", "admin/skus", nil, 403)
		user.get(t, "admin/orders")
		delete(staff, "email")
		delete(staff, "password")
		staff["new_password"] = password + "2"
		staff["is_active"] = false
		for k, v := range map[string]any{"display_name": "   ", "role_id": 999999999} {
			bad := maps.Clone(staff)
			bad[k] = v
			admin.call(t, "PATCH", staffURL, bad, 422)
		}
		admin.call(t, "PATCH", "admin/staff/"+field(t, me, "id"), staff, 409)
		admin.call(t, "PATCH", staffURL, staff)
		user.call(t, "GET", "admin/orders", nil, 401)
		admin.call(t, "DELETE", staffURL, nil)
		admin.call(t, "DELETE", roleURL, nil)
	})
	t.Run("channels", func(t *testing.T) {
		admin.call(t, "PATCH", "admin/channels/online_store", object{"is_enabled": true, "auto_sync_stock": true, "custom_utm_param": "qa"})
		discount := object{"code": "WELCOMEQA", "title": "Welcome", "discount_type": "percentage_bps", "value_int": 500, "min_order_hkd_minor": 0, "max_uses": 1, "is_automatic": false, "status": "active"}
		item := admin.call(t, "POST", "admin/discounts", discount)
		path := "admin/discounts/" + field(t, item, "id")
		discount["value_int"] = 800
		admin.call(t, "PATCH", path, discount)
		admin.call(t, "DELETE", path, nil)
	})
	t.Run("pages", func(t *testing.T) {
		const path = "admin/storefront/pages/zh/about"
		admin.get(t, path)
		body := object{"title": " 关于我们 ", "subtitle": "信息", "content": "客服与物流"}
		admin.call(t, "PUT", path, body)
		if public.get(t, "store/pages/zh/about")["title"] != "关于我们" {
			t.Error("page override not returned")
		}
		admin.call(t, "DELETE", path, nil)
		public.call(t, "GET", "store/pages/zh/about", nil, 404)
	})
	t.Run("payments", func(t *testing.T) {
		const path = "admin/payment-providers/"
		gateway := object{"code": "qa_gateway", "provider_type": "custom_hosted", "display_name": "QA", "is_enabled": true, "mode": "sandbox", "api_base_url": "https://example.test/api", "checkout_base_url": "https://example.test/checkout", "config": object{"redirect_external": "true"}, "public_key": "demo", "webhook_secret": "never-echo-the-secret", "secret_key": "never-echo-private-key", "sort_order": 7, "supported_currencies": []string{"HKD", "USD"}}
		provider := admin.call(t, "POST", path[:len(path)-1], gateway)
		if strings.Contains(fmt.Sprint(provider), "never-echo") {
			t.Error("credential returned to client")
		}
		const providerPath = path + "qa_gateway"
		admin.call(t, "POST", providerPath+"/test", nil)
		admin.call(t, "POST", "admin/payment-providers", gateway, 409)
		admin.call(t, "DELETE", path+"hosted_demo", nil, 409)
		admin.call(t, "PATCH", path+"hosted_demo", object{"is_enabled": false}, 409)
		admin.call(t, "PATCH", providerPath, object{"display_name": "  "}, 422)
		for k, v := range map[string]any{"display_name": "  ", "code": "bad code!"} {
			bad := maps.Clone(gateway)
			bad[k] = v
			admin.call(t, "POST", "admin/payment-providers", bad, 422)
		}
		delete(gateway, "code")
		gateway["mode"] = "live"
		gateway["display_name"] = "Updated"
		admin.call(t, "PATCH", providerPath, gateway)
		admin.call(t, "POST", providerPath+"/activate", nil)
		admin.call(t, "DELETE", providerPath, nil, 409)
		for _, fld := range []string{"clear_webhook_secret", "clear_secret_key"} {
			admin.call(t, "PATCH", providerPath, object{fld: true}, 422)
		}
		admin.call(t, "PATCH", providerPath, object{"supported_currencies": []string{"HKD"}}, 422)
		admin.call(t, "POST", path+"hosted_demo/activate", nil)
		admin.call(t, "PATCH", providerPath, object{"clear_secret_key": true, "clear_webhook_secret": true, "is_enabled": false})
		admin.call(t, "POST", providerPath+"/activate", nil, 409)
		admin.call(t, "PATCH", providerPath, object{"is_enabled": true})
		admin.call(t, "POST", providerPath+"/activate", nil, 422)
		admin.call(t, "DELETE", providerPath, nil)
		admin.call(t, "POST", providerPath+"/test", nil, 404)
	})
}
