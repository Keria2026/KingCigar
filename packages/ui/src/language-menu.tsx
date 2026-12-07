"use client";

import { type ReactElement, useEffect, useId, useRef, useState } from "react";

interface LanguageOption {
  code: string;
  label: string;
  href: string;
}

/** A keyboard-accessible disclosure containing links to localized pages. */
export function LanguageMenu({
  label,
  current,
  options,
  variant = "dark",
}: {
  label: string;
  current: string;
  options: readonly LanguageOption[];
  variant?: "light" | "dark";
}): ReactElement {
  const [isOpen, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const currentLabel = options.find((option) => option.code === current)?.label ?? current;

  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const dismissOutside = (event: Event): void => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const dismissOnEscape = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && root.current?.contains(document.activeElement)) {
        event.preventDefault();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [isOpen]);

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-expanded={isOpen}
        aria-controls={id}
        aria-label={`${label}: ${currentLabel}`}
        onClick={() => setOpen((open) => !open)}
        className={
          variant === "dark"
            ? "inline-flex min-h-8 cursor-pointer items-center gap-1.5 rounded-md px-2 text-xs font-semibold tracking-wide text-white/95 hover:bg-white/10 hover:text-[#dcba83]"
            : "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[#d9d2c5] bg-white px-2.5 text-xs font-semibold text-[#0f2140] hover:bg-[#f6f3ee]"
        }
      >
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.7"
        >
          <circle cx="12" cy="12" r="9" />
          <ellipse cx="12" cy="12" rx="4" ry="9" />
          <path d="M3 12h18" />
        </svg>
        <span className="whitespace-nowrap" lang={current}>
          {currentLabel}
        </span>
        <svg
          aria-hidden="true"
          className="motion-chevron"
          width="11"
          height="11"
          viewBox="0 0 16 16"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
        >
          <path d="m4 6 4 4 4-4" />
        </svg>
      </button>

      <ul
        id={id}
        data-open={isOpen}
        inert={!isOpen}
        className="motion-dropdown absolute end-0 top-full z-50 mt-1.5 w-44 rounded-lg border border-[#d9d2c5] bg-white p-1 text-xs shadow-[0_14px_32px_rgba(15,33,64,0.16)]"
      >
        {options.map((option) => (
          <li key={option.code}>
            <a
              href={option.href}
              hrefLang={option.code}
              lang={option.code}
              aria-current={option.code === current ? "page" : undefined}
              onClick={(event) => {
                if (option.code === current) {
                  event.preventDefault();
                }
                setOpen(false);
                trigger.current?.focus();
              }}
              className="flex min-h-9 items-center justify-between gap-2 rounded-md px-2.5 font-semibold text-[#0f2140] hover:bg-[#f6f3ee] aria-[current=page]:bg-[#0f2140] aria-[current=page]:text-[#dcba83]"
            >
              {option.label}
              {option.code === current && <span aria-hidden="true">✓</span>}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
