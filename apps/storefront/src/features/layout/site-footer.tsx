import { AlertTriangle, Mail, MapPin, MessageCircle, ShieldCheck } from "lucide-react";
import Link from "next/link";
import type { ReactElement } from "react";
import { getDictionary, type StoreLocale } from "../../i18n/config";
import type { CollectionSummaryDTO } from "../../lib/api";
import { BRAND_CONFIG } from "../../lib/brand";

const COLLECTION_LINKS = [
  "cuban-cigars",
  "dominican-cigars",
  "nicaraguan-cigars",
  "hard-to-find",
  "accessories",
];

const FOOTER_POLICY_LABELS: Record<
  StoreLocale,
  {
    shipping: string;
    authenticity: string;
    humidity: string;
    track: string;
    terms: string;
  }
> = {
  zh: {
    shipping: "海淘直邮与分箱攻略",
    authenticity: "瑞士官方总代鉴真",
    humidity: "69% 恒温恒湿承诺",
    track: "订单与运单追踪",
    terms: "服务条款 · 18+ 声明",
  },
  en: {
    shipping: "Shipping & Customs Guide",
    authenticity: "Swiss Official Provenance",
    humidity: "69% RH Humidor Guarantee",
    track: "Track Order & Parcel",
    terms: "Terms of Sale · 18+ Policy",
  },
  fr: {
    shipping: "Expédition & Douanes",
    authenticity: "Authenticité Suisse Officielle",
    humidity: "Garantie Cave 69% HR",
    track: "Suivi de commande",
    terms: "Conditions générales · 18+",
  },
  de: {
    shipping: "Versand & Zollhinweise",
    authenticity: "Offizielle Schweizer Echtheit",
    humidity: "69% Humidor-Garantie",
    track: "Sendungsverfolgung",
    terms: "AGB · Ab 18 Jahren",
  },
};

const PAYMENT_PILLS = [
  { code: "UnionPay", label: "银联 UnionPay", color: "#d9261c" },
  { code: "Alipay", label: "支付宝 Alipay", color: "#1677ff" },
  { code: "WeChat", label: "微信支付 WeChat Pay", color: "#07c160" },
  { code: "Visa", label: "VISA", color: "#1a1f71" },
  { code: "Mastercard", label: "Mastercard", color: "#eb001b" },
  { code: "Amex", label: "AMEX", color: "#2e77bc" },
  { code: "Twint", label: "TWINT CH", color: "#111111" },
] as const;

/**
 * Partner crest strip and 3-column dark-navy footer (#222f4c) with localized policy links,
 * Chinese Haitao payment methods, and Geneva vault provenance contact details.
 */
export function SiteFooter({
  locale,
  collections,
}: {
  locale: StoreLocale;
  collections: CollectionSummaryDTO[];
}): ReactElement {
  const copy = getDictionary(locale);
  const policyLabels = FOOTER_POLICY_LABELS[locale];
  const collectionLinks = COLLECTION_LINKS.flatMap(
    (slug) => collections.find((collection) => collection.slug === slug) ?? [],
  );

  return (
    <footer className="mt-16 border-t border-[#e5e1d8]">
      {/* Official Partner & Distributor Crest Strip */}
      <section className="bg-[#f4f1ea] py-8">
        <div className="mc-container">
          <p className="mb-5 text-center text-xs font-bold uppercase tracking-[0.2em] text-[#6a6357]">
            {copy.footer.partnerHeading}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {BRAND_CONFIG.partnerCrests.map((partner) => (
              <div
                key={partner.id}
                className="flex flex-col items-center justify-center rounded-lg border border-[#e3ded3] bg-white px-3 py-3 text-center"
              >
                <span className="font-serif text-sm font-bold tracking-wide text-[#0f2140]">
                  {partner.name}
                </span>
                <span className="mt-0.5 text-xs text-slate-600">{partner.subtitle}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Main Navy 3-Column Footer (#222f4c) */}
      <div className="bg-[#222f4c] py-12 text-slate-200">
        <div className="mc-container grid gap-10 md:grid-cols-3">
          {/* Column 1: About & Age Verification */}
          <div>
            <h3 className="font-serif text-xl font-semibold tracking-wide text-[#dcba83]">
              {copy.footer.aboutHeading}
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-slate-200">{copy.footer.aboutBody}</p>
            <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-[#dcba83]/35 bg-[#19263f] p-3.5 text-xs leading-relaxed text-[#f2ddb0]">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#dcba83]"
                aria-hidden="true"
              />
              <span>{copy.footer.ageWarning}</span>
            </div>
          </div>

          {/* Column 2: Navigation & Haitao Policies */}
          <div className="grid grid-cols-2 gap-6 text-sm">
            {collectionLinks.length > 0 ? (
              <div>
                <h4 className="mb-3 font-serif text-base font-semibold tracking-wider text-white">
                  {copy.footer.exploreHeading}
                </h4>
                <ul className="space-y-2.5 text-slate-200">
                  {collectionLinks.map(({ slug, title }) => (
                    <li key={slug}>
                      <Link
                        href={`/${locale}/collections/${slug}`}
                        className="wrap-anywhere hover:text-[#dcba83]"
                      >
                        {title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div>
              <h4 className="mb-3 font-serif text-base font-semibold tracking-wider text-white">
                {copy.footer.haitaoHeading}
              </h4>
              <ul className="space-y-2.5 text-slate-200">
                <li>
                  <Link href={`/${locale}/pages/shipping-customs`} className="hover:text-[#dcba83]">
                    {policyLabels.shipping}
                  </Link>
                </li>
                <li>
                  <Link href={`/${locale}/pages/authenticity`} className="hover:text-[#dcba83]">
                    {policyLabels.authenticity}
                  </Link>
                </li>
                <li>
                  <Link
                    href={`/${locale}/pages/humidity-guarantee`}
                    className="hover:text-[#dcba83]"
                  >
                    {policyLabels.humidity}
                  </Link>
                </li>
                <li>
                  <Link href={`/${locale}/orders/track`} className="hover:text-[#dcba83]">
                    {policyLabels.track}
                  </Link>
                </li>
                <li>
                  <Link href={`/${locale}/pages/terms`} className="hover:text-[#dcba83]">
                    {policyLabels.terms}
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          {/* Column 3: Geneva Contact */}
          <div className="text-sm">
            <h4 className="mb-3 font-serif text-base font-semibold tracking-wider text-white">
              {copy.footer.contactHeading}
            </h4>
            <dl className="space-y-3 text-slate-200">
              <div className="flex items-start gap-2.5">
                <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#dcba83]" aria-hidden="true" />
                <div>
                  <dt className="font-semibold text-white">{copy.footer.addressLabel}</dt>
                  <dd className="text-xs text-slate-300">{BRAND_CONFIG.swissAddress}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <ShieldCheck
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#dcba83]"
                  aria-hidden="true"
                />
                <div>
                  <dt className="font-semibold text-white">{copy.footer.vaultLabel}</dt>
                  <dd className="text-xs text-slate-300">{BRAND_CONFIG.bondedWarehouse}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#dcba83]" aria-hidden="true" />
                <div>
                  <dt className="font-semibold text-white">{copy.footer.emailLabel}</dt>
                  <dd className="text-xs text-slate-300">{BRAND_CONFIG.supportEmail}</dd>
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <MessageCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-[#dcba83]"
                  aria-hidden="true"
                />
                <div>
                  <dt className="font-semibold text-white">{copy.footer.wechatLabel}</dt>
                  <dd className="font-mono text-xs text-[#dcba83]">{BRAND_CONFIG.wechatSupport}</dd>
                </div>
              </div>
            </dl>
          </div>
        </div>
      </div>

      {/* Bottom Legal & Payment Strip */}
      <div className="bg-[#0a172d] py-5 text-slate-200">
        <div className="mc-container flex flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-2">
            <span className="mr-1 text-xs text-slate-300">{copy.footer.paymentHeading}:</span>
            {PAYMENT_PILLS.map((pill) => (
              <span
                key={pill.code}
                className="inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-[#0f2140]"
              >
                <span
                  aria-hidden="true"
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: pill.color }}
                />
                {pill.label}
              </span>
            ))}
          </div>
          <p className="text-xs text-slate-300">{copy.footer.copyright}</p>
        </div>
      </div>
    </footer>
  );
}
