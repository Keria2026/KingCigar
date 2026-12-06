import { useMutation } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AdminSelect } from "../../components/ui/admin-select";

export function ActionForm({
  children,
  label = "保存",
  action,
  refresh,
  onSuccess,
}: {
  children?: ReactNode;
  label?: string;
  action: (form: FormData) => Promise<void>;
  refresh: () => unknown;
  onSuccess?: () => void;
}) {
  const mutation = useMutation({
    mutationFn: action,
    onSuccess: () => {
      void refresh();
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
        <p className="text-sm text-red-800" role="alert">
          {mutation.error.message}
        </p>
      )}
      <div className="ops-form-actions flex justify-end border-t border-stone-200 pt-3">
        <button className="ops-button" type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "提交中…" : label}
        </button>
      </div>
      {mutation.isSuccess && (
        <span className="sr-only" role="status">
          操作完成
        </span>
      )}
    </form>
  );
}

export function TextField({
  name,
  label,
  value,
  required = false,
}: {
  name: string;
  label: string;
  value?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input className="ops-input" name={name} defaultValue={value} required={required} />
    </label>
  );
}

export function NumberField({
  name,
  label,
  value,
  min = 0,
}: {
  name: string;
  label: string;
  value?: number;
  min?: number;
}) {
  return (
    <label>
      {label}
      <input
        className="ops-input"
        name={name}
        type="number"
        defaultValue={value}
        min={min}
        required
      />
    </label>
  );
}

const selectLabels: Record<string, string> = {
  publish: "上架",
  draft: "草稿 / 下架",
  archive: "归档",
  add_tag: "添加标签",
  remove_tag: "移除标签",
  edit_metadata: "编辑商品信息",
  all: "满足全部",
  any: "满足任一",
  active: "启用",
  disabled: "停用",
  suspended: "暂停",
  paused: "暂停",
  requested: "待处理",
  approved: "批准",
  completed: "完成",
  rejected: "拒绝",
  percentage_bps: "百分比折扣",
  fixed_chf_cents: "固定金额",
  free_shipping: "免运费",
  classic_navy_gold: "经典海军蓝",
  midnight_obsidian: "午夜黑",
  bordeaux_reserve: "波尔多红",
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
  return (
    <AdminSelect
      name={name}
      label={label}
      options={items.map((item) => ({ value: item, label: labels?.[item] ?? actionLabel(item) }))}
      defaultValue={items.find((item) => item === value)}
      onValueChange={onChange}
    />
  );
}

export function actionLabel(value: string): string {
  return selectLabels[value] ?? value;
}

export function formText(form: FormData, key: string) {
  return String(form.get(key) ?? "").trim();
}

export function requireSuccess(result: { error?: { detail?: string } | undefined }) {
  if (result.error) throw new Error(result.error.detail ?? "操作失败，请重试。");
}
