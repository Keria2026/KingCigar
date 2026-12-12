"use client";

import { GlassButtonGroup, GlassButtonGroupItem, GlassButtonGroupText } from "@repo/liquid-glass";
import { Minus, Plus } from "lucide-react";
import { getDictionary, type StoreLocale } from "../../i18n/config";

export function QuantityStepper({
  locale,
  value,
  onChange,
  min,
  max,
  compact = false,
}: {
  locale: StoreLocale;
  value: number;
  onChange: (quantity: number) => void;
  min: number;
  max?: number;
  compact?: boolean;
}) {
  const t = getDictionary(locale).pdp;
  return (
    <GlassButtonGroup
      aria-label={t.quantityLabel}
      size={compact ? "sm" : "lg"}
      material="tinted"
      className="store-quantity border border-[#d6d0c4] bg-white text-[#0f2140]"
    >
      <GlassButtonGroupItem
        aria-label={t.decreaseQuantity}
        disabled={value <= min}
        onClick={() => onChange(value - 1)}
      >
        <Minus aria-hidden="true" />
      </GlassButtonGroupItem>
      <GlassButtonGroupText
        aria-live="polite"
        aria-atomic="true"
        className="min-w-6 text-center font-bold tabular-nums"
      >
        {value}
      </GlassButtonGroupText>
      <GlassButtonGroupItem
        aria-label={t.increaseQuantity}
        disabled={max !== undefined && value >= max}
        onClick={() => onChange(value + 1)}
      >
        <Plus aria-hidden="true" />
      </GlassButtonGroupItem>
    </GlassButtonGroup>
  );
}
