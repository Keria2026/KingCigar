package admin_test

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/modules/agent"
	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/modules/payment"
	"github.com/king-cigar/backend/internal/platform/db"
)

func TestAgentOrderProfitReportAndRolesLifecycle(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}
	pool, err := db.NewPool(t.Context(), dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skipf("skipping admin integration test (postgres unreachable): %v", err)
		}
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(pool.Close)

	ctx := t.Context()
	adminSvc := admin.NewService(pool, nil, "test_secret")
	orderSvc := order.NewService(pool, payment.NewStaticResolver(payment.NewHostedDemoProvider("test")), nil, "zh", "CNY", true, nil)

	// 1. Insert isolated Level-1 parent and Level-2 child agent plus an isolated active SKU with known cost.
	suffix := strings.ToUpper(strings.ReplaceAll(uuid.NewString()[:6], "-", ""))
	var productID int64
	if err := pool.QueryRow(ctx, "SELECT copy_sku_listing(id, 'test-' || gen_random_uuid()::text) FROM products WHERE is_active = TRUE AND status = 'active' ORDER BY id ASC LIMIT 1").Scan(&productID); err != nil {
		t.Fatalf("query active seed product: %v", err)
	}
	t.Cleanup(func() { _, _ = pool.Exec(context.Background(), "DELETE FROM products WHERE id=$1", productID) })

	skuCode := "TEST_PROFIT_" + suffix
	var skuID int64
	err = pool.QueryRow(ctx, `
		INSERT INTO product_skus (
			product_id, sku_code, packaging_code, sticks_count,
			packaging_label_zh, packaging_label_en,
			base_price_chf_cents, compare_at_chf_cents, cost_chf_cents, available_stock, is_default, is_active
		) VALUES ($1, $2, 'box_10', 10, '测试 10 支盒装', 'Test Box 10', 40017, 45000, 18000, 20, FALSE, TRUE)
		RETURNING id
	`, productID, skuCode).Scan(&skuID)
	if err != nil {
		t.Fatalf("insert test sku: %v", err)
	}

	l1, err := adminSvc.CreateAgent(ctx, admin.CreateAdminAgentInput{
		AgentCode:           "L1" + suffix,
		Email:               "l1-" + suffix + "@example.com",
		Password:            "agentPass123",
		DisplayName:         "测试一级合伙人 " + suffix,
		Level:               1,
		DirectCommissionBPS: 2000,
	})
	if err != nil {
		t.Fatalf("create L1 agent: %v", err)
	}

	l2, err := adminSvc.CreateAgent(ctx, admin.CreateAdminAgentInput{
		AgentCode:           "L2" + suffix,
		Email:               "l2-" + suffix + "@example.com",
		Password:            "agentPass123",
		DisplayName:         "测试二级顾问 " + suffix,
		Level:               2,
		ParentAgentID:       &l1.ID,
		DirectCommissionBPS: 500,
	})
	if err != nil {
		t.Fatalf("create L2 agent: %v", err)
	}

	partners := agent.NewService(pool, nil)
	l3, err := partners.CreateSubAgent(ctx, l2.ID, agent.CreateSubAgentInput{AgentCode: "L3" + suffix, Email: "l3-" + suffix + "@example.com", Password: "agentPass123", DisplayName: "三级代理", DirectCommissionBPS: 200})
	if err != nil || l3.Level != 3 {
		t.Fatalf("create third level: %+v, %v", l3, err)
	}
	if err = partners.SetChildRate(ctx, l1.ID, l3.ID, 100); !errors.Is(err, agent.ErrNotFound) {
		t.Fatalf("ancestor edited indirect child: %v", err)
	}
	if err = partners.SetChildRate(ctx, l2.ID, l3.ID, 501); !errors.Is(err, agent.ErrInvalidInput) {
		t.Fatalf("exceeded allocation: %v", err)
	}
	if err = partners.SetChildRate(ctx, l1.ID, l2.ID, 199); !errors.Is(err, agent.ErrInvalidInput) {
		t.Fatalf("undercut child: %v", err)
	}
	buyerEmail := fmt.Sprintf("agent-report-%s@example.com", strings.ToLower(suffix))
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM audit_logs WHERE entity_id IN ($1, $2) OR entity_id LIKE 'KC-%' AND summary LIKE '%' || $3 || '%'", l1.AgentCode, l2.AgentCode, suffix)
		_, _ = pool.Exec(context.Background(), "DELETE FROM inventory_movements WHERE sku_id = $1", skuID)
		_, _ = pool.Exec(context.Background(), "DELETE FROM orders WHERE LOWER(customer_email) = LOWER($1)", buyerEmail)
		_, _ = pool.Exec(context.Background(), "DELETE FROM customers WHERE LOWER(email) = LOWER($1)", buyerEmail)
		_, _ = pool.Exec(context.Background(), "DELETE FROM agents WHERE id IN ($1, $2, $3)", l3.ID, l2.ID, l1.ID)
		_, _ = pool.Exec(context.Background(), "DELETE FROM product_skus WHERE id = $1", skuID)
	})

	createdOrder, err := orderSvc.CreateOrder(ctx, "idem-report-"+suffix, order.CreateOrderInput{
		Locale:             "zh",
		Currency:           "CNY",
		CustomerEmail:      buyerEmail,
		CustomerName:       "核算测试客户",
		CustomerPhone:      "+8613800138111",
		Country:            "CN",
		State:              "浙江省",
		City:               "杭州市",
		AddressLine1:       "西湖区测试路88号",
		PostalCode:         "310000",
		ShippingPreference: "standard_sealed",
		ReferralCode:       l3.AgentCode,
		Items:              []order.CartItemInput{{SKUID: skuID, BundleQty: 1, Quantity: 1}},
	})
	if err != nil {
		t.Fatalf("create attributed order: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM audit_logs WHERE entity_id = $1", createdOrder.OrderNumber)
	})

	paidStatus := order.StatusPaid
	if _, err := adminSvc.UpdateOrder(ctx, createdOrder.OrderNumber, admin.UpdateOrderInput{
		Status: &paidStatus,
		Note:   "integration test payment confirmation",
	}); err != nil {
		t.Fatalf("mark test order paid: %v", err)
	}

	if err = partners.SetChildRate(ctx, l2.ID, l3.ID, 300); err != nil {
		t.Fatal(err)
	}
	leafReport, err := adminSvc.GetAgentReport(ctx, l3.ID)
	if err != nil {
		t.Fatalf("GetAgentReport L2: %v", err)
	}
	if leafReport.Summary.PaidOrdersCount != 1 || len(leafReport.Orders) != 1 {
		t.Fatalf("unexpected L2 order counts: summary=%+v len=%d", leafReport.Summary, len(leafReport.Orders))
	}
	ordReport := leafReport.Orders[0]
	if ordReport.CostCNYMinor <= 0 {
		t.Fatalf("expected positive snapshotted SKU cost in CNY, got %d", ordReport.CostCNYMinor)
	}
	if ordReport.DirectCommissionCNYMinor <= 0 || ordReport.OverrideCommissionCNYMinor <= 0 {
		t.Fatalf("expected direct (%d) and tier2 override (%d) commissions", ordReport.DirectCommissionCNYMinor, ordReport.OverrideCommissionCNYMinor)
	}
	wantGross := ordReport.MerchandiseNetCNYMinor - ordReport.CostCNYMinor
	if ordReport.GrossProfitCNYMinor != wantGross {
		t.Fatalf("gross profit = %d, want %d", ordReport.GrossProfitCNYMinor, wantGross)
	}
	wantNet := ordReport.GrossProfitCNYMinor - ordReport.TotalCommissionCNYMinor
	if ordReport.NetProfitCNYMinor != wantNet {
		t.Fatalf("net profit = %d, want %d", ordReport.NetProfitCNYMinor, wantNet)
	}
	if ordReport.AgentCommissionStatus != "available" || !ordReport.IsDirectOrder {
		t.Fatalf("expected L2 order to be direct & commission available, got %+v", ordReport)
	}

	l1Report, err := adminSvc.GetAgentReport(ctx, l1.ID)
	if err != nil {
		t.Fatalf("GetAgentReport L1: %v", err)
	}
	if len(l1Report.SubAgents) != 1 || l1Report.SubAgents[0].ID != l2.ID {
		t.Fatalf("expected L1 sub-agent breakdown to include L2, got %+v", l1Report.SubAgents)
	}
	if len(l1Report.Orders) != 1 || l1Report.Orders[0].IsDirectOrder {
		t.Fatalf("expected L1 report order to be classified as team order, got %+v", l1Report.Orders)
	}
	if l1Report.Orders[0].AgentCommissionType != "upstream_difference" {
		t.Fatalf("expected L1 commission_type=upstream_difference, got %q", l1Report.Orders[0].AgentCommissionType)
	}

	// Final cents telescope from rounded budgets. Editing the third level after checkout leaves this order frozen.
	net := ordReport.MerchandiseNetCNYMinor
	budget := func(rate int64) int64 { return (net*rate + 5000) / 10000 }
	for _, want := range []struct {
		id     int64
		rate   int
		amount int64
	}{
		{l3.ID, 200, budget(200)}, {l2.ID, 300, budget(500) - budget(200)}, {l1.ID, 1500, budget(2000) - budget(500)},
	} {
		entries, listErr := partners.ListCommissions(ctx, want.id)
		if listErr != nil || len(entries) != 1 || entries[0].CommissionCNYMinor != want.amount || entries[0].RateBPS != want.rate || entries[0].Status != "available" {
			t.Fatalf("unexpected payout for %d: %+v %v", want.id, entries, listErr)
		}
	}
	if ordReport.TotalCommissionCNYMinor != budget(2000) || l1Report.Agent.TeamOrdersCount != 1 || l1Report.SubAgents[0].PaidOrdersCount != 1 {
		t.Fatalf("root budget or team counts incorrect: %+v", l1Report.Summary)
	}
	// 2. Test Role create/update/delete lifecycle + validation.
	roleCode := "qa_auditor_" + strings.ToLower(suffix)
	role, err := adminSvc.CreateRole(ctx, admin.CreateRoleInput{
		Code:        roleCode,
		Name:        "临时审核员 " + suffix,
		Description: "用于集成测试的自定义角色",
		Permissions: []string{"orders:read", "agents:read"},
	})
	if err != nil {
		t.Fatalf("CreateRole error: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM audit_logs WHERE entity_id = $1", roleCode)
		_, _ = pool.Exec(context.Background(), "DELETE FROM admin_roles WHERE id = $1", role.ID)
	})

	updatedRole, err := adminSvc.UpdateRole(ctx, role.ID, admin.UpdateRoleInput{
		Name:        "临时财务专员 " + suffix,
		Description: "新增结算权限",
		Permissions: []string{"orders:read", "agents:read", "commissions:settle"},
	})
	if err != nil {
		t.Fatalf("UpdateRole error: %v", err)
	}
	if len(updatedRole.Permissions) != 3 {
		t.Fatalf("updated permissions len = %d, want 3", len(updatedRole.Permissions))
	}

	if _, err := adminSvc.CreateRole(ctx, admin.CreateRoleInput{
		Code:        "bad_role_" + strings.ToLower(suffix),
		Name:        "非法权限测试",
		Permissions: []string{"nonexistent:perm"},
	}); !errors.Is(err, admin.ErrInvalidInput) {
		t.Fatalf("expected ErrInvalidInput for unknown permission, got %v", err)
	}

	if err := adminSvc.DeleteRole(ctx, role.ID); err != nil {
		t.Fatalf("DeleteRole error: %v", err)
	}
}
