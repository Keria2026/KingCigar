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
	customerID      *int64
	agentID         *int64
	referralCode    string
	acquisitionCode string
}

func promoFromDiscount(row sqlcgen.Discount) *pricing.PromoDiscount {
	return &pricing.PromoDiscount{
		Code:             row.Code,
		Type:             row.DiscountType,
		ValueInt:         row.ValueInt,
		MinOrderHKDMinor: row.MinOrderHkdMinor,
	}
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
		if errors.Is(err, pgx.ErrNoRows) {
			// A guest may place an order under a registered email, but may not
			// change the account's personal details or permanent attribution.
			upserted, err = qtx.GetCustomerByEmail(ctx, strings.TrimSpace(in.CustomerEmail))
		}
		if err != nil {
			return customerAgentAttribution{}, fmt.Errorf("resolve checkout customer: %w", err)
		}
		if !upserted.IsActive {
			return customerAgentAttribution{}, fmt.Errorf("%w: customer is unavailable for checkout", ErrInvalidInput)
		}
		customerRow = upserted
	}

	custID := customerRow.ID
	finalAgentID := customerRow.AssignedAgentID
	if finalAgentID == nil && requestedAgentID != nil {
		finalAgentID = requestedAgentID
	}

	var finalRefCode string
	if finalAgentID != nil {
		seller, err := qtx.GetAgentByID(ctx, *finalAgentID)
		if err != nil {
			return customerAgentAttribution{}, fmt.Errorf("lookup selling partner: %w", err)
		}
		if seller.Status == "active" {
			finalRefCode = seller.AgentCode
		} else {
			finalAgentID = nil
		}
	}

	return customerAgentAttribution{
		customerID:      &custID,
		agentID:         finalAgentID,
		referralCode:    finalRefCode,
		acquisitionCode: customerRow.ReferredByCode,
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

	chain, err := qtx.ListCommissionAncestors(ctx, *attr.agentID)
	if err != nil {
		return fmt.Errorf("load commission allocations: %w", err)
	}
	if len(chain) == 0 || chain[0].Status != "active" {
		return nil
	}
	net := max(quote.SubtotalMinor-quote.BundleDiscountMinor-quote.TierDiscountMinor-quote.PromoDiscountMinor, 0)
	base := pricing.ConvertToCHFCents(net, quote.ExchangeRatePPM)
	var childRate int32
	var childHKD, childBase int64
	for i, agent := range chain {
		rate := agent.DirectCommissionBps
		// Subtract rounded cumulative budgets so all levels together pay exactly the root budget.
		budgetHKD := commissionInHKD(net, ord, rate)
		budgetBase := (base/pricing.BPSScale)*int64(rate) + ((base%pricing.BPSScale)*int64(rate)+pricing.BPSScale/2)/pricing.BPSScale
		kind := "upstream_difference"
		if i == 0 {
			kind = "direct"
		}
		if agent.Status == "active" && (i == 0 || rate > childRate) {
			err = qtx.InsertAgentCommission(ctx, sqlcgen.InsertAgentCommissionParams{
				OrderID: ord.ID, OrderNumber: ord.OrderNumber, SourceAgentID: attr.agentID,
				BeneficiaryAgentID: agent.ID, CommissionType: kind, RateBps: rate - childRate,
				BaseAmountChfCents: base, CommissionChfCents: budgetBase - childBase,
				CommissionHkdMinor: budgetHKD - childHKD, Status: "pending",
			})
			if err != nil {
				return fmt.Errorf("record agent %d commission: %w", agent.ID, err)
			}
		}
		childRate, childBase, childHKD = rate, budgetBase, budgetHKD
	}
	return nil
}

// commissionInHKD applies the frozen rate and commission percentage with one half-up rounding.
func commissionInHKD(netMinor int64, ord sqlcgen.Order, rateBPS int32) int64 {
	numerator := big.NewInt(netMinor)
	numerator.Mul(numerator, big.NewInt(ord.HkdExchangeRatePpm))
	numerator.Mul(numerator, big.NewInt(int64(rateBPS)))
	denominator := big.NewInt(ord.ExchangeRatePpm)
	denominator.Mul(denominator, big.NewInt(pricing.BPSScale))
	half := new(big.Int).Rsh(denominator, 1)
	numerator.Add(numerator, half)
	return numerator.Quo(numerator, denominator).Int64()
}

func (s *Service) resolveSalesAttribution(ctx context.Context, q *sqlcgen.Queries, in CreateOrderInput, attr customerAgentAttribution) (string, error) {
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
		return "", fmt.Errorf("%w: sales channel is unavailable", ErrInvalidInput)
	}
	if err != nil {
		return "", fmt.Errorf("lookup checkout channel: %w", err)
	}
	return channel, nil
}
