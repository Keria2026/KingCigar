"use client";

import type { components } from "@repo/api-client";
import { NAVIGATION_REGION } from "@repo/api-client/navigation";
import type { CanvasChange } from "@repo/api-client/storefront-canvas";
import type { CanvasField } from "@repo/api-client/storefront-fields";
import {
  createContext,
  type MouseEvent,
  type ReactElement,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { DEFAULT_HOME_LAYOUT, type HomeLayout, type ThemeSettings } from "../../lib/home-layout";

type PreviewRevision = components["schemas"]["HomepageRevision"];

interface PreviewMessage {
  type: "cigar-wharf:preview";
  sessionId: string;
  revision: PreviewRevision;
  editable: boolean;
  canvasAck: number;
  selectedRegion: string;
  slideId: string;
  locate: number;
}

interface VisualPreviewContextValue {
  active: boolean;
  editable: boolean;
  canvasAck: number;
  changeCanvas: (change: CanvasChange) => void;
  editField: (field: CanvasField, value: string) => void;
  uploadImage: (field: CanvasField, file: File) => void;
  chooseSlide: (id: string) => void;
  openSettings: (region: string) => void;
  revision: PreviewRevision | null;
  theme: ThemeSettings | undefined;
  layout: HomeLayout;
  selectedRegion: string;
  slideId: string;
  selectRegion: (region: string) => void;
}

const VisualPreviewContext = createContext<VisualPreviewContextValue>({
  active: false,
  editable: false,
  canvasAck: 0,
  changeCanvas: () => undefined,
  editField: () => undefined,
  uploadImage: () => undefined,
  chooseSlide: () => undefined,
  openSettings: () => undefined,
  revision: null,
  theme: undefined,
  layout: DEFAULT_HOME_LAYOUT,
  selectedRegion: "",
  slideId: "",
  selectRegion: () => undefined,
});

/** Receives draft revisions only from the admin window that opened this preview. */
export function VisualPreviewProvider({
  children,
  initialTheme,
  initialLayout,
  adminOrigin,
}: {
  children: ReactNode;
  initialTheme?: ThemeSettings;
  initialLayout?: HomeLayout;
  adminOrigin: string;
}): ReactElement {
  const [editable, setEditable] = useState(false);
  const [canvasAck, setCanvasAck] = useState(0);
  const [active, setActive] = useState(false);
  const [revision, setRevision] = useState<PreviewRevision | null>(null);
  const [selectedRegion, setSelectedRegion] = useState("banner");
  const [slideId, setSlideId] = useState("");
  const lastLocate = useRef(0);
  const sessionRef = useRef("");
  const adminOriginRef = useRef("");
  const theme = active && revision ? revision.theme : initialTheme;
  const layout = active && revision ? revision.layout : (initialLayout ?? DEFAULT_HOME_LAYOUT);

  useEffect(() => {
    if (!theme) {
      return;
    }
    document.body.dataset.storeTheme = theme.theme_preset;
    const accent = /^#[\da-f]{6}$/i.test(theme.accent_gold_hex) ? theme.accent_gold_hex : "#dcba83";
    document.body.style.setProperty("--mc-gold", accent);
  }, [theme]);

  useEffect(() => {
    const sessionId = new URLSearchParams(window.location.search).get("previewSession");
    if (!sessionId || window.parent === window) {
      return;
    }

    if (document.referrer && new URL(document.referrer).origin !== adminOrigin) return;

    sessionRef.current = sessionId;
    adminOriginRef.current = adminOrigin;
    setActive(true);

    const onMessage = (event: MessageEvent<PreviewMessage>) => {
      if (
        event.origin !== adminOrigin ||
        event.source !== window.parent ||
        event.data?.type !== "cigar-wharf:preview" ||
        event.data.sessionId !== sessionId
      ) {
        return;
      }
      setEditable(event.data.editable === true);
      setCanvasAck(event.data.canvasAck);
      setSlideId(event.data.slideId);
      setRevision(event.data.revision);
      setSelectedRegion(event.data.selectedRegion);
      if (lastLocate.current !== event.data.locate) {
        lastLocate.current = event.data.locate;
        const region = event.data.selectedRegion;
        requestAnimationFrame(() => {
          const selector = region.startsWith(NAVIGATION_REGION) ? "header" : region;
          document
            .querySelector(`[data-preview-region="${CSS.escape(selector)}"]`)
            ?.scrollIntoView({ block: "start" });
        });
      }
    };

    const stayOnCanvas = (event: globalThis.MouseEvent) => {
      if (event.target instanceof Element && event.target.closest("a[href]"))
        event.preventDefault();
    };
    document.addEventListener("click", stayOnCanvas, true);
    window.addEventListener("message", onMessage);
    window.parent.postMessage({ type: "cigar-wharf:preview-ready", sessionId }, adminOrigin);
    return () => {
      document.removeEventListener("click", stayOnCanvas, true);
      window.removeEventListener("message", onMessage);
    };
  }, [adminOrigin]);

  const value = useMemo<VisualPreviewContextValue>(
    () => ({
      active,
      editable,
      canvasAck,
      editField: (field, value) => {
        if (editable)
          window.parent.postMessage(
            { type: "cigar-wharf:field", sessionId: sessionRef.current, field, value },
            adminOrigin,
          );
      },
      uploadImage: (field, file) => {
        if (editable)
          window.parent.postMessage(
            { type: "cigar-wharf:image", sessionId: sessionRef.current, field, file },
            adminOrigin,
          );
      },
      chooseSlide: (id) => {
        setSlideId(id);
        window.parent.postMessage(
          { type: "cigar-wharf:slide", sessionId: sessionRef.current, id },
          adminOrigin,
        );
      },
      openSettings: (region) => {
        window.parent.postMessage(
          { type: "cigar-wharf:settings", sessionId: sessionRef.current, region },
          adminOrigin,
        );
      },
      changeCanvas: (change) => {
        if (editable && sessionRef.current) {
          window.parent.postMessage(
            { type: "cigar-wharf:canvas-change", sessionId: sessionRef.current, change },
            adminOrigin,
          );
        }
      },
      revision,
      theme,
      layout,
      selectedRegion,
      slideId,
      selectRegion: (region) => {
        setSelectedRegion(region);
        if (sessionRef.current && adminOriginRef.current) {
          window.parent.postMessage(
            {
              type: "cigar-wharf:preview-select",
              sessionId: sessionRef.current,
              region,
            },
            adminOriginRef.current,
          );
        }
      },
    }),
    [active, editable, canvasAck, adminOrigin, revision, theme, layout, selectedRegion, slideId],
  );

  return <VisualPreviewContext.Provider value={value}>{children}</VisualPreviewContext.Provider>;
}

export function useVisualPreview(): VisualPreviewContextValue {
  return useContext(VisualPreviewContext);
}

/** Adds a real selectable outline around a draft-only storefront region. */
export function PreviewRegion({
  id,
  label,
  children,
}: {
  id: string;
  label: string;
  children: ReactNode;
}): ReactElement {
  const { active, editable, selectedRegion, selectRegion, openSettings } = useVisualPreview();
  const selected =
    active &&
    (selectedRegion === id || (id === "header" && selectedRegion.startsWith(NAVIGATION_REGION)));
  if (!active) return <>{children}</>;
  const captureClick = (event: MouseEvent<HTMLDivElement>) => {
    if (
      event.target instanceof Element &&
      event.target.closest("[data-inline-control], [data-inline-field]")
    )
      return;
    event.preventDefault();
    event.stopPropagation();
    const target =
      event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-editor-region]")
        : null;
    selectRegion(target?.dataset.editorRegion ?? id);
  };

  return (
    <div
      data-preview-region={id}
      onSubmitCapture={(event) => {
        if (event.target instanceof Element && event.target.closest("[data-inline-control]"))
          return;
        event.preventDefault();
        event.stopPropagation();
      }}
      onClickCapture={captureClick}
      className={`relative ${
        selected
          ? "outline-2 outline-offset-[-2px] outline-[#dcba83]"
          : "outline-1 outline-offset-[-1px] outline-transparent hover:outline-[#dcba83]/70"
      }`}
    >
      {editable && (
        <button
          data-inline-control=""
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            openSettings(id);
          }}
          className={`cw-region-settings !bottom-1 !z-50 ${id === "header" ? "!left-1 !right-auto" : "!right-1"}`}
        >
          {label} · {document.documentElement.lang === "zh" ? "设置" : "Settings"}
        </button>
      )}
      {children}
    </div>
  );
}
