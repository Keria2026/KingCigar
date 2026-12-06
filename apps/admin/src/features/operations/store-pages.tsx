import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ActionDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { adminApiClient, STOREFRONT_BASE_URL } from "../../lib/api";
import { ActionForm, formText, requireSuccess, TextField } from "./action-form";
import { QueryResult } from "./query-result";

const locales = [
  { value: "zh", label: "中文" },
  { value: "en", label: "English" },
  { value: "fr", label: "Français" },
  { value: "de", label: "Deutsch" },
] as const;
const pages = [
  ["shipping-customs", "物流与清关"],
  ["authenticity", "正品保证"],
  ["humidity-guarantee", "湿度保障"],
  ["about", "关于我们"],
  ["privacy", "隐私政策"],
  ["terms", "服务条款"],
] as const;

export function StorePages() {
  const [slug, setSlug] = useState<string>(pages[0][0]);
  const [locale, setLocale] = useState<(typeof locales)[number]["value"]>("zh");
  const path = { slug, locale };
  const page = useQuery({
    queryKey: ["operations", "page", locale, slug],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/store/pages/{locale}/{slug}", {
        params: { path },
      });
      if (result.response.status === 404) return null;
      requireSuccess(result);
      if (!result.data) throw new Error("无法读取页面。");
      return result.data;
    },
  });
  return (
    <section className="ops-panel space-y-4">
      <h2 className="text-lg font-semibold">服务页面</h2>
      <div className="admin-filter-bar flex flex-wrap">
        <AdminSelect
          label="页面"
          className="w-full sm:w-48"
          value={slug}
          onValueChange={setSlug}
          options={pages.map(([id, label]) => ({ value: id, label }))}
        />
        <AdminSelect
          label="语言"
          className="w-full sm:w-36"
          value={locale}
          onValueChange={setLocale}
          options={locales}
        />
        <a
          href={`${STOREFRONT_BASE_URL}/${locale}/pages/${slug}`}
          className="ops-tab inline-flex min-h-10 items-center"
          target="_blank"
          rel="noreferrer"
        >
          查看已发布页面
        </a>
      </div>
      <QueryResult query={page}>
        {(current) => (
          <div
            className="admin-result flex flex-wrap gap-2"
            key={`${locale}/${slug}/${current ? "published" : "built-in"}`}
          >
            <ActionDialog
              title={`编辑页面 · ${pages.find(([id]) => id === slug)?.[1] ?? slug}`}
              label="编辑页面"
            >
              {(close) => (
                <ActionForm
                  onSuccess={close}
                  label="发布页面"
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
                  <TextField name="title" label="标题" value={current?.title ?? ""} required />
                  <TextField name="subtitle" label="摘要" value={current?.subtitle ?? ""} />
                  <label className="w-full">
                    正文
                    <textarea
                      className="ops-input min-h-36 w-full"
                      name="content"
                      defaultValue={current?.content ?? ""}
                      required
                      maxLength={20000}
                    />
                  </label>
                </ActionForm>
              )}
            </ActionDialog>
            {current && (
              <ActionDialog
                title={`恢复内置内容 · ${pages.find(([id]) => id === slug)?.[1] ?? slug}`}
                label="恢复内置内容"
              >
                {(close) => (
                  <ActionForm
                    onSuccess={close}
                    label="确认恢复"
                    refresh={page.refetch}
                    action={async () => {
                      requireSuccess(
                        await adminApiClient.DELETE("/v1/admin/storefront/pages/{locale}/{slug}", {
                          params: { path },
                        }),
                      );
                    }}
                  />
                )}
              </ActionDialog>
            )}
          </div>
        )}
      </QueryResult>
    </section>
  );
}
