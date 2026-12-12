"use client";

import { Button } from "@repo/ui";
import { useParams } from "next/navigation";
import { isSupportedLocale } from "../../i18n/config";
import { unavailableCopy } from "../../i18n/unavailable";

export default function StorefrontError() {
  const { locale } = useParams<{ locale: string }>();
  const copy = unavailableCopy[isSupportedLocale(locale) ? locale : "zh"];
  return (
    <section
      role="alert"
      className="mc-container flex min-h-72 flex-col items-center justify-center gap-4 py-10 text-center"
    >
      <h1 className="font-serif text-2xl font-bold text-[#0f2140]">{copy.page}</h1>
      <Button onClick={() => window.location.reload()}>{copy.retry}</Button>
    </section>
  );
}
