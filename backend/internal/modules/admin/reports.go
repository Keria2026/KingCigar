package admin

import (
	"context"
	"fmt"
	"net/http"
	"time"

	"github.com/danielgtaylor/huma/v2"
	"github.com/jackc/pgx/v5"
	"github.com/king-cigar/backend/internal/sqlcgen"
)

// OperatingReportInput selects the calendar period containing the Shanghai date.
type OperatingReportInput struct {
	Period string `query:"period" enum:"day,week,month" default:"day"`
	Date   string `query:"date" format:"date"`
	Locale string `query:"locale" enum:"zh,en" default:"zh"`
}

// OperatingTotals summarizes settled orders and customer acquisition. All amounts are HKD cents.
type OperatingTotals struct {
	Sales          int64 `json:"sales"`
	Profit         int64 `json:"profit"`
	PlacedOrders   int64 `json:"placed_orders"`
	Orders         int64 `json:"orders"`
	Buyers         int64 `json:"buyers"`
	RepeatBuyers   int64 `json:"repeat_buyers"`
	NewCustomers   int64 `json:"new_customers"`
	AgentOrders    int64 `json:"agent_orders"`
	ActiveAgents   int64 `json:"active_agents"`
	AgentSales     int64 `json:"agent_sales"`
	Commission     int64 `json:"commission"`
	RefundOpened   int64 `json:"refund_opened"`
	RefundAbsorbed int64 `json:"refund_absorbed"`
	RefundOffset   int64 `json:"refund_offset"`
	RefundPending  int64 `json:"refund_pending"`
}

// OperatingPoint represents one observed hourly or daily interval.
type OperatingPoint struct {
	At     time.Time `json:"at"`
	Sales  int64     `json:"sales"`
	Profit int64     `json:"profit"`
	Orders int64     `json:"orders"`
}

// OperatingAgent attributes each sale once to its originating agent.
type OperatingAgent struct {
	DisplayName string `json:"display_name"`
	AgentCode   string `json:"agent_code"`
	Orders      int64  `json:"orders"`
	Sales       int64  `json:"sales"`
	Commission  int64  `json:"commission" doc:"Total distribution commission across the originating agent's orders"`
}

// OperatingTurnover ranks unit sales against mean opening and closing available inventory.
type OperatingTurnover struct {
	Kind      string `json:"kind" enum:"brand,sku"`
	Code      string `json:"code"`
	Title     string `json:"title"`
	Units     int64  `json:"units"`
	Opening   int64  `json:"opening"`
	Closing   int64  `json:"closing"`
	Estimated bool   `json:"estimated"`
	RateBps   int64  `json:"rate_bps"`
	HighRank  int64  `json:"high_rank"`
	LowRank   int64  `json:"low_rank"`
}

// OperatingReport holds one consistent read of the selected and comparison periods.
type OperatingReport struct {
	Start      time.Time           `json:"start"`
	End        time.Time           `json:"end" doc:"Exclusive observed end"`
	PriorStart time.Time           `json:"prior_start"`
	PriorEnd   time.Time           `json:"prior_end"`
	Current    OperatingTotals     `json:"current"`
	Prior      OperatingTotals     `json:"prior"`
	Trend      []OperatingPoint    `json:"trend" nullable:"false"`
	PriorTrend []OperatingPoint    `json:"prior_trend" nullable:"false"`
	Agents     []OperatingAgent    `json:"agents" nullable:"false"`
	Turnover   []OperatingTurnover `json:"turnover" nullable:"false"`
}

type reportWindow struct {
	start, end, priorStart, priorEnd time.Time
	step                             time.Duration
}

func operatingWindow(period, date string, now time.Time) (reportWindow, error) {
	zone := time.FixedZone("UTC+8", 8*3600)
	now = now.In(zone)
	if date == "" {
		date = now.Format(time.DateOnly)
	}
	day, err := time.ParseInLocation(time.DateOnly, date, zone)
	if err != nil || day.After(now) {
		return reportWindow{}, fmt.Errorf("请选择今天或更早的有效日期 / Select today or an earlier date")
	}
	w := reportWindow{start: day, step: 24 * time.Hour}
	switch period {
	case "day":
		w.end = day.AddDate(0, 0, 1)
		w.priorStart = day.AddDate(0, 0, -1)
		w.step = time.Hour
	case "week":
		w.start = day.AddDate(0, 0, -(int(day.Weekday())+6)%7)
		w.end = w.start.AddDate(0, 0, 7)
		w.priorStart = w.start.AddDate(0, 0, -7)
	case "month":
		w.start = day.AddDate(0, 0, 1-day.Day())
		w.end = w.start.AddDate(0, 1, 0)
		w.priorStart = w.start.AddDate(0, -1, 0)
	default:
		return reportWindow{}, fmt.Errorf("invalid reporting period")
	}
	w.priorEnd = w.start
	if now.Before(w.end) {
		w.end = now
		candidate := w.priorStart.Add(now.Sub(w.start))
		if candidate.Before(w.priorEnd) {
			w.priorEnd = candidate
		}
	}
	return w, nil
}

type operatingReportResponse struct{ Body OperatingReport }

func (h *Handler) registerOperatingReport(api huma.API) {
	huma.Register(api, huma.Operation{OperationID: "get-operating-report", Method: http.MethodGet, Path: "/v1/admin/reports/operations", Summary: "Read the daily, weekly or monthly operating report", Tags: []string{"Admin"}}, h.operatingReport)
}

func (h *Handler) operatingReport(ctx context.Context, in *OperatingReportInput) (*operatingReportResponse, error) {
	w, err := operatingWindow(in.Period, in.Date, time.Now())
	if err != nil {
		return nil, huma.Error400BadRequest(err.Error())
	}
	report, err := h.svc.readOperatingReport(ctx, w, in.Locale)
	if err != nil {
		h.logError(ctx, "read operating report", err)
		return nil, huma.Error500InternalServerError("Unable to load operating report")
	}
	return &operatingReportResponse{Body: report}, nil
}

func (s *Service) readOperatingReport(ctx context.Context, w reportWindow, locale string) (OperatingReport, error) {
	if s.pool == nil {
		return OperatingReport{}, fmt.Errorf("report database is unavailable")
	}
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return OperatingReport{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()
	q := sqlcgen.New(tx)
	report := OperatingReport{Start: w.start, End: w.end, PriorStart: w.priorStart, PriorEnd: w.priorEnd, Trend: []OperatingPoint{}, Agents: []OperatingAgent{}, Turnover: []OperatingTurnover{}}
	current, err := q.GetOperatingTotals(ctx, sqlcgen.GetOperatingTotalsParams{StartAt: w.start, EndAt: w.end})
	if err != nil {
		return OperatingReport{}, err
	}
	prior, err := q.GetOperatingTotals(ctx, sqlcgen.GetOperatingTotalsParams{StartAt: w.priorStart, EndAt: w.priorEnd})
	if err != nil {
		return OperatingReport{}, err
	}
	report.Current = OperatingTotals(current)
	report.Prior = OperatingTotals(prior)
	// Only expenses explicitly borne by the platform reduce profit, on their approval date.
	report.Current.Profit -= report.Current.RefundAbsorbed
	report.Prior.Profit -= report.Prior.RefundAbsorbed
	report.Trend, err = operatingTrend(ctx, q, w.start, w.end, w.step)
	if err != nil {
		return OperatingReport{}, err
	}
	report.PriorTrend, err = operatingTrend(ctx, q, w.priorStart, w.priorEnd, w.step)
	if err != nil {
		return OperatingReport{}, err
	}
	agents, err := q.ListOperatingAgents(ctx, sqlcgen.ListOperatingAgentsParams{StartAt: w.start, EndAt: w.end})
	if err != nil {
		return OperatingReport{}, err
	}
	for _, r := range agents {
		report.Agents = append(report.Agents, OperatingAgent(r))
	}
	ranks, err := q.ListOperatingTurnover(ctx, sqlcgen.ListOperatingTurnoverParams{StartAt: w.start, EndAt: w.end, Locale: locale})
	if err != nil {
		return OperatingReport{}, err
	}
	for _, r := range ranks {
		report.Turnover = append(report.Turnover, OperatingTurnover(r))
	}
	return report, tx.Commit(ctx)
}

func operatingTrend(ctx context.Context, q *sqlcgen.Queries, start, end time.Time, step time.Duration) ([]OperatingPoint, error) {
	trend := []OperatingPoint{}
	points, err := q.ListOperatingTrend(ctx, sqlcgen.ListOperatingTrendParams{StartAt: start, EndAt: end, BucketSeconds: int64(step / time.Second)})
	if err != nil {
		return nil, err
	}
	for d := start; d.Before(end); d = d.Add(step) {
		trend = append(trend, OperatingPoint{At: d})
	}
	for _, p := range points {
		trend[p.Slot].Sales = p.Sales
		trend[p.Slot].Profit = p.Profit
		trend[p.Slot].Orders = p.Orders
	}
	return trend, nil
}
