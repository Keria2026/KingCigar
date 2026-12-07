---
name: ui-component-catalog
description: Curated UI component & interaction catalog covering 10 proven copy-paste/primitive UI libraries (shadcn/ui, coss.com/ui, kibo-ui.com, bencho.dev, Radix Primitives, Magic UI, Preline, React Bits, Aceternity UI, Tactile UI) paired with liquid-glass and dinggao-ui-motion. Use before building any non-trivial control, table, dropzone, hero stage, or tactile widget from scratch.
---

# Curated UI Component & Interaction Catalog

Stop reinventing buttons, dropzones, dialogs, or interactive stages from scratch. Pick the right curated copy-paste/primitive system for the specific UI job, adapt source directly into `@repo/ui`, and style strictly with KingCigar tokens (`#0F2140` Geneva Navy, `#F8F7F4` Porcelain, `#DCBA83` Heritage Gold, `#7A9C59` Olive) under `dinggao-ui-motion` restraint rules.

---

## The 10 Approved Reference Libraries

| # | Library | Core Specialty | Ideal Use in KingCigar |
|---|---|---|---|
| 1 | **[ui.shadcn.com](https://ui.shadcn.com)** | Standard copy-paste core UI primitives owned directly in-repo | Forms, badges, inputs, cards, standard admin controls (`apps/admin/src/components/ui/`) |
| 2 | **[coss.com/ui](https://coss.com/ui)** | Cal.com open-source Base UI design system | Crisp enterprise settings panels, density-tuned forms, clean focus states |
| 3 | **[kibo-ui.com](https://kibo-ui.com)** | Complex gaps shadcn omits: rich data tables, drag-and-drop file dropzones, command/AI inputs | SKU media drag-and-drop `FileDropzone` (`packages/ui/src/file-dropzone.tsx`), dense operational tables |
| 4 | **[bencho.dev](https://bencho.dev)** | 150+ micro-interactions organized by click, hover, and drag | Intentional hover/press/drag choreography when `liquid-glass` isn't already owning the control |
| 5 | **[radix-ui.com/primitives](https://radix-ui.com/primitives)** | Unstyled, keyboard/WAI-ARIA compliant behavioral primitives | Accessible select menus, dialogs, switches, and tabs (`apps/admin`) |
| 6 | **[magicui.design](https://magicui.design)** | Animated landing-page showcase & marquee modules | Storefront trust strips, subtle editorial arrival motion |
| 7 | **[preline.co](https://preline.co)** | 200+ clean Tailwind structural sections with zero React runtime lock-in | SSR/static Next.js layout scaffolding (`shop`, `blog`, editorial landing blocks) |
| 8 | **[reactbits.dev](https://reactbits.dev)** | Copy-paste text reveals, subtle backdrops, and motion primitives | Typographic entrances and understated background textures |
| 9 | **[ui.aceternity.com](https://ui.aceternity.com)** | High-impact hero stage and spotlight compositions | Storefront hero showcases paired with Dinggao dark legibility scrims |
| 10 | **[tactileui.dev](https://tactileui.dev)** | Physical hardware-inspired tactile switches, dials, and milled buttons | Hardware-feel `<Button>` inset key depth (`packages/ui/src/button.tsx`) and horological meters |

---

## Integration Rules (Monorepo + Design Discipline)

1. **Always check `@repo/liquid-glass` first for real WebGL2 glass controls** (`GlassSearch`, `GlassTabs`, `GlassActionButton`, `GlassSlideToConfirm`, `GlassButton`, `GlassButtonGroup`, `GlassAccordion`, `GlassToaster`, `GlassBadge`), and NEVER modify files inside `packages/liquid-glass/src/components/liquid-glass/`.
2. **Copy-paste source into `@repo/ui` instead of installing heavyweight competing frameworks**: Zero redundant UI runtime kits (`MUI`, `AntD`, `Chakra`), zero floating-point money helpers, and zero non-Bun lockfiles.
3. **Strip AI slop on sight**: When adapting any block from `magicui.design`, `reactbits.dev`, or `ui.aceternity.com`, strip purple-blue gradients, rainbow accents, and neon outer glows; remap cleanly to `#0A172D` / `#0F2140` / `#F8F7F4` / `#DCBA83` and enforce `tabular-nums`.
4. **Accessibility & Reduced Motion**: Preserve semantic HTML (`<button>`, `<meter>`, native keyboard navigation, `aria-label`), WCAG 2.2 AA contrast, and `prefers-reduced-motion`.
