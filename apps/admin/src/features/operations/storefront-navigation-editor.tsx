import {
  type HeaderNavItem,
  headerNavItems,
  headerNavLabel,
  NAVIGATION_REGION,
} from "@repo/api-client/navigation";
import { Button, Switch } from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, GripVertical, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { AdminSelect } from "../../components/ui/admin-select";
import { adminApiClient } from "../../lib/api";
import { requireSuccess } from "./action-form";
import type { HomeLayout, PreviewLocale } from "./storefront-editor-types";
import { moveById, moveByOffset } from "./storefront-layout-utils";

export function StorefrontNavigationEditor({
  header,
  region,
  locale,
  zh,
  editable,
  onSelect,
  onChange,
}: {
  header: HomeLayout["header"];
  region: string;
  locale: PreviewLocale;
  zh: boolean;
  editable: boolean;
  onSelect: (region: string) => void;
  onChange: (items: HeaderNavItem[]) => void;
}) {
  const items = headerNavItems(header);
  const selectedId = region.slice(NAVIGATION_REGION.length);
  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const [dragged, setDragged] = useState("");
  const [over, setOver] = useState("");
  const brands = useQuery({
    queryKey: ["navigation-brands", locale],
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/brands");
      requireSuccess(res);
      return res.data?.brands ?? [];
    },
  });
  const catalog = brands.data ?? [];
  const title = (item: HeaderNavItem) => headerNavLabel(item, locale);
  const select = (id: string) => onSelect(NAVIGATION_REGION + id);
  const patch = (next: HeaderNavItem) =>
    onChange(items.map((item) => (item.id === next.id ? next : item)));
  const changeKind = (kind: string) => {
    if (!selected || kind === selected.kind) return;
    const base = { id: selected.id, label: selected.label, enabled: selected.enabled };
    if (kind === "brand") patch({ ...base, kind, brand_name: catalog[0]?.name ?? "" });
    if (kind === "cigar_menu" || kind === "origin_menu")
      patch({ id: base.id, enabled: base.enabled, kind });
    if (kind === "link")
      patch({
        ...base,
        kind,
        href: selected.brand_name
          ? `/shop?brand=${encodeURIComponent(selected.brand_name)}`
          : "/shop",
        label: { ...base.label, [locale]: title(selected) },
      });
  };
  return (
    <div className="space-y-4 p-4">
      <ol className="space-y-1" aria-label={zh ? "导航入口顺序" : "Navigation order"}>
        {items.map((item, index) => (
          <li
            key={item.id}
            draggable={editable}
            className={`flex items-center gap-1 rounded-lg border p-1.5 ${over === item.id && dragged !== item.id ? "border-[#80632e]" : selected?.id === item.id ? "border-[#b8965c] bg-[#faf5e9]" : "border-stone-200"}`}
            onDragStart={(event) => {
              setDragged(item.id);
              event.dataTransfer.setData("application/x-cigar-nav", item.id);
              event.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(event) => {
              if (editable && dragged) {
                event.preventDefault();
                setOver(item.id);
              }
            }}
            onDragEnd={() => {
              setDragged("");
              setOver("");
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (editable && dragged) {
                onChange(moveById(items, dragged, item.id));
                select(dragged);
              }
              setDragged("");
              setOver("");
            }}
          >
            <GripVertical
              className="size-4 shrink-0 cursor-grab text-stone-400"
              aria-hidden="true"
            />
            <button
              type="button"
              aria-pressed={selected?.id === item.id}
              onClick={() => select(item.id)}
              className={`min-w-0 flex-1 truncate text-left text-sm font-semibold ${item.enabled ? "text-[#0f2140]" : "text-stone-500"}`}
            >
              {title(item) || (zh ? "未命名入口" : "Untitled link")}
            </button>
            {!item.enabled && (
              <span className="text-xs text-stone-500">{zh ? "隐藏" : "Hidden"}</span>
            )}
            {([-1, 1] as const).map((offset) => (
              <button
                key={offset}
                type="button"
                aria-label={
                  offset === -1
                    ? zh
                      ? "上移入口"
                      : "Move link up"
                    : zh
                      ? "下移入口"
                      : "Move link down"
                }
                disabled={!editable || index + offset < 0 || index + offset >= items.length}
                className="rounded p-1.5 text-slate-600 hover:bg-white disabled:opacity-30"
                onClick={() => {
                  onChange(moveByOffset(items, index, offset));
                  select(item.id);
                }}
              >
                {offset === -1 ? (
                  <ArrowUp className="size-3.5" />
                ) : (
                  <ArrowDown className="size-3.5" />
                )}
              </button>
            ))}
          </li>
        ))}
      </ol>
      <Button
        variant="secondary"
        size="sm"
        disabled={!editable || items.length >= 24}
        onClick={() => {
          const id = `link-${crypto.randomUUID()}`;
          onChange([
            ...items,
            {
              id,
              kind: "link",
              enabled: true,
              href: "/shop",
              label: {
                [locale]: { zh: "新入口", en: "New link", ja: "新しいリンク", ko: "새 링크" }[
                  locale
                ],
              },
            },
          ]);
          select(id);
        }}
      >
        <Plus className="size-4" aria-hidden="true" />
        {zh ? "添加入口" : "Add link"}
      </Button>
      {selected && (
        <fieldset
          key={selected.id}
          disabled={!editable}
          className="grid min-w-0 gap-4 border-t border-stone-200 pt-4"
        >
          <Switch
            checked={selected.enabled}
            onCheckedChange={(enabled) => patch({ ...selected, enabled })}
            label={zh ? "显示此入口" : "Show this entry"}
          />
          <label className="grid gap-1.5 text-xs font-semibold">
            {zh ? "导航名称" : "Navigation label"} · {locale.toUpperCase()}
            <input
              className="ops-input w-full"
              value={selected.label?.[locale] ?? title(selected)}
              placeholder={
                title({ ...selected, label: undefined }) || (zh ? "输入名称" : "Enter a label")
              }
              onChange={(event) =>
                patch({ ...selected, label: { ...selected.label, [locale]: event.target.value } })
              }
            />
          </label>
          {selected.kind === "brand" && (
            <p className="-mt-3 text-xs text-slate-600">
              {zh ? "名称留空时，显示品牌名称。" : "Leave the label blank to use the brand name."}
            </p>
          )}
          <AdminSelect
            label={zh ? "入口类型" : "Destination type"}
            value={selected.kind}
            onValueChange={changeKind}
            options={[
              { value: "link", label: zh ? "页面链接" : "Page link" },
              {
                value: "brand",
                label: zh ? "品牌" : "Brand",
                disabled: !catalog.length && selected.kind !== "brand",
              },
              {
                value: "cigar_menu",
                label: zh ? "品牌索引下拉菜单" : "Brand directory",
                disabled: items.some(
                  (item) => item.kind === "cigar_menu" && item.id !== selected.id,
                ),
              },
              {
                value: "origin_menu",
                label: zh ? "产区分类下拉菜单" : "Origin directory",
                disabled: items.some(
                  (item) => item.kind === "origin_menu" && item.id !== selected.id,
                ),
              },
            ]}
          />
          {selected.kind === "brand" && (
            <AdminSelect
              label={zh ? "目标品牌" : "Target brand"}
              value={selected.brand_name ?? ""}
              onValueChange={(brand_name) => patch({ ...selected, brand_name })}
              options={[
                ...(!catalog.some((c) => c.name === selected.brand_name)
                  ? [
                      {
                        value: selected.brand_name ?? "",
                        label: selected.brand_name || (zh ? "选择品牌" : "Choose a brand"),
                      },
                    ]
                  : []),
                ...catalog.map((c) => ({ value: c.name, label: c.name })),
              ]}
            />
          )}
          {selected.kind === "link" && (
            <label className="grid gap-1.5 text-xs font-semibold">
              {zh ? "跳转链接" : "Destination URL"}
              <input
                className="ops-input w-full"
                value={selected.href ?? ""}
                placeholder="/shop"
                onChange={(event) => patch({ ...selected, href: event.target.value })}
              />
              <span className="font-normal text-slate-600">
                {zh
                  ? "站内路径以 / 开头，外部链接使用 https://"
                  : "Use a /path or an https:// URL."}
              </span>
            </label>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="justify-self-start text-rose-700"
            onClick={() => {
              const index = items.findIndex((item) => item.id === selected.id);
              const next = items.filter((item) => item.id !== selected.id);
              onChange(next);
              select(next[index]?.id ?? next[index - 1]?.id ?? "");
            }}
          >
            <Trash2 className="size-4" aria-hidden="true" />
            {zh ? "删除入口" : "Remove entry"}
          </Button>
        </fieldset>
      )}
      {brands.isError && (
        <button type="button" onClick={() => void brands.refetch()} className="text-xs underline">
          {zh ? "品牌列表加载失败，重试" : "Retry loading brands"}
        </button>
      )}
    </div>
  );
}
