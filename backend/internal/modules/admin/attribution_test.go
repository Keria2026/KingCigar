package admin_test

import (
	"testing"

	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/testutil"
)

func TestAcquisitionAndSellingPartner(t *testing.T) {
	ctx := t.Context()
	pool := testutil.MigratedPool(t)
	crm := admin.NewService(pool, nil, "test")
	shop := order.NewService(pool, payment.NewStaticResolver(payment.NewHostedDemoProvider("test")), nil, "zh", "HKD", true)
	var sku, second int64
	if err := pool.QueryRow(ctx, "SELECT id FROM product_skus WHERE is_active AND available_stock>5 ORDER BY id LIMIT 1").Scan(&sku); err != nil {
		t.Fatal(err)
	}
	if err := pool.QueryRow(ctx, `INSERT INTO agents(agent_code,email,password_hash,display_name,level,direct_commission_bps) VALUES ('SELLER2','second@example.test','none','New seller',1,1200) RETURNING id`).Scan(&second); err != nil {
		t.Fatal(err)
	}
	input := order.CreateOrderInput{Locale: "zh", Currency: "HKD", CustomerEmail: "crm@example.test", CustomerName: "CRM", CustomerPhone: "+8613800138000", Country: "CN", State: "上海市", City: "上海市", AddressLine1: "静安区南京西路1000号", PostalCode: "200040", ShippingPreference: "standard_sealed", Items: []order.CartItemInput{{SKUID: sku, BundleQty: 1, Quantity: 1}}}
	place := func(key, ref, want string) order.Detail {
		t.Helper()
		quoted, err := shop.QuoteCart(ctx, "zh", "HKD", "", input.Items)
		if err != nil {
			t.Fatal(err)
		}
		input.QuoteVersion = quoted.QuoteVersion
		input.ReferralCode = ref
		d, err := shop.CreateOrder(ctx, key, input)
		if err != nil || d.ReferralCode != want {
			t.Fatalf("%s: got %s want %s (%v)", key, d.ReferralCode, want, err)
		}
		view, err := crm.GetOrder(ctx, d.OrderNumber)
		if err != nil || view.AcquisitionCode != "HZ666" || view.ReferralCode != want {
			t.Fatalf("frozen attribution %q -> %q: %v", view.AcquisitionCode, view.ReferralCode, err)
		}
		var count int
		if err := pool.QueryRow(ctx, "SELECT count(*) FROM agent_commissions WHERE order_id=$1", d.ID).Scan(&count); err != nil || (want == "") != (count == 0) {
			t.Fatalf("order %s commissions %d: %v", key, count, err)
		}
		return d
	}
	first := place("initial-checkout", "HZ666", "HZ666")
	input.AuthenticatedCustomerID = first.CustomerID
	set := func(agent *int64, want int64) {
		t.Helper()
		detail, err := crm.UpdateCustomerCRM(ctx, first.CustomerID, admin.UpdateCustomerCRMInput{AssignedAgentID: agent, IsActive: true, Notes: "Verified"})
		if err != nil || detail.Customer.ReferredByCode != "HZ666" || detail.Customer.AssignedAgentID != want {
			t.Fatalf("CRM assignment %d: %v", detail.Customer.AssignedAgentID, err)
		}
	}
	set(&second, second)
	set(nil, second)
	after := place("after-reassignment", "HZ666", "SELLER2")
	if after.AgentID != second {
		t.Fatal("wrong commission owner")
	}
	var none int64
	set(&none, 0)
	place("after-unbinding", "", "")
	place("new-referral", "SELLER2", "SELLER2")
	detail, err := crm.GetCustomerDetail(ctx, first.CustomerID, 10, 0)
	if err != nil || detail.Customer.ReferredByCode != "HZ666" || detail.Customer.AssignedAgentID != second || len(detail.Orders) != 4 {
		t.Fatalf("snapshot %+v: %v", detail.Customer, err)
	}
	for i, want := range []string{"SELLER2", "", "SELLER2", "HZ666"} {
		if got := detail.Orders[i]; got.ReferralCode != want || got.AcquisitionCode != "HZ666" {
			t.Fatalf("order %d %+v", i, got)
		}
	}
}
