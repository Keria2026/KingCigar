import { headerNavItems, NAVIGATION_REGION } from "@repo/api-client/navigation";
import { applyFieldEdit, type CanvasField } from "@repo/api-client/storefront-fields";
import { GlassTabs, toast } from "@repo/liquid-glass";
import { Button, TableSkeleton } from "@repo/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  Layers3,
  Maximize2,
  Minimize2,
  Plus,
  RotateCcw,
  Save,
  Send,
  Settings2,
} from "lucide-react";
import { type DragEvent, type ReactElement, useEffect, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { Badge } from "../../components/ui/badge";
import { adminApiClient } from "../../lib/api";
import { uploadAdminMediaImage, validateMediaFile } from "../../lib/media";
import { useAdminLang, useAdminSession } from "../layout/admin-shell";
import { requireSuccess } from "./action-form";
import { StorefrontEditorPanel } from "./storefront-editor-panel";
import {
  cloneRevision,
  createCustomSection,
  type HomepageRevision,
  type HomepageWorkspace,
  homepageChangeSummary,
  type PreviewLocale,
  revisionEqual,
  SECTION_DEFINITIONS,
  sectionDisplayName,
} from "./storefront-editor-types";
import { applyCanvasChange, moveById, moveByOffset } from "./storefront-layout-utils";
import { type PreviewDevice, StorefrontPreview } from "./storefront-preview";

type EditorPanel = "outline" | "preview";

/** Full visual homepage decoration workflow: outline, live preview, draft, and publish. */
export function StorefrontVisualEditor(): ReactElement | null {
  const { lang } = useAdminLang();
  const { can } = useAdminSession();
  const zh = lang === "zh";
  const canWrite = can("storefront:write");
  const queryClient = useQueryClient();
  const workspaceQuery = useQuery({
    queryKey: ["operations", "homepage-layout"],
    queryFn: async () => {
      const result = await adminApiClient.GET("/v1/admin/storefront/homepage");
      requireSuccess(result);
      return result.data;
    },
  });

  const [workspace, setWorkspace] = useState<HomepageWorkspace | null>(null);
  const [revision, setRevision] = useState<HomepageRevision | null>(null);
  const [selectedRegion, setSelectedRegion] = useState("banner");
  const [device, setDevice] = useState<PreviewDevice>(() =>
    window.matchMedia("(max-width: 640px)").matches ? "mobile" : "desktop",
  );
  const [slideId, setSlideId] = useState("");
  const [locale, setLocale] = useState<PreviewLocale>("zh");
  const [panel, setPanel] = useState<EditorPanel>("preview");
  const [draggedId, setDraggedId] = useState("");
  const [dropTargetId, setDropTargetId] = useState("");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [locate, setLocate] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [actionError, setActionError] = useState("");

  useEffect(() => {
    if (workspaceQuery.data && !workspace) {
      setWorkspace(workspaceQuery.data);
      setRevision(cloneRevision(workspaceQuery.data.draft));
      if (!workspaceQuery.data.draft.layout.sections.some((section) => section.id === "banner")) {
        setSelectedRegion("header");
      }
    }
  }, [workspace, workspaceQuery.data]);

  const applyWorkspace = (next: HomepageWorkspace, submitted: HomepageRevision) => {
    queryClient.setQueryData(["operations", "homepage-layout"], next);
    setWorkspace(next);
    setRevision((current) =>
      current && revisionEqual(current, submitted) ? cloneRevision(next.draft) : current,
    );
  };

  const saveMutation = useMutation({
    mutationFn: async (submitted: HomepageRevision) => {
      if (!workspace) throw new Error("Workspace not loaded");
      const result = await adminApiClient.PUT("/v1/admin/storefront/homepage", {
        body: { expected_revision: workspace.revision, revision: submitted },
      });
      requireSuccess(result);
      return result.data;
    },
    onSuccess: (next, submitted) => {
      if (!next) return;
      applyWorkspace(next, submitted);
      setActionError("");
      toast.success(zh ? "装修草稿已保存" : "Storefront draft saved", {
        description: zh
          ? "正式商城尚未改变，确认后再发布。"
          : "The public storefront is unchanged until you publish.",
      });
    },
    onError: (error) => setActionError(error.message),
  });

  const publishMutation = useMutation({
    mutationFn: async (submitted: HomepageRevision) => {
      if (!workspace) throw new Error("Workspace not loaded");
      const result = await adminApiClient.POST("/v1/admin/storefront/homepage/publish", {
        body: { expected_revision: workspace.revision, revision: submitted },
      });
      requireSuccess(result);
      return result.data;
    },
    onSuccess: (next, submitted) => {
      if (!next) return;
      applyWorkspace(next, submitted);
      setPublishOpen(false);
      setActionError("");
      toast.success(zh ? "首页装修已发布" : "Homepage published", {
        description: zh
          ? "正式商城下一次访问将使用新布局。"
          : "The next storefront request will use the new layout.",
      });
    },
    onError: (error) => {
      setPublishOpen(false);
      setActionError(error.message);
    },
  });

  const resetMutation = useMutation({
    mutationFn: async () => {
      if (!workspace) throw new Error("Workspace not loaded");
      const result = await adminApiClient.POST("/v1/admin/storefront/homepage/reset", {
        body: { expected_revision: workspace.revision },
      });
      requireSuccess(result);
      return result.data;
    },
    onSuccess: (next) => {
      if (!next) return;
      queryClient.setQueryData(["operations", "homepage-layout"], next);
      setWorkspace(next);
      setRevision(cloneRevision(next.draft));
      setActionError("");
      toast.success(zh ? "已恢复到线上版本" : "Restored the published revision");
    },
    onError: (error) => setActionError(error.message),
  });

  const imageUpload = useMutation({
    mutationFn: async ({ file }: { file: File; field: CanvasField }) => {
      const invalid = validateMediaFile(file);
      if (invalid === "type")
        throw new Error(
          zh ? "请选择 JPG、PNG、WebP 或 AVIF 图片。" : "Choose a JPG, PNG, WebP or AVIF image.",
        );
      if (invalid === "size")
        throw new Error(
          zh ? "图片大小应在 1 字节至 5 MB 之间。" : "Choose an image between 1 byte and 5 MB.",
        );
      return uploadAdminMediaImage(file, "storefront");
    },
    onSuccess: ({ objectKey }, target) => {
      setRevision((current) => {
        if (!current) return current;
        return applyFieldEdit(current, target.field, objectKey, locale);
      });
      toast.success(zh ? "图片已加入草稿" : "Image added to the draft");
    },
    onError: (error) => toast.error(error.message),
  });
  const busy =
    imageUpload.isPending ||
    saveMutation.isPending ||
    publishMutation.isPending ||
    resetMutation.isPending;
  const unsaved = workspace && revision ? !revisionEqual(revision, workspace.draft) : false;
  const changes =
    workspace && revision ? homepageChangeSummary(revision, workspace.published, zh) : [];

  useEffect(() => {
    if (!unsaved) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [unsaved]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !publishOpen && !settingsOpen) setExpanded(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [expanded, publishOpen, settingsOpen]);

  if (workspaceQuery.isPending && !workspace) {
    return (
      <div className="rounded-xl border border-stone-200 bg-white p-5">
        <TableSkeleton rows={5} columns={3} />
      </div>
    );
  }
  if (workspaceQuery.isError && !workspace) {
    return (
      <div
        role="alert"
        className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
      >
        <p>{workspaceQuery.error.message}</p>
        <Button
          className="mt-3"
          variant="secondary"
          size="sm"
          onClick={() => void workspaceQuery.refetch()}
        >
          {zh ? "重新加载" : "Retry"}
        </Button>
      </div>
    );
  }
  if (!workspace || !revision) return null;

  const navigation = headerNavItems(revision.layout.header);
  const activeRegion =
    selectedRegion.startsWith(NAVIGATION_REGION) &&
    !navigation.some((item) => NAVIGATION_REGION + item.id === selectedRegion)
      ? NAVIGATION_REGION + (navigation[0]?.id ?? "")
      : selectedRegion;
  const editable = canWrite && !busy;
  const updateRevision = (next: HomepageRevision) => {
    if (!editable) return;
    setRevision(next);
    setActionError("");
  };
  const selectRegion = (region: string) => {
    setSelectedRegion(region);
    setPanel("preview");
    setLocate((request) => request + 1);
  };
  const updateSection = (
    sectionId: string,
    update: (section: HomepageRevision["layout"]["sections"][number]) => void,
  ) => {
    const next = cloneRevision(revision);
    const section = next.layout.sections.find((item) => item.id === sectionId);
    if (section) {
      update(section);
      updateRevision(next);
    }
  };
  const reloadLatest = async () => {
    const result = await workspaceQuery.refetch();
    if (result.isSuccess && result.data) {
      setWorkspace(result.data);
      setRevision(cloneRevision(result.data.draft));
      setActionError("");
    }
  };

  const outline = (
    <div className="h-full min-h-0 overflow-y-auto bg-white">
      <div className="border-b border-[#ece8df] px-3 py-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#0f2140]">{zh ? "页面结构" : "Page outline"}</h2>
          <Badge className="border-[#e2ddd2] bg-[#faf8f4] text-[#0f2140]">
            {revision.layout.sections.length}
          </Badge>
        </div>
        <p className="mt-1 text-xs leading-relaxed text-slate-600">
          {zh ? "拖拽排序，或点选后编辑。" : "Drag to reorder or select to edit."}
        </p>
      </div>
      <OutlineButton
        label={zh ? "页眉与主题" : "Header & theme"}
        selected={selectedRegion === "header"}
        onClick={() => selectRegion("header")}
      />
      <OutlineButton
        label={zh ? "主导航入口" : "Primary navigation"}
        selected={selectedRegion.startsWith(NAVIGATION_REGION)}
        onClick={() => selectRegion(NAVIGATION_REGION)}
      />
      <div className="px-3 py-2 text-xs font-semibold text-slate-500">
        {zh ? "首页内容（可拖拽）" : "Homepage sections"}
      </div>
      <ul className="space-y-1 px-2">
        {revision.layout.sections.map((section, index) => {
          const definition = SECTION_DEFINITIONS[section.kind];
          const Icon = definition.icon;
          return (
            <li
              key={section.id}
              draggable={canWrite && !busy}
              onDragStart={(event: DragEvent<HTMLLIElement>) => {
                setDraggedId(section.id);
                event.dataTransfer.effectAllowed = "move";
                event.dataTransfer.setData("text/plain", section.id);
              }}
              onDragEnd={() => {
                setDraggedId("");
                setDropTargetId("");
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = "move";
                if (draggedId && draggedId !== section.id) setDropTargetId(section.id);
              }}
              onDragLeave={() =>
                setDropTargetId((current) => (current === section.id ? "" : current))
              }
              onDrop={(event) => {
                event.preventDefault();
                if (!editable || !draggedId) return;
                const activeId = draggedId;
                const next = cloneRevision(revision);
                next.layout.sections = moveById(next.layout.sections, activeId, section.id);
                updateRevision(next);
                setDraggedId("");
                setDropTargetId("");
                setSelectedRegion(activeId);
              }}
              className={`rounded-lg border px-2 py-2 transition ${
                selectedRegion === section.id
                  ? "border-[#b8965c] bg-[#faf5e9]"
                  : dropTargetId === section.id
                    ? "border-[#0f2140] bg-[#eef1f6]"
                    : "border-transparent hover:bg-[#faf8f4]"
              } ${draggedId === section.id ? "opacity-50" : ""}`}
            >
              <div className="flex items-center gap-1.5">
                <GripVertical
                  className="h-4 w-4 shrink-0 cursor-grab text-slate-400"
                  aria-hidden="true"
                />
                <button
                  type="button"
                  onClick={() => selectRegion(section.id)}
                  className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left"
                >
                  <Icon className="h-4 w-4 shrink-0 text-[#7c6131]" aria-hidden="true" />
                  <span
                    className={`min-w-0 flex-1 truncate text-xs font-semibold ${section.enabled ? "text-[#0f2140]" : "text-slate-400"}`}
                  >
                    {sectionDisplayName(section, zh)}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={
                    section.enabled
                      ? zh
                        ? "隐藏模块"
                        : "Hide section"
                      : zh
                        ? "显示模块"
                        : "Show section"
                  }
                  disabled={!editable}
                  title={
                    section.enabled
                      ? zh
                        ? "隐藏模块"
                        : "Hide section"
                      : zh
                        ? "显示模块"
                        : "Show section"
                  }
                  onClick={() =>
                    updateSection(section.id, (target) => {
                      target.enabled = !target.enabled;
                    })
                  }
                  className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-slate-500 hover:bg-white"
                >
                  {section.enabled ? (
                    <Eye className="h-3.5 w-3.5" />
                  ) : (
                    <EyeOff className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
              <div className="mt-1 flex items-center justify-end gap-0.5">
                <OutlineIconButton
                  label={zh ? "上移" : "Move up"}
                  disabled={!editable || index === 0}
                  onClick={() => {
                    const next = cloneRevision(revision);
                    next.layout.sections = moveByOffset(next.layout.sections, index, -1);
                    updateRevision(next);
                  }}
                >
                  <ArrowUp className="h-3 w-3" />
                </OutlineIconButton>
                <OutlineIconButton
                  label={zh ? "下移" : "Move down"}
                  disabled={!editable || index === revision.layout.sections.length - 1}
                  onClick={() => {
                    const next = cloneRevision(revision);
                    next.layout.sections = moveByOffset(next.layout.sections, index, 1);
                    updateRevision(next);
                  }}
                >
                  <ArrowDown className="h-3 w-3" />
                </OutlineIconButton>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="p-3">
        <Button
          variant="secondary"
          size="sm"
          className="w-full"
          disabled={!canWrite || busy || revision.layout.sections.length >= 30}
          onClick={() => {
            const next = cloneRevision(revision);
            const section = createCustomSection(locale);
            next.layout.sections.push(section);
            updateRevision(next);
            selectRegion(section.id);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {zh ? "添加图文模块" : "Add content section"}
        </Button>
      </div>
      <OutlineButton
        label={zh ? "页脚" : "Footer"}
        selected={selectedRegion === "footer"}
        onClick={() => selectRegion("footer")}
      />
    </div>
  );

  const editorPanel = (
    <StorefrontEditorPanel
      onSelectRegion={setSelectedRegion}
      revision={revision}
      selectedRegion={activeRegion}
      locale={locale}
      zh={zh}
      slideId={slideId}
      onSelectSlide={setSlideId}
      editable={editable}
      uploading={imageUpload.isPending}
      onUpload={(file, sectionId, itemId) =>
        imageUpload.mutate({
          file,
          field: itemId
            ? { scope: "slide", sectionId, itemId, key: "image_key" }
            : { scope: "section", sectionId, key: "image_key" },
        })
      }
      onChange={updateRevision}
      onDeleteSection={(sectionId) => {
        const next = cloneRevision(revision);
        next.layout.sections = next.layout.sections.filter((section) => section.id !== sectionId);
        updateRevision(next);
        selectRegion("banner");
      }}
    />
  );

  return (
    <section
      className={`overflow-hidden border border-[#dcd5c8] bg-white shadow-[0_12px_32px_rgba(15,33,64,0.08)] ${expanded ? "fixed inset-0 z-40 flex flex-col" : "rounded-xl"}`}
    >
      <div className="border-b border-[#e2ddd2] bg-white px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <Layers3 className="h-5 w-5 text-[#7c6131]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-[#0f2140]">
              {zh ? "Puck 店铺装修" : "Puck storefront editor"}
            </h2>
            <Badge
              className={
                unsaved
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : changes.length > 0
                    ? "border-blue-300 bg-blue-50 text-blue-900"
                    : "border-emerald-300 bg-emerald-50 text-emerald-900"
              }
            >
              {unsaved
                ? zh
                  ? "未保存"
                  : "Unsaved"
                : changes.length > 0
                  ? zh
                    ? "草稿未发布"
                    : "Draft not published"
                  : zh
                    ? "与线上一致"
                    : "Published"}
            </Badge>
            <span className="text-xs text-slate-500">v{workspace.revision}</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="ghost" size="sm" onClick={() => setSettingsOpen(true)}>
              <Settings2 className="h-4 w-4" />
              {zh ? "模块设置" : "Section settings"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-pressed={expanded}
              onClick={() => setExpanded(!expanded)}
            >
              {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              {expanded ? (zh ? "退出全屏" : "Exit full screen") : zh ? "全屏装修" : "Full screen"}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!canWrite || busy || !unsaved}
              onClick={() => saveMutation.mutate(cloneRevision(revision))}
            >
              <Save className="h-4 w-4" aria-hidden="true" />
              {saveMutation.isPending
                ? zh
                  ? "保存中…"
                  : "Saving…"
                : zh
                  ? "保存草稿"
                  : "Save draft"}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              disabled={!editable || (!unsaved && !workspace.dirty)}
              onClick={() => {
                if (workspace.dirty) resetMutation.mutate();
                else setRevision(cloneRevision(workspace.published));
              }}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {zh ? "放弃修改" : "Discard"}
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!canWrite || busy || changes.length === 0}
              onClick={() => setPublishOpen(true)}
            >
              <Send className="h-4 w-4" aria-hidden="true" />
              {zh ? "发布上线" : "Publish"}
            </Button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">
              {zh ? "预览语言" : "Preview language"}
            </span>
            <GlassTabs
              aria-label={zh ? "预览语言" : "Preview language"}
              size="sm"
              value={locale}
              onValueChange={(value) => setLocale(value as PreviewLocale)}
              options={[
                { value: "zh", label: "中文" },
                { value: "en", label: "EN" },
                { value: "ja", label: "日本語" },
                { value: "ko", label: "한국어" },
              ]}
            />
          </div>
          <p className="text-xs text-slate-600">
            {changes.length > 0
              ? zh
                ? `本次将影响：${changes.join("、")}`
                : `Affected: ${changes.join(", ")}`
              : zh
                ? "当前预览与线上版本一致"
                : "Preview matches the published storefront"}
          </p>
        </div>
        {!canWrite ? (
          <p className="mt-2 text-xs font-semibold text-amber-800">
            {zh
              ? "当前角色只有查看权限，无法保存或发布。"
              : "Your role is read-only for storefront decoration."}
          </p>
        ) : null}
        {actionError ? (
          <div
            role="alert"
            className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-900"
          >
            <span>{actionError}</span>
            <Button variant="secondary" size="sm" onClick={() => void reloadLatest()}>
              {zh ? "加载最新版本" : "Reload latest"}
            </Button>
          </div>
        ) : null}
      </div>

      <div className="border-b border-[#e2ddd2] bg-[#f8f6f1] p-2 xl:hidden">
        <GlassTabs
          aria-label={zh ? "装修面板" : "Editor panel"}
          size="sm"
          value={panel}
          onValueChange={(value) => setPanel(value as EditorPanel)}
          options={[
            { value: "outline", label: zh ? "结构" : "Outline" },
            { value: "preview", label: zh ? "预览" : "Preview" },
          ]}
        />
      </div>

      <div
        className={`grid grid-rows-[minmax(0,1fr)] xl:grid-cols-[200px_minmax(0,1fr)] ${expanded ? "min-h-0 flex-1" : "h-[clamp(580px,78dvh,960px)]"}`}
      >
        <div
          className={`min-h-0 border-r border-[#e2ddd2] ${panel === "outline" ? "block" : "hidden"} xl:block`}
        >
          {outline}
        </div>
        <div className={`min-h-0 ${panel === "preview" ? "block" : "hidden"} xl:block`}>
          <StorefrontPreview
            key={locale}
            editable={canWrite}
            suspended={busy}
            locate={locate}
            onSlide={setSlideId}
            onSettings={(region) => {
              setSelectedRegion(region);
              setSettingsOpen(true);
            }}
            onUpload={(field, file) => imageUpload.mutate({ field, file })}
            onFieldChange={(field, value) => {
              if (!editable) return;
              setRevision((current) =>
                current ? applyFieldEdit(current, field, value, locale) : current,
              );
            }}
            onCanvasChange={(change) => {
              if (!editable) return;
              setRevision((current) => {
                if (!current) return current;
                const sections = applyCanvasChange(current.layout.sections, change, locale);
                return sections === current.layout.sections
                  ? current
                  : { ...current, layout: { ...current.layout, sections } };
              });
              const added = change.order.find((id) => !change.previous.includes(id));
              if (added) setSelectedRegion(added);
              else if (
                change.previous.includes(selectedRegion) &&
                !change.order.includes(selectedRegion)
              )
                setSelectedRegion("header");
            }}
            device={device}
            onDeviceChange={setDevice}
            revision={revision}
            locale={locale}
            selectedRegion={activeRegion}
            slideId={slideId}
            onSelectRegion={setSelectedRegion}
            zh={zh}
          />
        </div>
      </div>
      <AdminDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title={zh ? "模块设置" : "Section settings"}
      >
        {editorPanel}
      </AdminDialog>

      <AdminDialog
        open={publishOpen}
        title={zh ? "确认发布首页装修" : "Publish homepage changes"}
        onClose={() => setPublishOpen(false)}
      >
        <p className="text-sm leading-relaxed text-slate-700">
          {zh
            ? "以下内容将同步到正式商城，当前线上首页会被本次预览版本替换："
            : "The public homepage will be replaced by this preview revision:"}
        </p>
        <ul className="mt-4 space-y-2 rounded-xl border border-[#e2ddd2] bg-[#faf8f4] p-4 text-sm font-semibold text-[#0f2140]">
          {changes.map((change) => (
            <li key={change}>• {change}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-slate-600">
          {zh
            ? "发布后可继续修改并再次发布，但不会自动恢复旧版本。"
            : "You can keep editing and publish again; this action does not create a rollback checkpoint."}
        </p>
        <div className="mt-5 flex justify-end gap-2 border-t border-stone-200 pt-4">
          <Button variant="secondary" onClick={() => setPublishOpen(false)}>
            {zh ? "继续编辑" : "Keep editing"}
          </Button>
          <Button
            variant="primary"
            disabled={publishMutation.isPending}
            onClick={() => publishMutation.mutate(cloneRevision(revision))}
          >
            <Send className="h-4 w-4" aria-hidden="true" />
            {publishMutation.isPending
              ? zh
                ? "发布中…"
                : "Publishing…"
              : zh
                ? "确认发布"
                : "Confirm publish"}
          </Button>
        </div>
      </AdminDialog>
    </section>
  );
}

function OutlineButton({
  label,
  selected,
  onClick,
}: {
  label: string;
  selected: boolean;
  onClick: () => void;
}): ReactElement {
  return (
    <div className="px-2 py-1">
      <button
        type="button"
        onClick={onClick}
        className={`w-full cursor-pointer rounded-lg border px-3 py-2.5 text-left text-xs font-bold ${selected ? "border-[#b8965c] bg-[#faf5e9] text-[#0f2140]" : "border-transparent text-slate-600 hover:bg-[#faf8f4]"}`}
      >
        {label}
      </button>
    </div>
  );
}

function OutlineIconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: React.ReactNode;
}): ReactElement {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-500 hover:bg-white disabled:cursor-not-allowed disabled:opacity-30"
    >
      {children}
    </button>
  );
}
