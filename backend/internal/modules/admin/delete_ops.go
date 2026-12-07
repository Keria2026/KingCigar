package admin

import (
	"context"
	"errors"
	"fmt"
	"strconv"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/platform/events"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// DeleteProduct deletes a product SPU and its unreferenced SKUs when none of its SKUs appear in orders, POs, or transfers.
func (s *Service) DeleteProduct(ctx context.Context, productID int64) error {
	if s.pool == nil {
		return ErrNotFound
	}
	if productID <= 0 {
		return fmt.Errorf("%w: invalid product id", ErrInvalidInput)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete product tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminProductForUpdate(ctx, productID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lock product %d: %w", productID, err)
	}

	orderItemCount, err := qtx.CountProductOrderItems(ctx, productID)
	if err != nil {
		return fmt.Errorf("count product %d order items: %w", productID, err)
	}
	if orderItemCount > 0 {
		return fmt.Errorf("%w: 该商品下存在历史订单记录，为保障交易与售后追溯不可删除，请改为下架或归档", ErrConflict)
	}

	affected, err := qtx.DeleteAdminProduct(ctx, productID)
	if err != nil {
		return fmt.Errorf("delete product %d: %w", productID, err)
	}
	if affected == 0 {
		return ErrNotFound
	}

	if err := recordAudit(
		ctx,
		qtx,
		"product.deleted",
		"product",
		strconv.FormatInt(productID, 10),
		fmt.Sprintf("删除商品 %s (%s)", curr.Title, curr.Slug),
		map[string]string{"slug": curr.Slug, "brand": curr.Brand},
	); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete product tx: %w", err)
	}
	return nil
}

// DeleteCollection removes a manual or automated collection without deleting any products inside it.
func (s *Service) DeleteCollection(ctx context.Context, collectionID int64) error {
	if s.pool == nil {
		return ErrNotFound
	}
	if collectionID <= 0 {
		return fmt.Errorf("%w: invalid collection id", ErrInvalidInput)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete collection tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminCollectionForUpdate(ctx, collectionID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lock collection %d: %w", collectionID, err)
	}

	affected, err := qtx.DeleteAdminCollection(ctx, collectionID)
	if err != nil {
		return fmt.Errorf("delete collection %d: %w", collectionID, err)
	}
	if affected == 0 {
		return ErrNotFound
	}

	if err := recordAudit(
		ctx,
		qtx,
		"collection.deleted",
		"collection",
		curr.Slug,
		fmt.Sprintf("删除商品系列 %s (/%s)", curr.Title, curr.Slug),
		map[string]string{"slug": curr.Slug, "type": curr.CollectionType},
	); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete collection tx: %w", err)
	}
	return nil
}

// DeleteCustomer removes a customer CRM profile that has zero historical orders.
func (s *Service) DeleteCustomer(ctx context.Context, customerID int64) error {
	if s.pool == nil {
		return ErrNotFound
	}
	if customerID <= 0 {
		return fmt.Errorf("%w: invalid customer id", ErrInvalidInput)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete customer tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminCustomerForUpdate(ctx, customerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lock customer %d: %w", customerID, err)
	}

	orderCount, err := qtx.CountCustomerOrdersForDelete(ctx, sqlcgen.CountCustomerOrdersForDeleteParams{
		CustomerID: customerID,
		Email:      curr.Email,
	})
	if err != nil {
		return fmt.Errorf("count customer %d orders: %w", customerID, err)
	}
	if orderCount > 0 {
		return fmt.Errorf("%w: 该客户名下存在历史订单记录，不可删除，请改为停用客户账户", ErrConflict)
	}

	if err := qtx.DeleteCustomerVerificationThrottleByEmail(ctx, curr.Email); err != nil {
		return fmt.Errorf("clear customer verification throttle: %w", err)
	}

	affected, err := qtx.DeleteAdminCustomer(ctx, customerID)
	if err != nil {
		return fmt.Errorf("delete customer %d: %w", customerID, err)
	}
	if affected == 0 {
		return ErrNotFound
	}

	if err := recordAudit(
		ctx,
		qtx,
		"customer.deleted",
		"customer",
		curr.Email,
		fmt.Sprintf("删除无订单客户账号 %s (%s)", curr.FullName, curr.Email),
		map[string]string{"email": curr.Email},
	); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete customer tx: %w", err)
	}
	return nil
}

// DeleteCampaign removes a marketing campaign when zero orders have been attributed to it.
func (s *Service) DeleteCampaign(ctx context.Context, campaignID int64) error {
	if s.pool == nil {
		return ErrNotFound
	}
	if campaignID <= 0 {
		return fmt.Errorf("%w: invalid campaign id", ErrInvalidInput)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete campaign tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminCampaignForUpdate(ctx, campaignID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lock campaign %d: %w", campaignID, err)
	}

	orderCount, err := qtx.CountCampaignAttributedOrders(ctx, campaignID)
	if err != nil {
		return fmt.Errorf("count campaign %d attributed orders: %w", campaignID, err)
	}
	if orderCount > 0 {
		return fmt.Errorf("%w: 该营销活动已有归因成交订单，为保障营销报表准确不可删除，请改为暂停或已结束", ErrConflict)
	}

	affected, err := qtx.DeleteAdminCampaign(ctx, campaignID)
	if err != nil {
		return fmt.Errorf("delete campaign %d: %w", campaignID, err)
	}
	if affected == 0 {
		return ErrNotFound
	}

	if err := recordAudit(
		ctx,
		qtx,
		"campaign.deleted",
		"campaign",
		strconv.FormatInt(campaignID, 10),
		fmt.Sprintf("删除营销活动 %s (%s)", curr.Name, curr.ChannelCode),
		map[string]string{"name": curr.Name, "utm_campaign": curr.UtmCampaign},
	); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete campaign tx: %w", err)
	}
	return nil
}

// DeleteAgent removes an affiliate partner account when it has no sub-agents, attributed orders, or commission records.
func (s *Service) DeleteAgent(ctx context.Context, agentID int64) error {
	if s.pool == nil {
		return ErrNotFound
	}
	if agentID <= 0 {
		return fmt.Errorf("%w: invalid agent id", ErrInvalidInput)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete agent tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminAgentForUpdate(ctx, agentID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lock agent %d: %w", agentID, err)
	}

	deps, err := qtx.CountAgentDeleteDependencies(ctx, agentID)
	if err != nil {
		return fmt.Errorf("count agent %d dependencies: %w", agentID, err)
	}
	if deps.SubAgentCount > 0 {
		return fmt.Errorf("%w: 该代理名下仍有二级子代理，请先删除或处理下级代理后再试", ErrConflict)
	}
	if deps.OrderCount > 0 || deps.CommissionCount > 0 {
		return fmt.Errorf("%w: 该代理已有归因订单或佣金流水，为保障财务对账不可删除，请改为停用", ErrConflict)
	}

	affected, err := qtx.DeleteAdminAgent(ctx, agentID)
	if err != nil {
		return fmt.Errorf("delete agent %d: %w", agentID, err)
	}
	if affected == 0 {
		return ErrNotFound
	}

	if err := recordAudit(
		ctx,
		qtx,
		"agent.deleted",
		"agent",
		curr.AgentCode,
		fmt.Sprintf("删除代理账号 %s (%s)", curr.DisplayName, curr.AgentCode),
		map[string]string{"agent_code": curr.AgentCode, "email": curr.Email},
	); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete agent tx: %w", err)
	}
	return nil
}

// DeleteCancelledOrder deletes a cancelled unpaid order that has no returns or commission entries.
func (s *Service) DeleteCancelledOrder(ctx context.Context, orderNumber string) error {
	if s.pool == nil {
		return ErrNotFound
	}
	cleanedNum := strings.TrimSpace(orderNumber)
	if cleanedNum == "" {
		return fmt.Errorf("%w: order_number is required", ErrInvalidInput)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin delete cancelled order tx: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	qtx := sqlcgen.New(tx)
	curr, err := qtx.GetAdminOrderByNumberForUpdate(ctx, cleanedNum)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return ErrNotFound
		}
		return fmt.Errorf("lock order %s: %w", cleanedNum, err)
	}
	if curr.Status != order.StatusCancelled {
		return fmt.Errorf("%w: 仅允许删除已取消的未付作废订单；待付款请先取消释放库存，已付款/履约中/已退款订单受财务合规保护不可删除", ErrConflict)
	}

	deps, err := qtx.CountOrderDeleteDependencies(ctx, curr.ID)
	if err != nil {
		return fmt.Errorf("count order %s dependencies: %w", curr.OrderNumber, err)
	}
	if deps.ReturnCount > 0 || deps.CommissionCount > 0 {
		return fmt.Errorf("%w: 该订单关联有售后工单或佣金流水，不可物理删除", ErrConflict)
	}

	affected, err := qtx.DeleteAdminCancelledOrder(ctx, curr.ID)
	if err != nil {
		return fmt.Errorf("delete cancelled order %s: %w", curr.OrderNumber, err)
	}
	if affected == 0 {
		return fmt.Errorf("%w: 仅允许删除已取消的作废订单", ErrConflict)
	}

	if err := recordAudit(
		ctx,
		qtx,
		"order.deleted",
		"order",
		curr.OrderNumber,
		fmt.Sprintf("删除已取消作废订单 %s (%s)", curr.OrderNumber, curr.CustomerName),
		map[string]string{"order_number": curr.OrderNumber, "customer_email": curr.CustomerEmail},
	); err != nil {
		return err
	}

	if err := tx.Commit(ctx); err != nil {
		return fmt.Errorf("commit delete cancelled order tx: %w", err)
	}

	if s.hub != nil {
		s.hub.Publish(events.OrderEvent{
			Type:            "order.deleted",
			OrderNumber:     curr.OrderNumber,
			Status:          curr.Status,
			TotalMinor:      curr.TotalMinor,
			DisplayCurrency: strings.TrimSpace(curr.DisplayCurrency),
			PaymentProvider: curr.PaymentProvider,
		})
	}
	return nil
}
