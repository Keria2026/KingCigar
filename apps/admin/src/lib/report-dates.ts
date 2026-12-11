import type { operations } from "@repo/api-client";

type ReportQuery = NonNullable<operations["get-operating-report"]["parameters"]["query"]>;
export type ReportPeriod = NonNullable<ReportQuery["period"]>;

const shanghaiDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Shanghai",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function shanghaiDay(instant = new Date()): string {
  return shanghaiDate.format(instant);
}

// Calendar dates are civil dates. Use UTC operations so the browser's time zone and DST cannot shift them.
export function shiftPeriod(day: string, period: ReportPeriod, offset: number): string {
  const d = new Date(`${day}T12:00:00Z`);
  if (period === "month") d.setUTCMonth(d.getUTCMonth() + offset, 1);
  else d.setUTCDate(d.getUTCDate() + offset * (period === "week" ? 7 : 1));
  return d.toISOString().slice(0, 10);
}

export function periodStart(day: string, period: ReportPeriod): string {
  if (period === "month") return `${day.slice(0, 7)}-01`;
  if (period === "day") return day;
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return shiftPeriod(day, "day", -((weekday + 6) % 7));
}

export function periodLabel(day: string, period: ReportPeriod, zh: boolean): string {
  const fmt = new Intl.DateTimeFormat(zh ? "zh-CN" : "en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: period === "month" ? "long" : "short",
    day: period === "month" ? undefined : "numeric",
  });
  const start = periodStart(day, period);
  const first = new Date(`${start}T12:00:00Z`);
  if (period !== "week") return fmt.format(first);
  return fmt.formatRange(first, new Date(`${shiftPeriod(start, "day", 6)}T12:00:00Z`));
}
