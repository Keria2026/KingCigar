package admin_test

import (
	"context"
	"errors"
	"net/http"
	"os"
	"strings"
	"testing"

	"github.com/google/uuid"

	"github.com/king-cigar/backend/internal/modules/admin"
	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/platform/db"
)

func TestOperationalDeletesAndSafetyGuards(t *testing.T) {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = defaultTestDatabaseURL
	}
	pool, err := db.NewPool(t.Context(), dsn)
	if err != nil {
		if os.Getenv("DATABASE_URL") == "" {
			t.Skipf("skipping operational delete integration test (postgres unreachable): %v", err)
		}
		t.Fatalf("connect test postgres: %v", err)
	}
	t.Cleanup(pool.Close)

	ctx := t.Context()
	svc := admin.NewService(pool, nil, "test_secret")
	suffix := strings.ToLower(strings.ReplaceAll(uuid.NewString()[:8], "-", ""))

	// 0. Verify all new DELETE routes are registered in RBAC permission table (never failing closed unexpectedly).
	newDeleteRoutes := []string{
		"/v1/admin/orders/{order_number}",
		"/v1/admin/products/{id}",
		"/v1/admin/collections/{id}",
		"/v1/admin/customers/{id}",
		"/v1/admin/campaigns/{id}",
		"/v1/admin/agents/{id}",
		"/v1/admin/staff/{id}",
	}
	for _, path := range newDeleteRoutes {
		perms, matched := auth.RequiredAdminPermissions(http.MethodDelete, path)
		if !matched || len(perms) == 0 {
			t.Fatalf("RBAC route missing for DELETE %s (matched=%v perms=%v)", path, matched, perms)
		}
	}

	// 1. Product delete happy path + repeat ErrNotFound.
	skuCode := "DEL-SKU-" + strings.ToUpper(suffix)
	prod, err := svc.CreateProduct(ctx, admin.CreateProductInput{
		Slug:                "del-test-" + suffix,
		Brand:               "TestBrand",
		Manufacturer:        "TestFactory",
		OriginCountry:       "CU",
		Vitola:              "Robusto",
		RingGauge:           50,
		StrengthLevel:       3,
		WrapperOrigin:       "Cuba",
		BinderOrigin:        "Cuba",
		FillerOrigin:        "Cuba",
		SmokingDuration:     "45 - 60 分钟",
		TitleZh:             "删除测试雪茄 " + suffix,
		TitleEn:             "Delete Test Cigar " + suffix,
		OriginLabelZh:       "古巴",
		TerroirLabelZh:      "布埃尔塔阿瓦霍",
		PrimaryImageKey:     "products/fuente-sangre-de-toro-robusto.svg",
		Status:              "draft",
		Tags:                []string{"test"},
		DefaultSKUCode:      skuCode,
		DefaultPriceCHFCent: 25000,
		DefaultStock:        10,
	})
	if err != nil {
		t.Fatalf("CreateProduct error: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM products WHERE id = $1", prod.ID)
	})

	if err := svc.DeleteProduct(ctx, prod.ID); err != nil {
		t.Fatalf("DeleteProduct error: %v", err)
	}
	if err := svc.DeleteProduct(ctx, prod.ID); !errors.Is(err, admin.ErrNotFound) {
		t.Fatalf("second DeleteProduct err = %v, want ErrNotFound", err)
	}

	// 2. Collection delete (products remain intact).
	col, err := svc.UpsertCollection(ctx, 0, admin.UpsertCollectionInput{
		Slug:           "del-col-" + suffix,
		TitleZh:        "测试可删系列 " + suffix,
		DescriptionZh:  "desc",
		SortOrder:      99,
		IsActive:       false,
		CollectionType: "manual",
		RuleMatch:      "all",
		Rules:          []admin.CollectionRule{},
		ProductIDs:     []int64{},
	})
	if err != nil {
		t.Fatalf("UpsertCollection error: %v", err)
	}
	if err := svc.DeleteCollection(ctx, col.ID); err != nil {
		t.Fatalf("DeleteCollection error: %v", err)
	}
	if err := svc.DeleteCollection(ctx, col.ID); !errors.Is(err, admin.ErrNotFound) {
		t.Fatalf("second DeleteCollection err = %v, want ErrNotFound", err)
	}

	// 3. Discount & Campaign delete.
	disc, err := svc.UpsertDiscount(ctx, 0, admin.UpsertDiscountInput{
		Code:             "DEL" + strings.ToUpper(suffix[:5]),
		Title:            "测试优惠码",
		DiscountType:     "percentage_bps",
		ValueInt:         500,
		MinOrderCHFCents: 0,
		MaxUses:          10,
		Status:           "disabled",
	})
	if err != nil {
		t.Fatalf("UpsertDiscount error: %v", err)
	}
	if err := svc.DeleteDiscount(ctx, disc.ID); err != nil {
		t.Fatalf("DeleteDiscount error: %v", err)
	}
	if err := svc.DeleteDiscount(ctx, disc.ID); !errors.Is(err, admin.ErrNotFound) {
		t.Fatalf("second DeleteDiscount err = %v, want ErrNotFound", err)
	}

	camp, err := svc.UpsertCampaign(ctx, 0, admin.UpsertCampaignInput{
		Name:           "测试活动 " + suffix,
		ChannelCode:    "online_store",
		UTMCampaign:    "utm_" + suffix,
		Status:         "paused",
		BudgetCHFCents: 10000,
		BannerTitle:    "Test",
	})
	if err != nil {
		t.Fatalf("UpsertCampaign error: %v", err)
	}
	if err := svc.DeleteCampaign(ctx, camp.ID); err != nil {
		t.Fatalf("DeleteCampaign error: %v", err)
	}
	if err := svc.DeleteCampaign(ctx, camp.ID); !errors.Is(err, admin.ErrNotFound) {
		t.Fatalf("second DeleteCampaign err = %v, want ErrNotFound", err)
	}

	// 4. Customer delete (zero-order customer allowed).
	custEmail := "del-cust-" + suffix + "@cigarharbor.example"
	var custID int64
	if err := pool.QueryRow(ctx, `
		INSERT INTO customers (email, password_hash, full_name, phone, is_active)
		VALUES ($1, 'hash', '测试删除客户', '13800000000', TRUE)
		RETURNING id
	`, custEmail).Scan(&custID); err != nil {
		t.Fatalf("insert test customer: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM customers WHERE id = $1", custID)
	})
	if err := svc.DeleteCustomer(ctx, custID); err != nil {
		t.Fatalf("DeleteCustomer(zero-order) error: %v", err)
	}

	// 5. Agent delete with sub-agent guard.
	l1, err := svc.CreateAgent(ctx, admin.CreateAdminAgentInput{
		AgentCode:             "DL1" + strings.ToUpper(suffix[:5]),
		Email:                 "del-l1-" + suffix + "@cigarharbor.example",
		Password:              "AgentDel!123",
		DisplayName:           "一级可删代理",
		Level:                 1,
		DirectCommissionBPS:   1000,
		OverrideCommissionBPS: 300,
	})
	if err != nil {
		t.Fatalf("CreateAgent L1 error: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM agents WHERE id = $1", l1.ID)
	})

	parentID := l1.ID
	l2, err := svc.CreateAgent(ctx, admin.CreateAdminAgentInput{
		AgentCode:           "DL2" + strings.ToUpper(suffix[:5]),
		Email:               "del-l2-" + suffix + "@cigarharbor.example",
		Password:            "AgentDel!123",
		DisplayName:         "二级可删代理",
		Level:               2,
		ParentAgentID:       &parentID,
		DirectCommissionBPS: 800,
	})
	if err != nil {
		t.Fatalf("CreateAgent L2 error: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM agents WHERE id = $1", l2.ID)
	})

	// Deleting parent with active sub-agent must fail with ErrConflict.
	if err := svc.DeleteAgent(ctx, l1.ID); !errors.Is(err, admin.ErrConflict) {
		t.Fatalf("DeleteAgent(parent with sub-agent) err = %v, want ErrConflict", err)
	}
	if err := svc.DeleteAgent(ctx, l2.ID); err != nil {
		t.Fatalf("DeleteAgent(L2) error: %v", err)
	}
	if err := svc.DeleteAgent(ctx, l1.ID); err != nil {
		t.Fatalf("DeleteAgent(L1 after removing L2) error: %v", err)
	}

	// 6. Staff delete with self-delete guard.
	roles, err := svc.ListRoles(ctx)
	if err != nil || len(roles) == 0 {
		t.Fatalf("ListRoles error=%v len=%d", err, len(roles))
	}
	var nonSuperRoleID int64
	for _, r := range roles {
		if !r.IsSystem {
			nonSuperRoleID = r.ID
			break
		}
	}
	if nonSuperRoleID == 0 {
		nonSuperRoleID = roles[0].ID
	}
	staff, err := svc.CreateStaff(ctx, admin.CreateStaffInput{
		Email:       "del-staff-" + suffix + "@cigarharbor.example",
		Password:    "StaffDel!123",
		DisplayName: "可删员工 " + suffix,
		RoleID:      nonSuperRoleID,
		IsActive:    true,
	})
	if err != nil {
		t.Fatalf("CreateStaff error: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM admin_users WHERE id = $1", staff.ID)
	})

	selfCtx := auth.WithClaims(ctx, auth.Claims{
		Role:    auth.RoleAdmin,
		Subject: staff.ID,
		Email:   staff.Email,
	})
	if err := svc.DeleteStaff(selfCtx, staff.ID); !errors.Is(err, admin.ErrConflict) {
		t.Fatalf("DeleteStaff(self) err = %v, want ErrConflict", err)
	}
	if err := svc.DeleteStaff(ctx, staff.ID); err != nil {
		t.Fatalf("DeleteStaff(other) error: %v", err)
	}

	// 7. Order delete: pending_payment blocked, cancelled allowed.
	orderNum := "KC-DELTEST-" + strings.ToUpper(suffix)
	var ordID int64
	if err := pool.QueryRow(ctx, `
		INSERT INTO orders (
			order_number, idempotency_key, status,
			customer_email, customer_name, customer_phone,
			shipping_country, shipping_state, shipping_city, shipping_address_line1, shipping_postal_code,
			shipping_preference, display_currency, settlement_currency, exchange_rate_ppm,
			cny_exchange_rate_ppm,
			subtotal_minor, total_minor, payment_provider, payment_session_url, expires_at
		) VALUES (
			$1, $2, 'pending_payment',
			'del-order@cigarharbor.example', '作废测试', '13900000000',
			'CN', 'Shanghai', 'Shanghai', 'Test Rd 1', '200000',
			'standard_sealed', 'CNY', 'CNY', 1000000,
			1000000,
			10000, 10000, 'hosted_demo', '/pay/test', NOW() + INTERVAL '30 minutes'
		) RETURNING id
	`, orderNum, "idem-"+suffix).Scan(&ordID); err != nil {
		t.Fatalf("insert test order: %v", err)
	}
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM orders WHERE id = $1", ordID)
	})

	// Pending order must NOT be deletable directly.
	if err := svc.DeleteCancelledOrder(ctx, orderNum); !errors.Is(err, admin.ErrConflict) {
		t.Fatalf("DeleteCancelledOrder(pending_payment) err = %v, want ErrConflict", err)
	}

	// Cancel first, then delete succeeds!
	cancelled := order.StatusCancelled
	if _, err := svc.UpdateOrder(ctx, orderNum, admin.UpdateOrderInput{Status: &cancelled}); err != nil {
		t.Fatalf("UpdateOrder(cancel) error: %v", err)
	}
	if err := svc.DeleteCancelledOrder(ctx, orderNum); err != nil {
		t.Fatalf("DeleteCancelledOrder(cancelled) error: %v", err)
	}
	if err := svc.DeleteCancelledOrder(ctx, orderNum); !errors.Is(err, admin.ErrNotFound) {
		t.Fatalf("second DeleteCancelledOrder err = %v, want ErrNotFound", err)
	}

	// Clean up audit log entries generated by this test run.
	t.Cleanup(func() {
		_, _ = pool.Exec(context.Background(), "DELETE FROM audit_logs WHERE summary LIKE '%' || $1 || '%' OR entity_id = $2", suffix, orderNum)
	})
}
