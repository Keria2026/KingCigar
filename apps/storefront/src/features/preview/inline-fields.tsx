"use client";

import { type CanvasField, isStorefrontDestination } from "@repo/api-client/storefront-fields";
import { ImagePlus, Link2, Settings2 } from "lucide-react";
import Link from "next/link";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { StoreLocale } from "../../i18n/config";
import { storefrontHref } from "../../lib/home-layout";
import { useVisualPreview } from "./visual-preview";
import "./inline-fields.css";

// The canvas supplies Puck's overlay portal registration only while editing.
export const InlinePortalContext = createContext<
  (element: HTMLElement | null) => undefined | (() => void)
>(() => undefined);

function useEditorLanguage() {
  return typeof document !== "undefined" && document.documentElement.lang === "zh";
}

export function InlineText({
  field,
  value,
  label,
  multiline = false,
}: {
  field: CanvasField;
  value: string;
  label: string;
  multiline?: boolean;
}) {
  const { editable } = useVisualPreview();
  if (!editable) return <>{value}</>;
  return (
    <TextEditor
      key={JSON.stringify(field)}
      field={field}
      value={value}
      label={label}
      multiline={multiline}
    />
  );
}

function TextEditor({
  field,
  value,
  label,
  multiline,
}: {
  field: CanvasField;
  value: string;
  label: string;
  multiline: boolean;
}) {
  const { editField, selectRegion } = useVisualPreview();
  const register = useContext(InlinePortalContext);
  const element = useRef<HTMLSpanElement>(null);
  const original = useRef(value);
  const composing = useRef(false);
  const ref = useCallback(
    (node: HTMLSpanElement | null) => {
      element.current = node;
      return register(node);
    },
    [register],
  );
  useLayoutEffect(() => {
    const node = element.current;
    if (
      node &&
      (!document.hasFocus() || node !== document.activeElement) &&
      node.textContent !== value
    )
      node.textContent = value;
  }, [value]);
  const read = (node: HTMLElement) => {
    // biome-ignore lint/performance/useDomNodeTextContent: textContent flattens multiline contenteditable input.
    if (multiline) return node.innerText;
    return (node.textContent ?? "").replace(/[\r\n]+/g, " ");
  };
  return (
    // biome-ignore lint/a11y/useSemanticElements: a plain-text contenteditable keeps the original typography and browser selection.
    <span
      ref={ref}
      data-inline-field={field.key}
      data-placeholder={label}
      contentEditable="plaintext-only"
      suppressContentEditableWarning
      role="textbox"
      tabIndex={0}
      aria-label={label}
      aria-multiline={multiline}
      onFocus={(event) => {
        original.current = value;
        const node = event.currentTarget;
        const region =
          node.closest<HTMLElement>("[data-editor-region]")?.dataset.editorRegion ??
          node.closest<HTMLElement>("[data-preview-region]")?.dataset.previewRegion;
        if (region) selectRegion(region);
      }}
      onClickCapture={(event) => {
        event.stopPropagation();
        event.preventDefault();
      }}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={(event) => {
        composing.current = false;
        editField(field, read(event.currentTarget));
      }}
      onInput={(event) => {
        if (!composing.current) editField(field, read(event.currentTarget));
      }}
      onBlur={(event) => {
        if (composing.current) {
          composing.current = false;
          editField(field, read(event.currentTarget));
        }
        // Reconcile an empty override with the template default after leaving the field.
        if (!event.currentTarget.textContent && value) event.currentTarget.textContent = value;
      }}
      onKeyDownCapture={(event) => {
        event.stopPropagation();
        if (event.nativeEvent.isComposing || composing.current || event.keyCode === 229) return;
        if (event.key === "Escape") {
          event.preventDefault();
          if (read(event.currentTarget) !== original.current) {
            event.currentTarget.textContent = original.current;
            editField(field, original.current);
          }
          event.currentTarget.blur();
        } else if (event.key === "Enter" && (!multiline || event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          event.currentTarget.blur();
        }
      }}
    />
  );
}

export function InlineLink({
  field,
  href,
  locale,
  children,
  className,
  block = false,
  region,
  ...hostProps
}: {
  field: CanvasField;
  href: string;
  locale: StoreLocale;
  children: ReactNode;
  className?: string;
  block?: boolean;
  region?: string;
}) {
  const { editable, active } = useVisualPreview();
  if (!editable)
    return (
      <Link
        {...hostProps}
        href={storefrontHref(href || "#", locale)}
        className={className}
        data-editor-region={region}
        onClick={active ? (event) => event.preventDefault() : undefined}
      >
        {children}
      </Link>
    );
  const Tag = block ? "div" : "span";
  return (
    <Tag {...hostProps} className={`cw-inline-link ${className ?? ""}`} data-editor-region={region}>
      {children}
      <Destination field={field} value={href} />
    </Tag>
  );
}

function Destination({ field, value }: { field: CanvasField; value: string }) {
  const { editField } = useVisualPreview();
  const zh = useEditorLanguage();
  const [anchor, setAnchor] = useState<DOMRect | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const popup = useRef<HTMLFormElement>(null);
  const register = useContext(InlinePortalContext);
  const open = anchor !== null;
  useLayoutEffect(() => {
    if (!open) return;
    input.current?.focus({ preventScroll: true });
    input.current?.select();
    const dismiss = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !popup.current?.contains(event.target) &&
        !trigger.current?.contains(event.target)
      )
        setAnchor(null);
    };
    const reposition = () => setAnchor(trigger.current?.getBoundingClientRect() ?? null);
    document.addEventListener("pointerdown", dismiss, true);
    window.addEventListener("scroll", reposition, true);
    window.addEventListener("resize", reposition);
    return () => {
      document.removeEventListener("pointerdown", dismiss, true);
      window.removeEventListener("scroll", reposition, true);
      window.removeEventListener("resize", reposition);
    };
  }, [open]);
  const close = () => {
    setAnchor(null);
    trigger.current?.focus();
  };
  return (
    <>
      <button
        type="button"
        ref={(node) => {
          trigger.current = node;
          return register(node);
        }}
        data-inline-control=""
        className="cw-inline-link-trigger"
        aria-label={zh ? "编辑跳转链接" : "Edit destination"}
        aria-expanded={!!anchor}
        onClickCapture={(event) => {
          event.preventDefault();
          event.stopPropagation();
          setDraft(value);
          setError(false);
          setAnchor(event.currentTarget.getBoundingClientRect());
        }}
      >
        <Link2 size={14} />
      </button>
      {anchor &&
        createPortal(
          <form
            ref={popup}
            data-inline-control=""
            className="cw-inline-popover"
            aria-label={zh ? "编辑跳转链接" : "Edit destination"}
            style={{
              left: Math.max(
                8,
                Math.min(
                  window.innerWidth - Math.min(310, window.innerWidth - 16) - 8,
                  anchor.left,
                ),
              ),
              top:
                anchor.bottom + 105 > window.innerHeight
                  ? Math.max(8, anchor.top - 110)
                  : anchor.bottom + 6,
            }}
            onSubmit={(event) => {
              event.preventDefault();
              const href = draft.trim();
              if (!isStorefrontDestination(href)) {
                setError(true);
                return;
              }
              editField(field, href);
              close();
            }}
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.preventDefault();
                close();
              }
            }}
          >
            <label>
              {zh ? "跳转链接" : "Destination"}
              <input
                ref={input}
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setError(false);
                }}
              />
            </label>
            <button type="submit">{zh ? "应用" : "Apply"}</button>
            {error && (
              <small role="alert">
                {zh
                  ? "请输入 / 开头的站内路径或 HTTPS 地址"
                  : "Enter an internal path or an HTTPS URL"}
              </small>
            )}
          </form>,
          document.body,
        )}
    </>
  );
}

export function ImageControl({ field, label }: { field: CanvasField; label: string }) {
  const { editable, uploadImage } = useVisualPreview();
  const register = useContext(InlinePortalContext);
  if (!editable) return null;
  return (
    <label ref={register} data-inline-control="" className="cw-image-control">
      <span>
        <ImagePlus size={16} />
        {label}
      </span>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        aria-label={label}
        onClickCapture={(event) => event.stopPropagation()}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) uploadImage(field, file);
          event.target.value = "";
        }}
      />
    </label>
  );
}

export function RegionSettings({ region, label }: { region: string; label: string }) {
  const { editable, openSettings } = useVisualPreview();
  const register = useContext(InlinePortalContext);
  if (!editable) return null;
  return (
    <button
      ref={register}
      data-inline-control=""
      type="button"
      className="cw-region-settings"
      aria-label={label}
      title={label}
      onClickCapture={(event) => {
        event.preventDefault();
        event.stopPropagation();
        openSettings(region);
      }}
    >
      <Settings2 size={15} />
    </button>
  );
}
