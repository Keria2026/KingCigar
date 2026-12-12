package main

import "testing"

func exerciseCustomer(t *testing.T, public, admin session, code <-chan string) {
	const email = "qa.buyer@example.test"
	verify := object{"email": email, "captcha_token": ""}
	public.call(t, "POST", "auth/customer/verification", verify, 204)
	public.call(t, "POST", "auth/customer/verification", verify, 429)
	valid := <-code
	wrong := "000000"
	if valid == wrong {
		wrong = "111111"
	}
	reg := object{"email": email, "password": password, "verification_code": wrong, "phone": "+8613900000000", "full_name": "陈先生", "referral_code": ""}
	public.call(t, "POST", "auth/customer/register", reg, 422)
	reg["verification_code"] = valid
	public.call(t, "POST", "auth/customer/register", reg, 201)
	public.call(t, "POST", "auth/customer/register", reg, 422)
	public.call(t, "POST", "auth/customer/login", object{"email": email, "password": "incorrect-password"}, 401)
	buyer := public.login(t, "customer", email)
	profile := buyer.get(t, "customer/me")
	id := field(t, profile, "id")
	update := object{"full_name": "陈先生", "phone": "+8613800000000", "default_country": "CN", "default_state": "广东省", "default_city": "深圳", "default_address_line1": "科技路 1 号", "default_postal_code": "518000", "marketing_opt_in": true}
	buyer.call(t, "PATCH", "customer/me", update)
	admin.get(t, "admin/customers/"+id)
	admin.call(t, "PATCH", "admin/customers/"+id, object{"is_active": true, "notes": "到货通知", "tags": []string{"VIP"}})
	buyer.get(t, "customer/orders")
	exerciseTrade(t, buyer, admin, public)
	admin.call(t, "PATCH", "admin/customers/"+id, object{"is_active": false, "notes": "hold", "tags": []string{}})
	guest := checkoutBody(t, public)
	guest["customer_email"] = email
	public.call(t, "POST", "orders", guest, 422)
	buyer.call(t, "POST", "orders", guest, 422)
	buyer.call(t, "POST", "customer/orders/KC-UNKNOWN/returns", object{"reason": "damaged", "return_type": "refund"}, 401)
	buyer.call(t, "GET", "customer/me", nil, 401)
	buyer.call(t, "GET", "customer/orders", nil, 401)
	buyer.call(t, "PATCH", "customer/me", update, 401)
	public.call(t, "POST", "auth/customer/login", object{"email": email, "password": password}, 401)
}
