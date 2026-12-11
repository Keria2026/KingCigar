package auth

import (
	"net/http"
	"slices"
	"strings"
)

// PermissionWildcard grants unrestricted access across all admin console capabilities.
const PermissionWildcard = "*"

// PermissionDefinition describes one assignable fine-grained admin permission scope.
type PermissionDefinition struct {
	Key         string `json:"key" doc:"Unique machine-readable permission key"`
	GroupKey    string `json:"group_key" doc:"Logical domain group key"`
	GroupLabel  string `json:"group_label" doc:"Human-readable Chinese domain label"`
	Label       string `json:"label" doc:"Short permission label"`
	Description string `json:"description" doc:"Detailed operational scope description"`
}

var adminPermissionCatalog = []PermissionDefinition{
	{Key: "reports:read", GroupKey: "overview", GroupLabel: "工作台总览", Label: "查看经营报表", Description: "查看销售、利润、分销、客户及库存周转数据"},
	{Key: "overview:read", GroupKey: "overview", GroupLabel: "工作台总览", Label: "查看总览", Description: "查看经营仪表盘 KPI、低库存预警与实时订单流"},
	{Key: "orders:read", GroupKey: "orders", GroupLabel: "订单与售后", Label: "查看订单与售后", Description: "查看订单明细、收件人信息及退换货售后申请"},
	{Key: "orders:write", GroupKey: "orders", GroupLabel: "订单与售后", Label: "处理订单与退换", Description: "流转订单履约状态、录入运单号及审批/拒绝退换货"},
	{Key: "products:read", GroupKey: "catalog", GroupLabel: "商品与分类", Label: "查看商品与系列", Description: "查看商品主档、上下架状态及商品系列"},
	{Key: "products:write", GroupKey: "catalog", GroupLabel: "商品与分类", Label: "编辑商品与系列", Description: "新建/修改/删除商品主档、批量操作及配置商品系列"},
	{Key: "skus:read", GroupKey: "catalog", GroupLabel: "商品与分类", Label: "查看 SKU 与库存预警", Description: "查看 SKU 规格、人民币定价、成本及库存预警"},
	{Key: "skus:write", GroupKey: "catalog", GroupLabel: "商品与分类", Label: "管理 SKU 与调库存", Description: "新建/编辑/删除 SKU、上传与管理图片及直接增减可售库存"},
	{Key: "customers:read", GroupKey: "customers", GroupLabel: "客户管理", Label: "查看客户档案", Description: "查看客户资料、消费记录及归属代理关系"},
	{Key: "customers:write", GroupKey: "customers", GroupLabel: "客户管理", Label: "编辑客户 CRM", Description: "修改客户标签、售后备注及绑定归属代理"},
	{Key: "marketing:read", GroupKey: "marketing", GroupLabel: "营销与折扣", Label: "查看折扣与活动", Description: "查看优惠码配置及营销活动效果数据"},
	{Key: "marketing:write", GroupKey: "marketing", GroupLabel: "营销与折扣", Label: "管理折扣与活动", Description: "新建/编辑/删除折扣码与营销推广活动"},
	{Key: "storefront:read", GroupKey: "storefront", GroupLabel: "店铺与渠道", Label: "查看店铺与渠道", Description: "查看前台主题外观配置与销售渠道状态"},
	{Key: "storefront:write", GroupKey: "storefront", GroupLabel: "店铺与渠道", Label: "配置店铺与渠道", Description: "修改前台主题外观、说明页面及销售渠道配置"},
	{Key: "payments:read", GroupKey: "payments", GroupLabel: "支付渠道", Label: "查看支付渠道", Description: "查看已配置的支付网关及状态（密钥脱敏）"},
	{Key: "payments:write", GroupKey: "payments", GroupLabel: "支付渠道", Label: "配置与切换支付网关", Description: "新增/编辑支付渠道、切换默认网关及连接测试"},
	{Key: "agents:read", GroupKey: "agents", GroupLabel: "代理与佣金核算", Label: "查看代理业绩与订单利润", Description: "查看代理层级、每单成本毛利、提成分配与佣金流水"},
	{Key: "agents:write", GroupKey: "agents", GroupLabel: "代理与佣金核算", Label: "创建与编辑代理", Description: "新增各级代理及调整佣金比例与账户状态"},
	{Key: "commissions:settle", GroupKey: "agents", GroupLabel: "代理与佣金核算", Label: "结算代理佣金", Description: "将待结算佣金登记为已结算付款"},
	{Key: "audit:read", GroupKey: "governance", GroupLabel: "审计与权限治理", Label: "查看操作记录", Description: "查看后台全量操作审计日志"},
	{Key: "roles:manage", GroupKey: "governance", GroupLabel: "审计与权限治理", Label: "角色与权限管理", Description: "创建、编辑、删除自定义角色及分配操作权限范围"},
	{Key: "staff:manage", GroupKey: "governance", GroupLabel: "审计与权限治理", Label: "管理员账号管理", Description: "新增员工管理员、分配角色、启停账号与重置密码"},
}

type adminRouteKey struct {
	method string
	path   string
}

var adminRoutePermissions = map[adminRouteKey][]string{
	{http.MethodGet, "/v1/admin/agents/{id}/settlements"}:  {"agents:read", "commissions:settle"},
	{http.MethodPost, "/v1/admin/agents/{id}/settlements"}: {"commissions:settle"},
	// Session profile & unified RBAC-scoped command search
	{http.MethodGet, "/v1/admin/me"}:     {},
	{http.MethodGet, "/v1/admin/search"}: {},

	// Overview
	{http.MethodGet, "/v1/admin/reports/operations"}: {"reports:read"},
	{http.MethodGet, "/v1/admin/overview"}:           {"overview:read"},

	// Orders & RMA returns
	{http.MethodGet, "/v1/admin/orders"}:                   {"orders:read"},
	{http.MethodGet, "/v1/admin/orders/{order_number}"}:    {"orders:read"},
	{http.MethodPatch, "/v1/admin/orders/{order_number}"}:  {"orders:write"},
	{http.MethodDelete, "/v1/admin/orders/{order_number}"}: {"orders:write"},
	{http.MethodGet, "/v1/admin/returns"}:                  {"orders:read"},
	{http.MethodPatch, "/v1/admin/returns/{id}"}:           {"orders:write"},

	// Products, Collections, SKUs & Media
	{http.MethodGet, "/v1/admin/products"}:         {"products:read", "skus:read"},
	{http.MethodGet, "/v1/admin/products/catalog"}: {"products:read"},
	{http.MethodPost, "/v1/admin/products"}:        {"products:write"},
	{http.MethodPatch, "/v1/admin/products/{id}"}:  {"products:write"},
	{http.MethodDelete, "/v1/admin/products/{id}"}: {"products:write"},
	{http.MethodPost, "/v1/admin/products/bulk"}:   {"products:write"},
	{http.MethodGet, "/v1/admin/brands"}:           {"skus:read", "products:read"},
	{http.MethodPatch, "/v1/admin/brands"}:         {"skus:write"},
	{http.MethodPost, "/v1/admin/brands"}:          {"skus:write"},
	{http.MethodGet, "/v1/admin/skus"}:             {"skus:read", "products:read"},
	{http.MethodPost, "/v1/admin/skus"}:            {"skus:write"},
	{http.MethodPatch, "/v1/admin/skus/{id}"}:      {"skus:write"},
	{http.MethodPost, "/v1/admin/skus/{id}/stock"}: {"skus:write"},
	{http.MethodDelete, "/v1/admin/skus/{id}"}:     {"skus:write"},
	{http.MethodPost, "/v1/admin/media/presign"}:   {"skus:write", "products:write", "storefront:write"},
	{http.MethodPost, "/v1/admin/media/complete"}:  {"skus:write", "products:write", "storefront:write"},

	// Customers CRM
	{http.MethodGet, "/v1/admin/customers"}:         {"customers:read"},
	{http.MethodGet, "/v1/admin/customers/{id}"}:    {"customers:read"},
	{http.MethodPatch, "/v1/admin/customers/{id}"}:  {"customers:write"},
	{http.MethodDelete, "/v1/admin/customers/{id}"}: {"customers:write"},

	// Marketing & Discounts
	{http.MethodGet, "/v1/admin/discounts"}:         {"marketing:read"},
	{http.MethodPost, "/v1/admin/discounts"}:        {"marketing:write"},
	{http.MethodPatch, "/v1/admin/discounts/{id}"}:  {"marketing:write"},
	{http.MethodDelete, "/v1/admin/discounts/{id}"}: {"marketing:write"},

	// Storefront & Sales Channels
	{http.MethodGet, "/v1/admin/storefront/settings"}:                 {"storefront:read"},
	{http.MethodPut, "/v1/admin/storefront/settings"}:                 {"storefront:write"},
	{http.MethodGet, "/v1/admin/storefront/homepage"}:                 {"storefront:read"},
	{http.MethodPut, "/v1/admin/storefront/homepage"}:                 {"storefront:write"},
	{http.MethodPost, "/v1/admin/storefront/homepage/publish"}:        {"storefront:write"},
	{http.MethodPost, "/v1/admin/storefront/homepage/reset"}:          {"storefront:write"},
	{http.MethodGet, "/v1/admin/storefront/pages/{locale}/{slug}"}:    {"storefront:read"},
	{http.MethodPut, "/v1/admin/storefront/pages/{locale}/{slug}"}:    {"storefront:write"},
	{http.MethodDelete, "/v1/admin/storefront/pages/{locale}/{slug}"}: {"storefront:write"},
	{http.MethodGet, "/v1/admin/channels"}:                            {"storefront:read", "marketing:read", "marketing:write"},
	{http.MethodPatch, "/v1/admin/channels/{code}"}:                   {"storefront:write"},

	// Payment Channels
	{http.MethodGet, "/v1/admin/payment-providers"}:                  {"payments:read"},
	{http.MethodPost, "/v1/admin/payment-providers"}:                 {"payments:write"},
	{http.MethodPatch, "/v1/admin/payment-providers/{code}"}:         {"payments:write"},
	{http.MethodPost, "/v1/admin/payment-providers/{code}/activate"}: {"payments:write"},
	{http.MethodPost, "/v1/admin/payment-providers/{code}/test"}:     {"payments:write"},
	{http.MethodDelete, "/v1/admin/payment-providers/{code}"}:        {"payments:write"},

	// Partner Agents & Commissions
	{http.MethodGet, "/v1/admin/agents"}:                   {"agents:read", "customers:write"},
	{http.MethodGet, "/v1/admin/agents/{id}/report"}:       {"agents:read"},
	{http.MethodPost, "/v1/admin/agents"}:                  {"agents:write"},
	{http.MethodPatch, "/v1/admin/agents/{id}"}:            {"agents:write"},
	{http.MethodDelete, "/v1/admin/agents/{id}"}:           {"agents:write"},
	{http.MethodGet, "/v1/admin/commissions"}:              {"agents:read"},
	{http.MethodPost, "/v1/admin/commissions/{id}/settle"}: {"commissions:settle"},

	// Audit Logs, Roles & Admin Staff
	{http.MethodGet, "/v1/admin/audit-logs"}:    {"audit:read"},
	{http.MethodGet, "/v1/admin/roles"}:         {"roles:manage", "staff:manage"},
	{http.MethodPost, "/v1/admin/roles"}:        {"roles:manage"},
	{http.MethodPatch, "/v1/admin/roles/{id}"}:  {"roles:manage"},
	{http.MethodDelete, "/v1/admin/roles/{id}"}: {"roles:manage"},
	{http.MethodGet, "/v1/admin/staff"}:         {"staff:manage"},
	{http.MethodPost, "/v1/admin/staff"}:        {"staff:manage"},
	{http.MethodPatch, "/v1/admin/staff/{id}"}:  {"staff:manage"},
	{http.MethodDelete, "/v1/admin/staff/{id}"}: {"staff:manage"},
}

// AllAdminPermissions returns a fresh copy of the canonical permission catalog for role assignment.
func AllAdminPermissions() []PermissionDefinition {
	out := make([]PermissionDefinition, len(adminPermissionCatalog))
	copy(out, adminPermissionCatalog)
	return out
}

// IsAssignablePermission reports whether code is a recognized non-wildcard role permission.
func IsAssignablePermission(code string) bool {
	cleaned := strings.TrimSpace(code)
	for _, item := range adminPermissionCatalog {
		if item.Key == cleaned {
			return true
		}
	}
	return false
}

// IsValidPermission reports whether code is a recognized permission key or wildcard.
func IsValidPermission(code string) bool {
	cleaned := strings.TrimSpace(code)
	return cleaned == PermissionWildcard || IsAssignablePermission(cleaned)
}

// HasAnyPermission reports whether a caller with isSuperAdmin and granted permissions satisfies required (empty required means any active admin).
func HasAnyPermission(isSuperAdmin bool, granted, required []string) bool {
	if isSuperAdmin || slices.Contains(granted, PermissionWildcard) {
		return true
	}
	if len(required) == 0 {
		return true
	}
	for _, need := range required {
		if slices.Contains(granted, need) {
			return true
		}
	}
	return false
}

// RequiredAdminPermissions resolves the acceptable permission set (OR semantics) for an HTTP method and Huma operation path.
// Unknown /v1/admin/* operations fail closed by requiring wildcard super-admin access and returning matched=false.
func RequiredAdminPermissions(method, path string) ([]string, bool) {
	reqs, ok := adminRoutePermissions[adminRouteKey{
		method: strings.ToUpper(strings.TrimSpace(method)),
		path:   strings.TrimSpace(path),
	}]
	if !ok {
		return []string{PermissionWildcard}, false
	}
	out := make([]string, len(reqs))
	copy(out, reqs)
	return out, true
}
