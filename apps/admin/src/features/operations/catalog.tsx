import type { components } from "@repo/api-client";
import { GlassTabs, toast } from "@repo/liquid-glass";
import { Button, Checkbox, formatMinorAmount, Switch } from "@repo/ui";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronDown, Folder, Plus, SlidersHorizontal, Trash2, ZoomIn } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient, type SKUItem } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import { resolveAdminMediaUrl } from "../../lib/media";
import { formatMinorToMajorInput, parseMajorToMinor } from "../../lib/money-input";
import { useAdminLang, useAdminSearchTarget } from "../layout/admin-shell";
import { AllSkusPanel } from "../skus/all-skus-panel";
import { SkuEditorDialog } from "../skus/sku-editor-dialog";
import { SkuImagePreviewDialog } from "../skus/sku-image-preview-dialog";
import {
  ActionForm,
  actionLabel,
  formText,
  requireSuccess,
  SelectField,
  TextField,
} from "./action-form";
import { CreateProduct } from "./create-product";
import { QueryResult } from "./query-result";
import { WorkspaceTable } from "./table";

const catalogMetaBulkActions = ["add_tag", "remove_tag", "edit_metadata", "archive"] as const;
type ProductBulkAction =
  | "publish"
  | "draft"
  | "archive"
  | "add_tag"
  | "remove_tag"
  | "edit_metadata";

type Collection = components["schemas"]["CollectionItem"];
type CollectionInput = components["schemas"]["UpsertCollectionInput"];
type CatalogProductSummary = components["schemas"]["EnhancedProductItem"];
type Rule = CollectionInput["rules"][number];

function formatPriceRange(skus: readonly SKUItem[], lang: "zh" | "en"): string {
  if (skus.length === 0) {
    return lang === "zh" ? "未设规格" : "No SKUs";
  }
  let min = skus[0]?.base_price_chf_cents ?? 0;
  let max = min;
  for (const sku of skus) {
    if (sku.base_price_chf_cents < min) min = sku.base_price_chf_cents;
    if (sku.base_price_chf_cents > max) max = sku.base_price_chf_cents;
  }
  if (min === max) {
    return formatMinorAmount(min, "CNY", lang);
  }
  return `${formatMinorAmount(min, "CNY", lang)} – ${formatMinorAmount(max, "CNY", lang)}`;
}

/** Unified Products & Packaging SKUs workspace: manage cigars, see their collections, and expand SKUs & stock inline. */
export function CatalogPage() {
  const { lang } = useAdminLang();
  const { target, clearTarget } = useAdminSearchTarget();
  const navigate = useNavigate();
  const catalogSearch = useSearch({ from: "/catalog" });
  const activeView = catalogSearch.view ?? "products";
  const initialStockFilter = catalogSearch.stock ?? "all";
  const queryClient = useQueryClient();
  const zh = lang === "zh";

  const [search, setSearch] = useState("");
  const [skuSearchQuery, setSkuSearchQuery] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [expandedProductIds, setExpandedProductIds] = useState<Set<number>>(() => new Set());
  const [metaBulkAction, setMetaBulkAction] =
    useState<(typeof catalogMetaBulkActions)[number]>("add_tag");
  const [pendingProductId, setPendingProductId] = useState<number | null>(null);

  // Inline SKU editor & image lightbox state
  const [skuDialogOpen, setSkuDialogOpen] = useState(false);
  const [editingSku, setEditingSku] = useState<SKUItem | null>(null);
  const [newSkuProductId, setNewSkuProductId] = useState<number | undefined>(undefined);
  const [previewSku, setPreviewSku] = useState<SKUItem | null>(null);

  useEffect(() => {
    if (target?.layer === "products") {
      setSearch(target.label);
      setSelected([]);
      if (activeView !== "products") {
        void navigate({ to: "/catalog", search: {} });
      }
      clearTarget();
    } else if (target?.layer === "skus") {
      setSkuSearchQuery(target.value);
      if (activeView !== "skus") {
        void navigate({ to: "/catalog", search: { view: "skus" } });
      }
      clearTarget();
    }
  }, [target, clearTarget, activeView, navigate]);

  const products = useQuery({
    queryKey: ["operations", "catalog", search, lang],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/products/catalog", {
        params: { query: { q: search, locale: lang } },
      });
      requireSuccess(result);
      return result.data?.products ?? [];
    },
  });

  const allSkusQuery = useQuery({
    queryKey: ["admin-skus", lang, "", 0, "all", "all"],
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/skus", {
        params: { query: { locale: lang } },
      });
      requireSuccess(res);
      return res.data?.skus ?? [];
    },
  });

  const collectionsQuery = useQuery({
    queryKey: ["operations", "collections", lang],
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/collections", {
        params: { query: { locale: lang } },
      });
      requireSuccess(res);
      return res.data?.collections ?? [];
    },
  });

  const productSummariesQuery = useQuery({
    queryKey: ["admin-products", lang],
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/products", {
        params: { query: { locale: lang } },
      });
      return res.data?.products ?? [];
    },
  });

  const skusByProduct = useMemo(() => {
    const map = new Map<number, SKUItem[]>();
    for (const sku of allSkusQuery.data ?? []) {
      const list = map.get(sku.product_id);
      if (list) list.push(sku);
      else map.set(sku.product_id, [sku]);
    }
    return map;
  }, [allSkusQuery.data]);

  const collectionsByProduct = useMemo(() => {
    const map = new Map<number, Collection[]>();
    for (const col of collectionsQuery.data ?? []) {
      for (const pid of col.product_ids) {
        const list = map.get(pid);
        if (list) list.push(col);
        else map.set(pid, [col]);
      }
    }
    return map;
  }, [collectionsQuery.data]);

  const lowStockCount = useMemo(
    () => (allSkusQuery.data ?? []).filter((sku) => sku.is_active && sku.is_low_stock).length,
    [allSkusQuery.data],
  );

  const refreshCatalogAndSkus = () =>
    Promise.all([
      products.refetch(),
      queryClient.invalidateQueries({ queryKey: ["admin-skus"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-products"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
      queryClient.invalidateQueries({ queryKey: ["operations", "collections"] }),
    ]);

  const statusMutation = useMutation({
    mutationFn: async ({
      ids,
      action,
      clearAfter,
    }: {
      ids: number[];
      action: ProductBulkAction;
      clearAfter?: boolean;
    }) => {
      if (ids.length === 1) {
        setPendingProductId(ids[0] ?? null);
      }
      requireSuccess(
        await adminApiClient.POST("/v1/admin/products/bulk", {
          body: {
            product_ids: ids,
            action,
            tag: "",
            brand: "",
            manufacturer: "",
            vitola: "",
          },
        }),
      );
      return { count: ids.length, action, clearAfter };
    },
    onSuccess: ({ count, action, clearAfter }) => {
      void refreshCatalogAndSkus();
      if (clearAfter) {
        setSelected([]);
      }
      toast.success(
        zh
          ? `${actionLabel(action, lang)}成功（${count} 件商品）`
          : `${actionLabel(action, lang)} applied (${count})`,
      );
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : zh ? "操作失败" : "Action failed");
    },
    onSettled: () => {
      setPendingProductId(null);
    },
  });

  const toggleExpand = (productId: number): void => {
    setExpandedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(productId)) next.delete(productId);
      else next.add(productId);
      return next;
    });
  };

  const rows = products.data ?? [];
  const selectableIds = rows.slice(0, 100).map((r) => r.id);
  const allVisibleSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selected.includes(id));
  const hasSelection = selected.length > 0;

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-[#0f2140]">
            {zh ? "商品与规格" : "Products & SKUs"}
          </h1>
          <PageGuideButton page="catalog" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {activeView === "skus" ? (
            <Button
              type="button"
              variant="primary"
              aria-haspopup="dialog"
              onClick={() => {
                setEditingSku(null);
                setNewSkuProductId(undefined);
                setSkuDialogOpen(true);
              }}
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>{zh ? "新增 SKU" : "New SKU"}</span>
            </Button>
          ) : (
            <CreateProduct refresh={refreshCatalogAndSkus} />
          )}
          <Link
            to="/collections"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#d9d2c5] bg-white px-3.5 text-sm font-semibold text-[#0f2140] shadow-xs transition hover:border-[#0f2140]/40 hover:bg-[#f6f3ee]"
          >
            <Folder className="h-4 w-4 text-[#7c6131]" aria-hidden="true" />
            <span>{zh ? "管理商品系列" : "Collections"}</span>
          </Link>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5dfd3] bg-[#faf8f4] px-4 py-2.5 text-xs text-slate-600">
        <div className="kc-tabs-rail -mx-1 px-1">
          <GlassTabs
            aria-label={zh ? "商品与规格视图切换" : "Catalog view mode"}
            size="sm"
            value={activeView}
            onValueChange={(next) => {
              void navigate({
                to: "/catalog",
                search: next === "skus" ? { view: "skus" } : {},
              });
            }}
            highlightClassName="bg-white shadow-xs ring-1 ring-[#dcba83]/85"
            className="w-max whitespace-nowrap bg-[#eee9dd]"
            options={[
              { value: "products", label: zh ? "按商品管理（含规格）" : "By Product" },
              {
                value: "skus",
                label:
                  lowStockCount > 0
                    ? zh
                      ? `全部规格与低库存 (${lowStockCount})`
                      : `All SKUs (${lowStockCount} low)`
                    : zh
                      ? "全部规格与低库存"
                      : "All SKUs & Stock",
              },
            ]}
          />
        </div>
        <p className="text-xs text-slate-600">
          {zh ? (
            <>
              <strong className="text-[#0f2140]">商品系列</strong>（前台分类）→{" "}
              <strong className="text-[#0f2140]">商品</strong>（雪茄款式）→{" "}
              <strong className="text-[#0f2140]">SKU 规格</strong>
              （点行内规格按钮展开改价、传图、调库存）
            </>
          ) : (
            <>
              <strong className="text-[#0f2140]">Collection</strong> →{" "}
              <strong className="text-[#0f2140]">Product</strong> →{" "}
              <strong className="text-[#0f2140]">SKUs</strong> (expand any row for price, media &
              stock)
            </>
          )}
        </p>
      </div>

      {activeView === "skus" ? (
        <AllSkusPanel
          products={productSummariesQuery.data ?? []}
          initialQuery={skuSearchQuery}
          initialStockFilter={initialStockFilter}
          onRefresh={refreshCatalogAndSkus}
          onEditSku={(sku) => {
            setEditingSku(sku);
            setNewSkuProductId(sku.product_id);
            setSkuDialogOpen(true);
          }}
          onPreviewSku={(sku) => setPreviewSku(sku)}
        />
      ) : (
        <>
          {/* Fixed-height table header toolbar: right-side batch actions stay mounted in place with zero layout shift. */}
          <div className="admin-filter-bar flex min-h-14 flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Input
                type="search"
                aria-label={zh ? "搜索商品" : "Search products"}
                placeholder={
                  zh ? "搜索雪茄名称、品牌或标签…" : "Search product title, brand, or tag…"
                }
                className="w-full sm:max-w-xs"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setSelected([]);
                }}
              />
            </div>

            <div
              aria-hidden={!hasSelection}
              inert={!hasSelection}
              className={`flex flex-wrap items-center justify-end gap-2 transition-[opacity,transform] duration-200 ease-out ${
                hasSelection
                  ? "pointer-events-auto translate-y-0 opacity-100"
                  : "pointer-events-none translate-y-0.5 opacity-0 select-none"
              }`}
            >
              <span className="rounded-full border border-[#dfd8ca] bg-white px-2.5 py-1 text-xs font-semibold text-[#0f2140] tabular-nums">
                {zh ? `已选 ${selected.length} 项` : `${selected.length} selected`}
              </span>

              <fieldset
                aria-label={zh ? "批量上下架分组" : "Batch shelf actions"}
                className="m-0 inline-flex items-center rounded-lg border border-[#d9d2c5] bg-white p-0.5 shadow-2xs"
              >
                <button
                  type="button"
                  tabIndex={hasSelection ? 0 : -1}
                  disabled={!hasSelection || statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({ ids: selected, action: "publish", clearAfter: true })
                  }
                  className="cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {zh ? "批量上架" : "Publish"}
                </button>
                <span className="h-3.5 w-px bg-[#e2ddd2]" aria-hidden="true" />
                <button
                  type="button"
                  tabIndex={hasSelection ? 0 : -1}
                  disabled={!hasSelection || statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({ ids: selected, action: "draft", clearAfter: true })
                  }
                  className="cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold text-[#0f2140] transition hover:bg-[#f6f3ee] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {zh ? "批量下架" : "Unpublish"}
                </button>
                <span className="h-3.5 w-px bg-[#e2ddd2]" aria-hidden="true" />
                <button
                  type="button"
                  tabIndex={hasSelection ? 0 : -1}
                  disabled={!hasSelection || statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({ ids: selected, action: "archive", clearAfter: true })
                  }
                  className="cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {zh ? "归档" : "Archive"}
                </button>
              </fieldset>

              <ActionDialog
                title={
                  zh
                    ? `批量编辑属性与标签（${selected.length} 项）`
                    : `Edit attributes (${selected.length})`
                }
                label={
                  <>
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{zh ? "标签/属性" : "Tags & meta"}</span>
                  </>
                }
                variant="secondary"
                buttonSize="sm"
              >
                {(close) => (
                  <ActionForm
                    onSuccess={() => {
                      close();
                      setSelected([]);
                    }}
                    label={`${actionLabel(metaBulkAction, lang)}（${selected.length}）`}
                    refresh={refreshCatalogAndSkus}
                    action={async (form) => {
                      const action = metaBulkAction;
                      const tag = formText(form, "tag");
                      if ((action === "add_tag" || action === "remove_tag") && !tag)
                        throw new Error(zh ? "请输入标签。" : "Enter a tag.");
                      requireSuccess(
                        await adminApiClient.POST("/v1/admin/products/bulk", {
                          body: {
                            product_ids: selected,
                            action,
                            tag,
                            brand: formText(form, "brand"),
                            manufacturer: formText(form, "manufacturer"),
                            vitola: formText(form, "vitola"),
                          },
                        }),
                      );
                    }}
                  >
                    <SelectField
                      name="action"
                      label={zh ? "操作类型" : "Action"}
                      items={catalogMetaBulkActions}
                      value={metaBulkAction}
                      onChange={setMetaBulkAction}
                    />
                    {(metaBulkAction === "add_tag" || metaBulkAction === "remove_tag") && (
                      <TextField name="tag" label={zh ? "标签" : "Tag"} required />
                    )}
                    {metaBulkAction === "edit_metadata" && (
                      <>
                        <TextField name="brand" label={zh ? "新品牌" : "New brand"} />
                        <TextField
                          name="manufacturer"
                          label={zh ? "新制造商" : "New manufacturer"}
                        />
                        <TextField name="vitola" label={zh ? "新型号" : "New vitola"} />
                      </>
                    )}
                  </ActionForm>
                )}
              </ActionDialog>

              <button
                type="button"
                tabIndex={hasSelection ? 0 : -1}
                disabled={!hasSelection}
                onClick={() => setSelected([])}
                className="cursor-pointer rounded-md px-2 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-stone-200/70 hover:text-[#0f2140]"
              >
                {zh ? "取消" : "Clear"}
              </button>
            </div>
          </div>

          <QueryResult query={products}>
            {(tableRows) => (
              <WorkspaceTable
                rows={tableRows}
                rowKey={(r) => r.id}
                expandedRowKeys={expandedProductIds}
                renderExpandedRow={(product) => {
                  const productSkus = skusByProduct.get(product.id) ?? [];
                  return (
                    <div className="border-l-4 border-[#dcba83] bg-[#faf8f4] px-5 py-4">
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-[#0f2140]">
                            {zh
                              ? `「${product.title}」的包装规格与库存`
                              : `SKUs & Stock for ${product.title}`}
                          </span>
                          <span className="rounded-full bg-[#efeae0] px-2 py-0.5 text-[11px] font-semibold text-[#6a4c28] tabular-nums">
                            {productSkus.length}
                          </span>
                        </div>
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          aria-haspopup="dialog"
                          onClick={() => {
                            setEditingSku(null);
                            setNewSkuProductId(product.id);
                            setSkuDialogOpen(true);
                          }}
                        >
                          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{zh ? "新增包装规格" : "Add SKU"}</span>
                        </Button>
                      </div>

                      {productSkus.length === 0 ? (
                        <p className="rounded-lg border border-dashed border-[#dfd8ca] bg-white px-4 py-4 text-center text-xs text-slate-500">
                          {zh
                            ? "该商品暂无包装规格，点击右上角「新增包装规格」添加。"
                            : "No SKU variants yet. Click Add SKU above."}
                        </p>
                      ) : (
                        <div className="divide-y divide-[#eee9df] overflow-hidden rounded-xl border border-[#e2ddd2] bg-white">
                          {productSkus.map((sku) => (
                            <div
                              key={sku.id}
                              className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                            >
                              <div className="flex min-w-0 flex-1 items-center gap-3">
                                <button
                                  type="button"
                                  aria-haspopup="dialog"
                                  aria-label={`${zh ? "预览 SKU 图片" : "Preview SKU"} ${sku.sku_code}`}
                                  title={
                                    zh ? "点击预览大图或切换主图" : "Click to preview / set primary"
                                  }
                                  onClick={() => setPreviewSku(sku)}
                                  className="group relative h-10 w-10 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#ece8df] bg-[#f8f7f4] p-0.5 transition hover:border-[#0f2140]/45"
                                >
                                  <img
                                    src={resolveAdminMediaUrl(
                                      sku.image_key || sku.product_image_key,
                                    )}
                                    alt={sku.packaging_label}
                                    className="h-full w-full object-contain transition group-hover:scale-105"
                                  />
                                  <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0f2140]/0 opacity-0 transition group-hover:bg-[#0f2140]/35 group-hover:opacity-100">
                                    <ZoomIn className="h-3 w-3 text-white" aria-hidden="true" />
                                  </span>
                                </button>
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="font-semibold text-[#0f2140]">
                                      {sku.packaging_label}
                                    </span>
                                    <span className="text-slate-500">
                                      ({sku.sticks_count} {zh ? "支" : "sticks"})
                                    </span>
                                    {sku.is_default ? (
                                      <Badge className="border-[#dcba83] bg-[#fdfaf3] text-[#6a4c28]">
                                        {zh ? "默认规格" : "Default"}
                                      </Badge>
                                    ) : null}
                                    {!sku.is_active ? (
                                      <Badge className="border-slate-300 bg-slate-100 text-slate-600">
                                        {zh ? "已下架" : "Inactive"}
                                      </Badge>
                                    ) : null}
                                  </div>
                                  <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                                    {sku.sku_code}
                                  </p>
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-4 tabular-nums">
                                <div className="text-right font-mono">
                                  <div className="font-bold text-[#0f2140]">
                                    {formatMinorAmount(sku.base_price_chf_cents, "CNY", lang)}
                                  </div>
                                  {sku.compare_at_chf_cents > sku.base_price_chf_cents ? (
                                    <div className="text-[10px] text-slate-400 line-through">
                                      {formatMinorAmount(sku.compare_at_chf_cents, "CNY", lang)}
                                    </div>
                                  ) : null}
                                </div>

                                <div className="min-w-14 text-right">
                                  <span className="text-[11px] text-slate-500">
                                    {zh ? "库存 " : "Stock "}
                                  </span>
                                  <span
                                    className={`font-bold ${
                                      sku.is_low_stock ? "text-[#ab0000]" : "text-[#0f2140]"
                                    }`}
                                  >
                                    {sku.available_stock}
                                  </span>
                                </div>

                                <div className="inline-flex items-center gap-1.5">
                                  <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    aria-haspopup="dialog"
                                    onClick={() => {
                                      setEditingSku(sku);
                                      setNewSkuProductId(product.id);
                                      setSkuDialogOpen(true);
                                    }}
                                  >
                                    {zh ? "编辑规格" : "Edit"}
                                  </Button>

                                  <ActionDialog
                                    title={`${zh ? "调整库存" : "Adjust stock"} · ${sku.sku_code}`}
                                    label={zh ? "调库存" : "Stock"}
                                    variant="secondary"
                                    buttonSize="sm"
                                  >
                                    {(close) => (
                                      <ActionForm
                                        label={zh ? "确认调整" : "Update stock"}
                                        refresh={refreshCatalogAndSkus}
                                        onSuccess={close}
                                        action={async (form) => {
                                          const delta = Number(form.get("delta"));
                                          if (!Number.isInteger(delta) || delta === 0) {
                                            throw new Error(
                                              zh
                                                ? "请输入非零整数。"
                                                : "Enter a whole number other than zero.",
                                            );
                                          }
                                          requireSuccess(
                                            await adminApiClient.POST("/v1/admin/skus/{id}/stock", {
                                              params: {
                                                path: { id: sku.id },
                                                query: { locale: lang },
                                              },
                                              body: { delta, reason: formText(form, "reason") },
                                            }),
                                          );
                                        }}
                                      >
                                        <label>
                                          <span className="font-medium text-[#0f2140]">
                                            {zh ? "增减数量（正数增加 / 负数扣减）" : "Delta (+/-)"}
                                          </span>
                                          <input
                                            className="ops-input tabular-nums"
                                            name="delta"
                                            type="number"
                                            min={-sku.available_stock}
                                            max={2147483647}
                                            step={1}
                                            placeholder="+5 / -1"
                                            required
                                          />
                                        </label>
                                        <label>
                                          <span className="font-medium text-[#0f2140]">
                                            {zh ? "备注原因" : "Reason"}
                                          </span>
                                          <input
                                            className="ops-input"
                                            name="reason"
                                            maxLength={160}
                                          />
                                        </label>
                                      </ActionForm>
                                    )}
                                  </ActionDialog>

                                  <ActionDialog
                                    title={`${zh ? "删除规格" : "Delete SKU"} · ${sku.sku_code}`}
                                    label={zh ? "删除" : "Delete"}
                                    variant="danger"
                                    buttonSize="sm"
                                    disabled={sku.is_default}
                                    buttonTitle={
                                      sku.is_default
                                        ? zh
                                          ? "默认规格不可删除，请先切换默认规格或删除整个商品"
                                          : "Default SKU cannot be deleted directly"
                                        : undefined
                                    }
                                  >
                                    {(close) => (
                                      <ActionForm
                                        label={zh ? "确认删除规格" : "Delete SKU"}
                                        submitVariant="danger"
                                        successMessage={zh ? "SKU 规格已删除" : "SKU deleted"}
                                        refresh={refreshCatalogAndSkus}
                                        onSuccess={close}
                                        action={async () => {
                                          requireSuccess(
                                            await adminApiClient.DELETE("/v1/admin/skus/{id}", {
                                              params: { path: { id: sku.id } },
                                            }),
                                          );
                                        }}
                                      >
                                        <p className="col-span-full text-sm text-slate-700">
                                          {zh
                                            ? `确定删除包装规格「${sku.packaging_label}（${sku.sku_code}）」吗？存在历史订单记录的规格受保护不可删。`
                                            : `Delete SKU "${sku.packaging_label} (${sku.sku_code})"? SKUs referenced by orders are protected.`}
                                        </p>
                                      </ActionForm>
                                    )}
                                  </ActionDialog>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                }}
                columns={[
                  {
                    label: zh ? "选择" : "Select",
                    header: (
                      <Checkbox
                        aria-label={zh ? "全选当前商品" : "Select all products"}
                        checked={allVisibleSelected}
                        onCheckedChange={(checked) => {
                          setSelected(checked ? selectableIds : []);
                        }}
                      />
                    ),
                    cell: (r) => (
                      <Checkbox
                        aria-label={`${zh ? "选择" : "Select"} ${r.title}`}
                        checked={selected.includes(r.id)}
                        disabled={selected.length >= 100 && !selected.includes(r.id)}
                        onCheckedChange={(checked) => {
                          setSelected((prev) =>
                            checked ? [...prev, r.id] : prev.filter((id) => id !== r.id),
                          );
                        }}
                      />
                    ),
                  },
                  {
                    label: zh ? "商品与所属系列" : "Product & Collections",
                    sortValue: (r) => r.title,
                    cell: (r) => {
                      const productSkus = skusByProduct.get(r.id) ?? [];
                      const primarySku = productSkus.find((s) => s.is_default) ?? productSkus[0];
                      const memberCols = collectionsByProduct.get(r.id) ?? [];
                      return (
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            aria-haspopup="dialog"
                            aria-label={`${zh ? "预览商品主图" : "Preview product"} ${r.title}`}
                            onClick={() => {
                              if (primarySku) {
                                setPreviewSku(primarySku);
                              }
                            }}
                            className="group relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-lg border border-[#ece8df] bg-[#f8f7f4] p-1 transition hover:border-[#0f2140]/45"
                          >
                            <img
                              src={resolveAdminMediaUrl(
                                primarySku?.image_key || r.primary_image_key,
                              )}
                              alt={r.title}
                              className="h-full w-full object-contain transition group-hover:scale-105"
                            />
                            {primarySku ? (
                              <span className="pointer-events-none absolute inset-0 flex items-center justify-center bg-[#0f2140]/0 opacity-0 transition group-hover:bg-[#0f2140]/35 group-hover:opacity-100">
                                <ZoomIn className="h-3.5 w-3.5 text-white" aria-hidden="true" />
                              </span>
                            ) : null}
                          </button>
                          <div className="min-w-0 max-w-[260px] xl:max-w-[340px]">
                            <strong className="block truncate text-[#0f2140]" title={r.title}>
                              {r.title}
                            </strong>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                              <span>{r.brand}</span>
                              {r.status === "archived" ? (
                                <Badge className="border-slate-300 bg-slate-100 text-slate-600">
                                  {statusLabel(r.status, lang)}
                                </Badge>
                              ) : null}
                              {memberCols.length > 0 ? (
                                memberCols.slice(0, 2).map((col) => (
                                  <span
                                    key={col.id}
                                    className="rounded bg-[#f3efe6] px-1.5 py-0.5 text-[10px] font-medium text-[#6a4c28]"
                                  >
                                    {col.title}
                                  </span>
                                ))
                              ) : (
                                <span className="text-[11px] text-slate-400">
                                  {zh ? "· 未入手动系列" : "· No manual collection"}
                                </span>
                              )}
                              {memberCols.length > 2 ? (
                                <span className="text-[10px] text-slate-500">
                                  +{memberCols.length - 2}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      );
                    },
                  },
                  {
                    label: zh ? "包装规格与售价" : "SKUs & Price",
                    sortValue: (r) => r.sku_count,
                    cell: (r) => {
                      const productSkus = skusByProduct.get(r.id) ?? [];
                      const expanded = expandedProductIds.has(r.id);
                      const count = productSkus.length || r.sku_count;
                      return (
                        <div className="space-y-1">
                          <button
                            type="button"
                            aria-expanded={expanded}
                            onClick={() => toggleExpand(r.id)}
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                              expanded
                                ? "border-[#0f2140] bg-[#0f2140] text-[#dcba83]"
                                : "border-[#d9d2c5] bg-white text-[#0f2140] hover:border-[#0f2140]/45 hover:bg-[#faf8f4]"
                            }`}
                          >
                            <span>
                              {zh ? `${count} 个规格` : `${count} SKU${count === 1 ? "" : "s"}`}
                            </span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform ${expanded ? "rotate-180" : ""}`}
                              aria-hidden="true"
                            />
                          </button>
                          <p className="whitespace-nowrap font-mono text-xs text-slate-600 tabular-nums">
                            {formatPriceRange(productSkus, lang)}
                          </p>
                        </div>
                      );
                    },
                  },
                  {
                    label: zh ? "总库存" : "Stock",
                    align: "right",
                    sortValue: (r) => r.total_stock,
                    cell: (r) => {
                      const productSkus = skusByProduct.get(r.id) ?? [];
                      const hasLowStock = productSkus.some((s) => s.is_active && s.is_low_stock);
                      return (
                        <div className="text-right">
                          <span
                            className={`font-bold ${hasLowStock ? "text-[#ab0000]" : "text-[#0f2140]"}`}
                          >
                            {r.total_stock}
                          </span>
                          {hasLowStock ? (
                            <p className="text-[10px] font-semibold text-[#ab0000]">
                              {zh ? "含低库存" : "Low stock"}
                            </p>
                          ) : null}
                        </div>
                      );
                    },
                  },
                  {
                    label: zh ? "操作" : "Actions",
                    align: "right",
                    cell: (r) => {
                      const isActive = r.status === "active";
                      const isDraft = r.status === "draft";
                      const rowBusy = statusMutation.isPending && pendingProductId === r.id;
                      return (
                        <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                          <fieldset
                            aria-label={`${r.title} ${zh ? "上下架控制" : "shelf controls"}`}
                            className="m-0 inline-flex items-center rounded-lg border border-[#e2ddd2] bg-[#faf8f4] p-0.5"
                          >
                            <button
                              type="button"
                              aria-pressed={isActive}
                              disabled={isActive || rowBusy}
                              onClick={() =>
                                statusMutation.mutate({ ids: [r.id], action: "publish" })
                              }
                              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                                isActive
                                  ? "bg-emerald-700 text-white shadow-2xs"
                                  : "cursor-pointer text-slate-600 hover:bg-white hover:text-emerald-800 disabled:opacity-50"
                              }`}
                            >
                              {zh ? "上架" : "On"}
                            </button>
                            <button
                              type="button"
                              aria-pressed={isDraft}
                              disabled={isDraft || rowBusy}
                              onClick={() =>
                                statusMutation.mutate({ ids: [r.id], action: "draft" })
                              }
                              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                                isDraft
                                  ? "bg-[#0f2140] text-white shadow-2xs"
                                  : "cursor-pointer text-slate-600 hover:bg-white hover:text-[#0f2140] disabled:opacity-50"
                              }`}
                            >
                              {zh ? "下架" : "Off"}
                            </button>
                          </fieldset>

                          <span className="h-4 w-px bg-[#e2ddd2]" aria-hidden="true" />

                          <fieldset
                            aria-label={`${r.title} ${zh ? "商品快捷管理" : "product actions"}`}
                            className="m-0 inline-flex items-center gap-1.5 border-0 p-0"
                          >
                            <RowProductActionsDialog product={r} refresh={refreshCatalogAndSkus} />
                            <ActionDialog
                              title={`${zh ? "删除商品" : "Delete product"} · ${r.title}`}
                              label={
                                <>
                                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>{zh ? "删除" : "Delete"}</span>
                                </>
                              }
                              variant="danger"
                              buttonSize="sm"
                            >
                              {(close) => (
                                <ActionForm
                                  onSuccess={close}
                                  label={zh ? "确认删除商品" : "Confirm delete"}
                                  submitVariant="danger"
                                  successMessage={zh ? "商品已删除" : "Product deleted"}
                                  refresh={refreshCatalogAndSkus}
                                  action={async () => {
                                    requireSuccess(
                                      await adminApiClient.DELETE("/v1/admin/products/{id}", {
                                        params: { path: { id: r.id } },
                                      }),
                                    );
                                    setSelected((prev) => prev.filter((id) => id !== r.id));
                                    setExpandedProductIds((prev) => {
                                      const next = new Set(prev);
                                      next.delete(r.id);
                                      return next;
                                    });
                                  }}
                                >
                                  <p className="col-span-full text-sm text-slate-700">
                                    {zh
                                      ? `确定永久删除商品「${r.title}」及其下全部包装规格吗？若存在历史订单记录，系统将自动拦截删除并建议改为下架或归档。`
                                      : `Permanently delete "${r.title}" and its SKUs? Products referenced by historical orders are protected and should be unpublished or archived instead.`}
                                  </p>
                                </ActionForm>
                              )}
                            </ActionDialog>
                          </fieldset>
                        </div>
                      );
                    },
                  },
                ]}
              />
            )}
          </QueryResult>
        </>
      )}

      <SkuEditorDialog
        open={skuDialogOpen}
        sku={editingSku}
        products={productSummariesQuery.data ?? []}
        defaultProductId={newSkuProductId}
        onClose={() => setSkuDialogOpen(false)}
      />

      <SkuImagePreviewDialog
        key={previewSku?.id ?? 0}
        sku={previewSku}
        onClose={() => setPreviewSku(null)}
        onUpdated={(updated) => setPreviewSku(updated)}
        onManageGallery={(targetSku) => {
          setEditingSku(targetSku);
          setNewSkuProductId(targetSku.product_id);
          setSkuDialogOpen(true);
        }}
      />
    </section>
  );
}

function RowProductActionsDialog({
  product,
  refresh,
}: {
  product: CatalogProductSummary;
  refresh: () => unknown;
}) {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const [action, setAction] = useState<(typeof catalogMetaBulkActions)[number]>("add_tag");

  return (
    <ActionDialog
      title={`${zh ? "编辑商品属性" : "Edit product"} · ${product.title}`}
      label={zh ? "编辑" : "Edit"}
      variant="secondary"
      buttonSize="sm"
    >
      {(close) => (
        <ActionForm
          onSuccess={close}
          label={actionLabel(action, lang)}
          refresh={refresh}
          action={async (form) => {
            const tag = formText(form, "tag");
            if ((action === "add_tag" || action === "remove_tag") && !tag) {
              throw new Error(zh ? "请输入标签。" : "Enter a tag.");
            }
            requireSuccess(
              await adminApiClient.POST("/v1/admin/products/bulk", {
                body: {
                  product_ids: [product.id],
                  action,
                  tag,
                  brand: formText(form, "brand"),
                  manufacturer: formText(form, "manufacturer"),
                  vitola: formText(form, "vitola"),
                },
              }),
            );
          }}
        >
          <SelectField
            name="action"
            label={zh ? "操作类型" : "Action"}
            items={catalogMetaBulkActions}
            value={action}
            onChange={setAction}
          />
          {(action === "add_tag" || action === "remove_tag") && (
            <TextField name="tag" label={zh ? "标签名称" : "Tag"} required />
          )}
          {action === "edit_metadata" && (
            <>
              <TextField name="brand" label={zh ? "品牌" : "Brand"} value={product.brand} />
              <TextField
                name="manufacturer"
                label={zh ? "制造商" : "Manufacturer"}
                value={product.manufacturer}
              />
              <TextField
                name="vitola"
                label={zh ? "型号 (Vitola)" : "Vitola"}
                value={product.vitola}
              />
            </>
          )}
          {action === "archive" && (
            <p className="col-span-full rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              {zh
                ? `确认将「${product.title}」归档？归档后前台商城不再展示，可随时点击「上架」恢复。`
                : `Archive "${product.title}"? It will be hidden from the storefront until re-published.`}
            </p>
          )}
        </ActionForm>
      )}
    </ActionDialog>
  );
}

/** Simplified Storefront Collections page: thematic groupings of products with thumbnail picker and optional auto rules. */
export function CollectionsPage() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";

  const collections = useQuery({
    queryKey: ["operations", "collections", lang],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/collections", {
        params: { query: { locale: lang } },
      });
      requireSuccess(result);
      return result.data?.collections ?? [];
    },
  });

  const allProductsQuery = useQuery({
    queryKey: ["operations", "catalog-picker", lang],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/products/catalog", {
        params: { query: { q: "", locale: lang } },
      });
      return result.data?.products ?? [];
    },
  });

  const catalogProducts = allProductsQuery.data ?? [];
  const productTitleMap = useMemo(
    () => new Map(catalogProducts.map((p) => [p.id, p.title])),
    [catalogProducts],
  );

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-[#0f2140]">{zh ? "商品系列" : "Collections"}</h1>
          <PageGuideButton page="collections" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ActionDialog
            title={zh ? "创建系列" : "New collection"}
            variant="primary"
            buttonSize="md"
            size="lg"
          >
            {(close) => (
              <CollectionEditor
                onSaved={close}
                refresh={collections.refetch}
                catalogProducts={catalogProducts}
              />
            )}
          </ActionDialog>
          <Link
            to="/catalog"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#d9d2c5] bg-white px-3.5 text-sm font-semibold text-[#0f2140] shadow-xs transition hover:border-[#0f2140]/40 hover:bg-[#f6f3ee]"
          >
            <span>{zh ? "返回商品与规格" : "Products & SKUs"}</span>
          </Link>
        </div>
      </header>

      <p className="rounded-xl border border-[#e5dfd3] bg-[#faf8f4] px-4 py-2.5 text-xs text-slate-600">
        {zh ? (
          <>
            <strong className="text-[#0f2140]">商品系列</strong>
            仅用于前台导航分类与专题专区（如「古巴雪茄」「精选促销」）；一个商品可同时加入多个系列，
            <strong>删除系列不会删除商品本身</strong>。
          </>
        ) : (
          <>
            <strong className="text-[#0f2140]">Collections</strong> group cigars into storefront
            categories. A product can belong to multiple collections; deleting a collection never
            deletes products.
          </>
        )}
      </p>

      <QueryResult query={collections}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              {
                label: zh ? "系列名称" : "Collection",
                sortValue: (r) => r.title,
                cell: (r) => (
                  <div>
                    <p className="font-semibold text-[#0f2140]">{r.title}</p>
                    <p className="font-mono text-xs text-slate-500">/{r.slug}</p>
                  </div>
                ),
              },
              {
                label: zh ? "包含商品" : "Products",
                sortValue: (r) => r.product_count,
                cell: (r) => {
                  const previewNames = r.product_ids
                    .slice(0, 2)
                    .map((id) => productTitleMap.get(id))
                    .filter((name): name is string => Boolean(name));
                  return (
                    <div className="max-w-md space-y-0.5">
                      <span className="font-semibold text-[#0f2140] tabular-nums">
                        {zh ? `${r.product_count} 款商品` : `${r.product_count} products`}
                      </span>
                      {previewNames.length > 0 ? (
                        <p className="truncate text-xs text-slate-500">
                          {previewNames.join("、")}
                          {r.product_ids.length > previewNames.length ? " …" : ""}
                        </p>
                      ) : r.collection_type === "automated" ? (
                        <p className="text-xs text-slate-500">
                          {zh ? "按自动条件动态收录" : "Auto-matched by rules"}
                        </p>
                      ) : null}
                    </div>
                  );
                },
              },
              {
                label: zh ? "分组方式" : "Mode",
                cell: (r) => (
                  <Badge className="border-[#e2ddd2] bg-[#faf8f4] text-[#0f2140]">
                    {r.collection_type === "automated"
                      ? zh
                        ? "自动条件"
                        : "Automated"
                      : zh
                        ? "手动勾选"
                        : "Manual"}
                  </Badge>
                ),
              },
              {
                label: zh ? "状态" : "Status",
                cell: (r) => (
                  <Badge
                    className={
                      r.is_active
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                        : "border-slate-300 bg-slate-100 text-slate-600"
                    }
                  >
                    {r.is_active ? (zh ? "前台展示" : "Active") : zh ? "已隐藏" : "Hidden"}
                  </Badge>
                ),
              },
              {
                label: zh ? "管理" : "Manage",
                align: "right",
                cell: (r) => (
                  <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                    <ActionDialog
                      title={`${zh ? "编辑系列" : "Edit collection"} · ${r.title}`}
                      label={zh ? "编辑系列" : "Edit"}
                      size="lg"
                    >
                      {(close) => (
                        <CollectionEditor
                          onSaved={close}
                          current={r}
                          refresh={collections.refetch}
                          catalogProducts={catalogProducts}
                        />
                      )}
                    </ActionDialog>
                    <ActionDialog
                      title={`${zh ? "删除商品系列" : "Delete collection"} · ${r.title}`}
                      label={
                        <>
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{zh ? "删除" : "Delete"}</span>
                        </>
                      }
                      variant="danger"
                      buttonSize="sm"
                    >
                      {(close) => (
                        <ActionForm
                          onSuccess={close}
                          label={zh ? "确认删除系列" : "Confirm delete"}
                          submitVariant="danger"
                          successMessage={zh ? "商品系列已删除" : "Collection deleted"}
                          refresh={collections.refetch}
                          action={async () => {
                            requireSuccess(
                              await adminApiClient.DELETE("/v1/admin/collections/{id}", {
                                params: { path: { id: r.id } },
                              }),
                            );
                          }}
                        >
                          <p className="col-span-full text-sm text-slate-700">
                            {zh
                              ? `确定删除商品系列「${r.title}（/${r.slug}）」吗？仅删除系列分组本身，系列内的商品不会被删除。`
                              : `Delete collection "${r.title} (/${r.slug})"? Products inside this collection will not be deleted.`}
                          </p>
                        </ActionForm>
                      )}
                    </ActionDialog>
                  </div>
                ),
              },
            ]}
          />
        )}
      </QueryResult>
    </section>
  );
}

const ruleFields = [
  { value: "origin_country", labelZh: "原产国 (如 CU/DO)", labelEn: "Origin (e.g. CU)" },
  { value: "brand", labelZh: "品牌", labelEn: "Brand" },
  { value: "tag", labelZh: "商品标签", labelEn: "Tag" },
  { value: "min_aficionado_score", labelZh: "品鉴评分", labelEn: "Aficionado score" },
  { value: "max_price_chf_cents", labelZh: "价格上限（人民币 ¥）", labelEn: "Max price (CNY ¥)" },
  { value: "on_sale", labelZh: "参与促销 (true)", labelEn: "On sale (true)" },
  { value: "is_new_arrival", labelZh: "新品 (true)", labelEn: "New arrival (true)" },
  { value: "is_featured", labelZh: "精选商品 (true)", labelEn: "Featured (true)" },
] as const;

const ruleOperators = [
  { value: "equals", labelZh: "等于", labelEn: "Equals" },
  { value: "contains", labelZh: "包含", labelEn: "Contains" },
  { value: "gte", labelZh: "大于或等于", labelEn: "Greater or equal" },
  { value: "lte", labelZh: "小于或等于", labelEn: "Less or equal" },
] as const;

function toDisplayRuleValue(rule: Rule): string {
  if (rule.field === "max_price_chf_cents") {
    const minor = Number.parseInt(rule.value, 10);
    if (Number.isFinite(minor) && minor > 0) {
      return formatMinorToMajorInput(minor);
    }
  }
  return rule.value;
}

function toWireRule(rule: Rule): Rule {
  if (rule.field === "max_price_chf_cents") {
    const minor = parseMajorToMinor(rule.value);
    if (minor !== null && minor > 0) {
      return { ...rule, value: String(minor) };
    }
  }
  return rule;
}

function CollectionEditor({
  current,
  refresh,
  onSaved,
  catalogProducts,
}: {
  current?: Collection;
  refresh: () => unknown;
  onSaved: () => void;
  catalogProducts: readonly CatalogProductSummary[];
}) {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const [automatic, setAutomatic] = useState(current?.collection_type === "automated");
  const [isActive, setIsActive] = useState(current?.is_active ?? true);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>(
    current?.product_ids ?? [],
  );
  const [productQuery, setProductQuery] = useState("");
  const [rules, setRules] = useState(() =>
    (current?.rules ?? []).map((rule, index) => ({
      rule: { ...rule, value: toDisplayRuleValue(rule) },
      key: index,
    })),
  );
  const [nextRuleKey, setNextRuleKey] = useState(rules.length);

  const filteredProducts = catalogProducts.filter((prod) => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return true;
    return prod.title.toLowerCase().includes(q) || prod.brand.toLowerCase().includes(q);
  });

  return (
    <ActionForm
      label={
        current ? (zh ? "保存系列" : "Save collection") : zh ? "创建系列" : "Create collection"
      }
      onSuccess={onSaved}
      refresh={refresh}
      action={async (form) => {
        if (automatic && (rules.length < 1 || rules.some(({ rule }) => !rule.value.trim())))
          throw new Error(zh ? "请至少添加一条完整规则。" : "Add at least one complete rule.");
        const body: CollectionInput = {
          slug: formText(form, "slug"),
          title_zh: formText(form, "title"),
          description_zh: formText(form, "description"),
          sort_order: current?.sort_order ?? 10,
          is_active: isActive,
          collection_type: automatic ? "automated" : "manual",
          rule_match: form.get("match") === "any" ? "any" : "all",
          rules: automatic ? rules.map(({ rule }) => toWireRule(rule)) : [],
          product_ids: automatic ? [] : selectedProductIds,
        };
        requireSuccess(
          current
            ? await adminApiClient.PATCH("/v1/admin/collections/{id}", {
                params: { path: { id: current.id } },
                body,
              })
            : await adminApiClient.POST("/v1/admin/collections", { body }),
        );
      }}
    >
      <TextField
        name="title"
        label={zh ? "系列名称" : "Collection title"}
        value={current?.title ?? ""}
        placeholder={zh ? "例如：古巴雪茄、精选特惠" : "e.g. Cuban Classics"}
        required
      />
      <TextField
        name="slug"
        label={zh ? "页面路径标识 (slug)" : "URL slug"}
        value={current?.slug ?? ""}
        placeholder="cuban-classics"
        required
      />
      <label>
        <span className="font-medium text-[#0f2140]">
          {zh ? "系列简介（选填）" : "Description"}
        </span>
        <textarea
          className="ops-input"
          name="description"
          rows={2}
          maxLength={500}
          defaultValue={current?.description ?? ""}
        />
      </label>
      <div className="flex items-center">
        <Switch
          checked={isActive}
          onCheckedChange={setIsActive}
          label={zh ? "前台启用显示" : "Active on storefront"}
        />
      </div>
      <AdminSelect
        label={zh ? "选品方式" : "Selection mode"}
        value={automatic ? "automatic" : "manual"}
        onValueChange={(value) => setAutomatic(value === "automatic")}
        options={[
          {
            value: "manual",
            label: zh ? "手动勾选商品（简单推荐）" : "Manual picker (Recommended)",
          },
          {
            value: "automatic",
            label: zh ? "按条件自动收录（高级）" : "Automated rules (Advanced)",
          },
        ]}
      />
      {automatic ? (
        <div className="admin-form-section admin-result space-y-3">
          <SelectField
            name="match"
            label={zh ? "匹配条件" : "Rule matching"}
            items={["all", "any"]}
            value={current?.rule_match ?? "all"}
          />
          {rules.map(({ rule, key }) => {
            function change(next: Rule) {
              setRules((prev) =>
                prev.map((row) => (row.key === key ? { ...row, rule: next } : row)),
              );
            }
            return (
              <fieldset
                key={key}
                className="admin-result grid gap-3 rounded-xl border border-stone-200 bg-[#faf8f4] p-3.5 sm:grid-cols-4 sm:items-end"
              >
                <AdminSelect
                  label={zh ? "字段" : "Field"}
                  value={rule.field}
                  onValueChange={(field) => change({ ...rule, field })}
                  options={ruleFields.map((f) => ({
                    value: f.value,
                    label: zh ? f.labelZh : f.labelEn,
                  }))}
                />
                <AdminSelect
                  label={zh ? "条件" : "Operator"}
                  value={rule.operator}
                  onValueChange={(operator) => change({ ...rule, operator })}
                  options={ruleOperators.map((op) => ({
                    value: op.value,
                    label: zh ? op.labelZh : op.labelEn,
                  }))}
                />
                <label>
                  <span className="font-medium text-[#0f2140]">{zh ? "匹配值" : "Value"}</span>
                  <input
                    className="ops-input"
                    value={rule.value}
                    required
                    onChange={(event) => change({ ...rule, value: event.target.value })}
                  />
                </label>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => setRules((prev) => prev.filter((row) => row.key !== key))}
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{zh ? "删除" : "Remove"}</span>
                </Button>
              </fieldset>
            );
          })}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setRules([
                ...rules,
                { key: nextRuleKey, rule: { field: "brand", operator: "equals", value: "" } },
              ]);
              setNextRuleKey(nextRuleKey + 1);
            }}
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{zh ? "添加匹配规则" : "Add rule"}</span>
          </Button>
        </div>
      ) : (
        <div className="admin-form-section admin-result space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[#0f2140]">
              {zh
                ? `选择包含商品（已选 ${selectedProductIds.length} 款）`
                : `Select products (${selectedProductIds.length} selected)`}
            </span>
            <Input
              type="search"
              placeholder={zh ? "按品名或品牌筛选…" : "Filter products…"}
              value={productQuery}
              onChange={(event) => setProductQuery(event.target.value)}
              className="sm:w-56"
            />
          </div>
          <div className="max-h-60 divide-y divide-[#f0ece3] overflow-y-auto rounded-xl border border-[#e2ddd2] bg-[#faf8f4] px-3">
            {filteredProducts.map((prod) => (
              <div key={prod.id} className="flex items-center gap-2.5 py-1.5">
                <img
                  src={resolveAdminMediaUrl(prod.primary_image_key)}
                  alt={prod.title}
                  className="h-9 w-9 shrink-0 rounded-md border border-[#e2ddd2] bg-white object-contain p-0.5"
                />
                <div className="min-w-0 flex-1">
                  <Checkbox
                    checked={selectedProductIds.includes(prod.id)}
                    onCheckedChange={(checked) => {
                      setSelectedProductIds((prev) =>
                        checked ? [...prev, prod.id] : prev.filter((id) => id !== prod.id),
                      );
                    }}
                    label={prod.title}
                    description={prod.brand}
                  />
                </div>
              </div>
            ))}
            {filteredProducts.length === 0 ? (
              <p className="py-4 text-center text-xs text-slate-500">
                {zh ? "未找到匹配商品" : "No matching products"}
              </p>
            ) : null}
          </div>
        </div>
      )}
    </ActionForm>
  );
}
