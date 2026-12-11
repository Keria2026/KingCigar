import { ADMIN_INPUT_CLASS } from "../../components/ui/input";
import type { SKUItem } from "../../lib/api";

type Specifications = SKUItem["specifications"];

const textFields = [
  ["manufacturer", "制造商", "Manufacturer"],
  ["vitola", "品型", "Vitola"],
  ["wrapper_origin", "茄衣", "Wrapper"],
  ["binder_origin", "茄套", "Binder"],
  ["filler_origin", "茄芯", "Filler"],
  ["terroir_label", "产区／风土", "Terroir"],
  ["smoking_duration", "品吸时长", "Smoking time"],
] as const;

const dimensions = [
  ["length_mm", "长度（毫米）", "Length (mm)", 1],
  ["diameter_tenths_mm", "直径（毫米）", "Diameter (mm)", 10],
  ["ring_gauge", "环径", "Ring gauge", 1],
] as const;

export function SkuSpecificationFields({ specs, zh }: { specs?: Specifications; zh: boolean }) {
  return (
    <details className="rounded-xl border border-stone-200 bg-white">
      <summary className="cursor-pointer px-4 py-3 font-semibold text-[#0f2140]">
        {zh ? "进阶信息（选填）" : "Advanced specifications (optional)"}
      </summary>
      <div className="grid gap-3 border-t border-stone-200 p-4 sm:grid-cols-2">
        {textFields.map(([name, chinese, english]) => (
          <label key={name}>
            {zh ? chinese : english}
            <input
              name={name}
              defaultValue={specs?.[name] ?? ""}
              maxLength={250}
              className={ADMIN_INPUT_CLASS}
            />
          </label>
        ))}
        {dimensions.map(([name, chinese, english, units]) => (
          <label key={name}>
            {zh ? chinese : english}
            <input
              name={name}
              type="number"
              min={1 / units}
              max={32767 / units}
              step={1 / units}
              defaultValue={specs?.[name] ? specs[name] / units : ""}
              className={ADMIN_INPUT_CLASS}
            />
          </label>
        ))}
      </div>
    </details>
  );
}

export function readSpecifications(form: FormData): Specifications {
  const value = (name: keyof Specifications) => String(form.get(name) ?? "").trim();
  return {
    manufacturer: value("manufacturer"),
    vitola: value("vitola"),
    wrapper_origin: value("wrapper_origin"),
    binder_origin: value("binder_origin"),
    filler_origin: value("filler_origin"),
    terroir_label: value("terroir_label"),
    smoking_duration: value("smoking_duration"),
    length_mm: Number(value("length_mm")),
    diameter_tenths_mm: Math.round(Number(value("diameter_tenths_mm")) * 10),
    ring_gauge: Number(value("ring_gauge")),
  };
}
