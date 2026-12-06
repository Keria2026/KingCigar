import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Input } from "../../components/ui/input";
import { adminApiClient } from "../../lib/api";
import { statusLabel } from "../../lib/badges";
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
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<number[]>([]);
  const [bulkAction, setBulkAction] = useState<(typeof bulkActions)[number]>("publish");
  const products = useQuery({
    queryKey: ["operations", "catalog", search],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/products/catalog", {
        params: { query: { q: search, locale: "zh" } },
      });
      requireSuccess(result);
      return result.data?.products ?? [];
    },
  });
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">商品管理</h1>
        <Link to="/skus" className="ops-button">
          查看 SKU
        </Link>
      </header>
      <CreateProduct refresh={products.refetch} />
      <div className="admin-filter-bar">
        <Input
          type="search"
          aria-label="搜索商品"
          placeholder="搜索商品"
          className="sm:max-w-xs"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setSelected([]);
          }}
        />
      </div>
      {selected.length > 0 && (
        <ActionDialog title="批量编辑商品" label={`批量编辑（${selected.length}）`}>
          {(close) => (
            <ActionForm
              onSuccess={() => {
                close();
                setSelected([]);
              }}
              label={`${actionLabel(bulkAction)}（${selected.length}）`}
              refresh={products.refetch}
              action={async (form) => {
                const action = bulkAction;
                const tag = formText(form, "tag");
                if ((action === "add_tag" || action === "remove_tag") && !tag)
                  throw new Error("请输入标签。");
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
                label="批量操作"
                items={bulkActions}
                value={bulkAction}
                onChange={setBulkAction}
              />
              {(bulkAction === "add_tag" || bulkAction === "remove_tag") && (
                <TextField name="tag" label="标签" required />
              )}
              {bulkAction === "edit_metadata" && (
                <>
                  <TextField name="brand" label="新品牌" />
                  <TextField name="manufacturer" label="新制造商" />
                  <TextField name="vitola" label="新型号" />
                </>
              )}
            </ActionForm>
          )}
        </ActionDialog>
      )}
      <QueryResult query={products} transitionKey={search}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              {
                label: "选择",
                cell: (r) => (
                  <input
                    type="checkbox"
                    aria-label={`选择 ${r.title}`}
                    checked={selected.includes(r.id)}
                    disabled={selected.length >= 100 && !selected.includes(r.id)}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      setSelected((prev) =>
                        checked ? [...prev, r.id] : prev.filter((id) => id !== r.id),
                      );
                    }}
                  />
                ),
              },
              {
                label: "商品",
                cell: (r) => (
                  <>
                    <strong>{r.title}</strong>
                    <div>
                      {r.brand} · #{r.id}
                    </div>
                  </>
                ),
              },
              { label: "状态", cell: (r) => statusLabel(r.status) },
              { label: "可用库存", cell: (r) => r.total_stock },
              { label: "标签", cell: (r) => r.tags.join("、") || "—" },
            ]}
          />
        )}
      </QueryResult>
    </section>
  );
}

export function CollectionsPage() {
  const collections = useQuery({
    queryKey: ["operations", "collections"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/collections");
      requireSuccess(result);
      return result.data?.collections ?? [];
    },
  });
  return (
    <section className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold">商品系列</h1>
        <ActionDialog title="创建系列" variant="primary">
          {(close) => <CollectionEditor onSaved={close} refresh={collections.refetch} />}
        </ActionDialog>
      </header>
      <QueryResult query={collections}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(r) => r.id}
            columns={[
              { label: "系列", cell: (r) => r.title },
              {
                label: "方式",
                cell: (r) => (r.collection_type === "automated" ? "自动规则" : "手动"),
              },
              { label: "商品数", cell: (r) => r.product_count },
              { label: "状态", cell: (r) => (r.is_active ? "启用" : "停用") },
              {
                label: "管理",
                cell: (r) => (
                  <ActionDialog title={`编辑系列 · ${r.title}`} label="编辑系列">
                    {(close) => (
                      <CollectionEditor onSaved={close} current={r} refresh={collections.refetch} />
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
type Rule = CollectionInput["rules"][number];
const ruleFields = [
  { value: "origin_country", label: "产区" },
  { value: "brand", label: "品牌" },
  { value: "tag", label: "标签" },
  { value: "min_aficionado_score", label: "品鉴评分" },
  { value: "max_price_chf_cents", label: "价格上限（瑞郎分）" },
  { value: "on_sale", label: "参与促销" },
  { value: "is_new_arrival", label: "新品" },
  { value: "is_featured", label: "精选商品" },
] as const;
const ruleOperators = [
  { value: "equals", label: "等于" },
  { value: "contains", label: "包含" },
  { value: "gte", label: "大于或等于" },
  { value: "lte", label: "小于或等于" },
] as const;

function CollectionEditor({
  current,
  refresh,
  onSaved,
}: {
  current?: Collection;
  refresh: () => unknown;
  onSaved: () => void;
}) {
  const [automatic, setAutomatic] = useState(current?.collection_type === "automated");
  const [rules, setRules] = useState(() =>
    (current?.rules ?? []).map((rule, index) => ({ rule, key: index })),
  );
  const [nextRuleKey, setNextRuleKey] = useState(rules.length);
  return (
    <ActionForm
      label={current ? "保存系列" : "创建系列"}
      onSuccess={onSaved}
      refresh={refresh}
      action={async (form) => {
        const productIDs = formText(form, "ids")
          .split(/[,，\s]+/)
          .filter(Boolean)
          .map(Number);
        if (!automatic && productIDs.some((id) => !Number.isSafeInteger(id) || id < 1))
          throw new Error("请输入有效的商品 ID。");
        if (automatic && (rules.length < 1 || rules.some(({ rule }) => !rule.value.trim())))
          throw new Error("请至少添加一条完整规则。");
        const body: CollectionInput = {
          slug: formText(form, "slug"),
          title_zh: formText(form, "title"),
          description_zh: formText(form, "description"),
          sort_order: current?.sort_order ?? 10,
          is_active: form.has("active"),
          collection_type: automatic ? "automated" : "manual",
          rule_match: form.get("match") === "any" ? "any" : "all",
          rules: automatic ? rules.map(({ rule }) => rule) : [],
          product_ids: automatic ? [] : productIDs,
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
      <TextField name="title" label="系列名称" value={current?.title ?? ""} required />
      <TextField name="slug" label="URL 标识" value={current?.slug ?? ""} required />
      <label>
        系列简介
        <textarea
          className="ops-input"
          name="description"
          rows={3}
          maxLength={500}
          defaultValue={current?.description ?? ""}
        />
      </label>
      <label>
        启用
        <input
          type="checkbox"
          className="admin-switch"
          name="active"
          defaultChecked={current?.is_active ?? true}
        />
      </label>
      <AdminSelect
        label="选品方式"
        value={automatic ? "automatic" : "manual"}
        onValueChange={(value) => setAutomatic(value === "automatic")}
        options={[
          { value: "manual", label: "手动添加" },
          { value: "automatic", label: "自动规则" },
        ]}
      />
      {automatic ? (
        <div className="admin-form-section admin-result ops-form">
          <SelectField
            name="match"
            label="匹配条件"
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
                className="admin-result ops-form w-full rounded-lg border border-stone-200 p-3"
              >
                <AdminSelect
                  label="字段"
                  value={rule.field}
                  onValueChange={(field) => change({ ...rule, field })}
                  options={ruleFields}
                />
                <AdminSelect
                  label="条件"
                  value={rule.operator}
                  onValueChange={(operator) => change({ ...rule, operator })}
                  options={ruleOperators}
                />
                <label>
                  值
                  <input
                    className="ops-input"
                    value={rule.value}
                    required
                    onChange={(event) => change({ ...rule, value: event.target.value })}
                  />
                </label>
                <button
                  type="button"
                  className="ops-tab self-end"
                  onClick={() => setRules((prev) => prev.filter((row) => row.key !== key))}
                >
                  删除规则
                </button>
              </fieldset>
            );
          })}
          <button
            type="button"
            className="ops-tab justify-self-start"
            onClick={() => {
              setRules([
                ...rules,
                { key: nextRuleKey, rule: { field: "brand", operator: "equals", value: "" } },
              ]);
              setNextRuleKey(nextRuleKey + 1);
            }}
          >
            添加规则
          </button>
        </div>
      ) : (
        <div className="admin-form-section admin-result">
          <TextField
            name="ids"
            label="商品 ID（逗号分隔）"
            value={current?.product_ids.join(", ") ?? ""}
          />
        </div>
      )}
    </ActionForm>
  );
}
