import type { components } from "@repo/api-client";
import { Button, formatMinorAmount } from "@repo/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { adminApiClient } from "../../lib/api";
import { formatMinorToMajorInput, parseMajorToMinor } from "../../lib/money-input";
import { useAdminLang } from "../layout/admin-shell";
import { PageControls } from "./page-controls";
import { QueryResult } from "./query-result";

type Review = components["schemas"]["CommissionReview"];
type Decision = components["schemas"]["ReviewDecision"];

function useReviewLabels() {
  const { lang } = useAdminLang();
  const t = (zh: string, en: string) => (lang === "zh" ? zh : en);
  const money = (n: number) => formatMinorAmount(n, "HKD", lang);
  const date = (value: string) =>
    new Date(value).toLocaleString(lang === "zh" ? "zh-CN" : "en-GB", {
      timeZone: "Asia/Shanghai",
      dateStyle: "medium",
      timeStyle: "short",
    });
  const action = (value: string) =>
    value === "offset"
      ? t("抵扣可结佣金", "Offset payable commission")
      : t("平台承担", "Platform expense");
  return { t, money, date, action };
}

export function CommissionReviews({
  writable,
  agentId = 0,
}: {
  writable: boolean;
  agentId?: number;
}) {
  const { t, money, date } = useReviewLabels();
  const [all, setAll] = useState(false);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<Review | null>(null);
  const [notice, setNotice] = useState("");
  const list = useQuery({
    queryKey: ["operations", "commission-reviews", agentId, all, offset],
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/commission-reviews", {
        params: { query: { agent_id: agentId, include_closed: all, offset } },
      });
      if (!res.data)
        throw Error(res.error?.detail ?? t("无法加载退单佣金", "Unable to load refunds"));
      return res.data;
    },
  });
  return (
    <QueryResult query={list} skeletonRows={1}>
      {({ summary, reviews }) => (
        <section className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 sm:p-5">
          <header className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold text-[#0f2140]">
              {t("退单佣金核对", "Refunded commissions")}
            </h2>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                aria-pressed={all}
                onClick={() => {
                  setAll(!all);
                  setOffset(0);
                }}
              >
                {all ? t("只看待核对", "Open only") : t("含已处理记录", "Include resolved")}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={list.isFetching}
                onClick={() => void list.refetch()}
              >
                {t("刷新", "Refresh")}
              </Button>
            </div>
          </header>
          <dl className="grid grid-cols-1 gap-3 rounded-xl bg-[#faf8f4] p-4 text-sm text-slate-700 sm:grid-cols-3">
            <div>
              <dt>
                {t("待核对", "Pending")} · {summary.open_count}
              </dt>
              <dd className="font-semibold text-lg tabular-nums text-[#875e1d]">
                {money(summary.pending)}
              </dd>
            </div>
            <div>
              <dt>{t("平台已承担", "Absorbed")}</dt>
              <dd className="font-semibold text-lg tabular-nums">{money(summary.absorbed)}</dd>
            </div>
            <div>
              <dt>{t("已确认抵扣", "Offset")}</dt>
              <dd className="font-semibold text-lg tabular-nums">{money(summary.offset_amount)}</dd>
            </div>
          </dl>
          <p className="text-xs leading-relaxed text-slate-600">
            {t(
              "全额退款保留原结算凭证。待核对金额独立列示，确认抵扣前不影响代理可结余额。",
              "Full refunds preserve receipts. Payable commission changes only after an offset is confirmed.",
            )}
          </p>
          {notice && (
            <p role="status" className="text-sm font-medium text-[#7c5317]">
              {notice}
            </p>
          )}
          {reviews.map((r) => (
            <div
              key={r.commission_id}
              className="flex flex-wrap justify-between items-center gap-3 border-t border-stone-200 pt-3 text-sm"
            >
              <div className="min-w-0 flex-1 basis-44 break-words">
                <strong>
                  {r.display_name} · {r.agent_code}
                </strong>
                <p>{r.order_number}</p>
                <p className="text-xs text-slate-500">{date(r.created_at)}</p>
              </div>
              <div className="text-right tabular-nums">
                <strong>
                  {r.pending > 0
                    ? `${t("待核对", "Pending")} ${money(r.pending)}`
                    : t("已处理", "Resolved")}
                </strong>
                <p className="text-xs text-slate-600">
                  {t("原结清", "Cleared")} {money(r.amount_minor)}
                </p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  setSelected(r);
                  setNotice("");
                }}
              >
                {writable && r.pending > 0 ? t("核对处理", "Review") : t("查看记录", "History")}
              </Button>
            </div>
          ))}
          <PageControls
            label={t("退单佣金分页", "Refund review pages")}
            total={all ? summary.total : summary.open_count}
            offset={offset}
            limit={20}
            busy={list.isFetching}
            onChange={setOffset}
          />
          {selected && (
            <ReviewDialog
              row={selected}
              writable={writable}
              close={(message) => {
                setSelected(null);
                setNotice(message);
                if (message) setOffset(0);
              }}
            />
          )}
        </section>
      )}
    </QueryResult>
  );
}

function ReviewDialog({
  row,
  writable,
  close,
}: {
  row: Review;
  writable: boolean;
  close: (message: string) => void;
}) {
  const { t, money, date, action } = useReviewLabels();
  const client = useQueryClient();
  const [decision, setDecision] = useState<Decision["decision"] | null>(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [check, setCheck] = useState<Decision | null>(null);
  const [pages, setPages] = useState<number[]>([0]);
  const path = "/v1/admin/commission-reviews/{id}/actions";
  const id = row.commission_id;
  const history = useQuery({
    queryKey: ["operations", "commission-review-history", id, pages.at(-1)],
    queryFn: async () => {
      const res = await adminApiClient.GET(path, {
        params: { path: { id }, query: { before: pages.at(-1) } },
      });
      if (!res.data)
        throw Error(res.error?.detail ?? t("无法加载核对记录", "Unable to load history"));
      return res.data;
    },
  });
  const refresh = () =>
    Promise.all([
      client.invalidateQueries({ queryKey: ["operations"] }),
      client.invalidateQueries({ queryKey: ["operating-report"] }),
    ]);
  const submit = useMutation({
    mutationFn: async (body: Decision) => {
      const res = await adminApiClient.POST(path, { params: { path: { id } }, body });
      if (!res.data) {
        if (res.response.status === 409) {
          await refresh();
          close(
            t(
              "余额已变化，已刷新。请重新核对。",
              "Balances changed. Review the refreshed figures.",
            ),
          );
        }
        throw Error(res.error?.detail ?? t("处理失败，请重试", "Unable to confirm. Retry."));
      }
      return res.data;
    },
    onSuccess: async (result, body) => {
      await refresh();
      close(
        `${row.order_number} · ${action(body.decision)} ${money(body.amount_minor)} · #${result.id}`,
      );
    },
  });
  const limit = decision === "offset" ? Math.min(row.pending, row.outstanding) : row.pending;
  const minor = parseMajorToMinor(amount);
  const valid = minor !== null && minor > 0 && minor <= limit;
  return (
    <AdminDialog
      open
      title={`${t("退单佣金", "Refunded commission")} · ${row.order_number}`}
      onClose={() => {
        if (!submit.isPending) close("");
      }}
    >
      <div className="space-y-4 text-sm">
        <div className="space-y-1 rounded-xl bg-stone-50 p-4 tabular-nums">
          <strong>
            {row.display_name} · {row.agent_code}
          </strong>
          <p>
            {t("原结清", "Cleared")} {money(row.amount_minor)} ·{" "}
            {t("其中非现金抵扣", "Including offset")} {money(row.previously_offset)}
          </p>
          <p>
            {t("平台已承担", "Absorbed")} {money(row.absorbed)} · {t("已抵扣", "Offset")}{" "}
            {money(row.offset_amount)}
          </p>
          <p className="font-semibold">
            {t("待核对", "Pending")} {money(row.pending)} · {t("当前可结", "Payable")}{" "}
            {money(row.outstanding)}
          </p>
        </div>
        {writable &&
          row.pending > 0 &&
          (check ? (
            <div className="space-y-3 rounded-xl border border-amber-300 p-4">
              <h3 className="font-bold">
                {action(check.decision)} · {money(check.amount_minor)}
              </h3>
              <p>
                {check.decision === "offset"
                  ? t(
                      "按最早可结日期依次抵扣，不登记为现金付款。",
                      "Clears oldest balances first as a non-cash offset.",
                    )
                  : t(
                      "计入本期经营费用，代理可结余额保持不变。",
                      "Records a current period expense. Payable commission stays unchanged.",
                    )}
              </p>
              <p>
                {t("处理后待核对", "Remaining")} {money(row.pending - check.amount_minor)} ·{" "}
                {t("处理后可结", "Payable after approval")}{" "}
                {money(row.outstanding - (check.decision === "offset" ? check.amount_minor : 0))}
              </p>
              <p className="break-words">{check.note}</p>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="secondary"
                  disabled={submit.isPending}
                  onClick={() => {
                    submit.reset();
                    setCheck(null);
                  }}
                >
                  {t("返回修改", "Edit")}
                </Button>
                <Button disabled={submit.isPending} onClick={() => submit.mutate(check)}>
                  {t("确认", "Confirm ")}
                  {action(check.decision)}
                </Button>
              </div>
              {submit.error && (
                <p role="alert" className="text-red-700">
                  {submit.error.message}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {(["absorb", "offset"] as const).map((v) => (
                  <Button
                    key={v}
                    variant={decision === v ? "primary" : "secondary"}
                    aria-pressed={decision === v}
                    disabled={v === "offset" && row.outstanding === 0}
                    onClick={() => {
                      setDecision(v);
                      setAmount(
                        formatMinorToMajorInput(
                          v === "offset" ? Math.min(row.outstanding, row.pending) : row.pending,
                        ),
                      );
                    }}
                  >
                    {action(v)}
                  </Button>
                ))}
              </div>
              {row.outstanding === 0 && (
                <p>
                  {t(
                    "暂无佣金可抵扣，可保留待核对记录。",
                    "No commission is available to offset. This review may remain open.",
                  )}
                </p>
              )}
              {decision && (
                <>
                  <label className="grid gap-1">
                    {t("处理金额（港币）", "Amount (HKD)")}
                    <input
                      className="rounded-lg border border-stone-300 p-2.5"
                      inputMode="decimal"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      aria-invalid={!valid}
                    />
                  </label>
                  {!valid && (
                    <p className="text-amber-800">
                      {t(
                        "请填写正数，最多两位小数，上限为",
                        "Enter a positive amount with up to two decimals. Maximum",
                      )}{" "}
                      {money(limit)}
                    </p>
                  )}
                  <label className="grid gap-1">
                    {t("核对依据", "Reason")}
                    <textarea
                      className="rounded-lg border border-stone-300 p-2.5"
                      maxLength={300}
                      required
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                    />
                  </label>
                  <Button
                    disabled={!valid || !note.trim()}
                    onClick={() => {
                      if (valid)
                        setCheck({
                          agent_id: row.agent_id,
                          decision,
                          amount_minor: minor,
                          expected_outstanding: row.outstanding,
                          expected_pending: row.pending,
                          note: note.trim(),
                          request_key: crypto.randomUUID(),
                        });
                    }}
                  >
                    {t("核对金额", "Review amounts")}
                  </Button>
                </>
              )}
            </div>
          ))}
        <h3 className="font-semibold">{t("处理记录", "Decisions")}</h3>
        <QueryResult query={history} skeletonRows={1}>
          {({ actions, next }) => (
            <div className="space-y-2">
              {actions.length === 0 && (
                <p className="text-slate-500">{t("暂无处理记录", "No decisions")}</p>
              )}
              {actions.map((r) => (
                <div key={r.id} className="border-t border-stone-200 py-2 break-words">
                  <strong>
                    #{r.id} · {action(r.decision)} {money(r.amount_minor)}
                  </strong>
                  {r.settlement_id > 0 && (
                    <span>
                      {" "}
                      · {t("抵扣凭证", "Offset receipt")} #{r.settlement_id}
                    </span>
                  )}
                  <p>{r.note}</p>
                  <p className="text-xs text-slate-600">
                    {r.actor} · {date(r.created_at)}
                  </p>
                </div>
              ))}
              {pages.length > 1 && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setPages((p) => p.slice(0, -1))}
                >
                  {t("上一页", "Previous")}
                </Button>
              )}
              {next > 0 && (
                <Button size="sm" variant="secondary" onClick={() => setPages((p) => [...p, next])}>
                  {t("下一页", "Next")}
                </Button>
              )}
            </div>
          )}
        </QueryResult>
      </div>
    </AdminDialog>
  );
}
