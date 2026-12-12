import type { components } from "@repo/api-client";
import { GlassTabs } from "@repo/liquid-glass";
import { formatMinorAmount } from "@repo/ui";
import { useEffect, useId, useRef, useState } from "react";

type Point = components["schemas"]["OperatingPoint"];
type Metric = "sales" | "profit" | "orders";

export function ReportTrend({
  points,
  prior,
  hourly,
  zh,
}: {
  points: Point[];
  prior: Point[];
  hourly: boolean;
  zh: boolean;
}) {
  const [metric, setMetric] = useState<Metric>("sales");
  const [cursor, setCursor] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(Math.max(260, Math.floor(el.clientWidth))));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const count = Math.max(points.length, prior.length, 1);
  const selected = Math.min(cursor ?? Math.max(points.length - 1, 0), count - 1);
  const fmt = (n: number) =>
    metric === "orders" ? String(n) : formatMinorAmount(n, "HKD", zh ? "zh" : "en");
  const values = [...points, ...prior].map((p) => p[metric]);
  const low = Math.min(0, ...values),
    high = Math.max(metric === "orders" ? 1 : 100, ...values);
  const left = 64,
    right = 12,
    top = 16,
    bottom = 157,
    height = 186;
  const x = (i: number) => left + (width - left - right) * (count === 1 ? 0.5 : i / (count - 1));
  const y = (v: number) => bottom - ((v - low) / (high - low)) * (bottom - top);
  const path = (series: Point[]) =>
    series.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p[metric])}`).join(" ");
  const time = (p: Point | undefined) =>
    p ? (hourly ? p.at.slice(11, 16) : p.at.slice(5, 10)) : "—";
  const metrics: [Metric, string][] = [
    ["sales", zh ? "销售额" : "Sales"],
    ["profit", zh ? "利润" : "Profit"],
    ["orders", zh ? "成交单量" : "Orders"],
  ];
  const present = points[selected],
    previous = prior[selected];
  const ticks = [...new Set([0, 1, 2, 3].map((i) => Math.round(low + ((high - low) * i) / 3)))];
  return (
    <section className="report-trend">
      <div className="report-section-head">
        <h2>{zh ? "业务增长趋势" : "Growth trend"}</h2>
        <GlassTabs
          size="sm"
          aria-label={zh ? "趋势指标" : "Trend metric"}
          className="report-metric-tabs"
          value={metric}
          onValueChange={setMetric}
          options={metrics.map(([value, label]) => ({ value, label }))}
        />
      </div>
      <div className="report-legend">
        <span>{zh ? "本期" : "Current"}</span>
        <span>{zh ? "上期" : "Previous"}</span>
        <small>{metric === "orders" ? (zh ? "单" : "orders") : "HKD"}</small>
      </div>
      <div className="report-plot" ref={ref}>
        <svg width="100%" height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#77d9ca" stopOpacity=".22" />
              <stop offset="100%" stopColor="#77d9ca" stopOpacity=".015" />
            </linearGradient>
          </defs>
          {ticks.map((v) => (
            <g key={v}>
              <line
                x1={left}
                x2={width - right}
                y1={y(v)}
                y2={y(v)}
                stroke="#43556c"
                strokeDasharray="2 5"
              />
              <text x={left - 10} y={y(v) + 4} textAnchor="end">
                {new Intl.NumberFormat(zh ? "zh" : "en", {
                  notation: "compact",
                  maximumFractionDigits: 2,
                }).format(metric === "orders" ? v : v / 100)}
              </text>
            </g>
          ))}
          {points.length > 0 && (
            <path
              d={`${path(points)} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`}
              fill={`url(#${id})`}
            />
          )}
          <path
            d={path(prior)}
            fill="none"
            stroke="#e1bd86"
            strokeWidth="2"
            strokeDasharray="5 5"
          />
          <path
            d={path(points)}
            fill="none"
            stroke="#85e5d4"
            strokeWidth="3"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {[...new Set([0, Math.floor((count - 1) / 2), count - 1])].map((i) => (
            <text
              key={i}
              x={x(i)}
              y={height - 5}
              textAnchor={i === count - 1 ? "end" : i === 0 ? "start" : "middle"}
            >
              {time(points[i] ?? prior[i])}
            </text>
          ))}
          <line
            x1={x(selected)}
            x2={x(selected)}
            y1={top}
            y2={bottom}
            stroke="#90a5ba"
            strokeDasharray="2 3"
          />
          {previous && <circle cx={x(selected)} cy={y(previous[metric])} r="3.5" fill="#e1bd86" />}
          {present && (
            <circle
              cx={x(selected)}
              cy={y(present[metric])}
              r="4"
              fill="#85e5d4"
              stroke="#152941"
              strokeWidth="2"
            />
          )}
        </svg>
        <input
          className="report-scrubber"
          style={{ left, width: Math.max(1, width - left - right) }}
          type="range"
          min={0}
          max={Math.max(0, count - 1)}
          value={selected}
          aria-label={zh ? "查看趋势数据点" : "Inspect trend point"}
          aria-valuetext={`${time(present ?? previous)} · ${present ? fmt(present[metric]) : "—"}`}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            setCursor(
              Math.min(
                count - 1,
                Math.max(0, Math.round(((e.clientX - r.left) / r.width) * (count - 1))),
              ),
            );
          }}
          onChange={(e) => setCursor(Number(e.target.value))}
        />
      </div>
      <div className="report-readout">
        <span>
          {zh ? "本期" : "Current"} {time(present)} <b>{present ? fmt(present[metric]) : "—"}</b>
        </span>
        <span>
          {zh ? "上期" : "Previous"} {time(previous)}{" "}
          <b>{previous ? fmt(previous[metric]) : "—"}</b>
        </span>
      </div>
    </section>
  );
}
