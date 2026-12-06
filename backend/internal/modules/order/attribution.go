package order

import (
	"context"
	"errors"
	"fmt"
	"math/big"
	"strings"

	"github.com/jackc/pgx/v5"

	"github.com/king-cigar/backend/internal/modules/pricing"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

type customerAgentAttribution struct {
	customerID   *int64
	agentID      *int64
	referralCode string
}

func (s *Service) lookupPromoDiscount(ctx context.Context, queries *sqlcgen.Queries, code string) *pricing.PromoDiscount {
	promo, _ := s.lookupPromoDiscountWithID(ctx, queries, code)
	return promo
}

func (s *Service) lookupPromoDiscountWithID(ctx context.Context, q sqlcgen.Querier, code string) (*pricing.PromoDiscount, int64) {
	cleaned := strings.ToUpper(strings.TrimSpace(code))
	if cleaned == "" {
		return nil, 0
	}
	row, err := q.GetActiveDiscountByCode(ctx, cleaned)
	if err != nil {
		return nil, 0
	}
	return &pricing.PromoDiscount{
		Code:             row.Code,
		Type:             row.DiscountType,
		ValueInt:         row.ValueInt,
		MinOrderCHFCents: row.MinOrderChfCents,
	}, row.ID
}

func (s *Service) resolveCustomerAndAgent(
	ctx context.Context,
	qtx *sqlcgen.Queries,
	in CreateOrderInput,
) (customerAgentAttribution, error) {
	var requestedAgentID *int64
	var requestedRefCode string

	cleanedRef := strings.ToUpper(strings.TrimSpace(in.ReferralCode))
	if cleanedRef != "" {
		ag, err := qtx.GetAgentByCode(ctx, cleanedRef)
		if err == nil && ag.Status == "active" {
			id := ag.ID
			requestedAgentID = &id
			requestedRefCode = ag.AgentCode
		} else if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return customerAgentAttribution{}, fmt.Errorf("lookup referral agent %s: %w", cleanedRef, err)
		}
	}

	var customerRow sqlcgen.Customer
	if in.AuthenticatedCustomerID > 0 {
		cust, err := qtx.GetCustomerByID(ctx, in.AuthenticatedCustomerID)
		if err != nil && !errors.Is(err, pgx.ErrNoRows) {
			return customerAgentAttribution{}, fmt.Errorf("lookup customer %d: %w", in.AuthenticatedCustomerID, err)
		}
		if err != nil || !cust.IsActive || !strings.EqualFold(strings.TrimSpace(in.CustomerEmail), cust.Email) {
			return customerAgentAttribution{}, fmt.Errorf("%w: checkout email must match the active customer account", ErrInvalidInput)
		}
		customerRow = cust
		if customerRow.AssignedAgentID == nil && requestedAgentID != nil {
			customerRow, err = qtx.BindCustomerAgentIfUnset(ctx, sqlcgen.BindCustomerAgentIfUnsetParams{
				CustomerID: cust.ID, AgentID: requestedAgentID, ReferralCode: requestedRefCode,
			})
			if err != nil {
				return customerAgentAttribution{}, fmt.Errorf("bind customer referral: %w", err)
			}
		}
	}

	if customerRow.ID == 0 {
		upserted, err := qtx.UpsertCustomerAccount(ctx, sqlcgen.UpsertCustomerAccountParams{
			Email:           strings.TrimSpace(in.CustomerEmail),
			PasswordHash:    "",
			FullName:        strings.TrimSpace(in.CustomerName),
			Phone:           strings.TrimSpace(in.CustomerPhone),
			AssignedAgentID: requestedAgentID,
			ReferredByCode:  requestedRefCode,
		})
		if err != nil {
			return customerAgentAttribution{}, fmt.Errorf("upsert customer profile: %w", err)
		}
		customerRow = upserted
	}

	custID := customerRow.ID
	finalAgentID := customerRow.AssignedAgentID
	if finalAgentID == nil && requestedAgentID != nil {
		finalAgentID = requestedAgentID
	}

	finalRefCode := customerRow.ReferredByCode
	if finalRefCode == "" {
		finalRefCode = requestedRefCode
	}
	if finalAgentID != nil && finalRefCode == "" {
		if ag, err := qtx.GetAgentByID(ctx, *finalAgentID); err == nil {
			finalRefCode = ag.AgentCode
		}
	}

	return customerAgentAttribution{
		customerID:   &custID,
		agentID:      finalAgentID,
		referralCode: finalRefCode,
	}, nil
}

func (s *Service) recordOrderCommissions(
	ctx context.Context,
	qtx *sqlcgen.Queries,
	ord sqlcgen.Order,
	quote pricing.CartQuote,
	attr customerAgentAttribution,
) error {
	if attr.agentID == nil {
		return nil
	}

	ag, err := qtx.GetAgentByID(ctx, *attr.agentID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil
		}
		return fmt.Errorf("load attributed agent %d: %w", *attr.agentID, err)
	}
	if ag.Status != "active" {
		return nil
	}

	merchandiseNetMinor := max(
		quote.SubtotalMinor-quote.BundleDiscountMinor-quote.TierDiscountMinor-quote.PromoDiscountMinor,
		0,
	)
	baseCHFCents := pricing.ConvertToCHFCents(merchandiseNetMinor, quote.ExchangeRatePPM)
	directCommission := (baseCHFCents*int64(ag.DirectCommissionBps) + pricing.BPSScale/2) / pricing.BPSScale

	srcID := ag.ID
	if err := qtx.InsertAgentCommission(ctx, sqlcgen.InsertAgentCommissionParams{
		OrderID:            ord.ID,
		OrderNumber:        ord.OrderNumber,
		BeneficiaryAgentID: ag.ID,
		SourceAgentID:      &srcID,
		CommissionType:     "direct",
		RateBps:            ag.DirectCommissionBps,
		BaseAmountChfCents: baseCHFCents,
		CommissionChfCents: directCommission,
		CommissionCnyMinor: commissionInCNY(merchandiseNetMinor, ord, ag.DirectCommissionBps),
		Status:             "pending",
	}); err != nil {
		return fmt.Errorf("insert direct commission: %w", err)
	}

	if ag.Level == 2 && ag.ParentAgentID != nil {
		parent, pErr := qtx.GetAgentByID(ctx, *ag.ParentAgentID)
		if pErr != nil && !errors.Is(pErr, pgx.ErrNoRows) {
			return fmt.Errorf("load parent agent %d: %w", *ag.ParentAgentID, pErr)
		}
		if pErr == nil && parent.Status == "active" && parent.OverrideCommissionBps > 0 {
			overrideCommission := (baseCHFCents*int64(parent.OverrideCommissionBps) + pricing.BPSScale/2) / pricing.BPSScale
			if err := qtx.InsertAgentCommission(ctx, sqlcgen.InsertAgentCommissionParams{
				OrderID:            ord.ID,
				OrderNumber:        ord.OrderNumber,
				BeneficiaryAgentID: parent.ID,
				SourceAgentID:      &srcID,
				CommissionType:     "tier2_override",
				RateBps:            parent.OverrideCommissionBps,
				BaseAmountChfCents: baseCHFCents,
				CommissionChfCents: overrideCommission,
				CommissionCnyMinor: commissionInCNY(merchandiseNetMinor, ord, parent.OverrideCommissionBps),
				Status:             "pending",
			}); err != nil {
				return fmt.Errorf("insert tier2 override commission: %w", err)
			}
		}
	}

	return nil
}

// commissionInCNY applies the frozen rate and commission percentage with one half-up rounding.
func commissionInCNY(netMinor int64, ord sqlcgen.Order, rateBPS int32) int64 {
	numerator := big.NewInt(netMinor)
	numerator.Mul(numerator, big.NewInt(ord.CnyExchangeRatePpm))
	numerator.Mul(numerator, big.NewInt(int64(rateBPS)))
	denominator := big.NewInt(ord.ExchangeRatePpm)
	denominator.Mul(denominator, big.NewInt(pricing.BPSScale))
	half := new(big.Int).Rsh(denominator, 1)
	numerator.Add(numerator, half)
	return numerator.Quo(numerator, denominator).Int64()
}

func (s *Service) resolveSalesAttribution(ctx context.Context, q *sqlcgen.Queries, in CreateOrderInput, attr customerAgentAttribution) (string, int64, error) {
	if campaign := strings.TrimSpace(in.UTMCampaign); campaign != "" {
		row, err := q.GetCheckoutCampaign(ctx, campaign)
		if err == nil {
			return row.ChannelCode, row.ID, nil
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return "", 0, fmt.Errorf("lookup checkout campaign: %w", err)
		}
	}

	requested := strings.TrimSpace(in.ChannelCode)
	if requested == "" {
		requested = "online_store"
	}
	if attr.agentID != nil && requested == "online_store" {
		requested = "affiliate_net"
	}
	source := strings.TrimSpace(in.UTMSource)
	if source != "" {
		source = "utm_source=" + source
	}
	channel, err := q.GetCheckoutSalesChannel(ctx, sqlcgen.GetCheckoutSalesChannelParams{
		Attribution: source, RequestedCode: requested,
	})
	if errors.Is(err, pgx.ErrNoRows) && requested == "affiliate_net" {
		channel, err = q.GetCheckoutSalesChannel(ctx, sqlcgen.GetCheckoutSalesChannelParams{RequestedCode: "online_store"})
	}
	if errors.Is(err, pgx.ErrNoRows) {
		return "", 0, fmt.Errorf("%w: sales channel is unavailable", ErrInvalidInput)
	}
	if err != nil {
		return "", 0, fmt.Errorf("lookup checkout channel: %w", err)
	}
	return channel, 0, nil
}
