import type { components } from "@repo/api-client";
import { Button, formatMinorAmount } from "@repo/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { PeriodPicker } from "../../components/ui/period-picker";
import { adminApiClient } from "../../lib/api";
import { formatMinorToMajorInput, parseMajorToMinor } from "../../lib/money-input";
import { periodStart, shanghaiDay } from "../../lib/report-dates";
import { useAdminLang } from "../layout/admin-shell";
import { CommissionReviews } from "./commission-reviews";
import { QueryResult } from "./query-result";

type Payment = components["schemas"]["CommissionPayment"];

export function CommissionSettlementDialog({
  agent,
  name,
  writable,
  onClose,
}: {
  agent: number;
  name: string;
  writable: boolean;
  onClose: () => void;
}) {
  const { lang } = useAdminLang(),
    zh = lang === "zh";
  const today = shanghaiDay();
  const [start, setStart] = useState(""),
    [end, setEnd] = useState(today),
    [paid, setPaid] = useState(today),
    [amount, setAmount] = useState("");
  const [cursors, setCursors] = useState<number[]>([0]);
  const [review, setReview] = useState<Payment | null>(null);
  const [receipt, setReceipt] = useState(0);
  const client = useQueryClient();
  const fmt = (n: number) => formatMinorAmount(n, "HKD", lang);
  const t = (cn: string, en: string) => (zh ? cn : en);
  const statement = useQuery({
    queryKey: ["operations", "commission-statement", agent, start, end, cursors.at(-1)],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/agents/{id}/settlements", {
        params: {
          path: { id: agent },
          query: { start: start || undefined, end, before: cursors.at(-1) },
        },
      });
      if (!result.data)
        throw Error(result.error?.detail ?? t("无法读取结算单", "Unable to load statement"));
      return result.data;
    },
  });
  const payment = useMutation({
    mutationFn: async (body: Payment) => {
      const result = await adminApiClient.POST("/v1/admin/agents/{id}/settlements", {
        params: { path: { id: agent } },
        body,
      });
      if (!result.data) {
        if (result.response.status === 409) {
          setReview(null);
          await statement.refetch();
        }
        throw Error(result.error?.detail ?? t("登记失败，请重试", "Unable to record payment"));
      }
      return result.data;
    },
    onSuccess: async (data) => {
      setReview(null);
      setReceipt(data.id);
      setAmount("");
      setCursors([0]);
      await client.invalidateQueries({ queryKey: ["operations"] });
    },
  });
  const invalidRange = !!start && start > end;
  const amountMinor = parseMajorToMinor(amount);
  const dateField = (
    label: string,
    value: string,
    change: (value: string) => void,
    min?: string,
    max = today,
  ) => (
    <div className="grid gap-1 text-xs font-semibold">
      <span>{label}</span>
      <PeriodPicker
        label={label}
        zh={zh}
        value={value}
        today={today}
        min={min}
        max={max}
        onChange={(date) => {
          setReceipt(0);
          change(date);
        }}
      />
    </div>
  );
  return (
    <AdminDialog
      title={`${t("佣金结算", "Commission settlement")} · ${name}`}
      open
      size="lg"
      onClose={onClose}
    >
      <div className="space-y-5">
        <fieldset disabled={!!review || payment.isPending} className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="mr-2 font-bold">{t("结算周期", "Settlement period")}</h3>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setStart("");
                setEnd(today);
              }}
            >
              {t("全部未清", "All outstanding")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setStart(periodStart(today, "week"));
                setEnd(today);
              }}
            >
              {t("本周", "This week")}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => {
                setStart(periodStart(today, "month"));
                setEnd(today);
              }}
            >
              {t("本月", "This month")}
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {dateField(
              t("起始日（含）", "Start date (inclusive)"),
              start || statement.data?.start_day || "",
              setStart,
              undefined,
              end,
            )}
            {dateField(t("截止日（含）", "End date (inclusive)"), end, setEnd, start)}
          </div>
          <p className="text-xs text-slate-600">
            {t(
              "按佣金转为可结算的北京时间归期，同一周期可分多次登记付款。",
              "Periods use the date a commission became available in Shanghai time. A period can have multiple payments.",
            )}
          </p>
        </fieldset>
        {receipt > 0 && (
          <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">
            {t("付款已登记，结算单", "Payment recorded, receipt")} #{receipt}
          </p>
        )}
        <CommissionReviews
          key={agent}
          agentId={agent}
          writable={writable && !review && !payment.isPending}
        />
        <QueryResult query={statement}>
          {(s) => (
            <div className="space-y-5">
              <dl className="grid gap-3 rounded-xl border border-stone-200 bg-stone-50 p-4 sm:grid-cols-3">
                {[
                  [t("周期内待结", "Due in period"), fmt(s.period_balance)],
                  [t("全部未清余额", "Total outstanding"), fmt(s.outstanding)],
                  [t("最早未清日期", "Oldest unpaid date"), s.oldest || t("已清", "Clear")],
                ].map(([label, value]) => (
                  <div key={label}>
                    <dt className="text-xs text-slate-600">{label}</dt>
                    <dd className="mt-1 font-bold tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              {writable && (
                <div className="space-y-3">
                  {review ? (
                    <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm">
                      <p>
                        {t("请核对实际付款", "Confirm payment made")} · {name}
                      </p>
                      <p className="font-bold">
                        {review.paid_day} · {fmt(review.amount_minor)}
                      </p>
                      <p>
                        {t("结算周期", "Period")} {review.start_day} — {review.end_day} ·{" "}
                        {t("本期剩余", "Period balance after payment")}{" "}
                        {fmt(review.expected_balance - review.amount_minor)}
                      </p>
                      <div className="flex gap-2">
                        <Button
                          disabled={payment.isPending}
                          variant="primary"
                          onClick={() => payment.mutate(review)}
                        >
                          {payment.isPending
                            ? t("登记中…", "Recording…")
                            : t("确认已付款", "Confirm payment made")}
                        </Button>
                        <Button
                          disabled={payment.isPending}
                          variant="secondary"
                          onClick={() => setReview(null)}
                        >
                          {t("返回修改", "Back")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <form
                      className="space-y-3"
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (
                          amountMinor === null ||
                          amountMinor <= 0 ||
                          amountMinor > s.period_balance ||
                          invalidRange ||
                          paid < end ||
                          paid > today
                        )
                          return;
                        payment.reset();
                        setReceipt(0);
                        setReview({
                          request_key: crypto.randomUUID(),
                          start_day: s.start_day,
                          end_day: s.end_day,
                          paid_day: paid,
                          amount_minor: amountMinor,
                          expected_balance: s.period_balance,
                        });
                      }}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <label className="grid gap-1 text-xs font-semibold">
                          {t("本次实付金额（港币）", "Actual payment (HKD)")}
                          <input
                            className="ops-input"
                            inputMode="decimal"
                            placeholder="0.00"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value)}
                          />
                        </label>
                        {dateField(t("实际付款日", "Payment date"), paid, setPaid, end)}
                      </div>
                      {amount !== "" &&
                        (amountMinor === null ||
                          amountMinor <= 0 ||
                          amountMinor > s.period_balance) && (
                          <p className="text-xs text-red-700">
                            {t(
                              "金额须大于零、不超过本期余额，最多两位小数。",
                              "Enter a positive amount within the period balance, with up to two decimals.",
                            )}
                          </p>
                        )}
                      <div className="flex gap-2">
                        <Button
                          type="submit"
                          disabled={
                            !amountMinor ||
                            amountMinor > s.period_balance ||
                            paid < end ||
                            paid > today ||
                            invalidRange
                          }
                          variant="primary"
                        >
                          {t("核对付款", "Review payment")}
                        </Button>
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={s.period_balance <= 0}
                          onClick={() => setAmount(formatMinorToMajorInput(s.period_balance))}
                        >
                          {t("填入全部余额", "Use full balance")}
                        </Button>
                      </div>
                    </form>
                  )}
                  {payment.isError && (
                    <p role="alert" className="text-sm text-red-700">
                      {payment.error.message}
                    </p>
                  )}
                </div>
              )}
              <section>
                <h3 className="mb-3 font-bold">{t("结算凭证", "Settlement history")}</h3>
                {s.history.length === 0 ? (
                  <p className="text-sm text-slate-600">{t("暂无结算记录。", "No settlements.")}</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full whitespace-nowrap text-left text-sm">
                      <thead className="bg-stone-50 text-xs text-slate-600">
                        <tr>
                          {[
                            t("单号", "Receipt"),
                            t("方式", "Method"),
                            t("结算周期", "Period"),
                            t("结算日", "Cleared on"),
                            t("结清金额", "Cleared"),
                            t("明细笔数", "Entries"),
                          ].map((label) => (
                            <th className="p-2" key={label}>
                              {label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {s.history.map((r) => (
                          <tr key={r.id} className="border-b border-stone-100 tabular-nums">
                            <td className="p-2">#{r.id}</td>
                            <td className="p-2">
                              {r.offset_order
                                ? `${t("非现金抵扣", "Non-cash offset")} · ${r.offset_order}`
                                : t("付款", "Payment")}
                            </td>
                            <td className="p-2">
                              {r.start_day} — {r.end_day}
                            </td>
                            <td className="p-2">{r.paid_day}</td>
                            <td className="p-2 font-semibold">
                              {formatMinorAmount(r.amount_minor, r.currency, lang)}
                            </td>
                            <td className="p-2">{r.entries}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                {(s.next > 0 || cursors.length > 1) && (
                  <div className="mt-2 flex gap-2">
                    <Button
                      size="sm"
                      disabled={cursors.length === 1}
                      onClick={() => setCursors((c) => c.slice(0, -1))}
                    >
                      {t("上一页", "Previous")}
                    </Button>
                    <Button
                      size="sm"
                      disabled={!s.next}
                      onClick={() => setCursors((c) => [...c, s.next])}
                    >
                      {t("下一页", "Next")}
                    </Button>
                  </div>
                )}
              </section>
            </div>
          )}
        </QueryResult>
      </div>
    </AdminDialog>
  );
}
