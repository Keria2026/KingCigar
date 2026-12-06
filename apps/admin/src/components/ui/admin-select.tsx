import * as Select from "@radix-ui/react-select";
import { cn } from "@repo/ui";
import { Check, ChevronDown } from "lucide-react";
import { useCallback, useId, useState } from "react";

type SelectOption<T> = { value: T; label: string };

export function AdminSelect<T extends string | number>({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  name,
  hideLabel = false,
  disabled = false,
  className,
}: {
  label: string;
  options: readonly SelectOption<T>[];
  value?: T | undefined;
  defaultValue?: T | undefined;
  onValueChange?: ((value: T) => void) | undefined;
  name?: string | undefined;
  hideLabel?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  const [portalContainer, setPortalContainer] = useState<HTMLDialogElement | null>(null);
  // A menu opened in a native modal must stay inside the dialog's top layer.
  const setTrigger = useCallback((node: HTMLButtonElement | null) => {
    setPortalContainer(node?.closest("dialog") ?? null);
  }, []);
  const initial = options.find((option) => option.value === defaultValue) ?? options[0];
  const emptyOption = options.find((option) => option.value === "");

  return (
    <div className={cn("admin-select-field", className)}>
      <label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </label>
      <Select.Root
        name={name}
        disabled={disabled || !options.length}
        value={value === undefined ? undefined : String(value)}
        defaultValue={initial && String(initial.value)}
        onValueChange={(next) => {
          const option = options.find((item) => String(item.value) === next);
          if (option) onValueChange?.(option.value);
        }}
      >
        <Select.Trigger id={id} ref={setTrigger} className="ops-input admin-select-trigger">
          <span className="admin-select-value">
            <Select.Value placeholder={emptyOption?.label ?? "请选择"} />
          </span>
          <Select.Icon className="admin-select-icon" asChild>
            <ChevronDown size={16} aria-hidden="true" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal container={portalContainer ?? undefined}>
          <Select.Content
            className="admin-select-menu"
            position="popper"
            align="start"
            sideOffset={6}
            collisionPadding={12}
            aria-label={label}
          >
            <Select.Viewport>
              {options.map((option) => (
                <Select.Item
                  key={option.value}
                  value={String(option.value)}
                  textValue={option.label}
                  className="admin-select-option"
                >
                  <Select.ItemText>{option.label}</Select.ItemText>
                  <Select.ItemIndicator className="admin-select-check">
                    <Check size={15} aria-hidden="true" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </div>
  );
}
