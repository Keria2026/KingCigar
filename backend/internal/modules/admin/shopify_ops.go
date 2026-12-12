package admin

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// ReturnItem represents an order RMA refund or exchange ticket.
type ReturnItem struct {
	ReplacementCarrier  string    `json:"replacement_carrier"`
	ReplacementTracking string    `json:"replacement_tracking"`
	ID                  int64     `json:"id"`
	ReturnNumber        string    `json:"return_number"`
	OrderID             int64     `json:"order_id"`
	OrderNumber         string    `json:"order_number"`
	CustomerEmail       string    `json:"customer_email"`
	ReturnType          string    `json:"return_type"`
	Reason              string    `json:"reason"`
	Status              string    `json:"status"`
	RefundMinor         int64     `json:"refund_minor"`
	RefundHKDMinor      int64     `json:"refund_hkd_minor" doc:"Refund amount in HKD cents"`
	Currency            string    `json:"currency"`
	RestockItems        bool      `json:"restock_items"`
	AdminNote           string    `json:"admin_note"`
	CreatedAt           time.Time `json:"created_at"`
}

// UpdateReturnInput approves, completes, or rejects an RMA ticket.
type UpdateReturnInput struct {
	ReplacementCarrier  string `json:"replacement_carrier,omitempty" maxLength:"80"`
	ReplacementTracking string `json:"replacement_tracking,omitempty" maxLength:"120"`
	Status              string `json:"status" enum:"requested,approved,completed,rejected"`
	RestockItems        bool   `json:"restock_items"`
	AdminNote           string `json:"admin_note" maxLength:"300"`
}

// CustomerSummary lists CRM members/buyers, lifetime spend, and bound agent info.
type CustomerSummary struct {
	ID                int64     `json:"id"`
	Email             string    `json:"email"`
	FullName          string    `json:"full_name"`
	Phone             string    `json:"phone"`
	DefaultCountry    string    `json:"default_country"`
	DefaultState      string    `json:"default_state"`
	DefaultCity       string    `json:"default_city"`
	Tags              []string  `json:"tags" nullable:"false"`
	Notes             string    `json:"notes"`
	AssignedAgentID   int64     `json:"assigned_agent_id"`
	AssignedAgentCode string    `json:"assigned_agent_code"`
	AssignedAgentName string    `json:"assigned_agent_name"`
	ReferredByCode    string    `json:"referred_by_code"`
	MarketingOptIn    bool      `json:"marketing_opt_in"`
	IsActive          bool      `json:"is_active"`
	OrdersCount       int64     `json:"orders_count"`
	LifetimeCHFCents  int64     `json:"lifetime_chf_cents"`
	LifetimeHKDMinor  int64     `json:"lifetime_hkd_minor" doc:"Amount in HKD cents"`
	CreatedAt         time.Time `json:"created_at"`
}

// CustomerOrderMini summarizes one order in Customer 360.
type CustomerOrderMini struct {
	ID              int64     `json:"id"`
	OrderNumber     string    `json:"order_number"`
	Status          string    `json:"status"`
	ShippingCountry string    `json:"shipping_country"`
	ShippingCity    string    `json:"shipping_city"`
	DisplayCurrency string    `json:"display_currency"`
	TotalMinor      int64     `json:"total_minor"`
	TrackingNumber  string    `json:"tracking_number"`
	ReferralCode    string    `json:"referral_code"`
	AcquisitionCode string    `json:"acquisition_code"`
	DiscountCode    string    `json:"discount_code"`
	CreatedAt       time.Time `json:"created_at"`
}

// CustomerDetail provides full CRM profile plus order history.
type CustomerDetail struct {
	Customer CustomerSummary     `json:"customer"`
	Orders   []CustomerOrderMini `json:"orders" nullable:"false"`
}

// UpdateCustomerCRMInput updates customer CRM tags, notes, bound agent, and active status.
type UpdateCustomerCRMInput struct {
	Tags            []string `json:"tags" nullable:"false"`
	Notes           string   `json:"notes" maxLength:"1000"`
	AssignedAgentID *int64   `json:"assigned_agent_id,omitempty" minimum:"0" doc:"Omit to preserve assignment. Zero explicitly unassigns."`
	IsActive        bool     `json:"is_active"`
}

// DiscountItem represents a Shopify discount rule / coupon code.
type DiscountItem struct {
	ID               int64     `json:"id"`
	Code             string    `json:"code"`
	Title            string    `json:"title"`
	DiscountType     string    `json:"discount_type"`
	ValueInt         int64     `json:"value_int"`
	MinOrderHKDMinor int64     `json:"min_order_hkd_minor"`
	MaxUses          int32     `json:"max_uses"`
	UsedCount        int32     `json:"used_count"`
	IsAutomatic      bool      `json:"is_automatic"`
	Status           string    `json:"status"`
	CreatedAt        time.Time `json:"created_at"`
}

// UpsertDiscountInput creates or updates a promotional coupon or automatic discount.
type UpsertDiscountInput struct {
	Code             string `json:"code" minLength:"2" maxLength:"40"`
	Title            string `json:"title" minLength:"2" maxLength:"120"`
	DiscountType     string `json:"discount_type" enum:"percentage_bps,fixed_hkd_minor,free_shipping"`
	ValueInt         int64  `json:"value_int" minimum:"0" maximum:"9007199254740991" doc:"HKD cents for fixed discounts, basis points for percentages"`
	MinOrderHKDMinor int64  `json:"min_order_hkd_minor" minimum:"0" maximum:"9007199254740991" doc:"Minimum spend in HKD cents"`
	MaxUses          int32  `json:"max_uses" minimum:"0"`
	IsAutomatic      bool   `json:"is_automatic"`
	Status           string `json:"status" enum:"active,disabled" default:"active"`
}

// SalesChannelItem represents a connected online, social, POS, or affiliate channel.
type SalesChannelItem struct {
	ID             int64     `json:"id"`
	Code           string    `json:"code"`
	Name           string    `json:"name"`
	ChannelType    string    `json:"channel_type"`
	IsEnabled      bool      `json:"is_enabled"`
	AutoSyncStock  bool      `json:"auto_sync_stock"`
	CustomUTMParam string    `json:"custom_utm_param"`
	OrdersCount    int32     `json:"orders_count"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// UpdateChannelInput updates sales channel status and stock synchronization settings.
type UpdateChannelInput struct {
	IsEnabled      bool   `json:"is_enabled"`
	AutoSyncStock  bool   `json:"auto_sync_stock"`
	CustomUTMParam string `json:"custom_utm_param" maxLength:"120"`
}

// ListReturns lists all customer and operator RMA return tickets.
func (s *Service) ListReturns(ctx context.Context, in ReturnListInput) ([]ReturnItem, int64, int64, error) {
	if s.pool == nil {
		return []ReturnItem{}, 0, 0, nil
	}
	queries := sqlcgen.New(s.pool)
	pending, err := queries.CountPendingReturns(ctx)
	if err != nil {
		return nil, 0, 0, fmt.Errorf("pending returns: %w", err)
	}
	rows, err := queries.ListAdminOrderReturns(ctx, sqlcgen.ListAdminOrderReturnsParams{Status: in.Status, Query: strings.TrimSpace(in.Query), RowOffset: in.Offset, RowLimit: in.Limit})
	if err != nil {
		return nil, 0, 0, fmt.Errorf("list admin returns: %w", err)
	}
	var matched int64
	if len(rows) > 0 {
		matched = rows[0].MatchedCount
	}
	out := make([]ReturnItem, 0, len(rows))
	for _, r := range rows {
		out = append(out, ReturnItem{
			ID:            r.ID,
			ReturnNumber:  r.ReturnNumber,
			OrderID:       r.OrderID,
			OrderNumber:   r.OrderNumber,
			CustomerEmail: r.CustomerEmail,
			ReturnType:    r.ReturnType,
			Reason:        r.Reason,
			Status:        r.Status,
			RefundMinor:   r.RefundMinor, ReplacementCarrier: r.ReplacementCarrier, ReplacementTracking: r.ReplacementTracking,
			RefundHKDMinor: r.RefundHkdMinor,
			Currency:       strings.TrimSpace(r.Currency),
			RestockItems:   r.RestockItems,
			AdminNote:      r.AdminNote,
			CreatedAt:      r.CreatedAt.UTC(),
		})
	}
	return out, matched, pending, nil
}

// UpdateReturn processes an RMA ticket, optionally restocking items and transitioning paid/processing orders to refunded.
func (s *Service) UpdateReturn(ctx context.Context, returnID int64, in UpdateReturnInput) (ReturnItem, error) {
	if s.pool == nil {
		return ReturnItem{}, ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return ReturnItem{}, fmt.Errorf("begin update return tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	// All request, approval, refund and shipment decisions take the order lock first.
	number, err := qtx.ReturnOrderNumber(ctx, returnID)
	if errors.Is(err, pgx.ErrNoRows) {
		return ReturnItem{}, ErrNotFound
	}
	if err != nil {
		return ReturnItem{}, fmt.Errorf("find return order: %w", err)
	}
	ord, err := qtx.GetOrderByNumberForUpdate(ctx, number)
	if err != nil {
		return ReturnItem{}, fmt.Errorf("lock return order: %w", err)
	}
	curr, err := qtx.GetAdminOrderReturnForUpdate(ctx, returnID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ReturnItem{}, ErrNotFound
		}
		return ReturnItem{}, fmt.Errorf("lock return %d: %w", returnID, err)
	}
	if curr.Status == "completed" || curr.Status == "rejected" {
		return ReturnItem{}, fmt.Errorf("%w: return already finalized as %s", ErrConflict, curr.Status)
	}

	if in.Status == "completed" && curr.Status != "approved" {
		return ReturnItem{}, fmt.Errorf("%w: approve the return before completion", ErrConflict)
	}

	if curr.Status == "approved" && in.Status == "requested" {
		return ReturnItem{}, fmt.Errorf("%w: already approved", ErrConflict)
	}
	if ord.Status == order.StatusRefunded && (curr.ReturnType != "refund" || in.Status == "rejected") {
		return ReturnItem{}, fmt.Errorf("%w: refunded order must be reconciled as a refund", ErrConflict)
	}
	if ord.Status != order.StatusRefunded && in.Status != "rejected" && !order.CanTransition(ord.Status, order.StatusRefunded) {
		return ReturnItem{}, ErrConflict
	}
	var carrier, tracking string
	if in.Status == "completed" && curr.ReturnType == "exchange" {
		carrier, tracking = strings.TrimSpace(in.ReplacementCarrier), strings.TrimSpace(in.ReplacementTracking)
		if carrier == "" || tracking == "" {
			return ReturnItem{}, fmt.Errorf("%w: 请填写补发承运商与补发运单号", ErrInvalidInput)
		}
		if ord.Status != order.StatusShipped && ord.Status != order.StatusDelivered {
			return ReturnItem{}, fmt.Errorf("%w: 原订单发货后才可登记换货补发", ErrConflict)
		}
	}
	updated, err := qtx.UpdateAdminOrderReturn(ctx, sqlcgen.UpdateAdminOrderReturnParams{
		ReplacementCarrier: carrier, ReplacementTracking: tracking,
		Status:       in.Status,
		AdminNote:    strings.TrimSpace(in.AdminNote),
		RestockItems: in.RestockItems,
		ID:           curr.ID,
	})
	if isUniqueViolation(err) {
		return ReturnItem{}, fmt.Errorf("%w: 补发运单号已使用", ErrConflict)
	}
	if err != nil {
		return ReturnItem{}, fmt.Errorf("update return %d: %w", curr.ID, err)
	}

	if in.Status == "completed" {
		if in.RestockItems {
			if err := order.RestockReturn(ctx, qtx, curr.OrderID, curr.ReturnNumber, operatorEmail(ctx)); err != nil {
				return ReturnItem{}, err
			}
		}

		if curr.ReturnType == "exchange" {
			if err := reserveShipment(ctx, qtx, curr.OrderID, curr.ReturnNumber, true); err != nil {
				return ReturnItem{}, err
			}
		} else if ord.Status != order.StatusRefunded {
			if err := qtx.UpdateOrderStatus(ctx, sqlcgen.UpdateOrderStatusParams{
				Status: order.StatusRefunded,
				ID:     curr.OrderID,
			}); err != nil {
				return ReturnItem{}, fmt.Errorf("mark order refunded: %w", err)
			}
			if err := qtx.UpdateCommissionsStatusByOrder(ctx, sqlcgen.UpdateCommissionsStatusByOrderParams{
				OrderID: curr.OrderID,
				Status:  "cancelled",
			}); err != nil {
				return ReturnItem{}, fmt.Errorf("cancel refunded commissions: %w", err)
			}
		}
	}

	if err := recordAudit(ctx, qtx, "return.updated", "order_return", curr.ReturnNumber, fmt.Sprintf("RMA %s -> %s", curr.ReturnNumber, in.Status), map[string]string{"order_number": curr.OrderNumber, "replacement_carrier": carrier, "replacement_tracking": tracking, "restock": fmt.Sprint(in.RestockItems)}); err != nil {
		return ReturnItem{}, fmt.Errorf("record return audit: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return ReturnItem{}, fmt.Errorf("commit update return: %w", err)
	}

	return ReturnItem{
		ID:            updated.ID,
		ReturnNumber:  updated.ReturnNumber,
		OrderID:       updated.OrderID,
		OrderNumber:   updated.OrderNumber,
		CustomerEmail: updated.CustomerEmail,
		ReturnType:    updated.ReturnType,
		Reason:        updated.Reason,
		Status:        updated.Status,
		RefundMinor:   updated.RefundMinor, ReplacementCarrier: updated.ReplacementCarrier, ReplacementTracking: updated.ReplacementTracking,
		RefundHKDMinor: updated.RefundHkdMinor,
		Currency:       strings.TrimSpace(updated.Currency),
		RestockItems:   updated.RestockItems,
		AdminNote:      updated.AdminNote,
		CreatedAt:      updated.CreatedAt.UTC(),
	}, nil
}

// ListCustomers lists CRM member records with aggregated repeat order spend and partner binding.
func (s *Service) ListCustomers(ctx context.Context, query string) ([]CustomerSummary, error) {
	if s.pool == nil {
		return make([]CustomerSummary, 0), nil
	}
	queries := sqlcgen.New(s.pool)
	rows, err := queries.ListAdminCustomers(ctx, strings.TrimSpace(query))
	if err != nil {
		return nil, fmt.Errorf("list admin customers: %w", err)
	}
	out := make([]CustomerSummary, 0, len(rows))
	for _, r := range rows {
		tags := r.Tags
		if tags == nil {
			tags = make([]string, 0)
		}
		var agID int64
		if r.AssignedAgentID != nil {
			agID = *r.AssignedAgentID
		}
		out = append(out, CustomerSummary{
			ID:                r.ID,
			Email:             r.Email,
			FullName:          r.FullName,
			Phone:             r.Phone,
			DefaultCountry:    strings.TrimSpace(r.DefaultCountry),
			DefaultState:      r.DefaultState,
			DefaultCity:       r.DefaultCity,
			Tags:              tags,
			Notes:             r.Notes,
			AssignedAgentID:   agID,
			AssignedAgentCode: r.AssignedAgentCode,
			AssignedAgentName: r.AssignedAgentName,
			ReferredByCode:    r.ReferredByCode,
			MarketingOptIn:    r.MarketingOptIn,
			IsActive:          r.IsActive,
			OrdersCount:       r.OrdersCount,
			LifetimeCHFCents:  r.LifetimeChfCents,
			LifetimeHKDMinor:  r.LifetimeHkdMinor,
			CreatedAt:         r.CreatedAt.UTC(),
		})
	}
	return out, nil
}

// GetCustomerDetail loads customer CRM fields plus complete order history.
func (s *Service) GetCustomerDetail(ctx context.Context, customerID int64, limit, offset int32) (CustomerDetail, error) {
	if s.pool == nil {
		return CustomerDetail{}, ErrNotFound
	}
	queries := sqlcgen.New(s.pool)
	row, err := queries.GetAdminCustomerByID(ctx, customerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CustomerDetail{}, ErrNotFound
		}
		return CustomerDetail{}, fmt.Errorf("get customer %d: %w", customerID, err)
	}
	stats, err := queries.GetCustomerSalesSummary(ctx, row.ID)
	if err != nil {
		return CustomerDetail{}, fmt.Errorf("get customer stats: %w", err)
	}
	ordRows, err := queries.ListAdminCustomerOrders(ctx, sqlcgen.ListAdminCustomerOrdersParams{
		RowLimit: limit, RowOffset: offset,
		CustomerID: &row.ID,
		Email:      row.Email,
	})
	if err != nil {
		return CustomerDetail{}, fmt.Errorf("list customer %d orders: %w", customerID, err)
	}

	tags := row.Tags
	if tags == nil {
		tags = make([]string, 0)
	}
	var agID int64
	if row.AssignedAgentID != nil {
		agID = *row.AssignedAgentID
	}

	orders := make([]CustomerOrderMini, 0, len(ordRows))
	for _, o := range ordRows {
		orders = append(orders, CustomerOrderMini{
			ID:              o.ID,
			OrderNumber:     o.OrderNumber,
			Status:          o.Status,
			ShippingCountry: strings.TrimSpace(o.ShippingCountry),
			ShippingCity:    o.ShippingCity,
			DisplayCurrency: strings.TrimSpace(o.DisplayCurrency),
			TotalMinor:      o.TotalMinor,
			TrackingNumber:  o.TrackingNumber,
			ReferralCode:    o.ReferralCode,
			AcquisitionCode: o.AcquisitionCode,
			DiscountCode:    o.DiscountCode,
			CreatedAt:       o.CreatedAt.UTC(),
		})
	}

	return CustomerDetail{
		Customer: CustomerSummary{
			ID:                row.ID,
			Email:             row.Email,
			FullName:          row.FullName,
			Phone:             row.Phone,
			DefaultCountry:    strings.TrimSpace(row.DefaultCountry),
			DefaultState:      row.DefaultState,
			DefaultCity:       row.DefaultCity,
			Tags:              tags,
			Notes:             row.Notes,
			AssignedAgentID:   agID,
			AssignedAgentCode: row.AssignedAgentCode,
			AssignedAgentName: row.AssignedAgentName,
			ReferredByCode:    row.ReferredByCode,
			MarketingOptIn:    row.MarketingOptIn,
			IsActive:          row.IsActive,
			OrdersCount:       stats.OrdersCount, LifetimeHKDMinor: stats.LifetimeHkdMinor, LifetimeCHFCents: stats.LifetimeChfCents,
			CreatedAt: row.CreatedAt.UTC(),
		},
		Orders: orders,
	}, nil
}

// UpdateCustomerCRM saves tags, internal notes, and permanent partner assignment.
func (s *Service) UpdateCustomerCRM(ctx context.Context, customerID int64, in UpdateCustomerCRMInput) (CustomerDetail, error) {
	if s.pool == nil {
		return CustomerDetail{}, ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return CustomerDetail{}, fmt.Errorf("begin customer update: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	queries := sqlcgen.New(tx)
	tags := in.Tags
	if tags == nil {
		tags = make([]string, 0)
	}
	var agID *int64
	if in.AssignedAgentID != nil && *in.AssignedAgentID > 0 {
		val := *in.AssignedAgentID
		assigned, err := queries.GetAgentByID(ctx, val)
		if errors.Is(err, pgx.ErrNoRows) || err == nil && assigned.Status != "active" {
			return CustomerDetail{}, fmt.Errorf("%w: 请指定有效代理", ErrInvalidInput)
		}
		if err != nil {
			return CustomerDetail{}, err
		}
		agID = &val
	}
	if _, err := queries.UpdateAdminCustomerCRM(ctx, sqlcgen.UpdateAdminCustomerCRMParams{
		Tags:            tags,
		Notes:           strings.TrimSpace(in.Notes),
		AssignedAgentID: agID,
		SetAssignment:   in.AssignedAgentID != nil,
		IsActive:        in.IsActive,
		ID:              customerID,
	}); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CustomerDetail{}, ErrNotFound
		}
		return CustomerDetail{}, fmt.Errorf("update customer crm %d: %w", customerID, err)
	}
	meta := map[string]string{"is_active": fmt.Sprint(in.IsActive)}
	if in.AssignedAgentID != nil {
		meta["assigned_agent_id"] = fmt.Sprint(*in.AssignedAgentID)
	}
	if err := recordAudit(ctx, queries, "customer.updated", "customer", fmt.Sprint(customerID), "Updated customer CRM notes and agent assignment", meta); err != nil {
		return CustomerDetail{}, err
	}
	if err := tx.Commit(ctx); err != nil {
		return CustomerDetail{}, fmt.Errorf("commit customer update: %w", err)
	}
	return s.GetCustomerDetail(ctx, customerID, 50, 0)
}

// ListDiscounts lists configured storefront promo codes.
func (s *Service) ListDiscounts(ctx context.Context) ([]DiscountItem, error) {
	if s.pool == nil {
		return make([]DiscountItem, 0), nil
	}
	queries := sqlcgen.New(s.pool)
	rows, err := queries.ListAdminDiscounts(ctx)
	if err != nil {
		return nil, fmt.Errorf("list admin discounts: %w", err)
	}
	out := make([]DiscountItem, 0, len(rows))
	for _, r := range rows {
		out = append(out, DiscountItem{
			ID:               r.ID,
			Code:             r.Code,
			Title:            r.Title,
			DiscountType:     r.DiscountType,
			ValueInt:         r.ValueInt,
			MinOrderHKDMinor: r.MinOrderHkdMinor,
			MaxUses:          r.MaxUses,
			UsedCount:        r.UsedCount,
			IsAutomatic:      r.IsAutomatic,
			Status:           r.Status,
			CreatedAt:        r.CreatedAt.UTC(),
		})
	}
	return out, nil
}

// UpsertDiscount creates or updates a discount code.
func (s *Service) UpsertDiscount(ctx context.Context, id int64, in UpsertDiscountInput) (DiscountItem, error) {
	in.Code = strings.ToUpper(strings.TrimSpace(in.Code))
	in.Title = strings.TrimSpace(in.Title)
	if in.Code == "" || in.Title == "" || (in.DiscountType == "percentage_bps" && in.ValueInt > 10000) {
		return DiscountItem{}, ErrInvalidInput
	}
	if s.pool == nil {
		return DiscountItem{}, ErrNotFound
	}
	queries := sqlcgen.New(s.pool)
	if id == 0 {
		r, err := queries.InsertAdminDiscount(ctx, sqlcgen.InsertAdminDiscountParams{
			Code:             in.Code,
			Title:            in.Title,
			DiscountType:     in.DiscountType,
			ValueInt:         in.ValueInt,
			MinOrderHkdMinor: in.MinOrderHKDMinor,
			MaxUses:          in.MaxUses,
			IsAutomatic:      in.IsAutomatic,
			Status:           in.Status,
		})
		if err != nil {
			if isUniqueViolation(err) {
				return DiscountItem{}, ErrConflict
			}
			return DiscountItem{}, fmt.Errorf("insert discount: %w", err)
		}
		return DiscountItem{
			ID:               r.ID,
			Code:             r.Code,
			Title:            r.Title,
			DiscountType:     r.DiscountType,
			ValueInt:         r.ValueInt,
			MinOrderHKDMinor: r.MinOrderHkdMinor,
			MaxUses:          r.MaxUses,
			UsedCount:        r.UsedCount,
			IsAutomatic:      r.IsAutomatic,
			Status:           r.Status,
			CreatedAt:        r.CreatedAt.UTC(),
		}, nil
	}

	r, err := queries.UpdateAdminDiscount(ctx, sqlcgen.UpdateAdminDiscountParams{
		Code:             in.Code,
		Title:            in.Title,
		DiscountType:     in.DiscountType,
		ValueInt:         in.ValueInt,
		MinOrderHkdMinor: in.MinOrderHKDMinor,
		MaxUses:          in.MaxUses,
		IsAutomatic:      in.IsAutomatic,
		Status:           in.Status,
		ID:               id,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return DiscountItem{}, ErrNotFound
		}
		if isUniqueViolation(err) {
			return DiscountItem{}, ErrConflict
		}
		return DiscountItem{}, fmt.Errorf("update discount %d: %w", id, err)
	}
	return DiscountItem{
		ID:               r.ID,
		Code:             r.Code,
		Title:            r.Title,
		DiscountType:     r.DiscountType,
		ValueInt:         r.ValueInt,
		MinOrderHKDMinor: r.MinOrderHkdMinor,
		MaxUses:          r.MaxUses,
		UsedCount:        r.UsedCount,
		IsAutomatic:      r.IsAutomatic,
		Status:           r.Status,
		CreatedAt:        r.CreatedAt.UTC(),
	}, nil
}

// DeleteDiscount removes a promotional discount code by ID and records an audit trail.
func (s *Service) DeleteDiscount(ctx context.Context, id int64) error {
	if s.pool == nil {
		return ErrNotFound
	}
	if id <= 0 {
		return fmt.Errorf("%w: invalid discount id", ErrInvalidInput)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete discount tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminDiscountForUpdate(ctx, id)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lock discount %d: %w", id, err)
	}

	if err := qtx.DeleteAdminDiscount(ctx, id); err != nil {
		return fmt.Errorf("delete discount %d: %w", id, err)
	}

	if err := recordAudit(
		ctx,
		qtx,
		"discount.deleted",
		"discount",
		curr.Code,
		fmt.Sprintf("删除优惠码 %s (%s)", curr.Code, curr.Title),
		map[string]string{"code": curr.Code, "title": curr.Title},
	); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete discount tx: %w", err)
	}
	return nil
}

// ListChannels lists enabled and paused sales channels.
func (s *Service) ListChannels(ctx context.Context) ([]SalesChannelItem, error) {
	if s.pool == nil {
		return make([]SalesChannelItem, 0), nil
	}
	rows, err := sqlcgen.New(s.pool).ListSalesChannels(ctx)
	if err != nil {
		return nil, fmt.Errorf("list channels: %w", err)
	}
	out := make([]SalesChannelItem, 0, len(rows))
	for _, r := range rows {
		out = append(out, SalesChannelItem{
			ID:             r.ID,
			Code:           r.Code,
			Name:           r.Name,
			ChannelType:    r.ChannelType,
			IsEnabled:      r.IsEnabled,
			AutoSyncStock:  r.AutoSyncStock,
			CustomUTMParam: r.CustomUtmParam,
			OrdersCount:    r.OrdersCount,
			UpdatedAt:      r.UpdatedAt.UTC(),
		})
	}
	return out, nil
}

// UpdateChannel toggles channel status, stock sync flag, or UTM param.
func (s *Service) UpdateChannel(ctx context.Context, code string, in UpdateChannelInput) (SalesChannelItem, error) {
	if s.pool == nil {
		return SalesChannelItem{}, ErrNotFound
	}
	r, err := sqlcgen.New(s.pool).UpdateSalesChannel(ctx, sqlcgen.UpdateSalesChannelParams{
		IsEnabled:      in.IsEnabled,
		AutoSyncStock:  in.AutoSyncStock,
		CustomUtmParam: strings.TrimSpace(in.CustomUTMParam),
		Code:           strings.TrimSpace(code),
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return SalesChannelItem{}, ErrNotFound
		}
		return SalesChannelItem{}, fmt.Errorf("update channel %s: %w", code, err)
	}
	return SalesChannelItem{
		ID:             r.ID,
		Code:           r.Code,
		Name:           r.Name,
		ChannelType:    r.ChannelType,
		IsEnabled:      r.IsEnabled,
		AutoSyncStock:  r.AutoSyncStock,
		CustomUTMParam: r.CustomUtmParam,
		OrdersCount:    r.OrdersCount,
		UpdatedAt:      r.UpdatedAt.UTC(),
	}, nil
}
