import { NAVIGATION_REGION } from "@repo/api-client/navigation";
import { Button, Switch } from "@repo/ui";
import { ArrowDown, ArrowUp, Crosshair, Plus, Trash2 } from "lucide-react";
import type { ReactElement } from "react";
import { AdminSelect } from "../../components/ui/admin-select";
import { resolveAdminMediaUrl } from "../../lib/media";
import {
  cloneRevision,
  createCustomSlide,
  HERO_IMAGE_OPTIONS,
  type HomeBannerSlide,
  type HomepageRevision,
  type HomeSection,
  type PreviewLocale,
  selectedRegionName,
} from "./storefront-editor-types";
import { FooterContentEditor } from "./storefront-footer-editor";
import { moveByOffset } from "./storefront-layout-utils";
import { StorefrontNavigationEditor } from "./storefront-navigation-editor";

interface InspectorProps {
  slideId: string;
  onSelectSlide: (id: string) => void;
  editable: boolean;
  uploading: boolean;
  onUpload: (file: File, sectionId: string, slideId?: string) => void;
  revision: HomepageRevision;
  selectedRegion: string;
  onSelectRegion: (region: string) => void;
  locale: PreviewLocale;
  zh: boolean;
  onChange: (revision: HomepageRevision) => void;
  onDeleteSection: (sectionId: string) => void;
}

/** Selected-region property inspector for the visual homepage editor. */
export function StorefrontEditorPanel({
  revision,
  selectedRegion,
  onSelectRegion,
  locale,
  zh,
  onChange,
  onDeleteSection,
  slideId,
  onSelectSlide,
  editable,
  uploading,
  onUpload,
}: InspectorProps): ReactElement {
  const section = revision.layout.sections.find((item) => item.id === selectedRegion);
  const editingNav = selectedRegion.startsWith(NAVIGATION_REGION);
  const title = selectedRegionName(selectedRegion, revision.layout.sections, zh);

  const imageSlide = section?.slides?.find((slide) => slide.id === slideId) ?? section?.slides?.[0];
  const imageUpload =
    section && (section.kind === "custom" || (section.kind === "hero" && imageSlide)) ? (
      <FieldLabel
        label={uploading ? (zh ? "正在上传…" : "Uploading…") : zh ? "上传图片" : "Upload image"}
      >
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,image/avif"
          className="block w-full cursor-pointer text-xs text-slate-600 file:mr-2 file:rounded-md file:border file:border-[#d5cec0] file:bg-[#faf8f4] file:px-2.5 file:py-2"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            if (file) onUpload(file, section.id, imageSlide?.id);
          }}
        />
      </FieldLabel>
    ) : null;

  const updateSection = (id: string, update: (section: HomeSection) => void) => {
    const next = cloneRevision(revision);
    const target = next.layout.sections.find((item) => item.id === id);
    if (target) {
      update(target);
      onChange(next);
    }
  };

  return (
    <aside
      className="h-full min-h-0 overflow-y-auto bg-white"
      aria-label={zh ? "选中区域属性" : "Selected region inspector"}
    >
      <div className="border-b border-[#ece8df] px-4 py-4">
        <h2 className="text-base font-bold text-[#0f2140]">{title}</h2>
        <p className="mt-1 flex items-start gap-1.5 text-xs leading-relaxed text-slate-600">
          <Crosshair className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#7c6131]" aria-hidden="true" />
          {editingNav || selectedRegion === "header" || selectedRegion === "footer"
            ? zh
              ? `发布后，商城所有页面的「${title}」都会更新。`
              : `Publishing updates ${title} across the storefront.`
            : zh
              ? `发布后，首页的「${title}」会更新。`
              : `Publishing updates ${title} on the homepage.`}
        </p>
      </div>

      {editingNav ? (
        <StorefrontNavigationEditor
          header={revision.layout.header}
          region={selectedRegion}
          locale={locale}
          zh={zh}
          editable={editable}
          onSelect={onSelectRegion}
          onChange={(items) => {
            const next = cloneRevision(revision);
            next.layout.header.navigation = {
              items,
              catalog_links_configured: true,
              origin_menu_configured: true,
            };
            onChange(next);
          }}
        />
      ) : (
        <fieldset disabled={!editable} className="min-w-0">
          {selectedRegion === "header" ? (
            <>
              <Button
                className="ml-4 mt-4"
                size="sm"
                variant="secondary"
                onClick={() => onSelectRegion(NAVIGATION_REGION)}
              >
                {zh ? "编辑主导航入口" : "Edit primary navigation"}
              </Button>
              <HeaderInspector revision={revision} locale={locale} zh={zh} onChange={onChange} />
            </>
          ) : selectedRegion === "footer" ? (
            <FooterInspector revision={revision} locale={locale} zh={zh} onChange={onChange} />
          ) : section?.kind === "hero" ? (
            <HeroInspector
              imageUpload={imageUpload}
              slideId={slideId}
              onSelectSlide={onSelectSlide}
              section={section}
              locale={locale}
              zh={zh}
              onChange={(update) => updateSection(section.id, update)}
            />
          ) : section ? (
            <SectionInspector
              imageUpload={imageUpload}
              section={section}
              locale={locale}
              zh={zh}
              onChange={(update) => updateSection(section.id, update)}
              onDelete={() => onDeleteSection(section.id)}
            />
          ) : (
            <p className="p-4 text-sm text-slate-600">
              {zh ? "请选择一个商城区域。" : "Select a storefront region."}
            </p>
          )}
        </fieldset>
      )}
    </aside>
  );
}

function HeaderInspector({
  revision,
  locale,
  zh,
  onChange,
}: {
  revision: HomepageRevision;
  locale: PreviewLocale;
  zh: boolean;
  onChange: (revision: HomepageRevision) => void;
}): ReactElement {
  const updateHeader = (
    key: Extract<keyof HomepageRevision["layout"]["header"], `show_${string}`>,
    value: boolean,
  ) => {
    const next = cloneRevision(revision);
    next.layout.header[key] = value;
    onChange(next);
  };
  const updateTheme = (update: (theme: HomepageRevision["theme"]) => void) => {
    const next = cloneRevision(revision);
    update(next.theme);
    onChange(next);
  };

  return (
    <div className="space-y-5 p-4">
      <InspectorGroup title={zh ? "全局主题" : "Global theme"}>
        <AdminSelect
          label={zh ? "主题预设" : "Theme preset"}
          value={revision.theme.theme_preset}
          onValueChange={(preset) =>
            updateTheme((theme) => {
              theme.theme_preset = preset;
            })
          }
          options={[
            { value: "classic_navy_gold", label: "Classic Navy Gold" },
            { value: "midnight_obsidian", label: "Midnight Obsidian" },
            { value: "bordeaux_reserve", label: "Bordeaux Reserve" },
          ]}
        />
        <FieldLabel label={zh ? "强调色" : "Accent color"}>
          <div className="flex gap-2">
            <input
              type="color"
              aria-label={zh ? "选择强调色" : "Choose accent color"}
              className="h-10 w-12 cursor-pointer rounded border border-[#cfc8ba] bg-white p-1"
              value={revision.theme.accent_gold_hex || "#dcba83"}
              onChange={(event) =>
                updateTheme((theme) => {
                  theme.accent_gold_hex = event.target.value;
                })
              }
            />
            <input
              className="ops-input min-w-0 flex-1 font-mono"
              value={revision.theme.accent_gold_hex}
              onChange={(event) =>
                updateTheme((theme) => {
                  theme.accent_gold_hex = event.target.value;
                })
              }
            />
          </div>
        </FieldLabel>
      </InspectorGroup>

      <InspectorGroup title={zh ? "顶栏公告" : "Announcement"}>
        {locale === "zh" || locale === "en" ? (
          <FieldLabel label={locale === "zh" ? "中文公告" : "English announcement"}>
            <textarea
              className="ops-input min-h-20 w-full resize-y"
              value={locale === "zh" ? revision.theme.topbar_zh : revision.theme.topbar_en}
              onChange={(event) =>
                updateTheme((theme) => {
                  if (locale === "zh") theme.topbar_zh = event.target.value;
                  else theme.topbar_en = event.target.value;
                })
              }
            />
          </FieldLabel>
        ) : (
          <p className="text-xs leading-relaxed text-slate-600">
            {zh
              ? "当前公告配置支持中文和英文；日文、韩文继续使用内置默认文案。"
              : "Announcements support Chinese and English; Japanese and Korean keep their built-in copy."}
          </p>
        )}
        <Switch
          checked={revision.layout.header.show_topbar}
          onCheckedChange={(checked) => updateHeader("show_topbar", checked)}
          label={zh ? "显示顶部公告栏" : "Show announcement bar"}
        />
      </InspectorGroup>

      <InspectorGroup title={zh ? "页眉功能" : "Header features"}>
        <Switch
          checked={revision.layout.header.show_account}
          onCheckedChange={(checked) => updateHeader("show_account", checked)}
          label={zh ? "我的账户入口" : "Account link"}
        />
        <Switch
          checked={revision.layout.header.show_order_tracking}
          onCheckedChange={(checked) => updateHeader("show_order_tracking", checked)}
          label={zh ? "订单查询入口" : "Order tracking"}
        />
        <Switch
          checked={revision.layout.header.show_language}
          onCheckedChange={(checked) => updateHeader("show_language", checked)}
          label={zh ? "语言选择器" : "Language selector"}
        />
        <Switch
          checked={revision.layout.header.show_search}
          onCheckedChange={(checked) => updateHeader("show_search", checked)}
          label={zh ? "搜索功能" : "Storefront search"}
        />
        <Switch
          checked={revision.layout.header.show_wishlist}
          onCheckedChange={(checked) => updateHeader("show_wishlist", checked)}
          label={zh ? "收藏入口" : "Wishlist link"}
        />
      </InspectorGroup>
    </div>
  );
}

function HeroInspector({
  section,
  imageUpload,
  locale,
  zh,
  onChange,
  slideId,
  onSelectSlide,
}: {
  section: HomeSection;
  imageUpload: React.ReactNode;
  locale: PreviewLocale;
  zh: boolean;
  onChange: (update: (section: HomeSection) => void) => void;
  slideId: string;
  onSelectSlide: (id: string) => void;
}): ReactElement {
  const slides = section.slides ?? [];
  const selectedSlide = slides.find((slide) => slide.id === slideId) ?? slides[0];

  const updateSlide = (id: string, update: (slide: HomeBannerSlide) => void) => {
    onChange((target) => {
      const slide = target.slides?.find((item) => item.id === id);
      if (slide) update(slide);
    });
  };

  return (
    <div className="space-y-5 p-4">
      <Switch
        checked={section.enabled}
        onCheckedChange={(checked) =>
          onChange((target) => {
            target.enabled = checked;
          })
        }
        label={zh ? "在首页显示 Banner" : "Show hero on homepage"}
      />
      <InspectorGroup title={zh ? `轮播页面（${slides.length}）` : `Slides (${slides.length})`}>
        <div className="space-y-1.5">
          {slides.map((slide, index) => (
            <div
              key={slide.id}
              className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 ${
                slide.id === selectedSlide?.id
                  ? "border-[#b8965c] bg-[#faf5e9]"
                  : "border-[#ece8df]"
              }`}
            >
              <button
                type="button"
                className="min-w-0 flex-1 cursor-pointer text-left text-xs font-semibold text-[#0f2140]"
                onClick={() => onSelectSlide(slide.id)}
              >
                <span className="block truncate">
                  {slide.headline?.[locale] || `Slide ${index + 1}`}
                </span>
                <span className="mt-0.5 block text-[11px] font-normal text-slate-500">
                  {slide.enabled ? (zh ? "显示" : "Visible") : zh ? "隐藏" : "Hidden"}
                </span>
              </button>
              <IconButton
                label={zh ? "上移轮播" : "Move slide up"}
                disabled={index === 0}
                onClick={() =>
                  onChange((target) => {
                    target.slides = moveByOffset(slides, index, -1);
                  })
                }
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </IconButton>
              <IconButton
                label={zh ? "下移轮播" : "Move slide down"}
                disabled={index === slides.length - 1}
                onClick={() =>
                  onChange((target) => {
                    target.slides = moveByOffset(slides, index, 1);
                  })
                }
              >
                <ArrowDown className="h-3.5 w-3.5" />
              </IconButton>
            </div>
          ))}
        </div>
        <Button
          variant="secondary"
          size="sm"
          disabled={slides.length >= 10}
          onClick={() => {
            const slide = createCustomSlide(locale);
            onChange((target) => {
              target.slides = [...slides, slide];
            });
            onSelectSlide(slide.id);
          }}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          {zh ? "添加轮播" : "Add slide"}
        </Button>
      </InspectorGroup>

      {selectedSlide ? (
        <InspectorGroup title={zh ? "当前轮播内容" : "Selected slide content"}>
          <Switch
            checked={selectedSlide.enabled}
            onCheckedChange={(checked) =>
              updateSlide(selectedSlide.id, (slide) => {
                slide.enabled = checked;
              })
            }
            label={zh ? "显示此轮播" : "Show this slide"}
          />
          <LocalizedField
            label={zh ? "徽章文案" : "Badge"}
            locale={locale}
            values={selectedSlide.badge}
            onChange={(values) =>
              updateSlide(selectedSlide.id, (slide) => {
                slide.badge = values;
              })
            }
          />
          <LocalizedField
            label={zh ? "主标题" : "Headline"}
            locale={locale}
            values={selectedSlide.headline}
            onChange={(values) =>
              updateSlide(selectedSlide.id, (slide) => {
                slide.headline = values;
              })
            }
          />
          <LocalizedField
            label={zh ? "副标题" : "Subheadline"}
            locale={locale}
            values={selectedSlide.subheadline}
            multiline
            onChange={(values) =>
              updateSlide(selectedSlide.id, (slide) => {
                slide.subheadline = values;
              })
            }
          />
          {imageUpload}
          <FieldLabel label={zh ? "Banner 图片" : "Banner image"}>
            <input
              className="ops-input w-full font-mono text-xs"
              value={selectedSlide.image_key ?? ""}
              placeholder="hero/swiss-bonded-vault.svg"
              onChange={(event) =>
                updateSlide(selectedSlide.id, (slide) => {
                  slide.image_key = event.target.value;
                })
              }
            />
            <div className="mt-2 grid grid-cols-3 gap-2">
              {HERO_IMAGE_OPTIONS.map((option) => (
                <button
                  type="button"
                  key={option.key}
                  title={zh ? option.labelZh : option.labelEn}
                  onClick={() =>
                    updateSlide(selectedSlide.id, (slide) => {
                      slide.image_key = option.key;
                    })
                  }
                  className={`cursor-pointer overflow-hidden rounded-lg border-2 ${selectedSlide.image_key === option.key ? "border-[#b8965c]" : "border-transparent"}`}
                >
                  <img
                    src={resolveAdminMediaUrl(option.key)}
                    alt={zh ? option.labelZh : option.labelEn}
                    className="aspect-[4/3] w-full object-cover"
                  />
                </button>
              ))}
            </div>
          </FieldLabel>
          <LocalizedField
            label={zh ? "主按钮文案" : "Primary CTA"}
            locale={locale}
            values={selectedSlide.cta_label}
            onChange={(values) =>
              updateSlide(selectedSlide.id, (slide) => {
                slide.cta_label = values;
              })
            }
          />
          <FieldLabel label={zh ? "主按钮链接" : "Primary CTA link"}>
            <input
              className="ops-input w-full font-mono text-xs"
              placeholder="/shop?origin=CU"
              value={selectedSlide.cta_href ?? ""}
              onChange={(event) =>
                updateSlide(selectedSlide.id, (slide) => {
                  slide.cta_href = event.target.value;
                })
              }
            />
          </FieldLabel>
          <LocalizedField
            label={zh ? "次按钮文案" : "Secondary CTA"}
            locale={locale}
            values={selectedSlide.secondary_cta_label}
            onChange={(values) =>
              updateSlide(selectedSlide.id, (slide) => {
                slide.secondary_cta_label = values;
              })
            }
          />
          <FieldLabel label={zh ? "次按钮链接" : "Secondary CTA link"}>
            <input
              className="ops-input w-full font-mono text-xs"
              placeholder="/shop"
              value={selectedSlide.secondary_cta_href ?? ""}
              onChange={(event) =>
                updateSlide(selectedSlide.id, (slide) => {
                  slide.secondary_cta_href = event.target.value;
                })
              }
            />
          </FieldLabel>
          <Button
            variant="ghost"
            size="sm"
            disabled={slides.length <= 1}
            onClick={() =>
              onChange((target) => {
                target.slides = slides.filter((slide) => slide.id !== selectedSlide.id);
              })
            }
            className="text-rose-700"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {zh ? "删除此轮播" : "Delete slide"}
          </Button>
        </InspectorGroup>
      ) : null}
    </div>
  );
}

function SectionInspector({
  section,
  imageUpload,
  locale,
  zh,
  onChange,
  onDelete,
}: {
  section: HomeSection;
  imageUpload: React.ReactNode;
  locale: PreviewLocale;
  zh: boolean;
  onChange: (update: (section: HomeSection) => void) => void;
  onDelete: () => void;
}): ReactElement {
  const hasSubtitle = [
    "editorial",
    "new_products",
    "promotions",
    "categories",
    "reviews",
    "journal",
    "custom",
  ].includes(section.kind);
  const hasBody = section.kind === "editorial" || section.kind === "custom";
  const isProduct = section.kind === "new_products" || section.kind === "promotions";

  return (
    <div className="space-y-5 p-4">
      <Switch
        checked={section.enabled}
        onCheckedChange={(checked) =>
          onChange((target) => {
            target.enabled = checked;
          })
        }
        label={zh ? "在首页显示此模块" : "Show section on homepage"}
      />
      {section.kind !== "quick_strip" ? (
        <LocalizedField
          label={zh ? "模块标题" : "Section title"}
          locale={locale}
          values={section.title}
          onChange={(values) =>
            onChange((target) => {
              target.title = values;
            })
          }
        />
      ) : null}
      {hasSubtitle ? (
        <LocalizedField
          label={zh ? "模块副标题" : "Section subtitle"}
          locale={locale}
          values={section.subtitle}
          multiline={section.kind === "editorial" || section.kind === "custom"}
          onChange={(values) =>
            onChange((target) => {
              target.subtitle = values;
            })
          }
        />
      ) : null}
      {hasBody ? (
        <LocalizedField
          label={zh ? "正文内容" : "Body copy"}
          locale={locale}
          values={section.body}
          multiline
          onChange={(values) =>
            onChange((target) => {
              target.body = values;
            })
          }
        />
      ) : null}
      {hasBody ? (
        <>
          <LocalizedField
            label={zh ? "按钮文案" : "Button label"}
            locale={locale}
            values={section.cta_label}
            onChange={(values) =>
              onChange((target) => {
                target.cta_label = values;
              })
            }
          />
          <FieldLabel label={zh ? "按钮链接" : "Button link"}>
            <input
              className="ops-input w-full font-mono text-xs"
              placeholder="/pages/authenticity"
              value={section.cta_href ?? ""}
              onChange={(event) =>
                onChange((target) => {
                  target.cta_href = event.target.value;
                })
              }
            />
          </FieldLabel>
        </>
      ) : null}
      {section.kind === "custom" ? (
        <FieldLabel label={zh ? "图片 Object Key（可选）" : "Image object key (optional)"}>
          <input
            className="ops-input w-full font-mono text-xs"
            placeholder="uploads/storefront/hero.webp"
            value={section.image_key ?? ""}
            onChange={(event) =>
              onChange((target) => {
                target.image_key = event.target.value;
              })
            }
          />
        </FieldLabel>
      ) : null}
      {imageUpload}
      {isProduct ? (
        <div className="rounded-lg border border-[#e2ddd2] bg-[#faf8f4] p-3 text-xs leading-relaxed text-slate-600">
          {zh
            ? "在「SKU 管理」中维护商品、价格和库存。在此修改首页标题与展示位置。"
            : "Manage listings, prices and stock under SKU management. Edit the homepage title and position here."}
        </div>
      ) : null}
      {section.kind === "quick_strip" ? (
        <p className="text-xs leading-relaxed text-slate-600">
          {zh
            ? "此模块沿用三列海淘服务说明，可调整显示状态与在首页的位置。"
            : "This module keeps the three service highlights. Adjust its visibility and homepage position."}
        </p>
      ) : null}
      {section.kind === "custom" ? (
        <Button variant="ghost" size="sm" onClick={onDelete} className="text-rose-700">
          <Trash2 className="h-4 w-4" aria-hidden="true" />
          {zh ? "删除自定义模块" : "Delete custom section"}
        </Button>
      ) : null}
    </div>
  );
}

function FooterInspector({
  revision,
  locale,
  zh,
  onChange,
}: {
  revision: HomepageRevision;
  locale: PreviewLocale;
  zh: boolean;
  onChange: (revision: HomepageRevision) => void;
}): ReactElement {
  const update = (footer: HomepageRevision["layout"]["footer"]) => {
    const next = cloneRevision(revision);
    next.layout.footer = footer;
    onChange(next);
  };
  const footer = revision.layout.footer;
  const updateFooter = (
    key: "show_contact" | "show_payments" | "show_policies" | "show_partners",
    value: boolean,
  ) => update({ ...footer, [key]: value });

  return (
    <div className="space-y-5 p-4">
      <FooterContentEditor footer={footer} locale={locale} zh={zh} onChange={update} />
      <InspectorGroup title={zh ? "页脚区域" : "Footer regions"}>
        <Switch
          checked={revision.layout.footer.show_partners}
          onCheckedChange={(checked) => updateFooter("show_partners", checked)}
          label={zh ? "官方合作伙伴" : "Official partners"}
        />
        <Switch
          checked={revision.layout.footer.show_policies}
          onCheckedChange={(checked) => updateFooter("show_policies", checked)}
          label={zh ? "品牌与政策导航" : "Brand and policy links"}
        />
        <Switch
          checked={revision.layout.footer.show_contact}
          onCheckedChange={(checked) => updateFooter("show_contact", checked)}
          label={zh ? "联系信息" : "Contact details"}
        />
        <Switch
          checked={revision.layout.footer.show_payments}
          onCheckedChange={(checked) => updateFooter("show_payments", checked)}
          label={zh ? "支付方式与版权" : "Payments and copyright"}
        />
      </InspectorGroup>
    </div>
  );
}

function InspectorGroup({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): ReactElement {
  return (
    <section className="grid min-w-0 gap-3 border-t border-[#ece8df] pt-4 first:border-t-0 first:pt-0">
      <h3 className="text-sm font-bold text-[#0f2140]">{title}</h3>
      {children}
    </section>
  );
}

function FieldLabel({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): ReactElement {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: Children always include the associated input control.
    <label className="block text-xs font-semibold text-[#0f2140]">
      {label}
      <div className="mt-1.5 font-normal">{children}</div>
    </label>
  );
}

function LocalizedField({
  label,
  locale,
  values,
  multiline = false,
  onChange,
}: {
  label: string;
  locale: PreviewLocale;
  values: Record<string, string> | undefined;
  multiline?: boolean;
  onChange: (values: Record<string, string>) => void;
}): ReactElement {
  const value = values?.[locale] ?? "";
  const shared = {
    className: `ops-input w-full ${multiline ? "min-h-28 resize-y" : ""}`,
    value,
    placeholder: "留空沿用默认文案 / Leave empty for default",
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      onChange({ ...values, [locale]: event.target.value });
    },
  };
  return (
    <FieldLabel label={`${label} · ${locale.toUpperCase()}`}>
      {multiline ? <textarea {...shared} /> : <input {...shared} />}
    </FieldLabel>
  );
}

function IconButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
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
      className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded text-slate-600 hover:bg-white hover:text-[#0f2140] disabled:cursor-not-allowed disabled:opacity-30"
    >
      {children}
    </button>
  );
}
