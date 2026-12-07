import { Button, Checkbox, Switch } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Package, Plus, Trash2 } from "lucide-react";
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

const bulkActions = [
  "publish",
  "draft",
  "archive",
  "add_tag",
  "remove_tag",
  "edit_metadata",
] as const;

export function CatalogPage() {
  const { lang } = useAdminLang();
  const { target, clearTarget } = useAdminSearchTarget();
  const zh = lang === "zh";
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState<(typeof bulkActions)[number]>("publish");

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

      <div className="admin-filter-bar flex flex-wrap items-center justify-between gap-3">
        <Input
          type="search"
          aria-label={zh ? "搜索商品" : "Search products"}
          placeholder={zh ? "搜索雪茄名称、品牌或标签…" : "Search product title, brand, or tag…"}
          className="sm:max-w-xs"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setSelected([]);
          }}
        />

        {selected.length > 0 ? (
          <ActionDialog
            title={zh ? "批量编辑商品" : "Bulk edit products"}
            label={zh ? `批量操作（已选 ${selected.length} 项）` : `Bulk edit (${selected.length})`}
            variant="primary"
            buttonSize="sm"
          >
            {(close) => (
              <ActionForm
                onSuccess={() => {
                  close();
                  setSelected([]);
                }}
                label={`${actionLabel(bulkAction, lang)}（${selected.length}）`}
                refresh={products.refetch}
                action={async (form) => {
                  const action = bulkAction;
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
                  label={zh ? "批量操作" : "Action"}
                  items={bulkActions}
                  value={bulkAction}
                  onChange={setBulkAction}
                />
                {(bulkAction === "add_tag" || bulkAction === "remove_tag") && (
                  <TextField name="tag" label={zh ? "标签" : "Tag"} required />
                )}
                {bulkAction === "edit_metadata" && (
                  <>
                    <TextField name="brand" label={zh ? "新品牌" : "New brand"} />
                    <TextField name="manufacturer" label={zh ? "新制造商" : "New manufacturer"} />
                    <TextField name="vitola" label={zh ? "新型号" : "New vitola"} />
                  </>
                )}
              </ActionForm>
            )}
          </ActionDialog>
        ) : null}
      </div>

      <QueryResult query={products} transitionKey={search}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              {
                label: zh ? "选择" : "Select",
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
                  <Badge className="border-stone-200 bg-stone-50 text-slate-700">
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
            ]}
          />
        )}
      </QueryResult>
    </section>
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
  { value: "max_price_chf_cents", labelZh: "价格上限（瑞郎分）", labelEn: "Max price (CHF cents)" },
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
