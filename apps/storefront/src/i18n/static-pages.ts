import type { StoreLocale } from "./config";

export interface JournalArticle {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  readTime: string;
  category: string;
  imageKey: string;
  sections: { heading: string; body: string }[];
}

export interface StaticPolicyPage {
  slug: string;
  title: string;
  subtitle: string;
  sections: { heading: string; body: string }[];
}

const JOURNAL_ARTICLES_ZH: JournalArticle[] = [
  {
    slug: "haitao-customs-clearance-guide-2026",
    title: "2026 瑞士直邮雪茄海淘全攻略：智能分箱与湿度控制解析",
    excerpt:
      "为什么中国资深夜客首选日内瓦保税直邮？详解国际挂号包裹分箱建议、Boveda 69% 保湿封装与收件通关注意事项。",
    publishedAt: "2026-11-28",
    readTime: "6 分钟阅读",
    category: "海淘攻略",
    imageKey: "hero/swiss-bonded-vault.svg",
    sections: [
      {
        heading: "1. 瑞士自由港恒温出库标准",
        body: "所有发往上海、北京、广州、深圳、成都等地的高端古巴与多米尼加雪茄，均在日内瓦 18°C、相对湿度 69% 的雪松木恒湿金库存放。打包时统一使用高阻隔铝箔防潮袋并配入 Boveda 69% 双向湿度调控包。",
      },
      {
        heading: "2. 原盒密封 vs 智能分箱怎么选？",
        body: "若您属于纯藏家追求木盒完整封条与 Intertabak AG 橘标留存，推荐在结账时勾选『瑞士原盒密封直邮』；若一次性下单两盒及以上常规口粮，选择『智能分箱阳光清关方案』可平衡单包裹重量与体积，提升投递稳妥率。",
      },
    ],
  },
  {
    slug: "sangre-de-toro-don-carlos-story",
    title: "新品深度品鉴：阿图罗·富恩特 唐·卡洛斯 Sangre de Toro 红牛礼赞",
    excerpt:
      "首次采用墨西哥圣安德烈斯马杜罗茄衣搭配多米尼加陈年庄园茄心，解析 Robusto、Bestia 与 Raging Bull 三种尺寸风味差异。",
    publishedAt: "2026-11-18",
    readTime: "5 分钟阅读",
    category: "新品品鉴",
    imageKey: "products/fuente-sangre-de-toro-robusto.svg",
    sections: [
      {
        heading: "卡尔·富恩特家族向西班牙斗牛精神的致敬",
        body: "Sangre de Toro（公牛之血）突破性地将深邃油润的 San Andrés Maduro 茄衣包裹在 Chateau de la Fuente 珍藏多米尼加叶芯之上，带来甜美烘烤黑巧克力、浓缩意式咖啡与红胡椒辛香。",
      },
      {
        heading: "推荐醒茄湿度与配饮",
        body: "收到瑞士包裹后建议置于 65%–68% RH 雪茄柜静置 7–10 天恢复风土平衡，搭配单一麦芽雪莉桶威士忌或深烘曼特宁黑咖啡风味尤佳。",
      },
    ],
  },
  {
    slug: "habanos-intertabak-verification-checklist",
    title: "古巴雪茄正品核验实战：Intertabak AG 橘标与微缩防伪全图解",
    excerpt:
      "如何识别瑞士官方总代 Intertabak AG 橘色授权标签与 Habanos 原厂绿色防伪条码，三步完成正品真伪查验。",
    publishedAt: "2026-10-30",
    readTime: "4 分钟阅读",
    category: "行货鉴真",
    imageKey: "products/cohiba-siglo-vi.svg",
    sections: [
      {
        heading: "第一步：核对 Habanos 绿白封条与紫外防伪码",
        body: "所有 雪茄码头 售出的整盒古巴雪茄（如高希霸世纪六号、Behike BHK 52、帕特加斯 D4）均保留 Habanos S.A. 全息激光防伪贴与十二位可上网查询序列号。",
      },
      {
        heading: "第二步：识别瑞士官方 Intertabak AG 橘标",
        body: "瑞士作为全球仅存的少数官方配额核心市场之一，所有正规入关古巴木盒右下角均贴有全瑞士唯一授权总代 Intertabak AG 专用进口标识。",
      },
    ],
  },
  {
    slug: "aging-cigars-with-spanish-cedar",
    title: "海淘雪茄到货后如何醇化？65%–69% 湿度与雪松木风味平衡学",
    excerpt:
      "长途空运经历温差变化后，为什么资深茄友都会先放雪茄柜休养两周？解析海淘养茄黄金法则与 Elie Bleu 保湿盒选择。",
    publishedAt: "2026-10-12",
    readTime: "5 分钟阅读",
    category: "养茄养护",
    imageKey: "products/elie-bleu-humidor-60.svg",
    sections: [
      {
        heading: "收到包裹后的黄金 14 天静置法则",
        body: "经历瑞士至中国高空货运压差后，雪茄内部表层与芯叶湿度可能出现微弱梯度。建议将雪茄连同随箱 Boveda 69% 袋静置在 18°C / 67% RH 西班牙雪松木保湿盒两周后再点茄。",
      },
    ],
  },
];

const JOURNAL_ARTICLES_EN: JournalArticle[] = JOURNAL_ARTICLES_ZH.map((item) => ({
  ...item,
  category:
    item.slug === "haitao-customs-clearance-guide-2026"
      ? "Dispatch Guide"
      : item.slug === "sangre-de-toro-don-carlos-story"
        ? "Tasting Review"
        : item.slug === "habanos-intertabak-verification-checklist"
          ? "Authentication"
          : "Humidor Care",
}));

const JOURNAL_ARTICLES_JA: JournalArticle[] = [
  {
    slug: "haitao-customs-clearance-guide-2026",
    title: "2026 スイス直送シガー個人輸入ガイド：スマート分割梱包と湿度管理",
    excerpt:
      "なぜ多くのシガー愛好家がジュネーブ保税直送を選ぶのか？書留国際航空便の分割梱包の目安、Boveda 69% 保湿封入、通関時の注意点を解説します。",
    publishedAt: "2026-11-28",
    readTime: "約6分",
    category: "配送・通関ガイド",
    imageKey: "hero/swiss-bonded-vault.svg",
    sections: [
      {
        heading: "1. スイス・フリーポート恒温恒湿出庫基準",
        body: "高級キューバ産・ドミニカ産シガーはすべてジュネーブの 18°C / 相対湿度 69% のスペイン杉恒湿金庫で保管されています。出荷時は高遮断アルミ防湿袋に Boveda 69% 双方向調湿パックを同梱して密封します。",
      },
      {
        heading: "2. 純正木箱未開封 vs スマート分割梱包",
        body: "木箱の封印シールと Intertabak AG オレンジラベルの完全保存を重視されるコレクターの方は「純正木箱未開封・真空保湿パック発送」をお選びください。2箱以上のデイリーシガーをご注文の場合は「スマート分割梱包発送」で1梱包あたりの重量と本数を最適化できます。",
      },
    ],
  },
  {
    slug: "sangre-de-toro-don-carlos-story",
    title: "新着テイスティング：アルトゥーロ・フエンテ ドン・カルロス サングレ・デ・トロ",
    excerpt:
      "メキシコ産サン・アンドレス・マデューロラッパーとドミニカ長期熟成フィラーを初融合。Robusto、Bestia、Raging Bull の3サイズを比較します。",
    publishedAt: "2026-11-18",
    readTime: "約5分",
    category: "新着テイスティング",
    imageKey: "products/fuente-sangre-de-toro-robusto.svg",
    sections: [
      {
        heading: "カルロス・フエンテ家がスペイン闘牛精神へ捧げる一作",
        body: "Sangre de Toro（雄牛の血）は、艶やかな San Andrés Maduro ラッパーでシャトー・デ・ラ・フエンテ秘蔵のドミニカ葉を包み、甘美なローストダークチョコレート、エスプレッソ、ピンクペッパーの余韻をもたらします。",
      },
      {
        heading: "推奨エイジング湿度とペアリング",
        body: "到着後は 65%–68% RH のヒュミドールで 7〜10 日ほど休ませてから着火することをおすすめします。シェリー樽熟成シングルモルトや深煎りブラックコーヒーと好相性です。",
      },
    ],
  },
  {
    slug: "habanos-intertabak-verification-checklist",
    title: "キューバ産シガー真贋鑑定：Intertabak AG ラベルと微細ホログラム確認法",
    excerpt:
      "スイス正規総代理店 Intertabak AG オレンジシールと Habanos 純正グリーン封印バーコードの見分け方を3ステップで解説します。",
    publishedAt: "2026-10-30",
    readTime: "約4分",
    category: "正規品鑑定",
    imageKey: "products/cohiba-siglo-vi.svg",
    sections: [
      {
        heading: "ステップ1：Habanos 緑白封印シールとUVシリアル確認",
        body: "雪茄码头で販売するすべてのキューバ産木箱（Cohiba Siglo VI、Behike BHK 52、Partagás D4 等）には Habanos S.A. ホログラム封印とオンライン照合可能な12桁のシリアルコードが付帯します。",
      },
      {
        heading: "ステップ2：スイス公式 Intertabak AG オレンジシール",
        body: "スイス正規流通のキューバ産シガー木箱の右下には、スイス唯一の公式総代理店である Intertabak AG の専用輸入証明シールが貼付されています。",
      },
    ],
  },
  {
    slug: "aging-cigars-with-spanish-cedar",
    title: "到着後のシガー熟成術：65%–69% 湿度管理とスペイン杉の香りバランス",
    excerpt:
      "長距離空輸の気圧・温度変化を経たシガーをなぜ2週間ヒュミドールで休ませるべきなのか？保存の黄金律と Elie Bleu ヒュミドール選びを解説します。",
    publishedAt: "2026-10-12",
    readTime: "約5分",
    category: "ヒュミドール管理",
    imageKey: "products/elie-bleu-humidor-60.svg",
    sections: [
      {
        heading: "到着後14日間のレスト（静置）ルール",
        body: "スイスからの航空輸送後はラッパー表面とフィラー内部でわずかな湿度勾配が生じるため、同梱の Boveda 69% パックとともに 18°C / 67% RH のスペイン杉ヒュミドールで2週間ほど休ませてから愉しむのが理想です。",
      },
    ],
  },
];

const JOURNAL_ARTICLES_KO: JournalArticle[] = [
  {
    slug: "haitao-customs-clearance-guide-2026",
    title: "2026 스위스 직배송 시가 가이드: 스마트 분할 포장과 습도 제어",
    excerpt:
      "왜 많은 시가 애호가들이 제네바 보세 직배송을 선택할까요? 국제 등기 소포 분할 기준, Boveda 69% 보습 밀봉 및 통관 유의사항을 정리했습니다.",
    publishedAt: "2026-11-28",
    readTime: "6분 소요",
    category: "배송·통관 가이드",
    imageKey: "hero/swiss-bonded-vault.svg",
    sections: [
      {
        heading: "1. 스위스 프리포트 항온항습 출고 기준",
        body: "모든 프리미엄 쿠바 및 도미니카 시가는 제네바의 18°C, 상대습도 69% 스페인 삼나무 항온항습 금고에서 보관됩니다. 출고 시 고차단 알루미늄 방습 파우치에 Boveda 69% 양방향 습도 조절 팩을 동봉하여 밀봉합니다.",
      },
      {
        heading: "2. 원박스 밀봉 vs 스마트 분할 포장 선택법",
        body: "우드 박스 봉인 씰과 Intertabak AG 오렌지 라벨을 원형 그대로 보존하려는 컬렉터라면 '공장 원박스 밀봉 & 진공 보습 포장'을 추천합니다. 2박스 이상 데일리 시가를 주문하실 때는 '스마트 분할 소포 발송'으로 무게와 부피를 균형 있게 나눌 수 있습니다.",
      },
    ],
  },
  {
    slug: "sangre-de-toro-don-carlos-story",
    title: "신제품 테이스팅: 아르투로 푸엔테 돈 카를로스 상그레 데 토로",
    excerpt:
      "멕시코 산 안드레스 마두로 래퍼와 도미니카 숙성 필러의 첫 만남. Robusto, Bestia, Raging Bull 세 가지 비톨라의 풍미 차이를 분석합니다.",
    publishedAt: "2026-11-18",
    readTime: "5분 소요",
    category: "신제품 테이스팅",
    imageKey: "products/fuente-sangre-de-toro-robusto.svg",
    sections: [
      {
        heading: "스페인 투우 정신에 바치는 푸엔테 가문의 헌사",
        body: "Sangre de Toro(황소의 피)는 윤기 흐르는 San Andrés Maduro 래퍼로 샤토 드 라 푸엔테의 숙성 도미니카 잎을 감싸 달콤한 다크 초콜릿, 에스프레소, 레드 페퍼의 복합적인 여운을 선사합니다.",
      },
      {
        heading: "권장 안정화 습도와 페어링",
        body: "스위스 소포 수령 후 65%–68% RH 휴미더에서 7–10일간 안정화한 뒤 셰리 캐스크 싱글몰트 위스키 또는 다크 로스트 블랙커피와 곁들이면 더욱 뛰어납니다.",
      },
    ],
  },
  {
    slug: "habanos-intertabak-verification-checklist",
    title: "쿠바 시가 정품 감별: Intertabak AG 오렌지 라벨과 홀로그램 바코드",
    excerpt:
      "스위스 공식 총판 Intertabak AG 오렌지 인증 라벨과 Habanos 정품 녹색 보안 바코드를 3단계로 검증하는 방법을 알아봅니다.",
    publishedAt: "2026-10-30",
    readTime: "4분 소요",
    category: "정품 감별",
    imageKey: "products/cohiba-siglo-vi.svg",
    sections: [
      {
        heading: "1단계: Habanos 녹백 봉인 씰과 UV 보안 코드 확인",
        body: "雪茄码头에서 판매하는 모든 쿠바 시가 박스(Cohiba Siglo VI, Behike BHK 52, Partagás D4 등)는 Habanos S.A. 홀로그램 스티커와 공식 사이트에서 조회 가능한 12자리 시리얼 번호를 유지합니다.",
      },
      {
        heading: "2단계: 스위스 공식 Intertabak AG 오렌지 라벨 확인",
        body: "스위스 정식 통관 쿠바 목재 박스 우측 하단에는 스위스 유일의 공식 수입 총판인 Intertabak AG 전용 오렌지 라벨이 부착되어 있습니다.",
      },
    ],
  },
  {
    slug: "aging-cigars-with-spanish-cedar",
    title: "수령 후 시가 숙성법: 65%–69% 습도 관리와 스페인 삼나무 밸런스",
    excerpt:
      "장거리 항공 운송 후 애호가들이 2주간 휴미더에서 시가를 쉬게 하는 이유는 무엇일까요? 안정화 황금 법칙과 Elie Bleu 휴미더 선택법을 소개합니다.",
    publishedAt: "2026-10-12",
    readTime: "5분 소요",
    category: "휴미더 관리",
    imageKey: "products/elie-bleu-humidor-60.svg",
    sections: [
      {
        heading: "수령 후 14일 안정화(Rest) 법칙",
        body: "항공 운송 중 기압과 온도 변화를 겪은 시가는 겉잎과 속잎 간 미세한 습도 차이가 발생할 수 있습니다. 동봉된 Boveda 69% 팩과 함께 18°C / 67% RH 스페인 삼나무 휴미더에서 2주간 안정화한 후 즐기시길 권장합니다.",
      },
    ],
  },
];

const STATIC_PAGES_ZH: Record<string, StaticPolicyPage> = {
  "shipping-customs": {
    slug: "shipping-customs",
    title: "海淘直邮与清关发货说明",
    subtitle: "日内瓦保税仓直发 · 瑞士邮政 Swiss Post 全程可追踪",
    sections: [
      {
        heading: "国际运费与满额包邮标准",
        body: "人民币订单满 ¥1,500 自动免除 Swiss Post International 挂号空运运费；未满门槛按统一低费率 ¥228 计费。通常发往中国一线城市约 8–14 个工作日。",
      },
      {
        heading: "三种海淘封装策略说明",
        body: "结账时可根据您的需求选择『原盒不拆封恒湿装』、『智能分箱阳光清关装』或『尊享雪松木礼盒装』。如对分箱有任何额外要求，可在订单备注栏用中文填写。",
      },
    ],
  },
  authenticity: {
    slug: "authenticity",
    title: "瑞士行货鉴真与 Intertabak AG 溯源承诺",
    subtitle: "自 2005 年起坚持 100% 官方总代正货配额",
    sections: [
      {
        heading: "古巴雪茄唯一官方总代货源",
        body: "雪茄码头 全线古巴哈伯纳斯雪茄均直采自瑞士官方唯一进口总代理 Intertabak AG（巴塞尔），支持 Habanos 官网防伪码查验，承诺假一赔十。",
      },
      {
        heading: "非古名茄原厂合作授权",
        body: "多米尼加、尼加拉瓜与洪都拉斯名茄均由品牌瑞士/欧洲总代理直接补货进入日内瓦保税恒湿仓。",
      },
    ],
  },
  "humidity-guarantee": {
    slug: "humidity-guarantee",
    title: "69% 恒温恒湿护航保障",
    subtitle: "18°C / 69% RH 仓储 + 随箱 Boveda 双向保湿袋",
    sections: [
      {
        heading: "全仓西班牙雪松木陈化环境",
        body: "日内瓦地下保税金库配备工业级精密加湿系统与 24 小时温湿度记录仪。每一盒出库雪茄都会经过外观、茄脚湿度与茄衣完整性双人人工复核。",
      },
    ],
  },
  about: {
    slug: "about",
    title: "关于 雪茄码头 · 瑞士日内瓦雪茄世家",
    subtitle: "二十余年瑞士高端雪茄跨境零售与华人私人窖藏顾问",
    sections: [
      {
        heading: "品牌起源与海淘初心",
        body: "创立于 2005 年的瑞士雪茄世家团队长期深耕欧洲高级雪茄分销网络，致力于为上海、北京、深圳及全球华人茄友搭建价格透明、湿度在线、无假货隐忧的瑞士保税海淘桥梁。",
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "隐私与数据安全保护声明",
    subtitle: "严格保护收件人通关联系信息与支付隐私",
    sections: [
      {
        heading: "数据加密与零卡号留存原则",
        body: "所有结账收件姓名、+86 手机号与邮箱仅用于国际物流追踪、通关短信通知及电子防伪发票开具；平台服务器永不接触或储存原始银行卡卡号与 CVV。",
      },
    ],
  },
  terms: {
    slug: "terms",
    title: "服务条款与未成年人禁售声明",
    subtitle: "合规跨境贸易与 18+ 烟草购买年龄限制",
    sections: [
      {
        heading: "成年人购买验证与库存保留规则",
        body: "访问及下单用户须确认已年满 18 周岁（或收件地法定购买年龄）。订单提交后为您独占锁定现货 30 分钟，逾期未付款将由异步后台任务自动取消并回滚库存。",
      },
    ],
  },
};

const STATIC_PAGES_EN: Record<string, StaticPolicyPage> = {
  "shipping-customs": {
    slug: "shipping-customs",
    title: "Swiss Bonded Dispatch & Customs Guide",
    subtitle: "Direct from Geneva Freeport · Tracked Swiss Post International",
    sections: [
      {
        heading: "Complimentary Threshold & Transit",
        body: "Orders exceeding ¥1,500 CNY qualify automatically for free Swiss Post Registered Air Mail delivery across China and worldwide.",
      },
      {
        heading: "Three Bonded Packing Modes",
        body: "Select factory-sealed original boxes, smart split-parcel clearance packaging, or cedar-lined gift humidification directly at checkout.",
      },
    ],
  },
  authenticity: {
    slug: "authenticity",
    title: "Swiss Provenance & Authenticity Guarantee",
    subtitle: "Authorized Swiss allocation partner since 2005",
    sections: [
      {
        heading: "Intertabak AG Cuban Allocation",
        body: "Every Habanos wooden box is sourced through official Swiss distributor Intertabak AG with original serial barcodes verifiable online.",
      },
    ],
  },
  "humidity-guarantee": {
    slug: "humidity-guarantee",
    title: "69% RH Humidor Vault Guarantee",
    subtitle: "18°C / 69% RH walk-in vault storage + complimentary Boveda pouches",
    sections: [
      {
        heading: "Dual-Humidity Transit Care",
        body: "Each box undergoes manual wrapper inspection and barrier vacuum sealing with a 69% Boveda pack inside.",
      },
    ],
  },
  about: {
    slug: "about",
    title: "About CIGAR WHARF",
    subtitle: "Independent Swiss luxury cigar purveyor serving global aficionados",
    sections: [
      {
        heading: "Heritage & Cross-Border Focus",
        body: "Founded in 2005 in Geneva, CIGAR WHARF delivers curated Cuban, Dominican, Nicaraguan, and Honduran craftsmanship with clear integer pricing.",
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "Privacy & Data Protection",
    subtitle: "Minimalist customs data handling & zero card storage",
    sections: [
      {
        heading: "PCI-Minimal Architecture",
        body: "CIGAR WHARF servers never touch raw card numbers or CVV codes. Recipient details are strictly dedicated to bonded dispatch and clearance alerts.",
      },
    ],
  },
  terms: {
    slug: "terms",
    title: "Terms & Adult Age Verification",
    subtitle: "18+ tobacco age restriction & 30-minute stock reservation window",
    sections: [
      {
        heading: "Order Reservations",
        body: "Submitted orders hold Swiss vault inventory exclusively for 30 minutes pending payment completion before automated release.",
      },
    ],
  },
};

const STATIC_PAGES_JA: Record<string, StaticPolicyPage> = {
  "shipping-customs": {
    slug: "shipping-customs",
    title: "保税直送・通関発送のご案内",
    subtitle: "ジュネーブ保税庫より直送 · スイス郵便（Swiss Post）全行程追跡対応",
    sections: [
      {
        heading: "国際配送料と送料無料ライン",
        body: "基準額以上の人民元（CNY）ご注文は Swiss Post International 書留航空便の送料が自動無料となります。基準額未満の場合は一律定額送料が適用されます。",
      },
      {
        heading: "3種類の保税梱包モード",
        body: "チェックアウト時に「純正木箱未開封・真空保湿パック発送」「スマート分割梱包発送」「スペイン杉ギフト保湿仕様」から選択できます。ご希望は注文備考欄にご記入ください。",
      },
    ],
  },
  authenticity: {
    slug: "authenticity",
    title: "スイス正規品保証と Intertabak AG トレーサビリティ",
    subtitle: "2005年創業以来 100% 公式総代理店アロケーションを堅持",
    sections: [
      {
        heading: "Intertabak AG キューバ産シガー正規ルート",
        body: "すべてのハバノス木箱はスイス公式総代理店 Intertabak AG 経由で調達され、オンラインで照合可能な純正シリアルバーコードを保持しています。",
      },
    ],
  },
  "humidity-guarantee": {
    slug: "humidity-guarantee",
    title: "69% RH ヒュミドール保管保証",
    subtitle: "18°C / 69% RH ウォークイン保管庫 + Boveda 保湿パック無料同梱",
    sections: [
      {
        heading: "輸送中の二重湿度プロテクション",
        body: "出荷前の全木箱に対してラッパー検品を実施し、69% Boveda パックを封入した高遮断アルミ防湿バッグで真空保護します。",
      },
    ],
  },
  about: {
    slug: "about",
    title: "雪茄码头について · ジュネーブ老舗シガーハウス",
    subtitle: "世界中のシガー愛好家へ届ける独立系スイス保税シガー商",
    sections: [
      {
        heading: "創業の歩みとクロスボーダー専門性",
        body: "2005年にジュネーブで設立された雪茄码头は、キューバ・ドミニカ・ニカラグア・ホンジュラスの厳選銘柄を明朗な整数価格と徹底した湿度管理でお届けしています。",
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "プライバシー・データ保護方針",
    subtitle: "通関に必要な最小限のデータ管理・カード番号非保持原則",
    sections: [
      {
        heading: "PCI ミニマル・アーキテクチャ",
        body: "雪茄码头のサーバーはクレジットカード番号や CVV を一切保存しません。受取人情報は保税発送および通関通知にのみ使用されます。",
      },
    ],
  },
  terms: {
    slug: "terms",
    title: "利用規約・成人年齢確認",
    subtitle: "18歳以上の年齢制限・注文後30分間の在庫確保ルール",
    sections: [
      {
        heading: "在庫確保と自動キャンセル規定",
        body: "注文確定後、ジュネーブ保税庫の在庫を30分間独占確保します。期限内にお支払いが完了しない場合、在庫は自動的に解放されます。",
      },
    ],
  },
};

const STATIC_PAGES_KO: Record<string, StaticPolicyPage> = {
  "shipping-customs": {
    slug: "shipping-customs",
    title: "스위스 보세 직배송 및 통관 안내",
    subtitle: "제네바 프리포트 직발송 · 스위스 포스트(Swiss Post) 전 구간 추적",
    sections: [
      {
        heading: "국제 배송비 및 무료배송 기준",
        body: "기준 금액 이상의 위안화(CNY) 주문은 Swiss Post International 등기 항공우편 배송비가 자동으로 무료 적용됩니다.",
      },
      {
        heading: "3가지 보세 포장 모드",
        body: "결제 시 '공장 원박스 밀봉 & 진공 보습 포장', '스마트 분할 소포 발송', '스페인 삼나무 선물용 보습 패키지' 중 선택할 수 있습니다.",
      },
    ],
  },
  authenticity: {
    slug: "authenticity",
    title: "스위스 정품 출처 및 Intertabak AG 인증 보증",
    subtitle: "2005년부터 이어온 100% 공식 총판 정품 배정",
    sections: [
      {
        heading: "Intertabak AG 쿠바 시가 공식 배정",
        body: "모든 하바노스 목재 박스는 스위스 공식 총판 Intertabak AG를 통해 공급되며 온라인에서 검증 가능한 정품 바코드를 유지합니다.",
      },
    ],
  },
  "humidity-guarantee": {
    slug: "humidity-guarantee",
    title: "69% RH 휴미더 금고 보관 보증",
    subtitle: "18°C / 69% RH 워크인 금고 보관 + Boveda 보습팩 무료 동봉",
    sections: [
      {
        heading: "이중 보습 운송 케어",
        body: "출고되는 모든 박스는 수작업 래퍼 검수 후 69% Boveda 팩과 함께 방습 진공 밀봉 포장됩니다.",
      },
    ],
  },
  about: {
    slug: "about",
    title: "雪茄码头 소개 · 제네바 스위스 시가 하우스",
    subtitle: "전 세계 애호가들을 위한 독립 스위스 프리미엄 시가 전문점",
    sections: [
      {
        heading: "헤리티지와 글로벌 직배송",
        body: "2005년 제네바에서 설립된 雪茄码头는 엄선된 쿠바, 도미니카, 니카라과, 온두라스 시가를 투명한 정수 가격과 함께 제공합니다.",
      },
    ],
  },
  privacy: {
    slug: "privacy",
    title: "개인정보 및 데이터 보호 정책",
    subtitle: "최소한의 통관 정보 처리 및 카드 번호 비저장 원칙",
    sections: [
      {
        heading: "PCI 최소화 아키텍처",
        body: "雪茄码头 서버는 원본 카드 번호나 CVV를 절대 저장하지 않으며, 수령인 정보는 보세 발송 및 통관 안내 목적으로만 사용됩니다.",
      },
    ],
  },
  terms: {
    slug: "terms",
    title: "이용약관 및 성인 연령 확인",
    subtitle: "만 18세 이상 구매 제한 및 30분 재고 예약 규정",
    sections: [
      {
        heading: "주문 재고 예약",
        body: "접수된 주문은 결제 완료 전까지 스위스 보세 창고 재고를 30분간 단독 예약하며, 기한 초과 시 자동으로 해제됩니다.",
      },
    ],
  },
};

/** Retrieves localized journal articles. */
export function getJournalArticles(locale: StoreLocale): JournalArticle[] {
  switch (locale) {
    case "zh":
      return JOURNAL_ARTICLES_ZH;
    case "ja":
      return JOURNAL_ARTICLES_JA;
    case "ko":
      return JOURNAL_ARTICLES_KO;
    case "en":
      return JOURNAL_ARTICLES_EN;
  }
}

/** Retrieves a single journal article by slug if present. */
export function getJournalArticleBySlug(
  slug: string,
  locale: StoreLocale,
): JournalArticle | undefined {
  return getJournalArticles(locale).find((article) => article.slug === slug);
}

/** Retrieves a static informational policy page by slug. */
export function getStaticPageBySlug(
  slug: string,
  locale: StoreLocale,
): StaticPolicyPage | undefined {
  switch (locale) {
    case "zh":
      return STATIC_PAGES_ZH[slug];
    case "ja":
      return STATIC_PAGES_JA[slug];
    case "ko":
      return STATIC_PAGES_KO[slug];
    case "en":
      return STATIC_PAGES_EN[slug];
  }
}
