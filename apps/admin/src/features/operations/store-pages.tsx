import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ExternalLink } from "lucide-react";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { adminApiClient, STOREFRONT_BASE_URL } from "../../lib/api";
import { useAdminLang } from "../layout/admin-shell";
import { ActionForm, formText, requireSuccess, TextField } from "./action-form";
import { QueryResult } from "./query-result";

const locales = [
  { value: "zh", label: "中文" },
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
  { value: "de", label: "Deutsch" },
] as const;

const pages = [
  { id: "shipping-customs", zh: "物流与清关", en: "Shipping & Customs" },
  { id: "authenticity", zh: "正品保证", en: "Authenticity" },
  { id: "humidity-guarantee", zh: "湿度保障", en: "Humidity Guarantee" },
  { id: "about", zh: "关于我们", en: "About Us" },
  { id: "privacy", zh: "隐私政策", en: "Privacy Policy" },
  { id: "terms", zh: "服务条款", en: "Terms of Sale" },
] as const;

export function StorePages() {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const [slug, setSlug] = useState<string>(pages[0].id);
  const [locale, setLocale] = useState<(typeof locales)[number]["value"]>("zh");
  const path = { slug, locale };

  const page = useQuery({
    queryKey: ["operations", "page", locale, slug],
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/storefront/pages/{locale}/{slug}", {
        params: { path },
      });
      requireSuccess(result);
      if (!result.data) throw new Error(zh ? "无法读取页面。" : "Failed to load page.");
      return result.data.overridden ? (result.data.page ?? null) : null;
    },
  });

  const activePageLabel = (() => {
    const match = pages.find((item) => item.id === slug);
    return match ? (zh ? match.zh : match.en) : slug;
  })();

  return (
    <section className="ops-panel space-y-4">
      <div>
        <h2 className="text-lg font-semibold text-[#0f2140]">
          {zh ? "服务与保障内容页" : "Storefront Service Pages"}
        </h2>
        <p className="text-xs text-slate-600">
          {zh
            ? "按语言覆盖商城海淘指南、正品鉴真、69% 湿度保障等静态正文。"
            : "Override localized storefront policy and guide copy."}
        </p>
      </div>

      <div className="admin-filter-bar flex flex-wrap items-end gap-3">
        <AdminSelect
          label={zh ? "页面" : "Page"}
          className="w-full sm:w-52"
          value={slug}
          onValueChange={setSlug}
          options={pages.map((item) => ({ value: item.id, label: zh ? item.zh : item.en }))}
        />
        <AdminSelect
          label={zh ? "语言版本" : "Locale"}
          className="w-full sm:w-36"
          value={locale}
          onValueChange={setLocale}
          options={locales}
        />
        <a
          href={`${STOREFRONT_BASE_URL}/${locale}/pages/${slug}`}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-[#d9d2c5] bg-white px-3.5 text-sm font-semibold text-[#0f2140] shadow-xs transition hover:border-[#0f2140]/40 hover:bg-[#f6f3ee]"
          target="_blank"
          rel="noreferrer"
        >
          <span>{zh ? "预览已发布页面" : "Preview live page"}</span>
          <ExternalLink className="h-3.5 w-3.5 text-[#7c6131]" aria-hidden="true" />
        </a>
      </div>

      <QueryResult query={page} skeletonRows={2} skeletonColumns={3}>
        {(current) => (
          <div
            className="admin-result flex flex-wrap items-center gap-2.5"
            key={`${locale}/${slug}/${current ? "published" : "built-in"}`}
          >
            <ActionDialog
              title={`${zh ? "编辑页面" : "Edit page"} · ${activePageLabel}`}
              label={zh ? "编辑页面内容" : "Edit page"}
              variant="primary"
              buttonSize="md"
              size="lg"
            >
              {(close) => (
                <ActionForm
                  onSuccess={close}
                  label={zh ? "发布页面" : "Publish page"}
                  refresh={page.refetch}
                  action={async (form) => {
                    requireSuccess(
                      await adminApiClient.PUT("/v1/admin/storefront/pages/{locale}/{slug}", {
                        params: { path },
                        body: {
                          title: formText(form, "title"),
                          subtitle: formText(form, "subtitle"),
                          content: formText(form, "content"),
                        },
                      }),
                    );
                  }}
                >
                  <TextField
                    name="title"
                    label={zh ? "页面标题" : "Title"}
                    value={current?.title ?? ""}
                    required
                  />
                  <TextField
                    name="subtitle"
                    label={zh ? "副标题摘要" : "Subtitle"}
                    value={current?.subtitle ?? ""}
                  />
                  <label className="w-full">
                    <span className="font-medium text-[#0f2140]">{zh ? "正文内容" : "Body"}</span>
                    <textarea
                      className="ops-input min-h-40 w-full"
                      name="content"
                      defaultValue={current?.content ?? ""}
                      required
                      maxLength={20000}
                    />
                  </label>
                </ActionForm>
              )}
            </ActionDialog>
            {current ? (
              <ActionDialog
                title={`${zh ? "恢复内置内容" : "Reset to built-in"} · ${activePageLabel}`}
                label={zh ? "恢复默认内置内容" : "Reset built-in"}
                variant="danger"
                buttonSize="md"
              >
                {(close) => (
                  <ActionForm
                    onSuccess={close}
                    label={zh ? "确认恢复" : "Confirm reset"}
                    refresh={page.refetch}
                    action={async () => {
                      requireSuccess(
                        await adminApiClient.DELETE("/v1/admin/storefront/pages/{locale}/{slug}", {
                          params: { path },
                        }),
                      );
                    }}
                  >
                    <p className="col-span-full text-sm text-slate-700">
                      {zh
                        ? "确认删除自定义覆盖内容并恢复为系统内置版本？"
                        : "Remove custom override and restore built-in page copy?"}
                    </p>
                  </ActionForm>
                )}
              </ActionDialog>
            ) : null}
          </div>
        )}
      </QueryResult>
    </section>
  );
}
