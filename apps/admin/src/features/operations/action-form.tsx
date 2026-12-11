import { toast } from "@repo/liquid-glass";
import { Button, type ButtonProps } from "@repo/ui";
import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { useAdminDialogClose } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { useAdminLang } from "../layout/admin-shell";

export function ActionForm({
  children,
  label,
  action,
  refresh,
  onSuccess,
  onCancel,
  successMessage,
  submitVariant = "primary",
}: {
  children?: ReactNode;
  label?: string;
  action: (form: FormData) => Promise<void>;
  refresh: () => unknown;
  onSuccess?: () => void;
  onCancel?: () => void;
  successMessage?: string;
  submitVariant?: ButtonProps["variant"];
}) {
  const { lang } = useAdminLang();
  const zh = lang === "zh";
  const dialogClose = useAdminDialogClose();
  const cancelHandler = onCancel ?? dialogClose;
  const submitLabel = label ?? (zh ? "保存" : "Save");

  const mutation = useMutation({
    mutationFn: action,
    onSuccess: () => {
      void refresh();
      toast.success(successMessage ?? (zh ? `${submitLabel}成功` : "Saved successfully"));
      onSuccess?.();
    },
  });

  return (
    <form
      className="ops-form"
      onSubmit={(event) => {
        event.preventDefault();
        mutation.mutate(new FormData(event.currentTarget));
      }}
    >
      {children}
      {mutation.isError && (
        <p
          className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
          role="alert"
        >
          {mutation.error.message}
        </p>
      )}
      <div className="ops-form-actions flex flex-wrap justify-end gap-2.5 border-t border-stone-200 pt-3.5">
        {cancelHandler ? (
          <Button variant="secondary" onClick={cancelHandler} disabled={mutation.isPending}>
            {zh ? "取消" : "Cancel"}
          </Button>
        ) : null}
        <Button type="submit" variant={submitVariant} disabled={mutation.isPending}>
          {mutation.isPending ? (zh ? "提交中…" : "Saving…") : submitLabel}
        </Button>
      </div>
      {mutation.isSuccess && (
        <span className="sr-only" role="status">
          {zh ? "操作完成" : "Completed"}
        </span>
      )}
    </form>
  );
}

export function TextField({
  name,
  label,
  value,
  placeholder,
  required = false,
  maxLength,
}: {
  name: string;
  label: string;
  value?: string;
  placeholder?: string;
  required?: boolean;
  maxLength?: number;
}) {
  return (
    <label>
      <span className="font-medium text-[#0f2140]">{label}</span>
      <input
        className="ops-input"
        name={name}
        defaultValue={value}
        placeholder={placeholder}
        required={required}
        maxLength={maxLength}
      />
    </label>
  );
}

export function NumberField({
  name,
  label,
  value,
  min = 0,
  step = 1,
}: {
  name: string;
  label: string;
  value?: number;
  min?: number;
  step?: number | "any";
}) {
  return (
    <label>
      <span className="font-medium text-[#0f2140]">{label}</span>
      <input
        className="ops-input tabular-nums"
        name={name}
        type="number"
        defaultValue={value}
        min={min}
        step={step}
        required
      />
    </label>
  );
}

const selectLabels: Record<string, { zh: string; en: string }> = {
  publish: { zh: "上架", en: "Publish" },
  draft: { zh: "草稿 / 下架", en: "Draft / Unpublish" },
  archive: { zh: "归档", en: "Archive" },
  add_tag: { zh: "添加标签", en: "Add tag" },
  remove_tag: { zh: "移除标签", en: "Remove tag" },
  edit_metadata: { zh: "编辑商品信息", en: "Edit metadata" },
  all: { zh: "满足全部", en: "Match all" },
  any: { zh: "满足任一", en: "Match any" },
  active: { zh: "启用", en: "Active" },
  disabled: { zh: "停用", en: "Disabled" },
  suspended: { zh: "暂停", en: "Suspended" },
  paused: { zh: "暂停", en: "Paused" },
  requested: { zh: "待处理", en: "Requested" },
  approved: { zh: "批准", en: "Approved" },
  completed: { zh: "完成", en: "Completed" },
  rejected: { zh: "拒绝", en: "Rejected" },
  percentage_bps: { zh: "百分比折扣", en: "Percentage" },
  fixed_chf_cents: { zh: "固定金额", en: "Fixed amount" },
  free_shipping: { zh: "免运费", en: "Free shipping" },
  classic_navy_gold: { zh: "经典海军蓝", en: "Classic Navy & Gold" },
  midnight_obsidian: { zh: "午夜黑", en: "Midnight Obsidian" },
  bordeaux_reserve: { zh: "波尔多红", en: "Bordeaux Reserve" },
};

export function SelectField<const T extends string>({
  name,
  label,
  items,
  value,
  onChange,
  labels,
}: {
  name: string;
  label: string;
  items: readonly T[];
  value?: string;
  onChange?: (value: T) => void;
  labels?: Partial<Record<T, string>>;
}) {
  const { lang } = useAdminLang();
  return (
    <AdminSelect
      name={name}
      label={label}
      options={items.map((item) => ({
        value: item,
        label: labels?.[item] ?? actionLabel(item, lang),
      }))}
      defaultValue={items.find((item) => item === value)}
      onValueChange={onChange}
    />
  );
}

export function actionLabel(value: string, lang: "zh" | "en" = "zh"): string {
  const entry = selectLabels[value];
  return entry ? entry[lang] : value;
}

export function formText(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

export function requireSuccess(result: { error?: { detail?: string } | undefined }) {
  if (result.error) throw new Error(result.error.detail ?? "操作失败，请重试。");
}
