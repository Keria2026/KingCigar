import type { components } from "@repo/api-client";
import { Button, buttonClassName } from "@repo/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { Badge } from "../../components/ui/badge";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient, type SKUItem } from "../../lib/api";
import { useAdminLang, useAdminSearchTarget, useAdminSession } from "../layout/admin-shell";
import { AllSkusPanel } from "../skus/all-skus-panel";
import { SkuEditorDialog } from "../skus/sku-editor-dialog";
import { SkuImagePreviewDialog } from "../skus/sku-image-preview-dialog";
import { ActionForm, formText, requireSuccess, TextField } from "./action-form";
import { QueryResult } from "./query-result";

import { WorkspaceTable } from "./table";

export function CatalogPage() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const { target, clearTarget } = useAdminSearchTarget();
  const [query, setQuery] = useState("");
  const navigate = useNavigate({ from: "/catalog" });
  const setBrand = (brand: string) =>
    void navigate({ search: (prev) => ({ ...prev, brand: brand || undefined }) });
  const [editor, setEditor] = useState<SKUItem | "new" | null>(null);
  const [preview, setPreview] = useState<SKUItem | null>(null);
  const client = useQueryClient();
  const search = useSearch({ from: "/catalog" });
  const brand = search.brand ?? "";
  const brands = useCatalogBrands();
  useEffect(() => {
    if (target?.layer === "products" || target?.layer === "skus") {
      void navigate({ search: (prev) => ({ ...prev, brand: undefined }) });
      setQuery(target.layer === "products" ? target.label : target.value);
      clearTarget();
    }
  }, [target, clearTarget, navigate]);
  const brandOptions = (brands.data ?? []).map((b) => ({
    value: b.name,
    origin: b.origin ?? "",
    label: [b.name_zh, b.name_en].filter(Boolean).join(" · ") || b.name,
  }));
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">{zh ? "SKU 管理" : "SKU management"}</h1>
          <PageGuideButton page="catalog" />
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setEditor("new")}>{zh ? "新增 SKU" : "New SKU"}</Button>
        </div>
      </header>
      <AllSkusPanel
        brand={brand}
        brandFilter={
          <div className="min-w-0">
            <AdminSelect
              label={zh ? "品牌" : "Brand"}
              value={brand}
              onValueChange={setBrand}
              disabled={brands.isPending}
              options={[
                { value: "", label: zh ? "全部品牌" : "All brands" },
                ...brandOptions,
                ...(brand && !brandOptions.some((option) => option.value === brand)
                  ? [{ value: brand, label: brand }]
                  : []),
              ]}
            />
            {brands.isError && (
              <div role="alert" className="mt-1 flex items-center gap-2 text-xs text-rose-800">
                {zh ? "品牌加载失败" : "Could not load brands"}
                <button type="button" className="underline" onClick={() => void brands.refetch()}>
                  {zh ? "重试" : "Retry"}
                </button>
              </div>
            )}
          </div>
        }
        initialQuery={query}
        initialStockFilter={search.stock ?? "all"}
        onRefresh={() => client.invalidateQueries({ queryKey: ["admin-skus"] })}
        onEditSku={setEditor}
        onPreviewSku={setPreview}
      />
      <SkuEditorDialog
        open={editor !== null}
        sku={editor === "new" ? null : editor}
        brands={brandOptions}
        initialBrand={brand}
        onClose={() => setEditor(null)}
      />
      <SkuImagePreviewDialog
        key={preview?.id ?? 0}
        sku={preview}
        onUpdated={setPreview}
        onClose={() => setPreview(null)}
        onManageGallery={(item) => {
          setPreview(null);
          setEditor(item);
        }}
      />
    </section>
  );
}

function useCatalogBrands() {
  return useQuery({
    queryKey: ["catalog-brands"],
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/brands");
      requireSuccess(res);
      return res.data?.brands ?? [];
    },
  });
}

export function BrandsPage() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const { can } = useAdminSession();
  const writable = can("skus:write");
  const brands = useCatalogBrands();
  const client = useQueryClient();
  return (
    <section className="space-y-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold">{zh ? "品牌管理" : "Brand management"}</h1>
          <PageGuideButton page="brands" />
        </div>
        {writable && (
          <ActionDialog title={zh ? "新增品牌" : "New brand"} label={zh ? "新增品牌" : "New brand"}>
            {(close) => (
              <ActionForm
                label={zh ? "创建品牌" : "Create brand"}
                refresh={() => client.invalidateQueries({ queryKey: ["catalog-brands"] })}
                onSuccess={close}
                action={async (form) => {
                  requireSuccess(
                    await adminApiClient.POST("/v1/admin/brands", {
                      body: brandLabels(form),
                    }),
                  );
                }}
              >
                <BrandLabelFields zh={zh} />
              </ActionForm>
            )}
          </ActionDialog>
        )}
      </header>
      <QueryResult query={brands}>
        {(rows) => (
          <WorkspaceTable
            rows={rows}
            rowKey={(brand) => brand.name}
            columns={[
              {
                label: zh ? "中文名" : "Chinese name",
                cell: (b) => <strong>{b.name_zh || "—"}</strong>,
                sortValue: (b) => b.name_zh,
              },
              {
                label: zh ? "英文名" : "English name",
                cell: (b) => b.name_en || "—",
                sortValue: (b) => b.name_en,
              },
              { label: zh ? "产地" : "Origin", cell: (b) => b.origin || "—" },
              {
                label: zh ? "标签" : "Tags",
                cell: (b) => (
                  <div className="flex flex-wrap gap-1">
                    {b.tags?.map((tag) => (
                      <Badge key={tag}>{tag}</Badge>
                    ))}
                  </div>
                ),
              },
              {
                label: zh ? "操作" : "Actions",
                cell: (selected) => (
                  <div className="flex items-center gap-3">
                    <Link
                      to="/catalog"
                      search={{ brand: selected.name }}
                      className={buttonClassName("secondary", "sm")}
                    >
                      {zh ? "查看 SKU" : "View SKUs"}
                    </Link>
                    {writable && (
                      <ActionDialog
                        key={selected.name}
                        title={zh ? `编辑品牌 · ${selected.name}` : `Edit brand · ${selected.name}`}
                        label={zh ? "编辑品牌" : "Edit brand"}
                      >
                        {(close) => (
                          <ActionForm
                            onSuccess={close}
                            refresh={() =>
                              client.invalidateQueries({ queryKey: ["catalog-brands"] })
                            }
                            action={async (form) => {
                              requireSuccess(
                                await adminApiClient.PATCH("/v1/admin/brands", {
                                  body: { name: selected.name, ...brandLabels(form) },
                                }),
                              );
                            }}
                          >
                            <BrandLabelFields zh={zh} brand={selected} />
                          </ActionForm>
                        )}
                      </ActionDialog>
                    )}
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

function brandLabels(form: FormData) {
  return {
    name_zh: formText(form, "name_zh").trim(),
    name_en: formText(form, "name_en").trim(),
    origin: formText(form, "origin").trim(),
    tags: formText(form, "tags")
      .split(/[,，、\n]/)
      .map((tag) => tag.trim())
      .filter(Boolean),
  };
}
function BrandLabelFields({
  zh,
  brand,
}: {
  zh: boolean;
  brand?: components["schemas"]["CatalogBrand"];
}) {
  return (
    <>
      <TextField
        name="name_zh"
        label={zh ? "中文名" : "Chinese name"}
        required
        value={brand?.name_zh ?? ""}
        maxLength={80}
      />
      <TextField
        name="name_en"
        label={zh ? "英文名" : "English name"}
        required
        value={brand?.name_en ?? ""}
        maxLength={80}
      />
      <TextField
        name="origin"
        label={zh ? "品牌产地" : "Brand origin"}
        value={brand?.origin ?? ""}
        placeholder={zh ? "例如：古巴" : "e.g. Cuba"}
      />
      <TextField
        name="tags"
        label={zh ? "标签（用逗号分隔）" : "Tags (comma-separated)"}
        value={brand?.tags?.join(", ") ?? ""}
        placeholder={zh ? "例如：手工、限量" : "e.g. Handmade, Limited edition"}
      />
    </>
  );
}
