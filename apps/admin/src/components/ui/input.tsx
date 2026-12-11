import { GlassInput, type GlassInputProps } from "@repo/liquid-glass";
import { cn } from "@repo/ui";

export const ADMIN_INPUT_CLASS = "ops-input w-full";

export function Input({ className, ...props }: GlassInputProps) {
  return (
    <GlassInput
      material="tinted"
      size="sm"
      clearable={false}
      className={cn(
        "admin-glass-input w-full border border-[#cfc8ba] bg-white text-[#0f2140]",
        className,
      )}
      {...props}
    />
  );
}
