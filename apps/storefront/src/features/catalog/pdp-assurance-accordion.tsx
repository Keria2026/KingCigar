"use client";

import {
  GlassAccordion,
  GlassAccordionContent,
  GlassAccordionItem,
  GlassAccordionTrigger,
} from "@repo/liquid-glass";
import type { ReactElement } from "react";
import type { StoreLocale } from "../../i18n/config";

const FAQ_COPY: Record<
  StoreLocale,
  {
    heading: string;
    items: Array<{ value: string; title: string; body: string }>;
  }
> = {
  zh: {
    heading: "日内瓦海淘与养护保障",
    items: [
      {
        value: "humidity",
        title: "69% Boveda 恒湿封装 · 全程不断湿",
        body: "所有雪茄自日内瓦 18°C / 69% RH 恒温雪松木保税库出库，标配食品级铝箔热封袋与 69% Boveda 双向保湿包，长途国际空运依然保持茄衣油润与弹性。",
      },
      {
        value: "customs",
        title: "原盒密封 / 智能分箱海淘方案",
        body: "结账时可根据清关偏好选择整盒原厂双封条直发或智能多包分箱寄递，系统自动附带合规中文申报指引与全程挂号物流追踪号。",
      },
      {
        value: "authenticity",
        title: "Intertabak AG 官方总代授权溯源",
        body: "古巴雪茄全部采购自瑞士 Habanos 独家官方总代 Intertabak AG，支持 Habanos 官网防伪序列号与瑞士橘标双重验真。",
      },
    ],
  },
  en: {
    heading: "Geneva Bonded Provenance & Dispatch",
    items: [
      {
        value: "humidity",
        title: "69% RH Boveda Transit Stabilization",
        body: "Every shipment leaves our 18°C / 69% RH Geneva cedar vault inside heavy barrier pouches paired with a two-way 69% Boveda pack for resilient wrapper oil.",
      },
      {
        value: "customs",
        title: "Factory Sealed or Smart Split-Parcel Packing",
        body: "Select intact original box dispatch or customs-friendly multi-parcel splitting directly at checkout with full registered tracking.",
      },
      {
        value: "authenticity",
        title: "Official Intertabak AG Provenance",
        body: "All Habanos releases arrive exclusively via authorized Swiss distributor Intertabak AG with verifiable factory barcode seals.",
      },
    ],
  },
  fr: {
    heading: "Garantie Genève & Conservation",
    items: [
      {
        value: "humidity",
        title: "Hydrométrie Boveda 69 % RH",
        body: "Expédition depuis nos caves climatisées à Genève sous sachet barrière scellé avec régulateur Boveda 69 %.",
      },
      {
        value: "customs",
        title: "Boîte scellée ou expédition fractionnée",
        body: "Choisissez l'envoi en boîte d'origine scellée ou le colisage fractionné optimisé dès le passage en caisse.",
      },
      {
        value: "authenticity",
        title: "Authenticité officielle Intertabak AG",
        body: "Habanos sourcés exclusivement via l'importateur officiel suisse Intertabak AG avec numéros de série vérifiables.",
      },
    ],
  },
  de: {
    heading: "Genfer Lagerung & Versandgarantie",
    items: [
      {
        value: "humidity",
        title: "69 % rF Boveda Klimaversand",
        body: "Jede Lieferung verlässt unser Genfer Zedernholzlager im Aromaschutzbeutel mit 69 % Boveda-Feuchtigkeitsregler.",
      },
      {
        value: "customs",
        title: "Originalversiegelt oder aufgeteilter Versand",
        body: "Wählen Sie beim Checkout zwischen versiegelter Originalkiste und zolloptimiertem Teilsendungs-Service.",
      },
      {
        value: "authenticity",
        title: "Zertifizierte Intertabak-AG-Herkunft",
        body: "Alle Habanos stammen direkt vom exklusiven Schweizer Importeur Intertabak AG inklusive prüfbarer Seriennummern.",
      },
    ],
  },
};

/** Interactive Liquid Glass tiles answering cross-border cigar humidification & provenance FAQs. */
export function PDPAssuranceAccordion({ locale }: { locale: StoreLocale }): ReactElement {
  const section = FAQ_COPY[locale];

  return (
    <div>
      <h2 className="mb-3 font-serif text-2xl font-semibold text-[#0f2140]">{section.heading}</h2>
      <div className="rounded border border-[#e5e1d8] bg-[#f8f7f4] p-3">
        <GlassAccordion
          variant="tiles"
          defaultValue={["humidity"]}
          tempo="quick"
          className="w-full"
        >
          {section.items.map((item) => (
            <GlassAccordionItem key={item.value} value={item.value}>
              <GlassAccordionTrigger>{item.title}</GlassAccordionTrigger>
              <GlassAccordionContent>{item.body}</GlassAccordionContent>
            </GlassAccordionItem>
          ))}
        </GlassAccordion>
      </div>
    </div>
  );
}
