import {
  type FooterContent,
  type FooterLocale,
  type FooterSettings,
  resolveFooter,
} from "@repo/api-client/footer";
import { Button } from "@repo/ui";
import { type ReactNode, useId } from "react";

function Field({
  label,
  value,
  change,
  type = "text",
  multiline = false,
  limit = 500,
}: {
  label: string;
  value: string;
  change: (value: string) => void;
  type?: string;
  multiline?: boolean;
  limit?: number;
}) {
  const id = useId();
  const props = {
    id,
    className: "ops-input w-full",
    value,
    maxLength: limit,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      change(e.target.value),
  };
  return (
    <label htmlFor={id} className="grid gap-1.5 text-xs font-semibold text-[#0f2140]">
      {label}
      {multiline ? <textarea {...props} rows={4} /> : <input {...props} type={type} />}
    </label>
  );
}

function Group({
  title,
  children,
  open = false,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details open={open} className="border-b border-[#ece8df] pb-3">
      <summary className="cursor-pointer py-2 text-sm font-bold text-[#0f2140]">{title}</summary>
      <div className="grid gap-3 pt-2">{children}</div>
    </details>
  );
}

function ItemList<T extends { id: string }>({
  items,
  change,
  create,
  fields,
  addLabel,
  zh,
}: {
  items: readonly T[];
  change: (items: T[]) => void;
  create: () => T;
  fields: (item: T, update: (item: T) => void) => ReactNode;
  addLabel: string;
  zh: boolean;
}) {
  return (
    <>
      {items.map((item, i) => (
        <div key={item.id} className="grid gap-2 rounded-md border border-[#e4ded3] p-2.5">
          {fields(item, (updated) =>
            change(items.map((row) => (row.id === item.id ? updated : row))),
          )}
          <Button
            size="sm"
            variant="secondary"
            className="justify-self-end"
            aria-label={zh ? `删除第 ${i + 1} 项` : `Remove item ${i + 1}`}
            onClick={() => change(items.filter((row) => row.id !== item.id))}
          >
            {zh ? "删除" : "Remove"}
          </Button>
        </div>
      ))}
      <Button
        variant="secondary"
        size="sm"
        disabled={items.length >= 24}
        onClick={() => change([...items, create()])}
      >
        {addLabel}
      </Button>
    </>
  );
}

export function FooterContentEditor({
  footer,
  locale,
  zh,
  onChange,
}: {
  footer: FooterSettings;
  locale: FooterLocale;
  zh: boolean;
  onChange: (footer: FooterSettings) => void;
}) {
  const shown = resolveFooter(footer, locale);
  const setContent = (changes: Partial<FooterContent>) =>
    onChange({
      ...footer,
      content: { ...footer.content, [locale]: { ...footer.content?.[locale], ...changes } },
    });
  const text = (cn: string, en: string) => (zh ? cn : en);
  const localized = (label: string) => `${label} · ${locale.toUpperCase()}`;
  const labelField = (
    key: Exclude<keyof FooterContent, "partners" | "payments" | "policies">,
    cn: string,
    en: string,
  ) => (
    <Field
      label={localized(text(cn, en))}
      value={shown[key]}
      change={(v) => setContent({ [key]: v })}
    />
  );
  const contactField = (key: keyof typeof shown.contact, cn: string, en: string) => (
    <Field
      label={text(cn, en)}
      type={key === "email" ? "email" : "text"}
      value={shown.contact[key]}
      change={(value) => onChange({ ...footer, contact: { ...footer.contact, [key]: value } })}
    />
  );
  return (
    <div className="grid gap-2">
      <Group title={text("客服与联系信息", "Customer service & contact details")} open>
        {contactField("email", "客服邮箱", "Support email")}
        {contactField("wechat", "客服微信", "WeChat ID")}
        {contactField("address", "总部地址", "Headquarters address")}
        {contactField("warehouse", "仓库信息", "Warehouse details")}
        <p className="text-xs text-slate-600">
          {text(
            "联系方式适用于所有语言，清空可隐藏该项。",
            "Contact details apply to all languages. Clear a value to hide it.",
          )}
        </p>
        <Group title={text("联系方式标题", "Contact headings")}>
          {labelField("contactHeading", "联系栏标题", "Contact section heading")}
          {labelField("emailLabel", "邮箱标签", "Email label")}
          {labelField("wechatLabel", "微信标签", "WeChat label")}
          {labelField("addressLabel", "地址标签", "Address label")}
          {labelField("vaultLabel", "仓库标签", "Warehouse label")}
        </Group>
      </Group>
      <Group title={text("品牌介绍与提示", "About the store & notice")} open>
        {labelField("aboutHeading", "品牌介绍标题", "About heading")}
        <Field
          label={localized(text("品牌介绍", "Brand introduction"))}
          multiline
          limit={2000}
          value={footer.about?.[locale] ?? shown.aboutBody}
          change={(v) => onChange({ ...footer, about: { ...footer.about, [locale]: v } })}
        />
        {labelField("ageWarning", "年龄与健康提示", "Age and health notice")}
      </Group>
      <Group title={text("合作伙伴名单", "Partner list")}>
        {labelField("partnerHeading", "合作伙伴标题", "Partner heading")}
        <ItemList
          items={shown.partners}
          zh={zh}
          change={(partners) => setContent({ partners })}
          create={() => ({ id: crypto.randomUUID(), name: "", subtitle: "" })}
          addLabel={text("添加合作伙伴", "Add partner")}
          fields={(item, update) => (
            <>
              <Field
                label={text("伙伴名称", "Partner name")}
                limit={160}
                value={item.name}
                change={(name) => update({ ...item, name })}
              />
              <Field
                label={text("伙伴说明", "Partner description")}
                limit={300}
                value={item.subtitle}
                change={(subtitle) => update({ ...item, subtitle })}
              />
            </>
          )}
        />
      </Group>
      <Group title={text("品牌与政策链接", "Brand and policy links")}>
        {labelField("brandHeading", "品牌栏标题", "Brand heading")}
        {labelField("haitaoHeading", "政策栏标题", "Policy heading")}
        <ItemList
          items={shown.policies}
          zh={zh}
          change={(policies) => setContent({ policies })}
          create={() => ({ id: crypto.randomUUID(), label: "", href: "" })}
          addLabel={text("添加政策链接", "Add policy link")}
          fields={(item, update) => (
            <>
              <Field
                label={text("链接名称", "Link label")}
                limit={160}
                value={item.label}
                change={(label) => update({ ...item, label })}
              />
              <Field
                label={text("跳转链接", "Destination")}
                value={item.href}
                change={(href) => update({ ...item, href })}
              />
            </>
          )}
        />
      </Group>
      <Group title={text("支付标识与版权", "Payment badges & copyright")}>
        {labelField("paymentHeading", "支付栏标题", "Payment heading")}
        {labelField("copyright", "版权文字", "Copyright text")}
        <ItemList
          items={shown.payments}
          zh={zh}
          change={(payments) => setContent({ payments })}
          create={() => ({ id: crypto.randomUUID(), label: "", color: "#0f2140" })}
          addLabel={text("添加支付标识", "Add payment badge")}
          fields={(item, update) => (
            <>
              <Field
                label={text("支付标识名称", "Payment badge label")}
                limit={160}
                value={item.label}
                change={(label) => update({ ...item, label })}
              />
              <Field
                label={text("标识颜色", "Badge color")}
                type="color"
                value={item.color}
                change={(color) => update({ ...item, color })}
              />
            </>
          )}
        />
      </Group>
    </div>
  );
}
