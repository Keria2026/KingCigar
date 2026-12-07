import type { Accordion } from "@ui-sdk/react/accordion";
import type { AlertDialogProps } from "@ui-sdk/react/alert-dialog";
import type { Button } from "@ui-sdk/react/button";
import type { DialogProps } from "@ui-sdk/react/dialog";
import type { FieldError } from "@ui-sdk/react/field";
import type { Input } from "@ui-sdk/react/input";
import type { MenuProps, MenuSubProps } from "@ui-sdk/react/menu";
import type { PopoverProps } from "@ui-sdk/react/popover";
import type { Toast, ToastData, ToastItem, ToastRegionProps } from "@ui-sdk/react/toast";
import type {
  ButtonHTMLAttributes,
  ComponentProps,
  CSSProperties,
  HTMLAttributes,
  JSX,
  ReactNode,
} from "react";

export type GlassTempo = "default" | "quick";
export type GlassMaterial = "clear" | "tinted";
export type GlassDroplet = "none" | "apart" | "merged";
export type Theme = "light" | "dark";
export type SweepFrom = "top" | "bottom" | "left" | "right" | "center";
export type SweepLook = "wave" | "band";

export type GlassOptics = {
  tintColor?: string;
  borderColor?: string;
  borderAlpha?: number;
  borderWidth?: number;
  outlineColor?: string;
  outlineAlpha?: number;
  outlineWidth?: number;
  frostMix?: number;
  frostEdge?: number;
  saturation?: number;
  clearBlur?: number;
  clearBlurEdge?: number;
  refraction?: number;
  bendMode?: "edge" | "radial" | "bezel";
  bendDepth?: number;
  bendCurve?: number;
  dispersion?: number;
  magnify?: number;
  zoom?: number;
  rimShine?: number;
  light?: number;
  rim?: number;
  rimWidth?: number;
  bevel?: number;
  glow?: number;
  glowSoftness?: number;
  glowStrength?: number;
  caustic?: number;
  causticWarmth?: number;
  bevelShade?: number;
  shadowOffset?: number;
  shadowSoftness?: number;
  shadowAlpha?: number;
  shadowClamp?: number;
  dark?: GlassOptics;
};

export type GlassLayerProps = {
  material?: GlassMaterial;
  droplet?: GlassDroplet;
  tint?: number;
  blur?: number;
  backdrop?: Element | null;
  live?: boolean;
  slack?: number;
  except?: Element | null;
  trigger?: Element | null;
  disabled?: boolean;
  swell?: number | boolean;
  pulse?: number;
  pulseHold?: number;
  pull?: boolean;
  restHeight?: number;
  optics?: GlassOptics;
};

export type GlassButtonSize = "sm" | "md" | "lg" | "xl";

export type GlassButtonProps = {
  children?: ReactNode;
  material?: GlassMaterial;
  size?: GlassButtonSize;
  icon?: ReactNode;
  iconPosition?: "start" | "end";
  tint?: number;
  pull?: boolean;
  asChild?: boolean;
  tempo?: GlassTempo;
  className?: string;
} & Omit<ComponentProps<typeof Button>, "children" | "className" | "render">;

export declare function GlassButton(props: GlassButtonProps): JSX.Element;

export type GlassActionState = "idle" | "pending" | "success";

export type SweepWave = Record<string, unknown>;

export type GlassActionSweep = {
  change?: () => unknown;
  from?: SweepFrom;
  colors?: readonly string[] | null;
  tune?: Record<string, unknown>;
};

export type GlassActionButtonProps = {
  children: ReactNode;
  onAction: () => unknown;
  onActionError?: (error: unknown) => void;
  pendingLabel?: ReactNode;
  successLabel?: ReactNode;
  errorLabel?: ReactNode;
  resetAfter?: number;
  resetKey?: unknown;
  icon?: ReactNode;
  sweep?: boolean | GlassActionSweep;
  material?: GlassMaterial;
  size?: "sm" | "md" | "lg";
  tint?: number;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className" | "onClick">;

export declare function GlassActionButton(props: GlassActionButtonProps): JSX.Element;

export type GlassTabOption<T extends string> = {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
  "aria-label"?: string;
};

export type GlassTabsProps<T extends string> = {
  options: readonly GlassTabOption<T>[];
  value: T | null;
  onValueChange: (value: T) => void;
  "aria-label": string;
  name?: string;
  size?: "sm" | "md" | "lg";
  highlightClassName?: string;
  className?: string;
};

export declare function GlassTabs<T extends string>(props: GlassTabsProps<T>): JSX.Element;

export type GlassBadgeProps = {
  children: string;
  dotColor?: string;
  speed?: number;
  tint?: number;
  className?: string;
};

export declare function GlassBadge(props: GlassBadgeProps): JSX.Element;

export type GlassSlideState = "idle" | "pending" | "success";
export type GlassSlideSize = "sm" | "md" | "lg" | "xl";

export type GlassSlideToConfirmProps = {
  children: string;
  onConfirm: () => unknown;
  onConfirmError?: (error: unknown) => void;
  pendingLabel?: string;
  successLabel?: string;
  errorLabel?: string;
  threshold?: number;
  resetAfter?: number;
  hint?: boolean;
  shimmer?: boolean;
  icon?: ReactNode;
  size?: GlassSlideSize;
  fillClassName?: string;
  fill?: boolean;
  mirror?: boolean;
  disabled?: boolean;
  className?: string;
};

export declare function GlassSlideToConfirm(props: GlassSlideToConfirmProps): JSX.Element;

export type GlassCardProps = {
  children?: ReactNode;
  material?: GlassMaterial;
  tint?: number;
  blur?: number;
  live?: boolean;
  optics?: GlassOptics;
  className?: string;
} & Omit<HTMLAttributes<HTMLDivElement>, "children" | "className">;

export declare function GlassCard(props: GlassCardProps): JSX.Element;

export type GlassButtonGroupSize = "sm" | "md" | "lg";
export type GlassButtonGroupOrientation = "horizontal" | "vertical";

export type GlassButtonGroupProps = {
  children?: ReactNode;
  orientation?: GlassButtonGroupOrientation;
  size?: GlassButtonGroupSize;
  material?: GlassMaterial;
  tint?: number;
  disabled?: boolean;
  loop?: boolean;
  tempo?: GlassTempo;
  className?: string;
} & Omit<HTMLAttributes<HTMLDivElement>, "children" | "className">;

export type GlassButtonGroupItemProps = {
  children?: ReactNode;
  asChild?: boolean;
  reveal?: string;
  className?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "className">;

export declare function GlassButtonGroup(props: GlassButtonGroupProps): JSX.Element;
export declare function GlassButtonGroupItem(props: GlassButtonGroupItemProps): JSX.Element;
export declare function GlassButtonGroupSeparator(props: { className?: string }): JSX.Element;
export declare function GlassButtonGroupText(
  props: { children?: ReactNode; className?: string } & Omit<
    HTMLAttributes<HTMLSpanElement>,
    "children" | "className"
  >,
): JSX.Element;

export type GlassSearchItem = {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
  keywords?: string[];
  disabled?: boolean;
};

export type GlassSearchLayer = {
  value: string;
  label: string;
  icon: ReactNode;
  items?: GlassSearchItem[];
  search?: (query: string, signal: AbortSignal) => Promise<GlassSearchItem[]>;
};

export type GlassSearchProps = {
  layers: GlassSearchLayer[];
  label: string;
  placeholder?: string;
  onAction?: (item: GlassSearchItem, layer: GlassSearchLayer) => unknown;
  onQueryChange?: (query: string) => void;
  defaultLayer?: string | null;
  onLayerChange?: (layer: string | null) => void;
  layersAfter?: number;
  arrive?: boolean;
  empty?: ReactNode;
  limit?: number;
  material?: GlassMaterial;
  tint?: number;
  blur?: number;
  optics?: GlassOptics;
  tempo?: GlassTempo;
  className?: string;
};

export declare function GlassSearch(props: GlassSearchProps): JSX.Element;
export declare const SEARCH: Record<string, unknown>;
export declare const SEARCH_QUICK: Record<string, unknown>;

export { createToaster, type ToastData as GlassToastData, toast } from "@ui-sdk/react/toast";

export type GlassToasterProps = {
  children?: (toast: ToastData<ReactNode>, item: ToastItem<ReactNode>) => ReactNode;
  gather?: boolean;
  offset?: number;
  title?: ReactNode;
  labels?: {
    less?: string;
    clear?: string;
  };
  tint?: number;
  blur?: number;
  optics?: GlassOptics;
  className?: string;
} & Pick<
  ToastRegionProps,
  | "toaster"
  | "side"
  | "align"
  | "maxVisible"
  | "expanded"
  | "shortcut"
  | "pendingAnnouncement"
  | "container"
  | "aria-label"
>;

export type GlassToastProps = {
  children?: ReactNode;
  icon?: ReactNode;
  className?: string;
} & Omit<ComponentProps<typeof Toast>, "children" | "className" | "render" | "style">;

export declare function GlassToaster(props: GlassToasterProps): JSX.Element;
export declare function GlassToast(props: GlassToastProps): JSX.Element;
export declare function GlassToastTitle(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassToastDescription(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassToastAction(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassToastClose(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;

export { createAccordionController } from "@ui-sdk/react/accordion";
export type GlassAccordionVariant = "pills" | "tiles";

export type GlassAccordionProps = {
  children?: ReactNode;
  className?: string;
  variant?: GlassAccordionVariant;
  bounce?: boolean;
  tempo?: GlassTempo;
  tint?: number;
  blur?: number;
  optics?: GlassOptics;
} & Omit<ComponentProps<typeof Accordion>, "children" | "className" | "render">;

export type GlassAccordionListProps = {
  children?: ReactNode;
  className?: string;
} & Omit<ComponentProps<"div">, "children" | "className">;

export type GlassAccordionItemProps = {
  children?: ReactNode;
  className?: string;
  value?: string;
  disabled?: boolean;
};

export type GlassAccordionTriggerProps = {
  children?: ReactNode;
  className?: string;
};

export type GlassAccordionContentProps = {
  children?: ReactNode;
  className?: string;
};

export type GlassAccordionControlProps = {
  children?: ReactNode;
  className?: string;
} & Omit<
  GlassButtonProps,
  "children" | "className" | "disabled" | "focusableWhenDisabled" | "asChild"
>;

export declare function GlassAccordion(props: GlassAccordionProps): JSX.Element;
export declare function GlassAccordionList(props: GlassAccordionListProps): JSX.Element;
export declare function GlassAccordionItem(props: GlassAccordionItemProps): JSX.Element;
export declare function GlassAccordionTrigger(props: GlassAccordionTriggerProps): JSX.Element;
export declare function GlassAccordionContent(props: GlassAccordionContentProps): JSX.Element;
export declare function GlassAccordionPrevious(props: GlassAccordionControlProps): JSX.Element;
export declare function GlassAccordionNext(props: GlassAccordionControlProps): JSX.Element;
export declare function GlassAccordionClose(props: GlassAccordionControlProps): JSX.Element;

export type GlassSelectOption = {
  value: string;
  label: ReactNode;
  disabled?: boolean;
};

export type GlassSelectProps = {
  label: ReactNode;
  options: GlassSelectOption[];
  value?: string | null;
  defaultValue?: string | null;
  onValueChange?: (value: string | null) => void;
  placeholder?: string;
  disabled?: boolean;
  name?: string;
  tempo?: GlassTempo;
  className?: string;
};

export declare function GlassSelect(props: GlassSelectProps): JSX.Element;

export type GlassInputSize = "sm" | "md" | "lg";

export type GlassInputProps = {
  size?: GlassInputSize;
  start?: ReactNode;
  end?: ReactNode;
  clearable?: boolean;
  clearLabel?: string;
  shake?: boolean;
  material?: GlassMaterial;
  tint?: number;
  blur?: number;
  optics?: GlassOptics;
  className?: string;
  inputClassName?: string;
} & Omit<ComponentProps<typeof Input>, "className" | "size" | "render">;

export type GlassInputErrorProps = {
  children: ReactNode;
  match?: ComponentProps<typeof FieldError>["match"];
  hideAfter?: number;
  onShownChange?: (shown: boolean) => void;
  className?: string;
};

export declare function GlassInput(props: GlassInputProps): JSX.Element;
export declare function GlassInputError(props: GlassInputErrorProps): JSX.Element;

export type GlassDialogProps =
  | (Omit<DialogProps, "presentation"> & { alert?: false })
  | (AlertDialogProps & { alert: true });

export type GlassDialogTriggerProps = {
  children?: ReactNode;
  asChild?: boolean;
  className?: string;
} & Pick<GlassButtonProps, "material" | "size" | "icon" | "iconPosition" | "tint" | "pull">;

export type GlassDialogContentProps = {
  children?: ReactNode;
  className?: string;
  dim?: number;
  tint?: number;
  blur?: number;
  optics?: GlassOptics;
  inline?: boolean;
} & Omit<HTMLAttributes<HTMLDivElement>, "children" | "className">;

export type GlassDialogCloseProps = {
  variant?: "quiet" | "solid";
  className?: string;
  action?: "cancel" | "confirm";
} & ButtonHTMLAttributes<HTMLButtonElement>;

export declare function GlassDialog(props: GlassDialogProps): JSX.Element;
export declare function GlassDialogTrigger(props: GlassDialogTriggerProps): JSX.Element;
export declare function GlassDialogContent(props: GlassDialogContentProps): JSX.Element;
export declare function GlassDialogIcon(
  props: { className?: string } & Omit<HTMLAttributes<HTMLDivElement>, "className">,
): JSX.Element;
export declare function GlassDialogTitle(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassDialogDescription(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassDialogFooter(
  props: { className?: string; stack?: boolean } & HTMLAttributes<HTMLDivElement>,
): JSX.Element;
export declare function GlassDialogClose(props: GlassDialogCloseProps): JSX.Element;

export type GlassDropdownMenuProps = MenuProps & {
  over?: "center" | "edge";
  from?: "top" | "bottom";
  tempo?: GlassTempo;
};
export type GlassDropdownMenuTriggerProps = {
  children?: ReactNode;
  asChild?: boolean;
  className?: string;
};
export type GlassDropdownMenuContentProps = {
  children?: ReactNode;
  className?: string;
  sideOffset?: number;
  align?: "start" | "center" | "end";
};
export type GlassDropdownMenuItemProps = {
  children?: ReactNode;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
};

export declare function GlassDropdownMenu(props: GlassDropdownMenuProps): JSX.Element;
export declare function GlassDropdownMenuTrigger(props: GlassDropdownMenuTriggerProps): JSX.Element;
export declare function GlassDropdownMenuContent(props: GlassDropdownMenuContentProps): JSX.Element;
export declare function GlassDropdownMenuItem(props: GlassDropdownMenuItemProps): JSX.Element;
export declare function GlassDropdownMenuSeparator(props: {
  className?: string;
  style?: CSSProperties;
}): JSX.Element;

export type GlassPopoverProps = PopoverProps & {
  from?: "top" | "bottom";
  tempo?: GlassTempo;
};
export type GlassPopoverTriggerProps = { children?: ReactNode; className?: string };
export type GlassPopoverContentProps = {
  children?: ReactNode;
  className?: string;
  over?: "center" | "edge";
  side?: "top" | "bottom";
  align?: "start" | "center" | "end";
  sideOffset?: number;
};
export type GlassPopoverCloseProps = {
  variant?: "quiet" | "solid";
  className?: string;
  children?: ReactNode;
};

export declare function GlassPopover(props: GlassPopoverProps): JSX.Element;
export declare function GlassPopoverTrigger(props: GlassPopoverTriggerProps): JSX.Element;
export declare function GlassPopoverContent(props: GlassPopoverContentProps): JSX.Element;
export declare function GlassPopoverTitle(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassPopoverDescription(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassPopoverClose(props: GlassPopoverCloseProps): JSX.Element;

export type GlassMenuProps = MenuProps & { tempo?: GlassTempo };
export type GlassMenuTriggerProps = {
  children?: ReactNode;
  asChild?: boolean;
  className?: string;
};
export type GlassMenuContentProps = {
  children?: ReactNode;
  className?: string;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  sideOffset?: number;
  alignOffset?: number;
};
export type GlassMenuItemProps = {
  children?: ReactNode;
  className?: string;
  onClick?: () => void;
  disabled?: boolean;
};
export type GlassMenuCheckboxItemProps = {
  children?: ReactNode;
  className?: string;
  checked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
};
export type GlassMenuRadioItemProps = {
  children?: ReactNode;
  className?: string;
  value: string;
};
export type GlassMenuSubTriggerProps = {
  children?: ReactNode;
  className?: string;
};

export declare function GlassMenu(props: GlassMenuProps): JSX.Element;
export declare function GlassMenuTrigger(props: GlassMenuTriggerProps): JSX.Element;
export declare function GlassMenuContent(props: GlassMenuContentProps): JSX.Element;
export declare function GlassMenuItem(props: GlassMenuItemProps): JSX.Element;
export declare function GlassMenuCheckboxItem(props: GlassMenuCheckboxItemProps): JSX.Element;
export declare function GlassMenuRadioGroup(props: {
  className?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassMenuRadioItem(props: GlassMenuRadioItemProps): JSX.Element;
export declare function GlassMenuGroup(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassMenuLabel(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassMenuShortcut(props: {
  className?: string;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassMenuSeparator(props: { className?: string }): JSX.Element;
export declare function GlassMenuSub(props: MenuSubProps): JSX.Element;
export declare function GlassMenuSubTrigger(props: GlassMenuSubTriggerProps): JSX.Element;
export declare function GlassMenuSubContent(props: GlassMenuContentProps): JSX.Element;

export type SwitchProps = {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: string;
  description?: string;
  theme?: Theme;
  color?: string;
  size?: "sm" | "md" | "lg";
  labelSide?: "left" | "right";
  disabled?: boolean;
  name?: string;
  lensScale?: number;
  refraction?: number;
  knobBounce?: number;
};

export type CheckboxProps = {
  checked?: boolean;
  onChange?: (checked: boolean) => void;
  label?: string;
  description?: string;
  theme?: Theme;
  color?: string;
  shape?: "rounded" | "circle";
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
  name?: string;
  swell?: number;
};

export type RangeSliderProps = {
  value?: number;
  onChange?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label?: string;
  name?: string;
  theme?: Theme;
  color?: string;
  size?: "sm" | "md" | "lg" | "xl";
  showValue?: boolean;
  restFrost?: number;
  refraction?: number;
  dispersion?: number;
  rimIntensity?: number;
  magnification?: number;
  motionStretch?: number;
  motionSmoothing?: number;
  pressSpeed?: number;
  pressBounce?: number;
};

export declare function Switch(props: SwitchProps): JSX.Element;
export declare function Checkbox(props: CheckboxProps): JSX.Element;
export declare function RangeSlider(props: RangeSliderProps): JSX.Element;

export type GlassLensProps = { value: string | number | null; disabled?: boolean };
export type GlassPopupOpening = "stretch" | "morph" | "grow";
export type GlassPopupFrom = "top" | "bottom";
export type GlassPopup = Record<string, unknown>;
export type SweepOptions = Record<string, unknown>;

export declare const GLASS_CSS: string;
export declare const GLASS_REVEAL: string;
export declare const QUICK: Record<string, unknown>;
export declare const SWEEP: Record<string, unknown>;
export declare function setGlassTempo(next: GlassTempo): void;
export declare function glassTempo(): GlassTempo;
export declare function useGlassTempo(own?: GlassTempo): GlassTempo;
export declare function GlassLayer(props: GlassLayerProps): JSX.Element;
export declare function GlassLens(props: GlassLensProps): JSX.Element;
export declare function GlassStyles(): JSX.Element;
export declare function GlassSwap(props: { children?: ReactNode }): JSX.Element;
export declare function GlassReveal(props: {
  word: ReactNode;
  shown: boolean;
  keep?: boolean;
  children?: ReactNode;
}): JSX.Element;
export declare function GlassPopupAnchor(props: { popup: GlassPopup }): JSX.Element;
export declare function GlassPopupSurface(props: { popup: GlassPopup }): JSX.Element;
export declare function GlassPopupText(props: {
  children: string;
  delay?: number;
  className?: string;
}): JSX.Element;
export declare function useGlassPopup(opts?: {
  matchWidth?: boolean;
  opening?: GlassPopupOpening;
  from?: GlassPopupFrom;
  tempo?: GlassTempo;
}): GlassPopup;
export declare function followGlass(root: Element): void;
export declare function sweepPage(opts: SweepOptions): boolean;
export declare function sweepFrom(control: Element, from?: SweepFrom): Record<string, unknown>;
export declare function warmSweep(control?: Element, from?: SweepFrom): () => void;
export declare function pullPage(slider: Element, from?: SweepFrom): () => void;
