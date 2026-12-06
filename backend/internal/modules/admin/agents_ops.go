package admin

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// AgentItem describes a Level-1 or Level-2 partner agent in the super-admin console.
type AgentItem struct {
	ID                      int64     `json:"id"`
	AgentCode               string    `json:"agent_code"`
	Email                   string    `json:"email"`
	DisplayName             string    `json:"display_name"`
	Phone                   string    `json:"phone"`
	WechatID                string    `json:"wechat_id"`
	Level                   int       `json:"level"`
	ParentAgentID           int64     `json:"parent_agent_id"`
	ParentAgentCode         string    `json:"parent_agent_code"`
	ParentAgentName         string    `json:"parent_agent_name"`
	DirectCommissionBPS     int       `json:"direct_commission_bps"`
	OverrideCommissionBPS   int       `json:"override_commission_bps"`
	Status                  string    `json:"status"`
	PayoutAccount           string    `json:"payout_account"`
	CustomerCount           int64     `json:"customer_count"`
	DirectOrdersCount       int64     `json:"direct_orders_count"`
	TotalCommissionCHFCents int64     `json:"total_commission_chf_cents"`
	TotalCommissionCNYMinor int64     `json:"total_commission_cny_minor" doc:"Amount in CNY fen"`
	CreatedAt               time.Time `json:"created_at"`
}

// CreateAdminAgentInput lets super-admin create either a Level-1 master agent or Level-2 sub-agent.
type CreateAdminAgentInput struct {
	AgentCode             string `json:"agent_code" minLength:"3" maxLength:"24"`
	Email                 string `json:"email" format:"email"`
	Password              string `json:"password" minLength:"6" maxLength:"72"`
	DisplayName           string `json:"display_name" minLength:"2" maxLength:"100"`
	Phone                 string `json:"phone" maxLength:"32"`
	WechatID              string `json:"wechat_id" maxLength:"64"`
	Level                 int    `json:"level" minimum:"1" maximum:"2" default:"1"`
	ParentAgentID         *int64 `json:"parent_agent_id,omitempty"`
	DirectCommissionBPS   int    `json:"direct_commission_bps" minimum:"0" maximum:"5000" default:"1000"`
	OverrideCommissionBPS int    `json:"override_commission_bps" minimum:"0" maximum:"3000" default:"300"`
	PayoutAccount         string `json:"payout_account" maxLength:"160"`
}

// UpdateAdminAgentInput updates partner commission bps, status, payout details, or password.
type UpdateAdminAgentInput struct {
	DisplayName           string `json:"display_name" minLength:"2" maxLength:"100"`
	Phone                 string `json:"phone" maxLength:"32"`
	WechatID              string `json:"wechat_id" maxLength:"64"`
	DirectCommissionBPS   int    `json:"direct_commission_bps" minimum:"0" maximum:"5000"`
	OverrideCommissionBPS int    `json:"override_commission_bps" minimum:"0" maximum:"3000"`
	Status                string `json:"status" enum:"active,suspended"`
	PayoutAccount         string `json:"payout_account" maxLength:"160"`
	NewPassword           string `json:"new_password" maxLength:"72"`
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
	CommissionCNYMinor int64      `json:"commission_cny_minor" doc:"Amount in CNY fen"`
	Status             string     `json:"status"`
	SettledAt          *time.Time `json:"settled_at,omitempty"`
	CreatedAt          time.Time  `json:"created_at"`
}

// ListAgents lists all Level-1 and Level-2 affiliate partners with rollups.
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
		out = append(out, AgentItem{
			ID:                      r.ID,
			AgentCode:               r.AgentCode,
			Email:                   r.Email,
			DisplayName:             r.DisplayName,
			Phone:                   r.Phone,
			WechatID:                r.WechatID,
			Level:                   int(r.Level),
			ParentAgentID:           parentID,
			ParentAgentCode:         r.ParentAgentCode,
			ParentAgentName:         r.ParentAgentName,
			DirectCommissionBPS:     int(r.DirectCommissionBps),
			OverrideCommissionBPS:   int(r.OverrideCommissionBps),
			Status:                  r.Status,
			PayoutAccount:           r.PayoutAccount,
			CustomerCount:           r.CustomerCount,
			DirectOrdersCount:       r.DirectOrdersCount,
			TotalCommissionCHFCents: r.TotalCommissionChfCents,
			TotalCommissionCNYMinor: r.TotalCommissionCnyMinor,
			CreatedAt:               r.CreatedAt.UTC(),
		})
	}
	return out, nil
}

// CreateAgent allows the super-admin to create a Level-1 or Level-2 partner account.
func (s *Service) CreateAgent(ctx context.Context, in CreateAdminAgentInput) (AgentItem, error) {
	if s.pool == nil {
		return AgentItem{}, ErrNotFound
	}
	if in.Level == 2 && (in.ParentAgentID == nil || *in.ParentAgentID <= 0) {
		return AgentItem{}, fmt.Errorf("%w: level-2 sub-agent requires parent_agent_id", ErrInvalidInput)
	}

	var parentID *int64
	overrideBPS := in.OverrideCommissionBPS
	if in.Level == 1 {
		parentID = nil
	} else {
		val := *in.ParentAgentID
		parentID = &val
		overrideBPS = 0
	}

	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		return AgentItem{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
	}

	queries := sqlcgen.New(s.pool)
	// #nosec G115 -- Bounded levels (1..2) and commission bps (0..5000).
	inserted, err := queries.InsertAgent(ctx, sqlcgen.InsertAgentParams{
		AgentCode:             strings.ToUpper(strings.TrimSpace(in.AgentCode)),
		Email:                 strings.ToLower(strings.TrimSpace(in.Email)),
		PasswordHash:          hash,
		DisplayName:           strings.TrimSpace(in.DisplayName),
		Phone:                 strings.TrimSpace(in.Phone),
		WechatID:              strings.TrimSpace(in.WechatID),
		Level:                 int16(in.Level),
		ParentAgentID:         parentID,
		DirectCommissionBps:   int32(in.DirectCommissionBPS),
		OverrideCommissionBps: int32(overrideBPS),
		Status:                "active",
		PayoutAccount:         strings.TrimSpace(in.PayoutAccount),
	})
	if err != nil {
		var pgErr *pgconn.PgError
		if errors.As(err, &pgErr) && pgErr.Code == "23505" {
			return AgentItem{}, ErrConflict
		}
		return AgentItem{}, fmt.Errorf("create agent: %w", err)
	}

	_ = queries.InsertAuditLog(ctx, sqlcgen.InsertAuditLogParams{
		Actor:      "super_admin",
		Action:     "agent.created",
		EntityType: "agent",
		EntityID:   inserted.AgentCode,
		Summary:    fmt.Sprintf("Created level-%d partner %s", in.Level, inserted.AgentCode),
		Metadata:   []byte("{}"),
	})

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
	var passwordHash string
	if strings.TrimSpace(in.NewPassword) != "" {
		hashed, err := auth.HashPassword(in.NewPassword)
		if err != nil {
			return AgentItem{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
		}
		passwordHash = hashed
	}

	queries := sqlcgen.New(s.pool)
	// #nosec G115 -- Bounded bps (0..5000 / 0..3000).
	updated, err := queries.UpdateAgent(ctx, sqlcgen.UpdateAgentParams{
		DisplayName:           strings.TrimSpace(in.DisplayName),
		Phone:                 strings.TrimSpace(in.Phone),
		WechatID:              strings.TrimSpace(in.WechatID),
		DirectCommissionBps:   int32(in.DirectCommissionBPS),
		OverrideCommissionBps: int32(in.OverrideCommissionBPS),
		Status:                in.Status,
		PayoutAccount:         strings.TrimSpace(in.PayoutAccount),
		PasswordHash:          passwordHash,
		ID:                    agentID,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return AgentItem{}, ErrNotFound
		}
		return AgentItem{}, fmt.Errorf("update agent %d: %w", agentID, err)
	}

	_ = queries.InsertAuditLog(ctx, sqlcgen.InsertAuditLogParams{
		Actor:      "super_admin",
		Action:     "agent.updated",
		EntityType: "agent",
		EntityID:   updated.AgentCode,
		Summary:    "Updated partner commission or status for " + updated.AgentCode,
		Metadata:   []byte("{}"),
	})

	agents, _ := s.ListAgents(ctx)
	for _, ag := range agents {
		if ag.ID == updated.ID {
			return ag, nil
		}
	}
	return AgentItem{}, ErrNotFound
}

// ListAllCommissions lists store-wide direct and tier-2 commissions with status filtering.
func (s *Service) ListAllCommissions(ctx context.Context, agentID int64, status string) ([]CommissionItem, error) {
	if s.pool == nil {
		return make([]CommissionItem, 0), nil
	}
	rows, err := sqlcgen.New(s.pool).ListAgentCommissions(ctx, sqlcgen.ListAgentCommissionsParams{
		BeneficiaryAgentID: agentID,
		Status:             strings.TrimSpace(status),
	})
	if err != nil {
		return nil, fmt.Errorf("list admin commissions: %w", err)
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
			CommissionCNYMinor: r.CommissionCnyMinor,
			Status:             r.Status,
			SettledAt:          settledPtr,
			CreatedAt:          r.CreatedAt.UTC(),
		})
	}
	return out, nil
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
	row, err := queries.SettleCommission(ctx, commissionID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CommissionItem{}, fmt.Errorf("%w: commission must be available before settlement", ErrConflict)
		}
		return CommissionItem{}, fmt.Errorf("settle commission %d: %w", commissionID, err)
	}
	if err := recordAudit(ctx, queries, "commission.settled", "agent_commission", fmt.Sprint(row.ID),
		fmt.Sprintf("Settled commission for %s", row.OrderNumber),
		map[string]string{"currency": "CNY", "amount_minor": fmt.Sprint(row.CommissionCnyMinor)}); err != nil {
		return CommissionItem{}, fmt.Errorf("audit commission settlement: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return CommissionItem{}, fmt.Errorf("commit commission settlement: %w", err)
	}
	items, _ := s.ListAllCommissions(ctx, row.BeneficiaryAgentID, "")
	for _, it := range items {
		if it.ID == row.ID {
			return it, nil
		}
	}
	return CommissionItem{ID: row.ID, OrderNumber: row.OrderNumber, CommissionCHFCents: row.CommissionChfCents, CommissionCNYMinor: row.CommissionCnyMinor, Status: row.Status}, nil
}
