import type { components } from "@repo/api-client";
import { GlassButtonGroup, GlassButtonGroupItem, GlassTabs } from "@repo/liquid-glass";
import { formatMinorAmount } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import { useState } from "react";
import { PeriodPicker } from "../../components/ui/period-picker";
import { adminApiClient } from "../../lib/api";
import {
  type ReportPeriod as Period,
  periodStart,
  shanghaiDay,
  shiftPeriod,
} from "../../lib/report-dates";
import { useAdminLang } from "../layout/admin-shell";
import { QueryResult } from "../operations/query-result";
import { ReportTrend } from "./report-trend";
import "./reports.css";

type Report = components["schemas"]["OperatingReport"];
function difference(value: number, prior: number, money: boolean, zh: boolean) {
  if (value === prior) return zh ? "持平" : "Unchanged";
  if (prior > 0)
    return new Intl.NumberFormat(zh ? "zh" : "en", {
      style: "percent",
      maximumFractionDigits: 1,
      signDisplay: "always",
    }).format((value - prior) / prior);
  const delta = value - prior;
  return `${delta > 0 ? "+" : ""}${money ? formatMinorAmount(delta, "HKD", zh ? "zh" : "en") : delta}`;
}
function Turnover({ data, zh }: { data: Report["turnover"]; zh: boolean }) {
  const [kind, setKind] = useState<"brand" | "sku">("brand");
  const [ranking, setRanking] = useState<"fast" | "slow">("fast");
  const high = ranking === "fast";
  const rows = data
    .filter((r) => r.kind === kind && (high ? r.high_rank <= 5 && r.units > 0 : r.low_rank <= 5))
    .sort((a, b) => (high ? a.high_rank - b.high_rank : a.low_rank - b.low_rank));
  return (
    <section className="report-panel">
      <div className="report-section-head">
        <h2>{zh ? "库存周转" : "Inventory turnover"}</h2>
        <GlassTabs
          aria-label={zh ? "排名对象" : "Rank by"}
          size="sm"
          value={kind}
          onValueChange={setKind}
          options={[
            { value: "brand", label: zh ? "品牌" : "Brand" },
            { value: "sku", label: "SKU" },
          ]}
        />
      </div>
      <div className="my-3">
        <GlassTabs
          aria-label={zh ? "周转速度" : "Turnover speed"}
          size="sm"
          value={ranking}
          onValueChange={setRanking}
          options={[
            { value: "fast", label: zh ? "高周转" : "Fast moving" },
            { value: "slow", label: zh ? "低周转" : "Slow moving" },
          ]}
        />
      </div>
      <div className="report-scroll">
        <table>
          <thead>
            <tr>
              {[
                kind === "sku" ? "SKU" : zh ? "品牌" : "Brand",
                zh ? "销量" : "Sold",
                zh ? "平均库存" : "Avg. stock",
                zh ? "周转次数" : "Turns",
              ].map((label) => (
                <th key={label}>{label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code}>
                <td>
                  <strong>{r.title}</strong>
                  {kind === "sku" && <small>{r.code}</small>}
                </td>
                <td>{r.units}</td>
                <td>
                  {(r.opening + r.closing) / 2}
                  {r.estimated ? "*" : ""}
                </td>
                <td>
                  <b>
                    {(r.rate_bps / 10000).toLocaleString(zh ? "zh" : "en", {
                      maximumFractionDigits: 4,
                    })}
                    ×
                  </b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && (
        <p className="report-empty">
          {zh ? "本期没有符合条件的排名。" : "No eligible rankings for this period."}
        </p>
      )}
      <p className="report-foot">
        {zh
          ? "按销量 ÷ 平均可售库存排名，最多展示 5 项。"
          : "Top 5 by units sold ÷ mean available inventory."}{" "}
        {rows.some((r) => r.estimated) &&
          (zh
            ? "* 早期库存或目录归属按现有记录估算。"
            : "* Earlier inventory or classifications are estimated from available records.")}
      </p>
    </section>
  );
}

function ReportBody({ r, period, zh }: { r: Report; period: Period; zh: boolean }) {
  const c = r.current,
    p = r.prior;
  const money = (v: number) => formatMinorAmount(v, "HKD", zh ? "zh" : "en");
  const compare = (n: number, old: number, m = false) => (
    <small className="report-diff">
      {zh ? "较上期" : "vs prior"} <b data-sign={Math.sign(n - old)}>{difference(n, old, m, zh)}</b>
    </small>
  );
  return (
    <>
      <div className="report-range">
        {shanghaiDay(new Date(r.start))} — {shanghaiDay(new Date(Date.parse(r.end) - 1))}
        <span>UTC+8 · HKD</span>
      </div>
      <dl className="report-totals">
        {(
          [
            [zh ? "销售金额" : "Sales", c.sales, p.sales, true],
            [zh ? "经营利润" : "Operating profit", c.profit, p.profit, true],
            [zh ? "成交订单" : "Paid orders", c.orders, p.orders, false],
            [zh ? "成交客户" : "Paying customers", c.buyers, p.buyers, false],
          ] as const
        ).map(([label, n, old, m]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{m ? money(n) : n.toLocaleString()}</dd>
            {compare(n, old, m)}
          </div>
        ))}
      </dl>
      <div className="report-main">
        <ReportTrend
          key={r.start + period}
          points={r.trend}
          prior={r.prior_trend}
          hourly={period === "day"}
          zh={zh}
        />
        <section className="report-customers">
          <h2>{zh ? "客户与订单" : "Customers & orders"}</h2>
          <dl>
            {(
              [
                [zh ? "下单总数" : "Orders placed", c.placed_orders, p.placed_orders],
                [zh ? "新增客户" : "New customers", c.new_customers, p.new_customers],
                [zh ? "老客复购人数" : "Returning buyers", c.repeat_buyers, p.repeat_buyers],
              ] as const
            ).map(([label, n, old]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{n.toLocaleString()}</dd>
                {compare(n, old)}
              </div>
            ))}
          </dl>
        </section>
      </div>
      <div className="report-detail">
        <section className="report-panel">
          <div className="report-section-head">
            <h2>{zh ? "代理分销" : "Agent distribution"}</h2>
            <span className="report-muted">
              {c.active_agents} {zh ? "位成交代理" : "selling agents"}
            </span>
          </div>
          <dl className="report-agent-figures">
            <div>
              <dt>{zh ? "分销销售额" : "Agent sales"}</dt>
              <dd>{money(c.agent_sales)}</dd>
            </div>
            <div>
              <dt>{zh ? "分销订单" : "Agent orders"}</dt>
              <dd>{c.agent_orders}</dd>
            </div>
            <div>
              <dt>{zh ? "全链佣金" : "Chain commission"}</dt>
              <dd>{money(c.commission)}</dd>
            </div>
          </dl>
          <div className="report-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    zh ? "成交代理" : "Selling agent",
                    zh ? "订单" : "Orders",
                    zh ? "销售额" : "Sales",
                    zh ? "全链佣金" : "Commission",
                  ].map((l) => (
                    <th key={l}>{l}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.agents.map((a) => (
                  <tr key={a.agent_code}>
                    <td>
                      <strong>{a.display_name}</strong>
                      <small>{a.agent_code}</small>
                    </td>
                    <td>{a.orders}</td>
                    <td>{money(a.sales)}</td>
                    <td>{money(a.commission)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.agents.length === 0 && (
            <p className="report-empty">
              {zh ? "本期暂无代理成交订单。" : "No agent sales in this period."}
            </p>
          )}
          <p className="report-foot">
            {zh
              ? "按成交销售额展示前 10 位，每笔订单归属一位成交代理。"
              : "Top 10 by sales. Each order is credited to its selling agent once."}
          </p>
        </section>
        <Turnover data={r.turnover} zh={zh} />
      </div>
      <section className="report-panel">
        <div className="report-section-head">
          <h2>{zh ? "退单佣金核对" : "Refunded commissions"}</h2>
          <span className="report-muted">{zh ? "按核对时间统计" : "By decision date"}</span>
        </div>
        <dl className="grid grid-cols-2 gap-4 py-3 sm:grid-cols-4">
          {[
            [zh ? "本期新增" : "Opened", money(c.refund_opened)],
            [zh ? "平台承担" : "Absorbed", money(c.refund_absorbed)],
            [zh ? "已确认抵扣" : "Offset", money(c.refund_offset)],
            [zh ? "期末待核对" : "Pending at close", money(c.refund_pending)],
          ].map(([label, value]) => (
            <div key={label}>
              <dt className="text-sm text-slate-600">{label}</dt>
              <dd className="mt-1 font-semibold text-lg tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <p className="report-foot">
          {zh
            ? "新增按退款日期归期。平台承担计入确认当期费用，抵扣冲减代理可结余额。期末待核对含往期未处理金额。"
            : "New items follow refund dates. Approval of a platform expense reduces profit in that period. Offsets reduce commission payable. Pending includes unresolved prior periods."}
        </p>
      </section>
      <details className="report-notes">
        <summary>
          <Info size={15} />
          {zh ? "统计口径与比较期间" : "Definitions & comparison period"}
        </summary>
        <p>
          {zh
            ? "按北京时间、订单创建时间归期，周一为一周起点。在途周期与上一周期相同进度比较，最长截至上期末。"
            : "Shanghai time, by order creation date. Weeks start Monday. In-progress periods compare with the equivalent elapsed time, capped at the prior period end."}{" "}
          {r.prior_start.slice(0, 16).replace("T", " ")} —{" "}
          {r.prior_end.slice(0, 16).replace("T", " ")}.
        </p>
        <p>
          {zh
            ? "销售额含运费，只计已支付、处理中、已发货和已送达订单，排除已退款订单。经营利润按港币结算额扣除运费、下单时商品成本、未取消的各级佣金和本期确认承担的退单佣金估算，未扣固定经营费用。"
            : "Sales include shipping on paid, processing, shipped and delivered orders. Profit deducts shipping, frozen product costs, non-cancelled commissions and approved refund expenses, before overhead."}
        </p>
        <p>
          {zh
            ? "下单总数含所有状态。新增客户按档案创建时间计数。成交客户按邮箱去重，老客指本期及本期开始前均有有效成交的客户。"
            : "Orders placed include all statuses. New customers are newly created profiles. Paying buyers are distinct by email. Returning buyers paid both before and during the period."}
        </p>
        <p>
          {zh
            ? "周转按 SKU 销售单位统计，平均库存取期初、期末可售库存的均值。销量按下单时品牌和 SKU 编码归类，库存按期初、期末各自的目录归属汇总。平均库存为零时不参与排名；有库存且零销量计入低周转。"
            : "Turnover uses SKU sales and mean available stock. Sales use the brand and code at checkout. Inventory uses the catalog at each boundary. Brand totals are aggregated before division. Zero average stock is excluded; unsold stocked items qualify for slow moving."}
        </p>
      </details>
    </>
  );
}
export function ReportsPage() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const today = shanghaiDay();
  const [period, setPeriod] = useState<Period>("day");
  const [date, setDate] = useState(today);
  const start = periodStart(date, period);
  const current = periodStart(today, period);
  const q = useQuery({
    queryKey: ["operating-report", period, start, lang],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/reports/operations", {
        params: { query: { date: start, period, locale: lang } },
      });
      if (!result.data)
        throw Error(
          result.error?.detail ?? (zh ? "经营报表加载失败" : "Unable to load operating report"),
        );
      return result.data;
    },
  });
  return (
    <section className="operating-report">
      <div className="report-heading">
        <h1>{zh ? "经营报表" : "Operating reports"}</h1>
        <div className="report-controls">
          <GlassTabs
            aria-label={zh ? "报表周期" : "Report period"}
            value={period}
            onValueChange={setPeriod}
            options={[
              { value: "day", label: zh ? "日报" : "Daily" },
              { value: "week", label: zh ? "周报" : "Weekly" },
              { value: "month", label: zh ? "月报" : "Monthly" },
            ]}
          />
          <div className="report-date-controls">
            <PeriodPicker
              label={zh ? "选择报表日期" : "Choose reporting period"}
              zh={zh}
              value={date}
              onChange={setDate}
              period={period}
              today={today}
            />
            <GlassButtonGroup
              aria-label={zh ? "切换报表期间" : "Navigate periods"}
              size="md"
              className="bg-white text-[#172d47]"
            >
              <GlassButtonGroupItem
                aria-label={zh ? "上一期" : "Previous period"}
                onClick={() => setDate(shiftPeriod(start, period, -1))}
              >
                <ChevronLeft />
              </GlassButtonGroupItem>
              <GlassButtonGroupItem
                aria-label={zh ? "下一期" : "Next period"}
                disabled={start >= current}
                onClick={() => setDate(shiftPeriod(start, period, 1))}
              >
                <ChevronRight />
              </GlassButtonGroupItem>
            </GlassButtonGroup>
          </div>
        </div>
      </div>
      <QueryResult query={q}>{(r) => <ReportBody r={r} period={period} zh={zh} />}</QueryResult>
    </section>
  );
}
