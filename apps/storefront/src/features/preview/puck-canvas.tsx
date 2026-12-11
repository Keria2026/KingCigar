"use client";

import {
  type Config,
  type Data,
  Drawer,
  Puck,
  registerOverlayPortal,
  useGetPuck,
} from "@puckeditor/core";
import "@puckeditor/core/puck.css";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef } from "react";
import type { StoreLocale } from "../../i18n/config";
import { type HomeSection, sectionLabel, sectionLabels } from "../../lib/home-layout";
import { InlinePortalContext, RegionSettings } from "./inline-fields";
import { useVisualPreview } from "./visual-preview";

type RenderSection = (section: HomeSection) => ReactNode;
const Renderer = createContext<RenderSection>(() => null);

function LiveBlock({ id, locale }: { id: string; locale: StoreLocale }) {
  const renderSection = useContext(Renderer);
  const { layout } = useVisualPreview();
  const section = layout.sections.find((item) => item.id === id);
  if (!section) return null;
  return (
    <div data-preview-region={id} className="relative">
      {renderSection(section) ?? (
        <div className="border border-dashed border-stone-300 bg-stone-50 p-7 text-center text-sm text-slate-600">
          {sectionLabel(section.kind, locale)} ·{" "}
          {section.enabled
            ? locale === "zh"
              ? "暂无可展示内容"
              : "No content available"
            : locale === "zh"
              ? "已隐藏"
              : "Hidden"}
        </div>
      )}
      <RegionSettings
        region={id}
        label={sectionLabel(section.kind, locale) + (locale === "zh" ? "设置" : " settings")}
      />
    </div>
  );
}

// Puck owns the in-progress gesture. Reconcile edits from the inspector and
// acknowledged canvas operations without remounting the preview.
function SyncCanvas({ data, silent }: { data: Data; silent: { current: boolean } }) {
  const getPuck = useGetPuck();
  const { selectedRegion, canvasAck } = useVisualPreview();
  const structure = JSON.stringify(data.content.map((item) => item.props.id));
  const latest = useRef(data);
  latest.current = data;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a rejected edit must reconcile even when the order is unchanged.
  useEffect(() => {
    const editor = getPuck();
    silent.current = true;
    try {
      if (JSON.stringify(editor.appState.data.content.map((item) => item.props.id)) !== structure) {
        editor.dispatch({ type: "setData", data: latest.current, recordHistory: false });
      }
      const state = getPuck();
      if (state.selectedItem?.props.id !== selectedRegion) {
        state.dispatch({
          type: "setUi",
          ui: { itemSelector: state.getSelectorForId(selectedRegion) ?? null },
          recordHistory: false,
        });
      }
    } finally {
      silent.current = false;
    }
  }, [getPuck, selectedRegion, structure, canvasAck, silent]);
  return null;
}

const registerField = (node: HTMLElement | null) =>
  registerOverlayPortal(node, { disableDrag: true });

export default function PuckCanvas({
  locale,
  renderSection,
}: {
  locale: StoreLocale;
  renderSection: RenderSection;
}) {
  const { layout, editable, changeCanvas, selectRegion } = useVisualPreview();
  const silent = useRef(false);
  const config = useMemo<Config>(
    () => ({
      components: Object.fromEntries(
        Object.entries(sectionLabels).map(([kind, labels]) => [
          kind,
          {
            label: labels[locale === "zh" ? 0 : 1],
            permissions: {
              duplicate: kind === "custom" && editable && layout.sections.length < 30,
              delete: kind === "custom" && editable && layout.sections.length > 1,
            },
            render: ({ id }: { id: string }) => <LiveBlock id={id} locale={locale} />,
          },
        ]),
      ),
    }),
    [locale, editable, layout.sections.length],
  );
  const data: Data = {
    root: { props: {} },
    content: layout.sections.map((section) => ({
      type: section.kind,
      props: { id: section.id },
    })),
  };
  return (
    <InlinePortalContext.Provider value={registerField}>
      <Renderer.Provider value={renderSection}>
        <Puck
          key={editable ? "edit" : "view"}
          config={config}
          data={data}
          iframe={{ enabled: false }}
          dictionary={
            locale === "zh"
              ? {
                  "action-drag": "拖动模块",
                  "action-duplicate": "复制图文模块",
                  "action-delete": "删除图文模块",
                }
              : undefined
          }
          permissions={{
            drag: editable,
            edit: editable,
            insert: editable && layout.sections.length < 30,
          }}
          dnd={{ enableDragHandle: true, behavior: "static" }}
          onAction={(action, next, prev) => {
            if (silent.current) return;
            if (action.type === "setUi") {
              const selector = next.ui.itemSelector;
              const id = selector && next.data.content[selector.index]?.props.id;
              if (id && selector.index !== prev.ui.itemSelector?.index) selectRegion(id);
              return;
            }
            if (
              !editable ||
              !["reorder", "move", "insert", "duplicate", "remove"].includes(action.type)
            )
              return;
            const previous = prev.data.content.map((item) => item.props.id);
            const order = next.data.content.map((item) => item.props.id);
            if (JSON.stringify(previous) !== JSON.stringify(order)) {
              changeCanvas({
                previous,
                order,
                ...(action.type === "duplicate"
                  ? { duplicateOf: previous[action.sourceIndex] }
                  : {}),
              });
            }
          }}
        >
          <SyncCanvas data={data} silent={silent} />
          {editable && layout.sections.length < 30 && (
            <div className="flex items-center border-y border-stone-200 bg-white px-3 py-1 text-sm">
              <Drawer>
                <Drawer.Item
                  name="custom"
                  label={locale === "zh" ? "拖入图文模块" : "Drag to add content"}
                />
              </Drawer>
            </div>
          )}
          <Puck.Preview />
        </Puck>
      </Renderer.Provider>
    </InlinePortalContext.Provider>
  );
}
