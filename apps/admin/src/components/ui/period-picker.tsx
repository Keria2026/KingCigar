import { GlassLayer } from "@repo/liquid-glass";
import {
  Calendar,
  CalendarDay,
  CalendarGrid,
  CalendarHeading,
  CalendarMonthSelect,
  CalendarNext,
  CalendarPrevious,
  CalendarWeekdays,
  CalendarWeeks,
  CalendarYearSelect,
} from "@ui-sdk/react/calendar";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@ui-sdk/react/popover";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useCallback, useState } from "react";
import { periodLabel, periodStart, type ReportPeriod, shiftPeriod } from "../../lib/report-dates";
import "./period-picker.css";

type PickerProps = {
  label: string;
  value: string;
  onChange: (date: string) => void;
  today: string;
  min?: string;
  max?: string;
  period?: ReportPeriod;
  zh: boolean;
};

export function PeriodPicker({
  label,
  value,
  onChange,
  today,
  min,
  max = today,
  period = "day",
  zh,
}: PickerProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState((value || max).slice(0, 7));
  const [container, setContainer] = useState<HTMLDialogElement | null>(null);
  const locatePicker = useCallback((node: HTMLDivElement | null) => {
    setContainer(node?.closest("dialog") ?? null);
  }, []);
  const selected = value && periodStart(value, period);
  const weekEnd = selected && period === "week" ? shiftPeriod(selected, "day", 6) : "";
  const year = Number(view.slice(0, 4));
  const current = periodStart(today, period);
  const previous = shiftPeriod(current, period, -1);
  const phrases = {
    day: zh ? ["今天", "昨天"] : ["Today", "Yesterday"],
    week: zh ? ["本周", "上周"] : ["This week", "Last week"],
    month: zh ? ["本月", "上月"] : ["This month", "Last month"],
  }[period];
  const choose = (date: string) => {
    if (date > max || (min && date < min)) return;
    onChange(periodStart(date, period));
    setOpen(false);
  };
  return (
    <div className="period-picker" ref={locatePicker}>
      <Popover
        open={open}
        onOpenChange={(next) => {
          if (next) setView((value || max).slice(0, 7));
          setOpen(next);
        }}
        container={container ?? undefined}
      >
        <PopoverTrigger className="period-trigger" data-glass-host="">
          <GlassLayer material="tinted" swell={false} />
          <CalendarDays aria-hidden="true" />
          {value && <span className="sr-only">{label} </span>}
          <span>{value ? periodLabel(value, period, zh) : label}</span>
          <ChevronDown className="period-chevron" aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent
          side="bottom"
          align="center"
          sideOffset={6}
          collisionPadding={8}
          className="period-popover"
        >
          <div className="period-sheet">
            <div className="period-popover-head">
              <PopoverTitle>{label}</PopoverTitle>
              <PopoverClose aria-label={zh ? "关闭" : "Close"}>
                <X size={16} aria-hidden="true" />
              </PopoverClose>
            </div>
            {period === "month" ? (
              <div>
                <div className="period-calendar-nav">
                  <button
                    type="button"
                    aria-label={zh ? "上一年" : "Previous year"}
                    disabled={year <= 1 || (!!min && year <= Number(min.slice(0, 4)))}
                    onClick={() => setView(shiftPeriod(`${view}-01`, "month", -12).slice(0, 7))}
                  >
                    <ChevronLeft />
                  </button>
                  <strong aria-live="polite">{zh ? `${year} 年` : year}</strong>
                  <button
                    type="button"
                    aria-label={zh ? "下一年" : "Next year"}
                    disabled={year >= Number(max.slice(0, 4))}
                    onClick={() => setView(shiftPeriod(`${view}-01`, "month", 12).slice(0, 7))}
                  >
                    <ChevronRight />
                  </button>
                </div>
                <div className="period-months">
                  {Array.from({ length: 12 }, (_, i) => {
                    const month = `${view.slice(0, 4)}-${String(i + 1).padStart(2, "0")}`;
                    const day = `${month}-01`;
                    return (
                      <button
                        type="button"
                        key={month}
                        aria-pressed={value.slice(0, 7) === month}
                        disabled={day > max || (!!min && month < min.slice(0, 7))}
                        onClick={() => choose(day)}
                      >
                        {new Intl.DateTimeFormat(zh ? "zh-CN" : "en-US", {
                          month: "short",
                          timeZone: "UTC",
                        }).format(new Date(`${day}T12:00:00Z`))}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <Calendar
                className="period-calendar"
                locale={zh ? "zh-CN" : "en-US"}
                timeZone="Asia/Shanghai"
                today={today}
                weekStartsOn={1}
                showOutsideDays
                fixedWeeks
                min={min}
                max={max}
                value={selected || null}
                deselectable
                month={view}
                onMonthChange={setView}
                onValueChange={(date) => {
                  if (typeof date === "string") choose(date);
                  else if (date === null && value) choose(value);
                }}
              >
                <div className="period-calendar-nav">
                  <CalendarPrevious aria-label={zh ? "上个月" : "Previous month"}>
                    <ChevronLeft />
                  </CalendarPrevious>
                  <div className="period-selects">
                    <CalendarYearSelect aria-label={zh ? "年份" : "Year"} />
                    <CalendarMonthSelect aria-label={zh ? "月份" : "Month"} />
                  </div>
                  <CalendarNext aria-label={zh ? "下个月" : "Next month"}>
                    <ChevronRight />
                  </CalendarNext>
                </div>
                <CalendarHeading className="sr-only" />
                <CalendarGrid className="period-grid" data-week={period === "week" || undefined}>
                  <CalendarWeekdays />
                  <CalendarWeeks>
                    {(cell) => {
                      const inWeek =
                        period === "week" &&
                        Boolean(selected) &&
                        cell.date >= selected &&
                        cell.date <= weekEnd;
                      return (
                        <CalendarDay
                          value={cell.date}
                          data-in-period={inWeek || undefined}
                          aria-selected={period === "week" ? inWeek : cell.date === value}
                        >
                          {Number(cell.date.slice(-2))}
                        </CalendarDay>
                      );
                    }}
                  </CalendarWeeks>
                </CalendarGrid>
              </Calendar>
            )}
            <div className="period-shortcuts">
              {[current, previous].map((day, i) => (
                <button
                  type="button"
                  key={day}
                  disabled={day > max || (!!min && day < min)}
                  onClick={() => choose(day)}
                >
                  {phrases[i]}
                </button>
              ))}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
