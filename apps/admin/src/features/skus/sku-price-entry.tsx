import type { components } from "@repo/api-client";
import { GlassTabs } from "@repo/liquid-glass";
import { formatMinorAmount } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { type ReactElement, useEffect, useState } from "react";
import { ADMIN_INPUT_CLASS } from "../../components/ui/input";
import { adminApiClient, type SKUItem } from "../../lib/api";
import {
  formatMinorToMajorInput,
  parseMajorToMinor,
  preserveEnteredPrices,
} from "../../lib/money-input";

// Use the generated currency union and amount names for both the preview and save.
type Prices = components["schemas"]["SKUPriceAmounts"];
type Field = Exclude<keyof Prices, "currency" | "$schema">;
type Draft = Record<Field, string>;

function fromSKU(sku: SKUItem | null): Draft {
  return sku
    ? {
        sale_minor: formatMinorToMajorInput(sku.base_price_hkd_minor),
        compare_minor: formatMinorToMajorInput(sku.compare_at_hkd_minor),
        cost_minor: formatMinorToMajorInput(sku.cost_hkd_minor),
      }
    : { sale_minor: "", compare_minor: "", cost_minor: "0" };
}

function parseDraft(draft: Draft, currency: Prices["currency"]): Prices | null {
  const sale = parseMajorToMinor(draft.sale_minor || "0");
  const compare = parseMajorToMinor(draft.compare_minor || draft.sale_minor || "0");
  const cost = parseMajorToMinor(draft.cost_minor || "0");
  if (sale === null || compare === null || cost === null) return null;
  return { currency, sale_minor: sale, compare_minor: compare, cost_minor: cost };
}

export function useSkuPriceEntry(open: boolean, sku: SKUItem | null) {
  const [draft, setDraft] = useState(() => fromSKU(sku));
  const [currency, setCurrency] = useState<Prices["currency"]>("HKD");
  const [previous, setPrevious] = useState<{ input: Prices; converted: Prices }>();
  useEffect(() => {
    if (!open) return;
    setDraft(fromSKU(sku));
    setCurrency("HKD");
    setPrevious(undefined);
  }, [open, sku]);
  const input = parseDraft(draft, currency);
  const empty =
    input && input.sale_minor === 0 && input.cost_minor === 0 && input.compare_minor === 0;
  const [settledDraft, setSettledDraft] = useState(draft);
  useEffect(() => {
    const id = setTimeout(() => setSettledDraft(draft), 120);
    return () => clearTimeout(id);
  }, [draft]);
  const ready = draft === settledDraft;
  const preview = useQuery({
    queryKey: ["sku-price-preview", input],
    enabled: open && ready && !!input && !empty,
    retry: false,
    gcTime: 0,
    queryFn: async ({ signal }) => {
      if (!input) throw new Error("Missing price");
      const { data, error } = await adminApiClient.POST("/v1/admin/skus/price-preview", {
        body: input,
        signal,
      });
      if (error || !data) throw new Error("Price unavailable");
      return data;
    },
  });
  const converted =
    input && empty
      ? { ...input, currency: currency === "HKD" ? ("USD" as const) : ("HKD" as const) }
      : ready && input && preview.data && !preview.isFetching
        ? preserveEnteredPrices(input, preview.data, previous)
        : null;
  // An empty compare-at follows the sale price even if the input currency changed.
  const other =
    converted && !draft.compare_minor
      ? { ...converted, compare_minor: converted.sale_minor }
      : converted;
  const hkd = currency === "HKD" ? input : other;
  function switchTo(next: Prices["currency"]) {
    if (!input || !other || next === currency) return;
    setPrevious({ input, converted: other });
    setDraft({
      sale_minor: draft.sale_minor ? formatMinorToMajorInput(other.sale_minor) : "",
      compare_minor: draft.compare_minor ? formatMinorToMajorInput(other.compare_minor) : "",
      cost_minor: formatMinorToMajorInput(other.cost_minor),
    });
    setCurrency(next);
  }
  return {
    draft,
    setDraft,
    currency,
    input,
    hkd,
    other,
    switchTo,
    failed: ready && preview.isError,
    retry: () => preview.refetch(),
  };
}

export function SkuPriceEntry({
  entry,
  lang,
}: {
  entry: ReturnType<typeof useSkuPriceEntry>;
  lang: "zh" | "en";
}): ReactElement {
  const zh = lang === "zh";
  const { draft, setDraft, currency, other } = entry;
  const symbol = currency === "HKD" ? "HK$" : "US$";
  const unit = zh ? (currency === "HKD" ? "港币 HK$" : "美元 US$") : `${currency} ${symbol}`;
  function field(key: Field, label: string, required = false) {
    return (
      <label className="block">
        <span className="font-semibold text-[#0f2140]">{label}</span>
        <input
          inputMode="decimal"
          required={required}
          value={draft[key]}
          placeholder={key === "compare_minor" ? draft.sale_minor : "0.00"}
          onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
          className={`${ADMIN_INPUT_CLASS} mt-1 font-mono tabular-nums`}
        />
        <span className="mt-1 block min-h-4 text-xs tabular-nums text-slate-600">
          {other && draft[key] ? formatMinorAmount(other[key], other.currency, lang) : null}
        </span>
      </label>
    );
  }
  return (
    <fieldset className="space-y-3 rounded-xl border border-[#e2ddd2] bg-[#faf8f4] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold text-[#0f2140]">{zh ? "录入币种" : "Price entry"}</span>
        <div inert={!other} className={other ? undefined : "opacity-60"}>
          <GlassTabs
            size="sm"
            aria-label={zh ? "录入币种" : "Price entry"}
            value={currency}
            onValueChange={entry.switchTo}
            options={[
              { value: "HKD" as const, label: zh ? "港币 HKD" : "HKD" },
              { value: "USD" as const, label: zh ? "美元 USD" : "USD" },
            ]}
          />
        </div>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {field("sale_minor", zh ? `销售价（${unit}）*` : `Sale price (${unit}) *`, true)}
        {field("compare_minor", zh ? "原价（选填）" : "Compare-at (optional)")}
        {field("cost_minor", zh ? `采购成本（${unit}）` : `Unit cost (${unit})`)}
      </div>
      <p className="text-xs text-slate-600" role="status">
        {entry.failed ? (
          <>
            {zh ? "换算失败，请检查金额。" : "Conversion failed. Check the amounts."}
            <button type="button" className="ml-2 underline" onClick={() => void entry.retry()}>
              {zh ? "重试" : "Retry"}
            </button>
          </>
        ) : !entry.input ? (
          zh ? (
            "请输入非负金额，最多保留两位小数。"
          ) : (
            "Use a nonnegative amount with up to two decimals."
          )
        ) : !other ? (
          zh ? (
            "正在换算…"
          ) : (
            "Converting…"
          )
        ) : currency === "HKD" ? (
          zh ? (
            "下方为美元参考价，商品按港币保存。"
          ) : (
            "Prices are saved in HKD. USD equivalents appear below each field."
          )
        ) : zh ? (
          "保存时按下方港币金额入账。"
        ) : (
          "The HKD amounts below each field will be saved."
        )}
      </p>
    </fieldset>
  );
}
