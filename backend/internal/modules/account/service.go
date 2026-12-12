// Package account manages storefront customer email+password authentication, saved Haitao addresses, linked orders, and returns.
package account

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/king-cigar/backend/internal/modules/order"
	"github.com/king-cigar/backend/internal/platform/auth"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

var (
	// ErrInvalidCredentials indicates email or password verification failed.
	ErrInvalidCredentials = errors.New("invalid email or password")
	// ErrEmailTaken indicates an account with a password already exists for this email.
	ErrEmailTaken = errors.New("customer email already registered")
	// ErrInvalidInput indicates request validation failed.
	ErrInvalidInput = errors.New("invalid customer account input")
	// ErrNotFound indicates the target customer or order does not exist.
	ErrNotFound = errors.New("account resource not found")
	// ErrConflict indicates an invalid return state or duplicate constraint.
	ErrConflict = errors.New("return request conflict")
)

// CustomerProfile exposes public customer identity and default Haitao shipping address without password hashes.
type CustomerProfile struct {
	ID                  int64     `json:"id" doc:"Customer ID"`
	Email               string    `json:"email" doc:"Customer email"`
	FullName            string    `json:"full_name" doc:"Customer full name"`
	Phone               string    `json:"phone" doc:"Mobile phone"`
	DefaultCountry      string    `json:"default_country" doc:"Default ISO-3166-1 alpha-2 country"`
	DefaultState        string    `json:"default_state" doc:"Default province/state"`
	DefaultCity         string    `json:"default_city" doc:"Default city"`
	DefaultAddressLine1 string    `json:"default_address_line1" doc:"Default street address"`
	DefaultPostalCode   string    `json:"default_postal_code" doc:"Default postal code"`
	ReferredByCode      string    `json:"referred_by_code" doc:"Permanently bound partner referral code"`
	MarketingOptIn      bool      `json:"marketing_opt_in" doc:"Marketing preference"`
	CreatedAt           time.Time `json:"created_at" doc:"Creation UTC timestamp"`
}

// AuthResult contains a signed bearer token and the authenticated customer profile.
type AuthResult struct {
	Token    string          `json:"token" doc:"Signed customer Bearer token"`
	Customer CustomerProfile `json:"customer" doc:"Customer account profile"`
}

// RegisterInput carries customer sign-up fields and optional partner referral tracking code.
type RegisterInput struct {
	VerificationCode string `json:"verification_code" minLength:"6" maxLength:"6" pattern:"^[0-9]{6}$" doc:"Six-digit code from the verification email"`
	Email            string `json:"email" format:"email" doc:"Login email"`
	Password         string `json:"password" minLength:"6" maxLength:"72" doc:"Account password"`
	FullName         string `json:"full_name" minLength:"2" maxLength:"120" doc:"Customer name"`
	Phone            string `json:"phone" maxLength:"32" doc:"Mobile phone (+86 ...)"`
	ReferralCode     string `json:"referral_code" maxLength:"40" doc:"Optional partner ?ref= code for permanent attribution"`
}

// LoginInput carries email and password credentials.
type LoginInput struct {
	Email    string `json:"email" format:"email" doc:"Login email"`
	Password string `json:"password" minLength:"1" maxLength:"72" doc:"Account password"`
}

// UpdateProfileInput updates default shipping address and contact details.
type UpdateProfileInput struct {
	FullName            string `json:"full_name" minLength:"2" maxLength:"120" doc:"Customer full name"`
	Phone               string `json:"phone" maxLength:"32" doc:"Mobile phone"`
	DefaultCountry      string `json:"default_country" minLength:"2" maxLength:"2" default:"CN" doc:"ISO-3166-1 alpha-2 country"`
	DefaultState        string `json:"default_state" maxLength:"80" doc:"Province/state"`
	DefaultCity         string `json:"default_city" maxLength:"80" doc:"City"`
	DefaultAddressLine1 string `json:"default_address_line1" maxLength:"200" doc:"Street address"`
	DefaultPostalCode   string `json:"default_postal_code" maxLength:"32" doc:"Postal code"`
	MarketingOptIn      bool   `json:"marketing_opt_in" doc:"Receive new arrival updates"`
}

// ReturnRequestSummary represents one customer return or exchange ticket.
type ReturnRequestSummary struct {
	ReplacementCarrier  string    `json:"replacement_carrier"`
	ReplacementTracking string    `json:"replacement_tracking"`
	ID                  int64     `json:"id" doc:"Return ticket ID"`
	ReturnNumber        string    `json:"return_number" doc:"Public RMA reference"`
	OrderNumber         string    `json:"order_number" doc:"Order reference"`
	ReturnType          string    `json:"return_type" doc:"refund or exchange"`
	Reason              string    `json:"reason" doc:"Customer return reason"`
	Status              string    `json:"status" doc:"requested, approved, completed, or rejected"`
	RefundMinor         int64     `json:"refund_minor" doc:"Requested refund amount in minor units"`
	Currency            string    `json:"currency" doc:"ISO-4217 currency"`
	AdminNote           string    `json:"admin_note" doc:"Operator response note"`
	CreatedAt           time.Time `json:"created_at" doc:"Creation UTC timestamp"`
}

// CreateReturnInput submits an after-sales refund or exchange request for an owned order.
type CreateReturnInput struct {
	ReturnType string `json:"return_type" enum:"refund,exchange" default:"refund" doc:"Requested resolution type"`
	Reason     string `json:"reason" minLength:"4" maxLength:"500" doc:"Detailed reason"`
}

// CustomerOrdersResult bundles linked order details and after-sales return tickets.
type CustomerOrdersResult struct {
	OrdersCount      int64                  `json:"orders_count"`
	ReturnOrderCount int64                  `json:"return_order_count"`
	LifetimeHKDMinor int64                  `json:"lifetime_hkd_minor"`
	Orders           []order.Detail         `json:"orders" nullable:"false" doc:"Customer linked orders"`
	Returns          []ReturnRequestSummary `json:"returns" nullable:"false" doc:"Associated return/exchange requests"`
}

// Service implements storefront member authentication, order linking, and return submission.
type Service struct {
	pool    *pgxpool.Pool
	authMgr *auth.Manager
	mailer  *verificationMailer
}

// NewService constructs an account Service.
func NewService(pool *pgxpool.Pool, authMgr *auth.Manager) *Service {
	return &Service{
		pool:    pool,
		authMgr: authMgr,
	}
}

// Register creates or claims a customer record, hashes the password, binds referral & past orders, and issues a JWT.
func (s *Service) Register(ctx context.Context, in RegisterInput) (AuthResult, error) {
	if s.pool == nil || s.authMgr == nil {
		return AuthResult{}, ErrNotFound
	}
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if email == "" || !strings.Contains(email, "@") || len(in.Password) < 6 {
		return AuthResult{}, ErrInvalidInput
	}

	if err := s.checkVerificationCode(ctx, email, in.VerificationCode); err != nil {
		return AuthResult{}, err
	}

	hash, err := auth.HashPassword(in.Password)
	if err != nil {
		return AuthResult{}, fmt.Errorf("%w: %w", ErrInvalidInput, err)
	}

	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return AuthResult{}, fmt.Errorf("begin register tx: %w", err)
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	qtx := sqlcgen.New(tx)
	if err := qtx.LockCustomerRegistration(ctx, email); err != nil {
		return AuthResult{}, fmt.Errorf("lock customer registration: %w", err)
	}
	existing, err := qtx.GetCustomerByEmail(ctx, email)
	if err == nil && (!existing.IsActive || existing.PasswordHash != "") {
		return AuthResult{}, ErrEmailTaken
	}
	if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return AuthResult{}, fmt.Errorf("check existing customer: %w", err)
	}

	var agentID *int64
	var refCode string
	if cleanedRef := strings.ToUpper(strings.TrimSpace(in.ReferralCode)); cleanedRef != "" {
		if ag, agErr := qtx.GetAgentByCode(ctx, cleanedRef); agErr == nil && ag.Status == "active" {
			id := ag.ID
			agentID = &id
			refCode = ag.AgentCode
		}
	}

	cust, err := qtx.UpsertCustomerAccount(ctx, sqlcgen.UpsertCustomerAccountParams{
		Email:           email,
		PasswordHash:    hash,
		FullName:        strings.TrimSpace(in.FullName),
		Phone:           strings.TrimSpace(in.Phone),
		AssignedAgentID: agentID,
		ReferredByCode:  refCode,
	})
	if errors.Is(err, pgx.ErrNoRows) {
		return AuthResult{}, ErrEmailTaken
	}
	if err != nil {
		return AuthResult{}, fmt.Errorf("upsert registered customer: %w", err)
	}

	if err := qtx.BindOrdersByEmailToCustomer(ctx, sqlcgen.BindOrdersByEmailToCustomerParams{
		CustomerID: &cust.ID,
		Email:      cust.Email,
	}); err != nil {
		return AuthResult{}, fmt.Errorf("link historical orders: %w", err)
	}

	if err := qtx.DeleteEmailVerification(ctx, email); err != nil {
		return AuthResult{}, fmt.Errorf("consume verification code: %w", err)
	}

	if err := tx.Commit(ctx); err != nil {
		return AuthResult{}, fmt.Errorf("commit register tx: %w", err)
	}

	token, err := s.issueCustomerToken(cust)
	if err != nil {
		return AuthResult{}, err
	}
	return AuthResult{
		Token:    token,
		Customer: mapCustomerProfile(cust),
	}, nil
}

// Login authenticates a storefront member via email + password and links any unlinked orders matching email.
func (s *Service) Login(ctx context.Context, in LoginInput) (AuthResult, error) {
	if s.pool == nil || s.authMgr == nil {
		return AuthResult{}, ErrNotFound
	}
	email := strings.ToLower(strings.TrimSpace(in.Email))
	if email == "" || in.Password == "" {
		return AuthResult{}, ErrInvalidCredentials
	}

	queries := sqlcgen.New(s.pool)
	cust, err := queries.GetCustomerByEmail(ctx, email)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return AuthResult{}, ErrInvalidCredentials
		}
		return AuthResult{}, fmt.Errorf("lookup customer login: %w", err)
	}
	if !cust.IsActive || cust.PasswordHash == "" || !auth.VerifyPassword(in.Password, cust.PasswordHash) {
		return AuthResult{}, ErrInvalidCredentials
	}

	_ = queries.BindOrdersByEmailToCustomer(ctx, sqlcgen.BindOrdersByEmailToCustomerParams{
		CustomerID: &cust.ID,
		Email:      cust.Email,
	})

	token, err := s.issueCustomerToken(cust)
	if err != nil {
		return AuthResult{}, err
	}
	return AuthResult{
		Token:    token,
		Customer: mapCustomerProfile(cust),
	}, nil
}

// GetProfile loads the authenticated customer profile.
func (s *Service) GetProfile(ctx context.Context, customerID int64) (CustomerProfile, error) {
	if s.pool == nil {
		return CustomerProfile{}, ErrNotFound
	}
	queries := sqlcgen.New(s.pool)
	cust, err := queries.GetCustomerByID(ctx, customerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CustomerProfile{}, ErrNotFound
		}
		return CustomerProfile{}, fmt.Errorf("load customer %d: %w", customerID, err)
	}
	if !cust.IsActive {
		return CustomerProfile{}, ErrInvalidCredentials
	}
	return mapCustomerProfile(cust), nil
}

// UpdateProfile updates the customer's saved name, +86 contact phone, and Haitao shipping address.
func (s *Service) UpdateProfile(ctx context.Context, customerID int64, in UpdateProfileInput) (CustomerProfile, error) {
	if s.pool == nil {
		return CustomerProfile{}, ErrNotFound
	}
	queries := sqlcgen.New(s.pool)
	cust, err := queries.UpdateCustomerProfile(ctx, sqlcgen.UpdateCustomerProfileParams{
		FullName:            strings.TrimSpace(in.FullName),
		Phone:               strings.TrimSpace(in.Phone),
		DefaultCountry:      strings.ToUpper(strings.TrimSpace(in.DefaultCountry)),
		DefaultState:        strings.TrimSpace(in.DefaultState),
		DefaultCity:         strings.TrimSpace(in.DefaultCity),
		DefaultAddressLine1: strings.TrimSpace(in.DefaultAddressLine1),
		DefaultPostalCode:   strings.TrimSpace(in.DefaultPostalCode),
		MarketingOptIn:      in.MarketingOptIn,
		ID:                  customerID,
	})
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CustomerProfile{}, ErrInvalidCredentials
		}
		return CustomerProfile{}, fmt.Errorf("update customer %d: %w", customerID, err)
	}
	return mapCustomerProfile(cust), nil
}

// ListOrders returns all historical and recent orders plus associated RMA tickets for the authenticated customer.
func (s *Service) ListOrders(ctx context.Context, customerID int64, limit, offset int32, withReturns bool) (CustomerOrdersResult, error) {
	if s.pool == nil {
		return CustomerOrdersResult{
			Orders:  make([]order.Detail, 0),
			Returns: make([]ReturnRequestSummary, 0),
		}, nil
	}

	queries := sqlcgen.New(s.pool)
	cust, err := queries.GetCustomerByID(ctx, customerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return CustomerOrdersResult{}, ErrNotFound
		}
		return CustomerOrdersResult{}, fmt.Errorf("load customer %d: %w", customerID, err)
	}

	if !cust.IsActive {
		return CustomerOrdersResult{}, ErrInvalidCredentials
	}
	stats, err := queries.GetCustomerSalesSummary(ctx, cust.ID)
	if err != nil {
		return CustomerOrdersResult{}, fmt.Errorf("customer order totals: %w", err)
	}
	rows, err := queries.ListCustomerOrders(ctx, sqlcgen.ListCustomerOrdersParams{
		RowOffset: offset, RowLimit: limit, WithReturns: withReturns,
		CustomerID: &cust.ID,
		Email:      cust.Email,
	})
	if err != nil {
		return CustomerOrdersResult{}, fmt.Errorf("list customer orders: %w", err)
	}

	details := make([]order.Detail, 0, len(rows))
	orderIDs := make([]int64, 0, len(rows))
	for _, ord := range rows {
		orderIDs = append(orderIDs, ord.ID)
		items, itemErr := queries.ListOrderItemsByOrderID(ctx, ord.ID)
		if itemErr != nil {
			return CustomerOrdersResult{}, fmt.Errorf("list items for order %d: %w", ord.ID, itemErr)
		}
		details = append(details, order.MapOrderDetail(ord, items))
	}

	returnsOut := make([]ReturnRequestSummary, 0)
	if len(orderIDs) > 0 {
		retRows, retErr := queries.ListReturnsByOrderIDs(ctx, orderIDs)
		if retErr != nil {
			return CustomerOrdersResult{}, fmt.Errorf("list customer returns: %w", retErr)
		}
		for _, r := range retRows {
			returnsOut = append(returnsOut, mapReturnSummary(r))
		}
	}

	return CustomerOrdersResult{
		OrdersCount: stats.OrdersCount, ReturnOrderCount: stats.ReturnOrderCount, LifetimeHKDMinor: stats.LifetimeHkdMinor,
		Orders:  details,
		Returns: returnsOut,
	}, nil
}

// RequestReturn submits an RMA refund or exchange request for an owned order.
func (s *Service) RequestReturn(ctx context.Context, customerID int64, orderNumber string, in CreateReturnInput) (ReturnRequestSummary, error) {
	if s.pool == nil {
		return ReturnRequestSummary{}, ErrNotFound
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return ReturnRequestSummary{}, fmt.Errorf("begin request return: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()
	queries := sqlcgen.New(tx)
	cust, err := queries.GetCustomerByID(ctx, customerID)
	if errors.Is(err, pgx.ErrNoRows) || (err == nil && !cust.IsActive) {
		return ReturnRequestSummary{}, ErrInvalidCredentials
	}
	if err != nil {
		return ReturnRequestSummary{}, fmt.Errorf("find customer for return: %w", err)
	}

	ord, err := queries.GetOrderByNumberForUpdate(ctx, strings.TrimSpace(orderNumber))
	if errors.Is(err, pgx.ErrNoRows) {
		return ReturnRequestSummary{}, ErrNotFound
	}
	if err != nil {
		return ReturnRequestSummary{}, fmt.Errorf("lock customer order: %w", err)
	}
	if ord.CustomerID == nil || *ord.CustomerID != customerID {
		return ReturnRequestSummary{}, ErrNotFound
	}
	exists, err := queries.HasOpenOrCompletedReturn(ctx, ord.ID)
	if err != nil {
		return ReturnRequestSummary{}, fmt.Errorf("check existing return: %w", err)
	}
	if exists {
		return ReturnRequestSummary{}, fmt.Errorf("%w: order already has a return request", ErrConflict)
	}

	switch ord.Status {
	case order.StatusPaid, order.StatusProcessing, order.StatusShipped, order.StatusDelivered:
	default:
		return ReturnRequestSummary{}, fmt.Errorf("%w: order in status %s cannot request return", ErrConflict, ord.Status)
	}

	buf := make([]byte, 3)
	if _, rErr := rand.Read(buf); rErr != nil {
		return ReturnRequestSummary{}, rErr
	}
	retNum := fmt.Sprintf("RMA-%s-%s", time.Now().UTC().Format("20060102"), strings.ToUpper(hex.EncodeToString(buf)))

	var refund int64
	if in.ReturnType != "exchange" {
		refund = ord.TotalMinor
	}
	row, err := queries.InsertOrderReturn(ctx, sqlcgen.InsertOrderReturnParams{
		ReturnNumber:  retNum,
		OrderID:       ord.ID,
		OrderNumber:   ord.OrderNumber,
		CustomerEmail: ord.CustomerEmail,
		ReturnType:    in.ReturnType,
		Reason:        strings.TrimSpace(in.Reason),
		RefundMinor:   refund,
		Currency:      strings.TrimSpace(ord.DisplayCurrency),
		RestockItems:  false,
	})
	if err != nil {
		return ReturnRequestSummary{}, fmt.Errorf("create order return: %w", err)
	}
	if err := tx.Commit(ctx); err != nil {
		return ReturnRequestSummary{}, fmt.Errorf("commit return request: %w", err)
	}
	return mapReturnSummary(row), nil
}

func (s *Service) issueCustomerToken(cust sqlcgen.Customer) (string, error) {
	name := cust.FullName
	if name == "" {
		name = cust.Email
	}
	return s.authMgr.IssueToken(auth.Claims{
		Subject:   cust.ID,
		Role:      auth.RoleCustomer,
		Email:     cust.Email,
		Name:      name,
		AgentCode: cust.ReferredByCode,
	})
}

func mapCustomerProfile(c sqlcgen.Customer) CustomerProfile {
	return CustomerProfile{
		ID:                  c.ID,
		Email:               c.Email,
		FullName:            c.FullName,
		Phone:               c.Phone,
		DefaultCountry:      strings.TrimSpace(c.DefaultCountry),
		DefaultState:        c.DefaultState,
		DefaultCity:         c.DefaultCity,
		DefaultAddressLine1: c.DefaultAddressLine1,
		DefaultPostalCode:   c.DefaultPostalCode,
		ReferredByCode:      c.ReferredByCode,
		MarketingOptIn:      c.MarketingOptIn,
		CreatedAt:           c.CreatedAt.UTC(),
	}
}

func mapReturnSummary(r sqlcgen.OrderReturn) ReturnRequestSummary {
	return ReturnRequestSummary{
		ID:                 r.ID,
		ReturnNumber:       r.ReturnNumber,
		OrderNumber:        r.OrderNumber,
		ReturnType:         r.ReturnType,
		Reason:             r.Reason,
		Status:             r.Status,
		RefundMinor:        r.RefundMinor,
		ReplacementCarrier: r.ReplacementCarrier, ReplacementTracking: r.ReplacementTracking,
		Currency:  strings.TrimSpace(r.Currency),
		AdminNote: r.AdminNote,
		CreatedAt: r.CreatedAt.UTC(),
	}
}
