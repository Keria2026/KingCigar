package admin

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/king-cigar/backend/internal/modules/agent"
	"github.com/king-cigar/backend/internal/modules/pricing"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// AgentItem describes a hierarchical partner agent in the super-admin console.
type AgentItem struct {
	ID                           int64     `json:"id"`
	AgentCode                    string    `json:"agent_code"`
	Email                        string    `json:"email"`
	DisplayName                  string    `json:"display_name"`
	Phone                        string    `json:"phone"`
	WechatID                     string    `json:"wechat_id"`
	Level                        int       `json:"level"`
	ParentAgentID                int64     `json:"parent_agent_id"`
	ParentAgentCode              string    `json:"parent_agent_code"`
	ParentAgentName              string    `json:"parent_agent_name"`
	DirectCommissionBPS          int       `json:"direct_commission_bps"`
	Status                       string    `json:"status"`
	PayoutAccount                string    `json:"payout_account"`
	CustomerCount                int64     `json:"customer_count"`
	DirectOrdersCount            int64     `json:"direct_orders_count"`
	TeamOrdersCount              int64     `json:"team_orders_count"`
	PaidOrdersCount              int64     `json:"paid_orders_count"`
	PaidSalesHKDMinor            int64     `json:"paid_sales_hkd_minor" doc:"Paid direct + team sales volume in HKD cents"`
	PaidShippingHKDMinor         int64     `json:"paid_shipping_hkd_minor" doc:"Paid direct + team shipping fees in HKD cents"`
	PaidCostHKDMinor             int64     `json:"paid_cost_hkd_minor" doc:"Paid direct + team SKU cost in HKD cents"`
	PaidDirectCommissionHKDMinor int64     `json:"paid_direct_commission_hkd_minor"`
	PaidCommissionHKDMinor       int64     `json:"paid_commission_hkd_minor" doc:"Paid direct + team commissions in HKD cents"`
	EstimatedNetProfitHKDMinor   int64     `json:"estimated_net_profit_hkd_minor" doc:"Estimated platform net profit in HKD cents"`
	TotalCommissionCHFCents      int64     `json:"total_commission_chf_cents"`
	TotalCommissionHKDMinor      int64     `json:"total_commission_hkd_minor" doc:"Amount in HKD cents"`
	PendingCommissionHKDMinor    int64     `json:"pending_commission_hkd_minor" doc:"Pending commission in HKD cents"`
	AvailableCommissionHKDMinor  int64     `json:"available_commission_hkd_minor" doc:"Payable commission in HKD cents"`
	SettledCommissionHKDMinor    int64     `json:"settled_commission_hkd_minor" doc:"Settled commission in HKD cents"`
	CreatedAt                    time.Time `json:"created_at"`
}

// AgentProfitSummary aggregates exact integer HKD revenue, cost, gross profit, commission splits, and net profit for one agent.
type AgentProfitSummary struct {
	TotalOrdersCount               int64 `json:"total_orders_count"`
	PaidOrdersCount                int64 `json:"paid_orders_count"`
	PaidSalesHKDMinor              int64 `json:"paid_sales_hkd_minor"`
	PaidShippingHKDMinor           int64 `json:"paid_shipping_hkd_minor"`
	PaidMerchandiseHKDMinor        int64 `json:"paid_merchandise_hkd_minor"`
	PaidCostHKDMinor               int64 `json:"paid_cost_hkd_minor"`
	PaidGrossProfitHKDMinor        int64 `json:"paid_gross_profit_hkd_minor"`
	PaidDirectCommissionHKDMinor   int64 `json:"paid_direct_commission_hkd_minor"`
	PaidOverrideCommissionHKDMinor int64 `json:"paid_override_commission_hkd_minor"`
	PaidTotalCommissionHKDMinor    int64 `json:"paid_total_commission_hkd_minor"`
	PaidNetProfitHKDMinor          int64 `json:"paid_net_profit_hkd_minor"`
	NetMarginBPS                   int64 `json:"net_margin_bps"`
	AgentPendingCommissionHKDMinor int64 `json:"agent_pending_commission_hkd_minor"`
	AgentAvailableCommissionHKDMin int64 `json:"agent_available_commission_hkd_minor"`
	AgentSettledCommissionHKDMinor int64 `json:"agent_settled_commission_hkd_minor"`
}

// AgentSubPartnerSummary breaks down sales, cost, profit, and override commissions per direct sub-agent.
type AgentSubPartnerSummary struct {
	ID                         int64  `json:"id"`
	AgentCode                  string `json:"agent_code"`
	DisplayName                string `json:"display_name"`
	DirectCommissionBPS        int    `json:"direct_commission_bps"`
	Status                     string `json:"status"`
	DirectOrdersCount          int64  `json:"direct_orders_count"`
	PaidOrdersCount            int64  `json:"paid_orders_count"`
	PaidSalesHKDMinor          int64  `json:"paid_sales_hkd_minor"`
	PaidCostHKDMinor           int64  `json:"paid_cost_hkd_minor"`
	GrossProfitHKDMinor        int64  `json:"gross_profit_hkd_minor"`
	DirectCommissionHKDMinor   int64  `json:"direct_commission_hkd_minor"`
	OverrideCommissionHKDMinor int64  `json:"override_commission_hkd_minor"`
	NetProfitHKDMinor          int64  `json:"net_profit_hkd_minor"`
}

// AgentReportOrderItem exposes itemized HKD revenue, SKU cost, gross profit, commission splits, and net profit per order.
type AgentReportOrderItem struct {
	AcquisitionCode            string    `json:"acquisition_code"`
	ID                         int64     `json:"id"`
	OrderNumber                string    `json:"order_number"`
	Status                     string    `json:"status"`
	CustomerName               string    `json:"customer_name"`
	CustomerEmail              string    `json:"customer_email"`
	DisplayCurrency            string    `json:"display_currency"`
	TotalMinor                 int64     `json:"total_minor"`
	SettlementHKDMinor         int64     `json:"settlement_hkd_minor"`
	ShippingHKDMinor           int64     `json:"shipping_hkd_minor"`
	MerchandiseNetHKDMinor     int64     `json:"merchandise_net_hkd_minor"`
	TotalUnits                 int64     `json:"total_units"`
	ItemsSummary               string    `json:"items_summary"`
	CostHKDMinor               int64     `json:"cost_hkd_minor"`
	GrossProfitHKDMinor        int64     `json:"gross_profit_hkd_minor"`
	DirectCommissionHKDMinor   int64     `json:"direct_commission_hkd_minor"`
	DirectCommissionRateBPS    int       `json:"direct_commission_rate_bps"`
	OverrideCommissionHKDMinor int64     `json:"override_commission_hkd_minor"`
	OverrideCommissionRateBPS  int       `json:"override_commission_rate_bps"`
	TotalCommissionHKDMinor    int64     `json:"total_commission_hkd_minor"`
	NetProfitHKDMinor          int64     `json:"net_profit_hkd_minor"`
	SourceAgentCode            string    `json:"source_agent_code"`
	SourceAgentName            string    `json:"source_agent_name"`
	IsDirectOrder              bool      `json:"is_direct_order"`
	AgentCommissionID          int64     `json:"agent_commission_id"`
	AgentCommissionType        string    `json:"agent_commission_type"`
	AgentCommissionRateBPS     int       `json:"agent_commission_rate_bps"`
	AgentPaidMinor             int64     `json:"agent_paid_minor"`
	AgentCommissionHKDMinor    int64     `json:"agent_commission_hkd_minor"`
	AgentCommissionStatus      string    `json:"agent_commission_status"`
	CreatedAt                  time.Time `json:"created_at"`
}

// AgentReport bundles agent profile metrics, profit/commission KPIs, sub-partner rollups, and order-level financials.
type AgentReport struct {
	MatchedCount int64                    `json:"matched_count"`
	Agent        AgentItem                `json:"agent"`
	Summary      AgentProfitSummary       `json:"summary"`
	SubAgents    []AgentSubPartnerSummary `json:"sub_agents" nullable:"false"`
	Orders       []AgentReportOrderItem   `json:"orders" nullable:"false"`
}

// CreateAdminAgentInput lets super-admin create either a Level-1 master agent or direct sub-agent.
type CreateAdminAgentInput struct {
	AgentCode           string `json:"agent_code" minLength:"3" maxLength:"24"`
	Email               string `json:"email" format:"email"`
	Password            string `json:"password" minLength:"6" maxLength:"72"`
	DisplayName         string `json:"display_name" minLength:"2" maxLength:"100"`
	Phone               string `json:"phone" maxLength:"32"`
	WechatID            string `json:"wechat_id" maxLength:"64"`
	Level               int    `json:"level" minimum:"1" default:"1"`
	ParentAgentID       *int64 `json:"parent_agent_id,omitempty"`
	DirectCommissionBPS int    `json:"direct_commission_bps" minimum:"0" maximum:"10000"`
	PayoutAccount       string `json:"payout_account" maxLength:"160"`
}

// UpdateAdminAgentInput updates partner commission bps, status, payout details, or password.
type UpdateAdminAgentInput struct {
	DisplayName         string `json:"display_name" minLength:"2" maxLength:"100"`
	Phone               string `json:"phone" maxLength:"32"`
	WechatID            string `json:"wechat_id" maxLength:"64"`
	DirectCommissionBPS int    `json:"direct_commission_bps" minimum:"0" maximum:"10000"`
	Status              string `json:"status" enum:"active,suspended"`
	PayoutAccount       string `json:"payout_account" maxLength:"160"`
	NewPassword         string `json:"new_password" maxLength:"72"`
}

// CommissionItem exposes any agent commission entry across the store for settlement.
type CommissionItem struct {
	ID                 int64      `json:"id"`
	OrderID            int64      `json:"order_id"`
	OrderNumber        string     `json:"order_number"`
	BeneficiaryAgentID int64      `json:"beneficiary_agent_id"`
	BeneficiaryCode    string     `json:"beneficiary_agent_code"`
	BeneficiaryName    string     `json:"beneficiary_agent_name"`
	SourceAgentCode    string     `json:"source_agent_code"`
	CommissionType     string     `json:"commission_type"`
	RateBPS            int        `json:"rate_bps"`
	BaseAmountCHFCents int64      `json:"base_amount_chf_cents"`
	CommissionCHFCents int64      `json:"commission_chf_cents"`
	CommissionHKDMinor int64      `json:"commission_hkd_minor" doc:"Amount in HKD cents"`
	PaidHKDMinor       int64      `json:"paid_hkd_minor"`
	Status             string     `json:"status"`
	SettledAt          *time.Time `json:"settled_at,omitempty"`
	CreatedAt          time.Time  `json:"created_at"`
}

// ListAgents lists all all affiliate partners with rollups.
func (s *Service) ListAgents(ctx context.Context) ([]AgentItem, error) {
	if s.pool == nil {
		return make([]AgentItem, 0), nil
	}
	rows, err := sqlcgen.New(s.pool).ListAllAgents(ctx)
	if err != nil {
		return nil, fmt.Errorf("list all agents: %w", err)
	}
	out := make([]AgentItem, 0, len(rows))
	for _, r := range rows {
		var parentID int64
		if r.ParentAgentID != nil {
			parentID = *r.ParentAgentID
		}
		merchandiseNet := max(r.PaidSalesHkdMinor-r.PaidShippingHkdMinor, 0)
		estNetProfit := merchandiseNet - r.PaidCostHkdMinor - r.PaidCommissionHkdMinor
		out = append(out, AgentItem{
			ID:                     r.ID,
			AgentCode:              r.AgentCode,
			Email:                  r.Email,
			DisplayName:            r.DisplayName,
			Phone:                  r.Phone,
			WechatID:               r.WechatID,
			Level:                  int(r.Level),
			ParentAgentID:          parentID,
			ParentAgentCode:        r.ParentAgentCode,
			ParentAgentName:        r.ParentAgentName,
			DirectCommissionBPS:    int(r.DirectCommissionBps),
			Status:                 r.Status,
			PayoutAccount:          r.PayoutAccount,
			CustomerCount:          r.CustomerCount,
			DirectOrdersCount:      r.DirectOrdersCount,
			TeamOrdersCount:        r.TeamOrdersCount,
			PaidOrdersCount:        r.PaidOrdersCount,
			PaidSalesHKDMinor:      r.PaidSalesHkdMinor,
			PaidShippingHKDMinor:   r.PaidShippingHkdMinor,
			PaidCostHKDMinor:       r.PaidCostHkdMinor,
			PaidCommissionHKDMinor: r.PaidCommissionHkdMinor, PaidDirectCommissionHKDMinor: r.PaidDirectCommissionHkdMinor,
			EstimatedNetProfitHKDMinor:  estNetProfit,
			TotalCommissionCHFCents:     r.TotalCommissionChfCents,
			TotalCommissionHKDMinor:     r.TotalCommissionHkdMinor,
			PendingCommissionHKDMinor:   r.PendingCommissionHkdMinor,
			AvailableCommissionHKDMinor: r.AvailableCommissionHkdMinor,
			SettledCommissionHKDMinor:   r.SettledCommissionHkdMinor,
			CreatedAt:                   r.CreatedAt.UTC(),
		})
	}
	return out, nil
}

// GetAgentReport returns order-level revenue, cost, profit, and commission split analytics for a partner agent.
func (s *Service) GetAgentReport(ctx context.Context, in AgentReportInput) (AgentReport, error) {
	agentID := in.ID
	if s.pool == nil || agentID <= 0 {
		return AgentReport{}, ErrNotFound
	}
	agents, err := s.ListAgents(ctx)
	if err != nil {
		return AgentReport{}, err
	}
	var targetAgent AgentItem
	found := false
	for _, ag := range agents {
		if ag.ID == agentID {
			targetAgent = ag
			found = true
			break
		}
	}
	if !found {
		return AgentReport{}, ErrNotFound
	}

	queries := sqlcgen.New(s.pool)
	orderRows, err := queries.ListAdminAgentReportOrders(ctx, sqlcgen.ListAdminAgentReportOrdersParams{AgentID: agentID, Scope: in.Scope, OrderStatus: in.Status, RowLimit: in.Limit, RowOffset: in.Offset})
	if err != nil {
		return AgentReport{}, fmt.Errorf("list agent %d report orders: %w", agentID, err)
	}
	subRows, err := queries.ListAdminSubAgentProfitStats(ctx, agentID)
	if err != nil {
		return AgentReport{}, fmt.Errorf("list agent %d sub-agent profit stats: %w", agentID, err)
	}

	var matched int64
	if len(orderRows) > 0 {
		matched = orderRows[0].MatchedCount
	}
	merchandise := max(targetAgent.PaidSalesHKDMinor-targetAgent.PaidShippingHKDMinor, 0)
	summary := AgentProfitSummary{
		TotalOrdersCount: targetAgent.DirectOrdersCount + targetAgent.TeamOrdersCount,
		PaidOrdersCount:  targetAgent.PaidOrdersCount, PaidSalesHKDMinor: targetAgent.PaidSalesHKDMinor,
		PaidShippingHKDMinor: targetAgent.PaidShippingHKDMinor, PaidMerchandiseHKDMinor: merchandise,
		PaidCostHKDMinor: targetAgent.PaidCostHKDMinor, PaidGrossProfitHKDMinor: merchandise - targetAgent.PaidCostHKDMinor,
		PaidTotalCommissionHKDMinor: targetAgent.PaidCommissionHKDMinor, PaidDirectCommissionHKDMinor: targetAgent.PaidDirectCommissionHKDMinor,
		PaidOverrideCommissionHKDMinor: targetAgent.PaidCommissionHKDMinor - targetAgent.PaidDirectCommissionHKDMinor,
		PaidNetProfitHKDMinor:          targetAgent.EstimatedNetProfitHKDMinor,
		AgentPendingCommissionHKDMinor: targetAgent.PendingCommissionHKDMinor,
		AgentAvailableCommissionHKDMin: targetAgent.AvailableCommissionHKDMinor,
		AgentSettledCommissionHKDMinor: targetAgent.SettledCommissionHKDMinor,
	}

	reportOrders := make([]AgentReportOrderItem, 0, len(orderRows))
	for _, r := range orderRows {
		merchandiseNet := max(r.SettlementHkdMinor-r.ShippingHkdMinor, 0)
		grossProfit := merchandiseNet - r.CostHkdMinor
		netProfit := grossProfit - r.TotalCommissionHkdMinor

		reportOrders = append(reportOrders, AgentReportOrderItem{
			ID:                         r.ID,
			OrderNumber:                r.OrderNumber,
			Status:                     r.Status,
			CustomerName:               r.CustomerName,
			CustomerEmail:              r.CustomerEmail,
			DisplayCurrency:            strings.TrimSpace(r.DisplayCurrency),
			TotalMinor:                 r.TotalMinor,
			SettlementHKDMinor:         r.SettlementHkdMinor,
			ShippingHKDMinor:           r.ShippingHkdMinor,
			MerchandiseNetHKDMinor:     merchandiseNet,
			TotalUnits:                 r.TotalUnits,
			ItemsSummary:               r.ItemsSummary,
			CostHKDMinor:               r.CostHkdMinor,
			GrossProfitHKDMinor:        grossProfit,
			DirectCommissionHKDMinor:   r.DirectCommissionHkdMinor,
			DirectCommissionRateBPS:    int(r.DirectCommissionRateBps),
			OverrideCommissionHKDMinor: r.OverrideCommissionHkdMinor,
			OverrideCommissionRateBPS:  int(r.OverrideCommissionRateBps),
			TotalCommissionHKDMinor:    r.TotalCommissionHkdMinor,
			NetProfitHKDMinor:          netProfit,
			SourceAgentCode:            r.SourceAgentCode,
			AcquisitionCode:            r.AcquisitionCode,
			SourceAgentName:            r.SourceAgentName,
			IsDirectOrder:              r.IsDirectOrder,
			AgentCommissionID:          r.AgentCommissionID,
			AgentCommissionType:        r.AgentCommissionType,
			AgentCommissionRateBPS:     int(r.AgentCommissionRateBps),
			AgentCommissionHKDMinor:    r.AgentCommissionHkdMinor,
			AgentPaidMinor:             r.AgentPaidMinor,
			AgentCommissionStatus:      r.AgentCommissionStatus,
			CreatedAt:                  r.CreatedAt.UTC(),
		})
	}

	summary.NetMarginBPS = pricing.MarginBPS(summary.PaidNetProfitHKDMinor, summary.PaidMerchandiseHKDMinor)

	subAgents := make([]AgentSubPartnerSummary, 0, len(subRows))
	for _, sr := range subRows {
		subMerchNet := max(sr.PaidSalesHkdMinor-sr.PaidShippingHkdMinor, 0)
		subGross := subMerchNet - sr.PaidCostHkdMinor
		subNet := subGross - sr.TotalCommissionHkdMinor
		subAgents = append(subAgents, AgentSubPartnerSummary{
			ID:                         sr.ID,
			AgentCode:                  sr.AgentCode,
			DisplayName:                sr.DisplayName,
			DirectCommissionBPS:        int(sr.DirectCommissionBps),
			Status:                     sr.Status,
			DirectOrdersCount:          sr.DirectOrdersCount,
			PaidOrdersCount:            sr.PaidOrdersCount,
			PaidSalesHKDMinor:          sr.PaidSalesHkdMinor,
			PaidCostHKDMinor:           sr.PaidCostHkdMinor,
			GrossProfitHKDMinor:        subGross,
			DirectCommissionHKDMinor:   sr.DirectCommissionHkdMinor,
			OverrideCommissionHKDMinor: sr.OverrideCommissionHkdMinor,
			NetProfitHKDMinor:          subNet,
		})
	}

	return AgentReport{
		MatchedCount: matched,
		Agent:        targetAgent,
		Summary:      summary,
		SubAgents:    subAgents,
		Orders:       reportOrders,
	}, nil
}

// CreateAgent allows the super-admin to create a hierarchical partner account.
func (s *Service) CreateAgent(ctx context.Context, in CreateAdminAgentInput) (AgentItem, error) {
	if s.pool == nil {
		return AgentItem{}, ErrNotFound
	}
	code, valid := agent.NormalizeCode(in.AgentCode)
	if !valid || !agent.ValidDisplayName(in.DisplayName) || (in.Level > 1 && in.ParentAgentID == nil) ||
		in.DirectCommissionBPS < 0 || in.DirectCommissionBPS > 10000 {
		return AgentItem{}, ErrInvalidInput
	}
	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		return AgentItem{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
	}

	queries := sqlcgen.New(s.pool)
	// #nosec G115 -- Commission rate validated in 0..10000 bps.
	inserted, err := queries.InsertAgent(ctx, sqlcgen.InsertAgentParams{
		AgentCode:           code,
		Email:               strings.ToLower(strings.TrimSpace(in.Email)),
		PasswordHash:        hash,
		DisplayName:         strings.TrimSpace(in.DisplayName),
		Phone:               strings.TrimSpace(in.Phone),
		WechatID:            strings.TrimSpace(in.WechatID),
		Level:               1,
		ParentAgentID:       in.ParentAgentID,
		DirectCommissionBps: int32(in.DirectCommissionBPS),
		Status:              "active",
		PayoutAccount:       strings.TrimSpace(in.PayoutAccount),
	})
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && (pgErr.Code == "23514" || pgErr.Code == "P0002") {
			return AgentItem{}, fmt.Errorf("%w: 请检查上级代理及上下级的分佣比例", ErrInvalidInput)
		}
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return AgentItem{}, ErrConflict
		}
		return AgentItem{}, fmt.Errorf("create agent: %w", err)
	}

	_ = recordAudit(ctx, queries, "agent.created", "agent", inserted.AgentCode,
		fmt.Sprintf("Created level-%d partner %s", inserted.Level, inserted.AgentCode),
		map[string]string{"level": fmt.Sprint(inserted.Level)})

	agents, _ := s.ListAgents(ctx)
	for _, ag := range agents {
		if ag.ID == inserted.ID {
			return ag, nil
		}
	}
	return AgentItem{ID: inserted.ID, AgentCode: inserted.AgentCode, Email: inserted.Email, DisplayName: inserted.DisplayName}, nil
}

// UpdateAgent updates commission rates, account status, payout details, or resets password.
func (s *Service) UpdateAgent(ctx context.Context, agentID int64, in UpdateAdminAgentInput) (AgentItem, error) {
	if s.pool == nil {
		return AgentItem{}, ErrNotFound
	}
	if !agent.ValidDisplayName(in.DisplayName) || in.DirectCommissionBPS < 0 || in.DirectCommissionBPS > 10000 {
		return AgentItem{}, ErrInvalidInput
	}
	var passwordHash string
	if strings.TrimSpace(in.NewPassword) != "" {
		hashed, err := auth.HashPassword(in.NewPassword)
		if err != nil {
			return AgentItem{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
		}
		passwordHash = hashed
	}

	queries := sqlcgen.New(s.pool)
	// #nosec G115 -- Commission rate validated in 0..10000 bps.
	updated, err := queries.UpdateAgent(ctx, sqlcgen.UpdateAgentParams{
		DisplayName:         strings.TrimSpace(in.DisplayName),
		Phone:               strings.TrimSpace(in.Phone),
		WechatID:            strings.TrimSpace(in.WechatID),
		DirectCommissionBps: int32(in.DirectCommissionBPS),
		Status:              in.Status,
		PayoutAccount:       strings.TrimSpace(in.PayoutAccount),
		PasswordHash:        passwordHash,
		ID:                  agentID,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return AgentItem{}, ErrNotFound
		}
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23514" {
			return AgentItem{}, fmt.Errorf("%w: 分佣比例须在直属下级最高比例与上级额度之间", ErrInvalidInput)
		}
		return AgentItem{}, fmt.Errorf("update agent %d: %w", agentID, err)
	}

	_ = recordAudit(ctx, queries, "agent.updated", "agent", updated.AgentCode,
		"Updated partner commission or status for "+updated.AgentCode,
		map[string]string{"status": updated.Status})

	agents, _ := s.ListAgents(ctx)
	for _, ag := range agents {
		if ag.ID == updated.ID {
			return ag, nil
		}
	}
	return AgentItem{}, ErrNotFound
}

func (s *Service) listCommissions(ctx context.Context, in ListCommissionsInput, entryID int64) ([]CommissionItem, int64, error) {
	if s.pool == nil {
		return []CommissionItem{}, 0, nil
	}
	rows, err := sqlcgen.New(s.pool).ListAgentCommissions(ctx, sqlcgen.ListAgentCommissionsParams{BeneficiaryAgentID: in.AgentID, Status: strings.TrimSpace(in.Status), EntryID: entryID, RowOffset: in.Offset, RowLimit: in.Limit})
	if err != nil {
		return nil, 0, fmt.Errorf("list admin commissions: %w", err)
	}
	var matched int64
	if len(rows) > 0 {
		matched = rows[0].MatchedCount
	}
	out := make([]CommissionItem, 0, len(rows))
	for _, r := range rows {
		var settledPtr *time.Time
		if r.SettledAt.Valid {
			t := r.SettledAt.Time.UTC()
			settledPtr = &t
		}
		out = append(out, CommissionItem{
			ID:                 r.ID,
			OrderID:            r.OrderID,
			OrderNumber:        r.OrderNumber,
			BeneficiaryAgentID: r.BeneficiaryAgentID,
			BeneficiaryCode:    r.BeneficiaryAgentCode,
			BeneficiaryName:    r.BeneficiaryAgentName,
			SourceAgentCode:    r.SourceAgentCode,
			CommissionType:     r.CommissionType,
			RateBPS:            int(r.RateBps),
			BaseAmountCHFCents: r.BaseAmountChfCents,
			CommissionCHFCents: r.CommissionChfCents,
			CommissionHKDMinor: r.CommissionHkdMinor,
			Status:             r.Status,
			SettledAt:          settledPtr,
			PaidHKDMinor:       r.PaidHkdMinor,
			CreatedAt:          r.CreatedAt.UTC(),
		})
	}
	return out, matched, nil
}

// SettleCommission transitions an available commission entry to settled and emits an audit log.
func (s *Service) SettleCommission(ctx context.Context, commissionID int64) (CommissionItem, error) {
	if s.pool == nil {
		return CommissionItem{}, ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return CommissionItem{}, fmt.Errorf("begin commission settlement: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	queries := sqlcgen.New(tx)
	row, err := queries.LockSingleCommission(ctx, commissionID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CommissionItem{}, fmt.Errorf("%w: commission must be available before settlement", ErrConflict)
		}
		return CommissionItem{}, fmt.Errorf("settle commission %d: %w", commissionID, err)
	}
	today := settlementToday()
	batch, err := queries.InsertSettlement(ctx, sqlcgen.InsertSettlementParams{AgentID: row.BeneficiaryAgentID, StartDay: row.StartDay, EndDay: row.StartDay, PaidDay: today, AmountMinor: row.CommissionHkdMinor, RequestKey: uuid.New()})
	if err != nil {
		return CommissionItem{}, err
	}
	if err := applyCommissionPayment(ctx, queries, batch, row.ID, row.CommissionHkdMinor, today); err != nil {
		return CommissionItem{}, err
	}
	if err := recordAudit(ctx, queries, "commission.settled", "agent_commission", fmt.Sprint(row.ID),
		fmt.Sprintf("Settled commission for %s", row.OrderNumber),
		map[string]string{"currency": "HKD", "amount_minor": fmt.Sprint(row.CommissionHkdMinor)}); err != nil {
		return CommissionItem{}, fmt.Errorf("audit commission settlement: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return CommissionItem{}, fmt.Errorf("commit commission settlement: %w", err)
	}
	items, _, err := s.listCommissions(ctx, ListCommissionsInput{AgentID: row.BeneficiaryAgentID, Limit: 1}, row.ID)
	if err != nil {
		return CommissionItem{}, err
	}
	for _, it := range items {
		if it.ID == row.ID {
			return it, nil
		}
	}
	return CommissionItem{ID: row.ID, OrderNumber: row.OrderNumber, CommissionCHFCents: row.CommissionChfCents, CommissionHKDMinor: row.CommissionHkdMinor, PaidHKDMinor: row.CommissionHkdMinor, Status: "settled"}, nil
}
