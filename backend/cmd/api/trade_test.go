package main

import (
	"bufio"
	"encoding/json"
	"maps"
	"net/http"
	"strings"
	"testing"
	"time"

	"github.com/google/uuid"
)

func agentAccounts(t *testing.T, public, admin session) (session, string) {
	t.Helper()
	input := object{"email": "root@example.test", "password": password, "agent_code": "QA_ROOT", "level": 1, "direct_commission_bps": 2000, "display_name": "Root Partner", "phone": "13800000000", "payout_account": "test wallet", "wechat_id": "root"}
	root := admin.call(t, "POST", "admin/agents", input)
	admin.call(t, "POST", "admin/agents", input, 409)
	public.call(t, "POST", "auth/agent/login", object{"email": input["email"], "password": "wrong-password"}, 401)
	parent := public.login(t, "agent", "root@example.test")
	parent.call(t, "GET", "admin/orders", nil, 401)
	delete(input, "level")
	input["agent_code"] = "QA_CHILD"
	input["email"] = "child@example.test"
	input["direct_commission_bps"] = 500
	child := parent.call(t, "POST", "agent/sub-agents", input)
	childID := field(t, child, "id")
	t.Run("allocation boundaries", func(t *testing.T) {
		admin.call(t, "POST", "agent/sub-agents", input, 401)
		parent.call(t, "POST", "agent/sub-agents", input, 409)
		parent.get(t, "agent/sub-agents")
		bad := maps.Clone(input)
		bad["email"] = "invalid-partner@example.test"
		bad["agent_code"] = "QA_INVALID"
		bad["direct_commission_bps"] = 2001
		parent.call(t, "POST", "agent/sub-agents", bad, 422)
		bad["direct_commission_bps"] = 500
		bad["level"] = 2
		admin.call(t, "POST", "admin/agents", bad, 422)
		bad["parent_agent_id"] = 999999999
		admin.call(t, "POST", "admin/agents", bad, 422)
		tooHigh := object{"direct_commission_bps": 2001}
		admin.call(t, "PATCH", "agent/sub-agents/"+childID, tooHigh, 401)
		parent.call(t, "PATCH", "agent/sub-agents/"+childID, tooHigh, 422)
		parent.call(t, "PATCH", "agent/sub-agents/"+field(t, root, "id"), tooHigh, 404)
	})
	t.Run("only usable referral links", func(t *testing.T) {
		bad := maps.Clone(input)
		bad["email"] = "unusable-link@example.test"
		bad["agent_code"] = "NO LINK"
		parent.call(t, "POST", "agent/sub-agents", bad, 422)
		admin.call(t, "POST", "admin/agents", bad, 422)
		bad["agent_code"] = "LINK"
		bad["display_name"] = "   "
		parent.call(t, "POST", "agent/sub-agents", bad, 422)
		admin.call(t, "POST", "admin/agents", bad, 422)
	})
	parent.call(t, "PATCH", "agent/sub-agents/"+childID, object{"direct_commission_bps": 600})
	admin.call(t, "PATCH", "admin/agents/"+field(t, root, "id"), object{"display_name": "Top Partner", "new_password": "", "direct_commission_bps": 2000, "phone": "", "wechat_id": "", "payout_account": "account", "status": "active"})
	return public.login(t, "agent", "child@example.test"), childID
}

func exerciseTrade(t *testing.T, buyer, admin, public session) {
	partner, id := agentAccounts(t, public, admin)
	t.Run("guest cannot bind a registered account to a partner", func(t *testing.T) {
		guest := checkoutBody(t, public)
		guest["customer_email"] = "qa.buyer@example.test"
		guest["referral_code"] = "QA_CHILD"
		number := field(t, public.call(t, "POST", "orders", guest), "order_number")
		admin.call(t, "PATCH", "admin/orders/"+number, object{"status": "cancelled", "note": "QA"})
		if code := buyer.get(t, "customer/me")["referred_by_code"]; code != "" {
			t.Errorf("guest checkout changed account referral to %v", code)
		}
	})
	sku := public.get(t, "products/oliva-serie-v-melanio-no-4")["sku"].(object)
	items := []object{{"sku_id": sku["id"], "quantity": 1, "bundle_qty": 1}}
	input := object{"items": items, "currency": "HKD", "locale": "zh", "discount_code": ""}
	quote := buyer.call(t, "POST", "cart/quote", input)
	input["customer_email"] = "qa.buyer@example.test"
	input["customer_name"] = "陈先生"
	input["customer_phone"] = "+8613800000000"
	input["shipping_country"] = "CN"
	input["shipping_state"] = "广东省"
	input["shipping_city"] = "深圳市"
	input["shipping_address_line1"] = "科技路 1 号"
	input["shipping_postal_code"] = "518000"
	input["shipping_preference"] = "standard_sealed"
	input["order_note"] = "QA"
	input["referral_code"] = "QA_CHILD"
	input["channel_code"] = "online_store"
	req, err := http.NewRequestWithContext(t.Context(), "GET", admin.base+"/v1/admin/orders/stream", nil)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Authorization", "Bearer "+admin.token)
	stream, err := (&http.Client{Timeout: 8 * time.Second}).Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { _ = stream.Body.Close() }()
	events := bufio.NewScanner(stream.Body)
	if !events.Scan() || events.Text() != "event: connected" {
		t.Fatal("no ready event")
	}
	first := buyer.call(t, "POST", "orders", input, 201)
	number := field(t, first, "order_number")
	if first["total_minor"] != quote["total_minor"] {
		t.Fatal("cart total changed")
	}
	seen := false
	for events.Scan() {
		if strings.Contains(events.Text(), number) {
			seen = true
			break
		}
	}
	if !seen {
		t.Fatal("missing order notification")
	}
	buyer.get(t, "orders/"+number+"?email=qa.buyer@example.test")
	buyer.call(t, "GET", "orders/"+number+"?email=other@example.test", nil, 404)
	event := object{"event_id": "receipt-1", "order_number": number, "event_type": "payment.succeeded"}
	for _, status := range []string{"processed", "duplicate_ignored"} {
		ack := public.call(t, "POST", "payments/webhooks/hosted_demo", event)
		if ack["status"] != status {
			t.Fatalf("duplicate event returned %s", ack["status"])
		}
	}
	path := "admin/orders/" + number
	if admin.get(t, path)["status"] != "paid" {
		t.Fatal("pending after payment")
	}
	admin.call(t, "PATCH", path, object{"status": "delivered", "note": ""}, 409)
	for _, st := range []string{"processing", "shipped", "delivered"} {
		admin.call(t, "PATCH", path, object{"status": st, "tracking_number": "QA123", "tracking_carrier": "Post", "note": "QA"})
	}
	ticket := buyer.call(t, "POST", "customer/orders/"+number+"/returns", object{"reason": "箱体破损，申请全额退款", "return_type": "refund"})
	buyer.call(t, "POST", "customer/orders/"+number+"/returns", object{"reason": "duplicate", "return_type": "refund"}, 409)
	buyer.get(t, "customer/orders")
	admin.get(t, "admin/returns")
	rma := "admin/returns/" + field(t, ticket, "id")
	change := object{"status": "completed", "restock_items": true, "admin_note": "验货"}
	admin.call(t, "PATCH", rma, change, 409)
	for _, st := range []string{"approved", "completed"} {
		change["status"] = st
		admin.call(t, "PATCH", rma, change)
	}
	admin.call(t, "PATCH", rma, change, 409)
	if admin.get(t, path)["status"] != "refunded" {
		t.Fatal("refund did not settle")
	}
	second := buyer.call(t, "POST", "orders", input)
	ref := field(t, second, "order_number")
	buyer.call(t, "POST", "orders/"+ref+"/demo-confirm", object{"email": input["customer_email"]})
	for _, endpoint := range []string{"overview", "customers", "orders", "commissions", "settlements", "sub-agents"} {
		partner.get(t, "agent/"+endpoint)
	}
	for _, endpoint := range []string{"commissions", "orders", "reports/operations", "overview", "audit-logs", "customers", "search?q=qa", "search?q=" + ref} {
		admin.get(t, "admin/"+endpoint)
	}
	admin.get(t, "admin/agents/"+id+"/report")
	receipts := "admin/agents/" + id + "/settlements"
	balance := admin.get(t, receipts)["period_balance"].(json.Number)
	amount, err := balance.Int64()
	if err != nil || amount <= 0 {
		t.Fatalf("balance %s", balance)
	}
	day := time.Now().In(time.FixedZone("UTC+8", 8*60*60)).Format(time.DateOnly)
	receipt := object{"start_day": day, "end_day": day, "paid_day": day, "request_key": uuid.NewString(), "amount_minor": amount, "expected_balance": amount}
	paid := admin.call(t, "POST", receipts, receipt)
	if admin.call(t, "POST", receipts, receipt)["id"] != paid["id"] {
		t.Fatal("receipt not idempotent")
	}
	if field(t, admin.get(t, receipts), "period_balance") != "0" {
		t.Fatal("still outstanding")
	}
	t.Run("return interleavings", func(t *testing.T) { exerciseReturnFulfillment(t, buyer, admin, input) })
	partner.get(t, "agent/settlements")
	partner.get(t, "agent/commissions")
	update := object{"display_name": "Sales Partner", "new_password": "", "direct_commission_bps": 600, "phone": "", "wechat_id": "", "payout_account": "wallet", "status": "suspended"}
	admin.call(t, "PATCH", "admin/agents/"+id, update)
	partner.call(t, "GET", "agent/overview", nil, 401)
	public.call(t, "POST", "auth/agent/login", object{"email": "child@example.test", "password": password}, 401)
	update["status"] = "active"
	admin.call(t, "PATCH", "admin/agents/"+id, update)
	pending := buyer.call(t, "POST", "orders", input)
	cancel := "admin/orders/" + field(t, pending, "order_number")
	admin.call(t, "PATCH", cancel, object{"status": "cancelled", "note": "QA"})
	admin.get(t, "admin/reports/operations")
}
