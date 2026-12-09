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
  ja: {
    heading: "ジュネーブ保税発送・品質保証",
    items: [
      {
        value: "humidity",
        title: "69% Boveda 恒湿シーリング梱包",
        body: "すべての発送はジュネーブ 18°C / 69% RH のスペイン杉保税庫から、高遮断防湿バッグと 69% Boveda 双方向調湿パックを同梱して出荷されます。",
      },
      {
        value: "customs",
        title: "純正木箱未開封 / スマート分割梱包",
        body: "チェックアウト時に未開封オリジナル木箱または通関しやすい複数小包へのスマート分割梱包を選択でき、国際追跡番号が付与されます。",
      },
      {
        value: "authenticity",
        title: "Intertabak AG スイス正規総代理店ルート",
        body: "すべてのハバノス製品はスイス唯一の公式総代理店 Intertabak AG 経由で仕入れられ、照合可能な正規バーコード封印が付帯します。",
      },
    ],
  },
  ko: {
    heading: "제네바 보세 직배송 및 품질 보증",
    items: [
      {
        value: "humidity",
        title: "69% Boveda 항습 밀봉 포장",
        body: "모든 시가는 제네바 18°C / 69% RH 스페인 삼나무 보세 금고에서 고차단 방습 파우치와 69% Boveda 양방향 보습팩을 함께 밀봉하여 발송됩니다.",
      },
      {
        value: "customs",
        title: "원박스 밀봉 / 스마트 분할 발송 선택",
        body: "결제 시 원박스 미개봉 직배송 또는 통관에 유리한 스마트 분할 소포 발송을 선택할 수 있으며 국제 등기 추적 번호가 제공됩니다.",
      },
      {
        value: "authenticity",
        title: "Intertabak AG 스위스 공식 총판 정품 출처",
        body: "모든 하바노스 시가는 스위스 공식 총판 Intertabak AG를 통해서만 공급되며 온라인 검증 가능한 정품 바코드 실링이 유지됩니다.",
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
