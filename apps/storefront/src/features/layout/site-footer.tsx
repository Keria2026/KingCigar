"use client";

import { resolveFooter } from "@repo/api-client/footer";
import type { FieldKey } from "@repo/api-client/storefront-fields";
import { AlertTriangle, Mail, MapPin, MessageCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";
import type { StoreLocale } from "../../i18n/config";
import type { CatalogBrand } from "../../lib/api";
import { InlineLink, InlineText } from "../preview/inline-fields";
import { useVisualPreview } from "../preview/visual-preview";

/**
 * Partner crest strip and 3-column dark-navy footer (#222f4c) with localized policy links,
 * Chinese Haitao payment methods, and Geneva vault provenance contact details.
 */
export function SiteFooter({
  locale,
  brands,
}: {
  locale: StoreLocale;
  brands: CatalogBrand[];
}): ReactElement {
  const { layout, editable, editField } = useVisualPreview();
  const footer = layout.footer;
  const content = resolveFooter(footer, locale);
  const zh = locale === "zh";
  const text = (key: FieldKey<"footer">) => (
    <InlineText
      field={{ scope: "footer", key }}
      value={content[key]}
      label={zh ? "页脚文案" : "Footer text"}
      multiline={key === "aboutBody" || key === "ageWarning"}
    />
  );
  return (
    <footer className="mt-8 wrap-anywhere border-t sm:mt-16 border-[#e5e1d8]">
      {/* Official Partner & Distributor Crest Strip */}
      <section className={`bg-[#f4f1ea] py-8 ${footer.show_partners ? "" : "hidden"}`}>
        <div className="mc-container">
          <p className="mb-5 text-center text-xs font-bold uppercase tracking-[0.2em] text-[#6a6357]">
            {text("partnerHeading")}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {content.partners.map((partner) => (
              <div
                key={partner.id}
                className="flex flex-col items-center justify-center rounded-lg border border-[#e3ded3] bg-white px-3 py-3 text-center"
              >
                <span className="font-serif text-sm font-bold tracking-wide text-[#0f2140]">
                  <InlineText
                    field={{ scope: "partner", itemId: partner.id, key: "name" }}
                    value={partner.name}
                    label={zh ? "合作伙伴名称" : "Partner name"}
                  />
                </span>
                <span className="mt-0.5 text-xs text-slate-600">
                  <InlineText
                    field={{ scope: "partner", itemId: partner.id, key: "subtitle" }}
                    value={partner.subtitle}
                    label={zh ? "合作伙伴说明" : "Partner subtitle"}
                  />
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main Navy 3-Column Footer (#222f4c) */}
      <div className="bg-[#222f4c] py-8 sm:py-12 text-slate-200">
        <div className="mc-container grid gap-10 md:grid-cols-3">
          {/* Column 1: About & Age Verification */}
          <div>
            <h3 className="font-serif text-xl font-semibold tracking-wide text-[#dcba83]">
              {text("aboutHeading")}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-200">{text("aboutBody")}</p>
            <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#dcba83]/35 bg-[#19263f] p-3.5 text-xs leading-relaxed text-[#f2ddb0]">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#dcba83]"
                aria-hidden="true"
              />
              <span>{text("ageWarning")}</span>
            </div>
          </div>

          {/* Column 2: Navigation & Haitao Policies */}
          <div className={`grid grid-cols-2 gap-6 text-sm ${footer.show_policies ? "" : "hidden"}`}>
            {brands.length > 0 ? (
              <div>
                <h4 className="mb-3 font-serif text-base font-semibold tracking-wider text-white">
                  {text("brandHeading")}
                </h4>
                <ul className="footer-links sm:space-y-2.5 text-slate-200">
                  {brands.map(({ name }) => (
                    <li key={name}>
                      <Link
                        href={`/${locale}/shop?brand=${encodeURIComponent(name)}`}
                        className="wrap-anywhere hover:text-[#dcba83]"
                      >
                        {name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div>
              <h4 className="mb-3 font-serif text-base font-semibold tracking-wider text-white">
                {text("haitaoHeading")}
              </h4>
              <ul className="footer-links sm:space-y-2.5 text-slate-200">
                {content.policies.map((policy) => (
                  <li key={policy.id}>
                    <InlineLink
                      locale={locale}
                      field={{ scope: "policy", itemId: policy.id, key: "href" }}
                      href={policy.href}
                      className="hover:text-[#dcba83]"
                    >
                      <InlineText
                        field={{ scope: "policy", itemId: policy.id, key: "label" }}
                        value={policy.label}
                        label={zh ? "政策链接名称" : "Policy label"}
                      />
                    </InlineLink>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Column 3: Geneva Contact */}
          <div className={`text-sm ${footer.show_contact ? "" : "hidden"}`}>
            <h4 className="mb-3 font-serif text-base font-semibold tracking-wider text-white">
              {text("contactHeading")}
            </h4>
            <dl className="space-y-3 text-slate-200">
              {[
                {
                  id: "address" as const,
                  Icon: MapPin,
                  label: text("addressLabel"),
                  value: content.contact.address,
                },
                {
                  id: "warehouse" as const,
                  Icon: ShieldCheck,
                  label: text("vaultLabel"),
                  value: content.contact.warehouse,
                },
                {
                  id: "email" as const,
                  Icon: Mail,
                  label: text("emailLabel"),
                  value: content.contact.email,
                },
                {
                  id: "wechat" as const,
                  Icon: MessageCircle,
                  label: text("wechatLabel"),
                  value: content.contact.wechat,
                },
              ]
                .filter(({ value }) => editable || value.trim())
                .map(({ id, Icon, label, value }) => (
                  <div key={id} className="flex items-start gap-2.5">
                    <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[#dcba83]" aria-hidden="true" />
                    <div className="min-w-0">
                      <dt className="font-semibold text-white">{label}</dt>
                      <dd
                        className={
                          id === "wechat"
                            ? "wrap-anywhere font-mono text-xs text-[#dcba83]"
                            : "wrap-anywhere text-xs text-slate-300"
                        }
                      >
                        {editable ? (
                          <InlineText
                            field={{ scope: "contact", key: id }}
                            value={value}
                            label={
                              zh
                                ? {
                                    email: "客服邮箱",
                                    wechat: "客服微信",
                                    warehouse: "恒湿仓信息",
                                    address: "总部联系地址",
                                  }[id]
                                : id
                            }
                          />
                        ) : id === "email" ? (
                          <a href={`mailto:${value}`} className="hover:underline">
                            {value}
                          </a>
                        ) : (
                          value
                        )}
                      </dd>
                    </div>
                  </div>
                ))}
            </dl>
          </div>
        </div>
      </div>

      {/* Bottom Legal & Payment Strip */}
      <div className={`bg-[#0a172d] py-5 text-slate-200 ${footer.show_payments ? "" : "hidden"}`}>
        <div className="mc-container flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="mr-1 text-xs text-slate-300">{text("paymentHeading")}</span>
            {content.payments.map((pill) => (
              <span
                key={pill.id}
                className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-[#0f2140]"
              >
                {editable ? (
                  <input
                    data-inline-control=""
                    type="color"
                    aria-label={zh ? "支付标识颜色" : "Badge color"}
                    className="size-5 cursor-pointer"
                    value={pill.color}
                    onChange={(event) =>
                      editField(
                        { scope: "payment", itemId: pill.id, key: "color" },
                        event.target.value,
                      )
                    }
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: pill.color }}
                  />
                )}
                <InlineText
                  field={{ scope: "payment", itemId: pill.id, key: "label" }}
                  value={pill.label}
                  label={zh ? "支付标识名称" : "Payment badge"}
                />
              </span>
            ))}
          </div>
          <p className="text-xs text-slate-300">{text("copyright")}</p>
        </div>
      </div>
    </footer>
  );
}
