import { toast } from "@repo/liquid-glass";
import { Button, Checkbox, Switch } from "@repo/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Package, Plus, SlidersHorizontal, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { Input } from "../../components/ui/input";
import { adminApiClient } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
import { useAdminLang, useAdminSearchTarget } from "../layout/admin-shell";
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

export function CatalogPage() {
  const { lang } = useAdminLang();
  const { target, clearTarget } = useAdminSearchTarget();
  const zh = lang === "zh";
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [metaBulkAction, setMetaBulkAction] =
    useState<(typeof catalogMetaBulkActions)[number]>("add_tag");
  const [pendingProductId, setPendingProductId] = useState<number | null>(null);

  useEffect(() => {
    if (target?.layer === "products") {
      setSearch(target.label);
      setSelected([]);
      clearTarget();
    }
  }, [target, clearTarget]);

  const products = useQuery({
    queryKey: ["operations", "catalog", search, lang],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/products/catalog", {
        params: { query: { q: search, locale: lang } },
      });
      requireSuccess(result);
      return result.data?.products ?? [];
    },
  });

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
      void products.refetch();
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

  const rows = products.data ?? [];
  const selectableIds = rows.slice(0, 100).map((r) => r.id);
  const allVisibleSelected =
    selectableIds.length > 0 && selectableIds.every((id) => selected.includes(id));
  const hasSelection = selected.length > 0;

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#0f2140]">{zh ? "商品管理" : "Products"}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <CreateProduct refresh={products.refetch} />
          <Link
            to="/skus"
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#d9d2c5] bg-white px-4 text-sm font-semibold text-[#0f2140] shadow-xs transition hover:border-[#0f2140]/40 hover:bg-[#f6f3ee]"
          >
            <Package className="h-4 w-4 text-[#7c6131]" aria-hidden="true" />
            <span>{zh ? "SKU 规格管理" : "Manage SKUs"}</span>
          </Link>
        </div>
      </header>

      {/* Fixed-height table header toolbar: right-side batch actions stay mounted in place and gently fade in on selection with zero layout shift. */}
      <div className="admin-filter-bar flex min-h-14 flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Input
            type="search"
            aria-label={zh ? "搜索商品" : "Search products"}
            placeholder={zh ? "搜索雪茄名称、品牌或标签…" : "Search product title, brand, or tag…"}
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

          {/* Batch Shelf Group: Publish / Unpublish / Archive */}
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

          {/* Batch Attributes / Tags Group */}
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
                refresh={products.refetch}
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
                    <TextField name="manufacturer" label={zh ? "新制造商" : "New manufacturer"} />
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

      <QueryResult query={products} transitionKey={search}>
        {(tableRows) => (
          <WorkspaceTable
            rows={tableRows}
            rowKey={(r) => r.id}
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
                label: zh ? "商品" : "Product",
                sortValue: (r) => r.title,
                cell: (r) => (
                  <div>
                    <strong className="text-[#0f2140]">{r.title}</strong>
                    <div className="text-xs text-slate-600">
                      {r.brand} · #{r.id}
                    </div>
                  </div>
                ),
              },
              {
                label: zh ? "状态" : "Status",
                sortValue: (r) => r.status,
                cell: (r) => (
                  <Badge
                    className={
                      r.status === "active"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                        : r.status === "archived"
                          ? "border-slate-300 bg-slate-100 text-slate-600"
                          : "border-amber-300 bg-amber-50 text-amber-900"
                    }
                  >
                    {statusLabel(r.status, lang)}
                  </Badge>
                ),
              },
              {
                label: zh ? "可用库存" : "Stock",
                align: "right",
                sortValue: (r) => r.total_stock,
                cell: (r) => <span className="font-semibold">{r.total_stock}</span>,
              },
              {
                label: zh ? "标签" : "Tags",
                cell: (r) =>
                  r.tags.length > 0 ? (
                    <div className="flex flex-wrap gap-1">
                      {r.tags.map((tag) => (
                        <Badge key={tag} className="border-[#e2ddd2] bg-[#faf8f4] text-[#6a4c28]">
                          {tag}
                        </Badge>
                      ))}
                    </div>
                  ) : (
                    "—"
                  ),
              },
              {
                label: zh ? "常用操作" : "Actions",
                align: "right",
                cell: (r) => {
                  const isActive = r.status === "active";
                  const isDraft = r.status === "draft";
                  const rowBusy = statusMutation.isPending && pendingProductId === r.id;
                  return (
                    <div className="flex items-center justify-end gap-2 whitespace-nowrap">
                      {/* Grouped Shelf Controls (上架 / 下架) */}
                      <fieldset
                        aria-label={`${r.title} ${zh ? "上下架控制" : "shelf controls"}`}
                        className="m-0 inline-flex items-center rounded-lg border border-[#e2ddd2] bg-[#faf8f4] p-0.5"
                      >
                        <button
                          type="button"
                          aria-pressed={isActive}
                          disabled={isActive || rowBusy}
                          onClick={() => statusMutation.mutate({ ids: [r.id], action: "publish" })}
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
                          onClick={() => statusMutation.mutate({ ids: [r.id], action: "draft" })}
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

                      {/* Secondary Quick Management Group */}
                      <fieldset
                        aria-label={`${r.title} ${zh ? "商品快捷管理" : "product actions"}`}
                        className="m-0 inline-flex items-center gap-1.5 border-0 p-0"
                      >
                        <Link
                          to="/skus"
                          className="inline-flex h-7 items-center rounded-md border border-[#d9d2c5] bg-white px-2.5 text-xs font-semibold text-[#0f2140] transition hover:border-[#0f2140]/40 hover:bg-[#f6f3ee]"
                        >
                          {zh ? "规格 SKU" : "SKUs"}
                        </Link>
                        <RowProductActionsDialog product={r} refresh={products.refetch} />
                      </fieldset>
                    </div>
                  );
                },
              },
            ]}
          />
        )}
      </QueryResult>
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
      title={`${zh ? "维护商品" : "Edit product"} · ${product.title}`}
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
              <TextField name="manufacturer" label={zh ? "制造商" : "Manufacturer"} />
              <TextField name="vitola" label={zh ? "型号 (Vitola)" : "Vitola"} />
            </>
          )}
        </ActionForm>
      )}
    </ActionDialog>
  );
}

export function CollectionsPage() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";

  const collections = useQuery({
    queryKey: ["operations", "collections"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/collections");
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

  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-[#0f2140]">{zh ? "商品系列" : "Collections"}</h1>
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
      </header>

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
                label: zh ? "选品方式" : "Type",
                cell: (r) => (
                  <Badge className="border-[#e2ddd2] bg-[#faf8f4] text-[#0f2140]">
                    {r.collection_type === "automated"
                      ? zh
                        ? "自动规则"
                        : "Automated"
                      : zh
                        ? "手动选品"
                        : "Manual"}
                  </Badge>
                ),
              },
              {
                label: zh ? "商品数" : "Products",
                align: "right",
                sortValue: (r) => r.product_count,
                cell: (r) => <span className="font-semibold">{r.product_count}</span>,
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
                    {r.is_active ? (zh ? "启用" : "Active") : zh ? "停用" : "Inactive"}
                  </Badge>
                ),
              },
              {
                label: zh ? "管理" : "Manage",
                align: "right",
                cell: (r) => (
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
                ),
              },
            ]}
          />
        )}
      </QueryResult>
    </section>
  );
}

type Collection = import("@repo/api-client").components["schemas"]["CollectionItem"];
type CollectionInput = import("@repo/api-client").components["schemas"]["UpsertCollectionInput"];
type CatalogProductSummary =
  import("@repo/api-client").components["schemas"]["EnhancedProductItem"];
type Rule = CollectionInput["rules"][number];

const ruleFields = [
  { value: "origin_country", labelZh: "产区", labelEn: "Origin" },
  { value: "brand", labelZh: "品牌", labelEn: "Brand" },
  { value: "tag", labelZh: "标签", labelEn: "Tag" },
  { value: "min_aficionado_score", labelZh: "品鉴评分", labelEn: "Aficionado score" },
  { value: "max_price_chf_cents", labelZh: "价格上限（人民币分）", labelEn: "Max price (CNY fen)" },
  { value: "on_sale", labelZh: "参与促销", labelEn: "On sale" },
  { value: "is_new_arrival", labelZh: "新品", labelEn: "New arrival" },
  { value: "is_featured", labelZh: "精选商品", labelEn: "Featured" },
] as const;

const ruleOperators = [
  { value: "equals", labelZh: "等于", labelEn: "Equals" },
  { value: "contains", labelZh: "包含", labelEn: "Contains" },
  { value: "gte", labelZh: "大于或等于", labelEn: "Greater or equal" },
  { value: "lte", labelZh: "小于或等于", labelEn: "Less or equal" },
] as const;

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
    (current?.rules ?? []).map((rule, index) => ({ rule, key: index })),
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
          rules: automatic ? rules.map(({ rule }) => rule) : [],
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
        required
      />
      <TextField
        name="slug"
        label={zh ? "URL 标识 (slug)" : "URL slug"}
        value={current?.slug ?? ""}
        required
      />
      <label>
        <span className="font-medium text-[#0f2140]">{zh ? "系列简介" : "Description"}</span>
        <textarea
          className="ops-input"
          name="description"
          rows={3}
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
          { value: "manual", label: zh ? "手动勾选商品" : "Manual product picker" },
          { value: "automatic", label: zh ? "自动规则匹配" : "Automated rules" },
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
          <div className="max-h-56 divide-y divide-[#f0ece3] overflow-y-auto rounded-xl border border-[#e2ddd2] bg-[#faf8f4] px-3">
            {filteredProducts.map((prod) => (
              <div key={prod.id} className="py-1">
                <Checkbox
                  checked={selectedProductIds.includes(prod.id)}
                  onCheckedChange={(checked) => {
                    setSelectedProductIds((prev) =>
                      checked ? [...prev, prod.id] : prev.filter((id) => id !== prod.id),
                    );
                  }}
                  label={prod.title}
                  description={`${prod.brand} · #${prod.id}`}
                />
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
