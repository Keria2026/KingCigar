import { type CanvasChange, isCanvasChange } from "@repo/api-client/storefront-canvas";
import { type CanvasField, isCanvasField, isImageField } from "@repo/api-client/storefront-fields";
import { GlassTabs } from "@repo/liquid-glass";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { type CSSProperties, type ReactElement, useEffect, useRef, useState } from "react";
import { STOREFRONT_BASE_URL } from "../../lib/api";
import type { HomepageRevision, PreviewLocale } from "./storefront-editor-types";

export type PreviewDevice = "desktop" | "tablet" | "mobile";

const DEVICES: Record<PreviewDevice, { width: number; height: number }> = {
  desktop: { width: 1280, height: 960 },
  tablet: { width: 768, height: 1024 },
  mobile: { width: 390, height: 844 },
};

const storefrontOrigin = new URL(STOREFRONT_BASE_URL).origin;

/** Real storefront iframe with an authenticated-by-origin, session-scoped draft bridge. */
export function StorefrontPreview({
  revision,
  locale,
  device,
  onDeviceChange,
  slideId,
  selectedRegion,
  onSelectRegion,
  onCanvasChange,
  onFieldChange,
  onUpload,
  onSettings,
  onSlide,
  locate,
  editable,
  suspended,
  zh,
}: {
  revision: HomepageRevision;
  locale: PreviewLocale;
  device: PreviewDevice;
  onDeviceChange: (device: PreviewDevice) => void;
  selectedRegion: string;
  slideId: string;
  onSelectRegion: (region: string) => void;
  onCanvasChange: (change: CanvasChange) => void;
  onFieldChange: (field: CanvasField, value: string) => void;
  onUpload: (field: CanvasField, file: File) => void;
  onSettings: (region: string) => void;
  onSlide: (id: string) => void;
  locate: number;
  editable: boolean;
  suspended: boolean;
  zh: boolean;
}): ReactElement {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  const [failedSession, setFailedSession] = useState("");
  const [canvas, setCanvas] = useState({ width: 900, height: 600 });
  const [canvasAck, setCanvasAck] = useState(0);
  const [connection, setConnection] = useState<{ sessionId: string } | null>(null);
  const ready = connection?.sessionId === sessionId;

  useEffect(() => {
    if (connection?.sessionId !== sessionId) return;
    iframeRef.current?.contentWindow?.postMessage(
      {
        type: "cigar-wharf:preview",
        sessionId,
        revision,
        editable,
        canvasAck,
        selectedRegion,
        slideId,
        locate,
      },
      storefrontOrigin,
    );
  }, [connection, revision, selectedRegion, slideId, sessionId, editable, canvasAck, locate]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setCanvas({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== storefrontOrigin || event.source !== iframeRef.current?.contentWindow) {
        return;
      }
      const data = event.data as {
        type?: string;
        sessionId?: string;
        region?: string;
        change?: unknown;
        id?: unknown;
        field?: unknown;
        value?: unknown;
        file?: unknown;
      };
      if (!data || data.sessionId !== sessionId) return;
      if (data.type === "cigar-wharf:preview-ready") {
        // A reloaded frame needs the current draft even when its session ID is unchanged.
        setConnection({ sessionId });
        return;
      }
      if (
        data.type === "cigar-wharf:field" &&
        editable &&
        !suspended &&
        isCanvasField(data.field) &&
        typeof data.value === "string"
      ) {
        onFieldChange(data.field, data.value);
      }
      if (
        data.type === "cigar-wharf:image" &&
        editable &&
        !suspended &&
        isCanvasField(data.field) &&
        isImageField(data.field) &&
        data.file instanceof File
      ) {
        onUpload(data.field, data.file);
      }
      if (data.type === "cigar-wharf:settings" && typeof data.region === "string")
        onSettings(data.region);
      if (data.type === "cigar-wharf:slide" && typeof data.id === "string") onSlide(data.id);
      if (data.type === "cigar-wharf:canvas-change") {
        if (editable && !suspended && isCanvasChange(data.change)) onCanvasChange(data.change);
        setCanvasAck((ack) => ack + 1);
      }
      if (data.type === "cigar-wharf:preview-select" && data.region) {
        onSelectRegion(data.region);
      }
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [
    onSelectRegion,
    onCanvasChange,
    onFieldChange,
    onUpload,
    onSettings,
    onSlide,
    editable,
    suspended,
    sessionId,
  ]);

  useEffect(() => {
    if (ready) return;
    const timeout = window.setTimeout(() => setFailedSession(sessionId), 15000);
    return () => window.clearTimeout(timeout);
  }, [ready, sessionId]);

  const dimensions = DEVICES[device];
  // Use a real, unscaled viewport so text selection, IME candidates and field
  // popovers share the browser's pointer coordinates, even in a narrow workspace.
  const viewportWidth =
    device === "desktop"
      ? Math.min(dimensions.width, Math.max(1024, Math.floor(canvas.width - 2)))
      : dimensions.width;
  const availableHeight = Math.max(240, Math.floor(canvas.height - 2));
  const viewportHeight =
    device === "desktop" ? availableHeight : Math.min(dimensions.height, availableHeight);
  const iframeStyle: CSSProperties = { width: viewportWidth, height: viewportHeight };

  return (
    <section
      className="flex h-full min-h-0 flex-col bg-[#e9e5dc]"
      aria-label={zh ? "实时商城预览" : "Live storefront preview"}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d5cec0] bg-[#f8f6f1] px-4 py-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#0f2140]">
          <span
            className={`h-2 w-2 rounded-full ${ready ? "bg-emerald-600" : "bg-amber-500"}`}
            aria-hidden="true"
          />
          {ready
            ? zh
              ? "真实商城预览已连接"
              : "Live storefront connected"
            : zh
              ? "正在连接商城…"
              : "Connecting storefront…"}
        </div>
        {editable && (
          <span className="text-xs text-slate-600">
            {zh
              ? "悬停查看可编辑区域，点击文字直接输入"
              : "Hover to find editable fields. Click text to type."}
          </span>
        )}
        <GlassTabs
          aria-label={zh ? "预览设备" : "Preview device"}
          size="sm"
          value={device}
          onValueChange={onDeviceChange}
          options={[
            {
              value: "desktop",
              "aria-label": "Desktop",
              label: <Monitor className="h-4 w-4" aria-label="Desktop" />,
            },
            {
              value: "tablet",
              "aria-label": "Tablet",
              label: <Tablet className="h-4 w-4" aria-label="Tablet" />,
            },
            {
              value: "mobile",
              "aria-label": "Mobile",
              label: <Smartphone className="h-4 w-4" aria-label="Mobile" />,
            },
          ]}
        />
      </div>
      <div ref={containerRef} className="min-h-0 flex-1 overflow-x-auto overflow-y-clip p-3">
        <div
          className="relative mx-auto overflow-clip border border-[#c9c0af] bg-white shadow-[0_16px_40px_rgba(15,33,64,0.16)]"
          style={{ width: viewportWidth + 2, height: viewportHeight + 2 }}
        >
          {!ready ? (
            <div className="absolute inset-0 z-10 grid place-items-center bg-white text-sm text-slate-600">
              {failedSession === sessionId ? (
                <div className="space-y-3 text-center">
                  <p>{zh ? "商城预览连接超时" : "Preview connection timed out"}</p>
                  <button
                    type="button"
                    className="underline"
                    onClick={() => {
                      setSessionId(crypto.randomUUID());
                    }}
                  >
                    {zh ? "重新连接" : "Reconnect"}
                  </button>
                </div>
              ) : zh ? (
                "正在加载首页…"
              ) : (
                "Loading homepage…"
              )}
            </div>
          ) : null}
          <iframe
            ref={iframeRef}
            inert={suspended}
            key={sessionId}
            src={`${STOREFRONT_BASE_URL}/${locale}?previewSession=${sessionId}`}
            title={zh ? "商城草稿实时预览" : "Storefront draft live preview"}
            className="absolute top-0 left-0 border-0"
            style={iframeStyle}
          />
        </div>
      </div>
    </section>
  );
}
