# Storefront Architecture Blueprint (REA Evidence-Backed 1:1 Mister Cigar Replication)

This document captures the reverse-engineered UX, CSS design tokens, mega-menu taxonomy, 14-row cigar specification table, pricing/discount rules, and Chinese Haitao order state machine derived from REA inspection of `https://mistercigar.com/zh/`.

---

## 1. REA Evidence Ledger

| Target | Operation | Evidence ID | Observed Result / Limitation |
| :--- | :--- | :--- | :--- |
| `http://127.0.0.1:9222` | `list_browser_targets` | `ev_fdb352ff43b21cd9c0298c503056bf59afbaaacaeaa8535b629cbb33ce287712` | Enumerated 4 user-opened tabs on `https://mistercigar.com/zh/` after manual Cloudflare verification. |
| `https://mistercigar.com/zh/` | `capture_browser_scenario` (`connect` mode) | `ev_66a9608898b4cacf937b6677f6c443a48d4e25e46820b4c31639de3c41a9a980` | Summary view: `ev_bb7766124d1aa43b437b2591e9d67e6bed515084ff9ff1d695897c6737339f0f`. Captured `592,426`-byte DOM, `#custom-css` Flatsome theme tokens, 26,951-byte accessibility tree, hero slider, 5-column New & Promotions grids, 5 Category tiles, 3-column Service blocks, 4 Blog cards, Official Partner crests, and 3-column Footer. |
| `https://mistercigar.com/zh/%e8%b4%ad%e7%89%a9/` (Shop) | `inspect_web_page` & `capture_web_screenshot` | `ev_07306626d660bffdf3335305f2e13e0492a31943b45d344780ffad4ff2c09ddf` / `ev_b17ff0a301af9993d73722e065396a7a2baf4534d0d94bb95ed201391360ea74` | Captured `12,189` DOM nodes (`1,346` AX nodes): hero banner, price range filter (`0 - 500,000 CHF`), expandable category count tree (`古巴雪茄 604`, `多米尼加雪茄 873`, `尼加拉瓜雪茄 511`, `洪都拉斯雪茄 184`, `圣诞精选 279`, `雪茄配件 353`, etc.). |
| `https://mistercigar.com/zh/.../arturo-fuente-don-carlos-sangre-de-toro-robusto/` (PDP) | `inspect_web_page` & `capture_web_screenshot` | `ev_2be8ae6b1f6b98d768ffc14fece88bd632b73e8de749e467ab4cb73acaa5a945` / `ev_9618e9000ca886f9802b91f36938972af80cc63dbf464421515d532b5cd29ca8` | Captured `13,544` DOM nodes (`1,213` AX nodes): 14-row specification table (`生产国`, `制造商`, `品牌`, `包装`, `斗篷叶/茄衣`, `分区/茄套`, `牛肚/茄芯`, `模块/品型`, `长度（毫米）`, `直径（毫米）`, `电源/劲道 ● ● ● ● ○`, `国家/风土`, `持续时间`, `环径`), `Cigar Aficionado` & `Cigar Journal` score medallions, 16-item related products carousel, and Habanos/Fuente/Davidoff crests. |
| `https://mistercigar.com/zh/%e6%96%b0%e9%9b%aa%e8%8c%84/` & `/圣诞精选/` | `inspect_web_page` & `capture_web_screenshot` | `ev_263e520646913bf7267b8a92d8d43e5a5b38f6e3a690d2e629f3e49783b63f84`, `ev_3b30d2d8cdde204ed2fa712332cb9a010877f7e4c32` | Captured category header bar (`#203156`), translucent sort select, green `-20%`/`-12%` circular discount badges, and `缺货` out-of-stock ribbon. |

---

## 2. Observed Design Tokens & Layout Architecture (`mistercigar.com/zh/`)

### Design Tokens (Extracted from `#custom-css`)
- **Brand Navy Palette**:
  - Top bar background: `#0a172d` (`--mc-navy-top`)
  - Main header & footer-2 background: `#222f4c` (`--mc-navy-header`)
  - Nav bar & primary buttons: `#19263f` (`--mc-navy-nav`)
  - Shop page title header overlay: `#203156` (`--mc-navy-banner`)
  - Headings, primary ink & `NEW` badge: `#0f2140` (`--primary-color`, `--mc-navy-deep`)
- **Luxury Gold & Semantic Badges**:
  - Hover & accent gold: `#dcba83` (`--fs-color-secondary`)
  - On-sale circular badge (`-8%`..`-22%`): `#7a9c59` (`.badge-inner.on-sale`)
  - `HOT` / auto-new rectangular badge: `#dc7e32` (`.badge-inner.new-bubble-auto`)
  - Alert / error ink: `#ab0000` (`--fs-color-alert`)
  - Body text ink: `#5b5b5b` (`--fs-color-base`), link ink: `#1e3872` (`--fs-experimental-link-color`)
  - `Cigar Aficionado` medallion: `#4e321b`; `Cigar Journal` medallion: `#a61d4c`
- **Typography & Container**:
  - Headings: `"EB Garamond"`, `"Noto Serif SC"`, serif (`700` bold)
  - Body & Navigation: `"Lato"`, `"Noto Sans SC"`, sans-serif (`400` body, `700` nav)
  - Container max-width: `1290px`, Cart Drawer width: `360px`

### 3-Row Header & Conversion Sections
1. **Top Bar (`#0a172d`, min-height `30px`)**: Heritage statement + social links + Haitao shipping/FAQ links.
2. **Main Header (`#222f4c`, height `96px`)**: Centered vintage gentleman crest (`雪茄码头`) + right-side Currency selector (`HK$ HKD` by default or `US$ USD`, next to the language selector), Order Lookup, Wishlist count, and white-bordered `[0]` Cart Drawer trigger.
3. **Bottom Navigation (`#19263f`, min-height `36px`)**: `商店`, `新闻 [热门]`, `促销活动`, `品牌` (multi-column mega-menu), `类别` (dropdown), `雪茄志`, Language selector (`zh` / `en` / `fr` / `de`), Search drawer trigger.
4. **Homepage Flow**: Full-bleed Hero Slider → 3-column Quick Action Strip → Swiss Official Import & Haitao Narrative → 5-col `新品上架` → 5-col `特别优惠` → 5-col `雪茄类别` → 3-col `瑞士品质与海淘服务` → 4-col `雪茄志 · 最新资讯` → Official Partner Crest Strip → 3-col `#222f4c` Footer with Chinese & Global Payment Badges (`银联 UnionPay`, `支付宝 Alipay`, `微信支付 WeChat Pay`, `Visa`, `Mastercard`, `Amex`, `Twint`).

---

## 3. Integer Pricing, Haitao Rebate, Shipping & Tier Rules (Zero Floats)

Catalog prices, costs and fixed discounts use integer HKD cents. Migration 30 rebases the former CNY amounts at `880 / 815`. The generated `base_price_chf_cents` is available for reconciliation.
- The CHF-relative HKD and USD presets are `8_800_000` and `1_130_000` ppm. An HKD amount converts directly to the selected currency using `round_half_up(hkd_minor * exchange_rate_ppm / 8_800_000)`. A positive SKU price has a minimum of one minor unit.
- Checkout saves the selected currency and rate. Collect and refund the original amount in that currency. Report the whole paid total in HKD using the order's own exchange-rate snapshot.

1. **Multi-Unit Bundle Rebates (`bundle_qty` 1..5 per SKU line)**:
   - `1` unit: `0 bps` (`0%`)
   - `2` units: `300 bps` (`3%` bundle rebate)
   - `3` units: `500 bps` (`5%` bundle rebate)
   - `4` units: `650 bps` (`6.5%` bundle rebate)
   - `5` units: `800 bps` (`8%` bundle rebate)
2. **Order-Level Automatic Haitao Tier Discounts** (evaluated on net merchandise after bundle rebates):
   - `>= HK$2,591.41`: `5% OFF` (`500 bps`)
   - `>= HK$5,182.82`: `10% OFF` (`1000 bps`)
3. **Swiss Bonded Registered Air Mail & Free Shipping**:
   - Net subtotal `>= HK$1,619.63`: **`0` (Free Registered Priority Air Mail)**
   - Below threshold: `HK$246.18` flat international insured shipping.
4. **Complimentary Humidor Travel Gift (`free_gift_included`)**:
   - Unlocked automatically when `total_units >= 2` or subtotal after bundle savings `>= HK$2,591.41` equivalent (complimentary Spanish cedar spill + Boveda 69% 2-way humidification pack).

---

## 4. Order State Machine & Timeout Lifecycle

```text
pending_payment ──► paid ──► processing ──► shipped ──► delivered
       │              │           │
       ▼              ▼           ▼
   cancelled       refunded    refunded
```

- Orders start in `pending_payment` with atomic `product_skus` stock deduction (`available_stock >= total_units`) and a River transactional delayed job (`order.cancel_expired`) scheduled at `expires_at` (`+30 minutes`).
- Checkout captures Chinese Haitao fulfillment preferences (`standard_sealed`, `split_parcel`, `gift_humidified`), recipient phone (`+86`), and customs clearance remarks.
