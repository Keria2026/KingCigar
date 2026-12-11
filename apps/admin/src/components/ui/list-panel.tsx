import { cn } from "@repo/ui";
import { Search } from "lucide-react";
import { type ReactNode, useId } from "react";
import { Input } from "./input";

const filterOptics = { shadow: 0.55, shadowSoftness: 1, shadowOffset: 0.7 };

/** Keeps the filters and their results on a single surface. */
export function ListPanel({
  label,
  filters,
  toolbarClassName,
  children,
}: {
  label: string;
  filters: ReactNode;
  toolbarClassName?: string;
  children: ReactNode;
}) {
  return (
    <section className="admin-list-panel">
      <search aria-label={label} className={cn("admin-list-toolbar", toolbarClassName)}>
        {filters}
      </search>
      {children}
    </section>
  );
}

export function FilterSearch({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="admin-search-field">
      <label htmlFor={id}>{label}</label>
      <Input
        id={id}
        type="search"
        size="md"
        optics={filterOptics}
        aria-label={label}
        start={<Search aria-hidden="true" />}
        placeholder={placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}
