import { cn, Select, type SelectProps } from "@repo/ui";
import { useId } from "react";

type AdminSelectProps<T extends string | number> = Pick<
  SelectProps<T>,
  | "value"
  | "onValueChange"
  | "defaultValue"
  | "options"
  | "name"
  | "required"
  | "disabled"
  | "className"
> & {
  label: string;
  hideLabel?: boolean;
};

export function AdminSelect<T extends string | number>({
  label,
  options,
  defaultValue,
  className,
  hideLabel = false,
  ...props
}: AdminSelectProps<T>) {
  const id = useId();
  const initial = options.find((option) => option.value === defaultValue) ?? options[0];
  return (
    <div className={cn("admin-select-field", className)}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </label>
      <Select
        {...props}
        id={id}
        ariaLabel={label}
        options={options}
        defaultValue={initial?.value}
        className="w-full"
      />
    </div>
  );
}
