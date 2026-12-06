(() => {
  const curatedPhones = typeof phonesData !== "undefined" && Array.isArray(phonesData) ? phonesData : [];
  const baseIndiaBrands = typeof INDIA_BRANDS !== "undefined" && Array.isArray(INDIA_BRANDS) ? INDIA_BRANDS : [];
  const inr = new Intl.NumberFormat("en-IN");

  const PAGE_SIZE = 24;
  const MAX_BUDGET = 450000;

  const BRAND_CLEAN_UI_SCORES = {
    Apple: 10,
    Google: 10,
    Nothing: 9.8,
    "CMF by Nothing": 9.7,
    Lava: 9.7,
    HMD: 9.6,
    Nokia: 9.3,
    Sony: 9.2,
    Motorola: 9.1,
    ASUS: 8.8,
    Samsung: 8.6,
    OnePlus: 8.5,
    HTC: 8.4,
    Honor: 7.9,
    Huawei: 7.8,
    Nubia: 7.7,
    Lenovo: 7.6,
    OPPO: 7.4,
    Xiaomi: 7.3,
    Infinix: 7.1,
    Vivo: 6.9,
    iQOO: 6.7,
    Tecno: 6.3,
    Realme: 6.2,
    Redmi: 5.9,
    POCO: 5.7,
    itel: 5.8,
    Micromax: 6.1,
    Karbonn: 5.6
  };

  const state = {
    search: "",
    brand: "ALL",
    budget: MAX_BUDGET,
    need: "All",
    sortBy: "recommended",
    compareIds: [5, 6],
    modalPhoneId: null,
    usedModalPhoneId: null,
    usedCondition: "good",
    visibleCount: PAGE_SIZE,
    analyzedIds: new Set()
  };

  // Master store (curated + fallback + live open dataset + user-analyzed models)
  let allPhones = [];
  const phoneById = new Map();
  const dedupKeys = new Set();
  let nextDynamicId = 50000;

  // DOM References
  const searchInput = document.getElementById("search-input");
  const brandSelect = document.getElementById("brand-select");
  const sortSelect = document.getElementById("sort-select");
  const budgetSlider = document.getElementById("budget-slider");
  const budgetValue = document.getElementById("budget-value");
  const presetBtns = document.querySelectorAll(".preset-btn");
  const needTabs = document.querySelectorAll(".need-tab");
  const resetFiltersBtn = document.getElementById("reset-filters-btn");
  const datasetStatusPill = document.getElementById("dataset-status-pill");
  const resultsCountPill = document.getElementById("results-count-pill");
  const topRecommendedBanner = document.getElementById("top-recommended-banner");
  const analyzePromptSlot = document.getElementById("analyze-prompt-slot");
  const phonesGrid = document.getElementById("phones-grid");
  const catalogPagination = document.getElementById("catalog-pagination");
  const compareBadgeCount = document.getElementById("compare-badge-count");

  // Battle DOM
  const battleSearchA = document.getElementById("battle-search-a");
  const battleDropdownA = document.getElementById("battle-dropdown-a");
  const battleSearchB = document.getElementById("battle-search-b");
  const battleDropdownB = document.getElementById("battle-dropdown-b");
  const quickPickPills = document.querySelectorAll(".quick-pick-pill");
  const swapBattleBtn = document.getElementById("swap-battle-btn");
  const copyWhatsappBtn = document.getElementById("copy-whatsapp-btn");
  const battleVerdictBanner = document.getElementById("battle-verdict-banner");
  const thPhoneA = document.getElementById("th-phone-a");
  const thPhoneB = document.getElementById("th-phone-b");
  const battleTableBody = document.getElementById("battle-table-body");

  // TrueCost / Asli Kharcha Modal DOM
  const asliModal = document.getElementById("asli-modal");
  const closeModalBtn = document.getElementById("close-modal-btn");
  const modalPhoneThumb = document.getElementById("modal-phone-thumb");
  const modalPhoneName = document.getElementById("modal-phone-name");
  const modalMrp = document.getElementById("modal-mrp");
  const modalBasePrice = document.getElementById("modal-base-price");
  const exchangeOfferInput = document.getElementById("exchangeOfferInput");
  const modalExchangeVal = document.getElementById("modal-exchange-val");
  const modalChargerRow = document.getElementById("modal-charger-row");
  const modalChargerNote = document.getElementById("modal-charger-note");
  const modalChargerCost = document.getElementById("modal-charger-cost");
  const modalFinalPrice = document.getElementById("modal-final-price");
  const modalTrapReminder = document.getElementById("modal-trap-reminder");
  const modalAmazonLink = document.getElementById("modal-amazon-link");
  const modalFlipkartLink = document.getElementById("modal-flipkart-link");

  // Second-Hand Market Hub Modal DOM
  const usedModal = document.getElementById("used-modal");
  const closeUsedModalBtn = document.getElementById("close-used-modal-btn");
  const usedModalThumb = document.getElementById("used-modal-thumb");
  const usedModalPhoneName = document.getElementById("used-modal-phone-name");
  const usedModalNewRef = document.getElementById("used-modal-new-ref");
  const usedConditionTabs = document.getElementById("used-condition-tabs");
  const usedValLabel = document.getElementById("used-val-label");
  const usedPriceRange = document.getElementById("used-price-range");
  const usedSavingsBadge = document.getElementById("used-savings-badge");
  const usedOverpricedCap = document.getElementById("used-overpriced-cap");
  const usedLinkCashify = document.getElementById("used-link-cashify");
  const usedLinkAmazon = document.getElementById("used-link-amazon");
  const usedLinkFlipkart = document.getElementById("used-link-flipkart");
  const usedLinkOlx = document.getElementById("used-link-olx");
  const usedChecklistItems = document.getElementById("used-checklist-items");

  // AI Advisor DOM
  const advisorFab = document.getElementById("advisor-fab");
  const openAdvisorHeaderBtn = document.getElementById("open-advisor-header-btn");
  const advisorPanel = document.getElementById("advisor-panel");
  const clearAdvisorBtn = document.getElementById("clear-advisor-btn");
  const closeAdvisorBtn = document.getElementById("close-advisor-btn");
  const advisorMessages = document.getElementById("advisor-messages");
  const advisorForm = document.getElementById("advisor-form");
  const advisorInput = document.getElementById("advisor-input");
  const promptChips = document.querySelectorAll(".prompt-chip");

  // IMEI Scanner DOM
  const navImeiLink = document.getElementById("nav-imei-link");
  const imeiForm = document.getElementById("imei-form");
  const imeiInput = document.getElementById("imei-input");
  const imeiCounter = document.getElementById("imei-counter");
  const imeiClearBtn = document.getElementById("imei-clear-btn");
  const imeiSampleChips = document.querySelectorAll(".imei-sample-chip");
  const imeiResult = document.getElementById("imei-result");

  const toastEl = document.getElementById("toast");
  let toastTimer = null;

  function formatINR(num) {
    return `₹${inr.format(Math.max(0, Math.round(num)))}`;
  }

  function escapeHtml(text) {
    return String(text ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  function showToast(message) {
    toastEl.textContent = message;
    toastEl.classList.remove("hidden");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2400);
  }

  const exactPhoneImages = {
    "iphone 16": "https://fdn2.gsmarena.com/vv/bigpic/apple-iphone-16.jpg",
    "iphone 16 pro": "https://fdn2.gsmarena.com/vv/bigpic/apple-iphone-16-pro.jpg",
    "iphone 15": "https://fdn2.gsmarena.com/vv/bigpic/apple-iphone-15.jpg",
    "iphone 15 pro": "https://fdn2.gsmarena.com/vv/bigpic/apple-iphone-15-pro.jpg",
    "iphone 14": "https://fdn2.gsmarena.com/vv/bigpic/apple-iphone-14.jpg",
    "iphone 13 (value pick)": "https://fdn2.gsmarena.com/vv/bigpic/apple-iphone-13.jpg",
    "iphone 13": "https://fdn2.gsmarena.com/vv/bigpic/apple-iphone-13.jpg",
    "iphone xs": "https://fdn2.gsmarena.com/vv/bigpic/apple-iphone-xs-new.jpg",
    "samsung galaxy s24 fe": "https://fdn2.gsmarena.com/vv/bigpic/samsung-galaxy-s24-fe-r1.jpg",
    "samsung galaxy s23 5g": "https://fdn2.gsmarena.com/vv/bigpic/samsung-galaxy-s23-5g.jpg",
    "samsung galaxy s24 ultra": "https://fdn2.gsmarena.com/vv/bigpic/samsung-galaxy-s24-ultra-5g-sm-s928.jpg",
    "samsung galaxy s25 ultra": "https://fdn2.gsmarena.com/vv/bigpic/samsung-galaxy-s25-ultra-sm-s938.jpg",
    "samsung galaxy m35 5g": "https://fdn2.gsmarena.com/vv/bigpic/samsung-galaxy-m35.jpg",
    "samsung galaxy a55 5g": "https://fdn2.gsmarena.com/vv/bigpic/samsung-galaxy-a55.jpg",
    "samsung galaxy z flip 7": "https://fdn2.gsmarena.com/vv/bigpic/samsung-galaxy-z-flip7.jpg",
    "oneplus 12r": "https://fdn2.gsmarena.com/vv/bigpic/oneplus-12r-new.jpg",
    "oneplus 13": "https://fdn2.gsmarena.com/vv/bigpic/oneplus-13.jpg",
    "oneplus 13r": "https://fdn2.gsmarena.com/vv/bigpic/oneplus-13r.jpg",
    "oneplus nord ce 4": "https://fdn2.gsmarena.com/vv/bigpic/oneplus-nord-ce4.jpg",
    "oneplus nord 4": "https://fdn2.gsmarena.com/vv/bigpic/oneplus-nord-4.jpg",
    "iqoo neo 9 pro": "https://fdn2.gsmarena.com/vv/bigpic/vivo-iqoo-neo9-pro.jpg",
    "iqoo 13": "https://fdn2.gsmarena.com/vv/bigpic/vivo-iqoo-13.jpg",
    "iqoo z9s pro": "https://fdn2.gsmarena.com/vv/bigpic/vivo-iqoo-z9s-pro.jpg",
    "iqoo z9x 5g": "https://fdn2.gsmarena.com/vv/bigpic/vivo-iqoo-z9x.jpg",
    "nothing phone (2a)": "https://fdn2.gsmarena.com/vv/bigpic/nothing-phone-2a.jpg",
    "nothing phone (3a)": "https://fdn2.gsmarena.com/vv/bigpic/nothing-phone-3a.jpg",
    "cmf phone 1 by nothing": "https://fdn2.gsmarena.com/vv/bigpic/nothing-cmf-phone-1.jpg",
    "google pixel 8a": "https://fdn2.gsmarena.com/vv/bigpic/google-pixel-8a.jpg",
    "google pixel 9": "https://fdn2.gsmarena.com/vv/bigpic/google-pixel-9.jpg",
    "motorola edge 50 fusion": "https://fdn2.gsmarena.com/vv/bigpic/motorola-edge-50-fusion.jpg",
    "moto g85 5g": "https://fdn2.gsmarena.com/vv/bigpic/motorola-moto-g85.jpg",
    "poco x6 pro": "https://fdn2.gsmarena.com/vv/bigpic/xiaomi-poco-x6-pro.jpg",
    "poco f7": "https://fdn2.gsmarena.com/vv/bigpic/xiaomi-poco-f7.jpg",
    "redmi note 13 pro+ 5g": "https://fdn2.gsmarena.com/vv/bigpic/xiaomi-redmi-note-13-pro-plus.jpg",
    "redmi note 14 pro": "https://fdn2.gsmarena.com/vv/bigpic/xiaomi-redmi-note-14-pro-5g.jpg",
    "redmi 13 5g": "https://fdn2.gsmarena.com/vv/bigpic/xiaomi-redmi-13-5g.jpg",
    "realme p2 pro 5g": "https://fdn2.gsmarena.com/vv/bigpic/realme-p2-pro.jpg",
    "realme gt 6t": "https://fdn2.gsmarena.com/vv/bigpic/realme-gt-6t.jpg",
    "realme gt 7 pro": "https://fdn2.gsmarena.com/vv/bigpic/realme-gt-7-pro.jpg",
    "vivo v40 5g": "https://fdn2.gsmarena.com/vv/bigpic/vivo-v40.jpg",
    "vivo x200 pro": "https://fdn2.gsmarena.com/vv/bigpic/vivo-x200-pro.jpg",
    "xiaomi 15 ultra": "https://fdn2.gsmarena.com/vv/bigpic/xiaomi-15-ultra.jpg",
    "xiaomi 14 civi": "https://fdn2.gsmarena.com/vv/bigpic/xiaomi-14-civi.jpg",
    "oppo reno 13 pro 5g": "https://fdn2.gsmarena.com/vv/bigpic/oppo-reno13-pro.jpg",
    "oppo find x8 pro": "https://fdn2.gsmarena.com/vv/bigpic/oppo-find-x8-pro.jpg",
    "honor 200 pro 5g": "https://fdn2.gsmarena.com/vv/bigpic/honor-200-pro.jpg",
    "asus rog phone 9": "https://fdn2.gsmarena.com/vv/bigpic/asus-rog-phone-9.jpg",
    "hmd skyline": "https://fdn2.gsmarena.com/vv/bigpic/hmd-skyline.jpg",
    "tecno camon 30 5g": "https://fdn2.gsmarena.com/vv/bigpic/tecno-camon-30-5g.jpg",
    "tecno phantom v fold 2 5g": "https://fdn2.gsmarena.com/vv/bigpic/tecno-phantom-v-fold2.jpg",
    "infinix zero 40 5g": "https://fdn2.gsmarena.com/vv/bigpic/infinix-zero-40-5g.jpg"
  };

  function getSmartPhoneImage(brand, modelName) {
    const rawName = String(modelName || "Smartphone");
    const key = rawName.toLowerCase().trim();
    if (exactPhoneImages[key]) {
      return exactPhoneImages[key];
    }

    let cleanBrand = String(brand || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!cleanBrand || cleanBrand === "other") {
      cleanBrand = inferBrandFromName(rawName, "").toLowerCase().replace(/[^a-z0-9]/g, "") || "phone";
    }
    if (cleanBrand === "cmfbynothing") cleanBrand = "nothing";
    const gsmParentBrand =
      cleanBrand === "redmi" || cleanBrand === "poco"
        ? "xiaomi"
        : cleanBrand === "iqoo"
          ? "vivo"
          : cleanBrand;

    let cleanModel = rawName
      .toLowerCase()
      .replace(/\(\s*value\s*pick\s*\)/gi, "")
      .replace(/\+/g, "-plus");

    if (gsmParentBrand !== "xiaomi" && gsmParentBrand !== "vivo") {
      cleanModel = cleanModel.replace(new RegExp(`\\b${cleanBrand}\\b`, "gi"), "");
    }

    cleanModel = cleanModel
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    if (!cleanModel) return `https://fdn2.gsmarena.com/vv/bigpic/${gsmParentBrand}.jpg`;
    return `https://fdn2.gsmarena.com/vv/bigpic/${gsmParentBrand}-${cleanModel}.jpg`;
  }

  const phoneImageCache = {};
  const pendingWikiImageRequests = new Map();

  function buildWikiImageQuery(brand, modelName) {
    const cleanModel = String(modelName || "")
      .replace(/\b(?:5G|4G)\b|\(.*?\)/gi, "")
      .replace(/\s+/g, " ")
      .trim();
    const cleanBrand = String(brand || "").trim();
    if (!cleanBrand || cleanModel.toLowerCase().startsWith(cleanBrand.toLowerCase())) {
      return cleanModel || cleanBrand || "Smartphone";
    }
    return `${cleanBrand} ${cleanModel}`.trim();
  }

  function getPhoneImage(phone) {
    const explicitUrl = typeof phone?.imageUrl === "string" ? phone.imageUrl.trim() : "";
    if (explicitUrl) return explicitUrl;
    const brand = phone?.brand || "";
    const name = phone?.name || "Smartphone";
    const queryKey = buildWikiImageQuery(brand, name);
    if (phoneImageCache[queryKey]) {
      return phoneImageCache[queryKey];
    }
    return getSmartPhoneImage(brand, name);
  }

  function getBrandMockupPalette(brand) {
    const b = String(brand || "").toLowerCase();
    if (b === "apple") return { start: "#475569", end: "#0f172a", accent: "#e2e8f0", border: "#94a3b8" };
    if (b === "samsung") return { start: "#1d4ed8", end: "#0b132b", accent: "#60a5fa", border: "#3b82f6" };
    if (b === "oneplus") return { start: "#dc2626", end: "#111827", accent: "#fca5a5", border: "#ef4444" };
    if (b === "iqoo" || b === "poco") return { start: "#eab308", end: "#111827", accent: "#fde047", border: "#facc15" };
    if (b === "nothing" || b === "cmf by nothing") return { start: "#27272a", end: "#09090b", accent: "#f4f4f5", border: "#71717a" };
    if (b === "google") return { start: "#0284c7", end: "#0f172a", accent: "#38bdf8", border: "#38bdf8" };
    if (b === "xiaomi" || b === "redmi") return { start: "#ea580c", end: "#18181b", accent: "#fdba74", border: "#f97316" };
    if (b === "vivo") return { start: "#2563eb", end: "#091e3a", accent: "#93c5fd", border: "#60a5fa" };
    if (b === "realme") return { start: "#ca8a04", end: "#18181b", accent: "#fde047", border: "#eab308" };
    if (b === "oppo") return { start: "#059669", end: "#062019", accent: "#6ee7b7", border: "#10b981" };
    if (b === "motorola") return { start: "#1e3a8a", end: "#090d1f", accent: "#7dd3fc", border: "#38bdf8" };
    return { start: "#0e7490", end: "#0f172a", accent: "#67e8f9", border: "#38bdf8" };
  }

  function buildPhoneFallbackSvg(brand, model, compact = false) {
    const pal = getBrandMockupPalette(brand);
    const safeBrand = escapeHtml(String(brand || "SMARTPHONE").toUpperCase());
    const cleanModel = String(model || "Smartphone");
    const shortName = cleanModel.length > 22 ? `${cleanModel.slice(0, 20)}…` : cleanModel;
    const words = shortName.split(/\s+/);
    let line1 = shortName;
    let line2 = "";
    if (words.length >= 2 && shortName.length > 12) {
      const mid = Math.ceil(words.length / 2);
      line1 = words.slice(0, mid).join(" ");
      line2 = words.slice(mid).join(" ");
    }

    if (compact) {
      const mono = escapeHtml((brand || "PH").slice(0, 3).toUpperCase());
      return `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 120 120"><rect width="120" height="120" rx="16" fill="#0f172a"/><rect x="28" y="10" width="64" height="100" rx="13" fill="#090d16" stroke="${pal.border}" stroke-width="2.5"/><rect x="33" y="15" width="54" height="90" rx="10" fill="${pal.end}"/><circle cx="60" cy="22" r="2.5" fill="${pal.accent}"/><text x="60" y="58" text-anchor="middle" fill="${pal.accent}" font-family="sans-serif" font-size="14" font-weight="bold">${mono}</text><text x="60" y="76" text-anchor="middle" fill="#e2e8f0" font-family="sans-serif" font-size="8.5" font-weight="bold">${escapeHtml(line1.slice(0, 12))}</text></svg>`;
    }

    return `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="260" viewBox="0 0 200 260"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${pal.start}"/><stop offset="100%" stop-color="${pal.end}"/></linearGradient></defs><rect width="200" height="260" rx="16" fill="#1e293b"/><rect x="45" y="25" width="110" height="210" rx="18" fill="url(#g)" stroke="${pal.border}" stroke-width="2.5"/><circle cx="100" cy="40" r="3" fill="${pal.accent}"/><text x="100" y="122" font-family="sans-serif" font-size="13" font-weight="bold" fill="${pal.accent}" text-anchor="middle">${safeBrand}</text><text x="100" y="143" font-family="sans-serif" font-size="10.5" font-weight="bold" fill="#f8fafc" text-anchor="middle">${escapeHtml(line1)}</text>${line2 ? `<text x="100" y="159" font-family="sans-serif" font-size="9.5" fill="#cbd5e1" text-anchor="middle">${escapeHtml(line2)}</text>` : ""}</svg>`;
  }

  function getFallbackSVG(brand, model, compact = false) {
    const svg = buildPhoneFallbackSvg(brand, model, compact);
    return "data:image/svg+xml;charset=UTF-8," + encodeURIComponent(svg);
  }

  async function loadSmartPhoneImage(imgElement, brand, modelName) {
    if (!imgElement) return;
    const compact = imgElement.getAttribute("data-compact") === "true";
    const query = buildWikiImageQuery(brand, modelName);

    if (phoneImageCache[query]) {
      imgElement.onerror = null;
      imgElement.src = phoneImageCache[query];
      return;
    }

    const fallback = getFallbackSVG(brand, modelName, compact);
    imgElement.onerror = null;
    imgElement.src = fallback;

    let fetchPromise = pendingWikiImageRequests.get(query);
    if (!fetchPromise) {
      const url = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrlimit=1&prop=pageimages&pithumbsize=400&format=json&origin=*`;
      fetchPromise = fetch(url)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          const pages = data?.query?.pages;
          if (pages) {
            const firstPage = Object.values(pages)[0];
            if (firstPage?.thumbnail?.source) {
              return firstPage.thumbnail.source;
            }
          }
          return null;
        })
        .catch(() => null)
        .finally(() => {
          pendingWikiImageRequests.delete(query);
        });
      pendingWikiImageRequests.set(query, fetchPromise);
    }

    const wikiUrl = await fetchPromise;
    if (wikiUrl) {
      phoneImageCache[query] = wikiUrl;
      imgElement.onerror = () => {
        imgElement.onerror = null;
        imgElement.src = getFallbackSVG(brand, modelName, compact);
      };
      imgElement.src = wikiUrl;
      return;
    }

    phoneImageCache[query] = fallback;
    imgElement.src = fallback;
  }

  function escapeJsSingleQuotedAttr(text) {
    return escapeHtml(
      String(text ?? "")
        .replaceAll("\\", "\\\\")
        .replaceAll("'", "\\'")
    );
  }

  window.handleImageError = function (imgElement, brand, model) {
    if (!imgElement) return;
    imgElement.onerror = null;
    const safeBrand = brand || imgElement.getAttribute("data-fallback-brand") || "Smartphone";
    const safeModel = model || imgElement.getAttribute("data-fallback-name") || "Device";
    if (!imgElement.dataset.wikiAttempted) {
      imgElement.dataset.wikiAttempted = "1";
      loadSmartPhoneImage(imgElement, safeBrand, safeModel);
      return;
    }
    const compact = imgElement.getAttribute("data-compact") === "true";
    imgElement.src = getFallbackSVG(safeBrand, safeModel, compact);
  };

  function renderPhoneImgHtml(phone, options = {}) {
    const brand = phone?.brand || "";
    const name = phone?.name || "Smartphone";
    const src = getPhoneImage(phone);
    const cls = options.className || "phone-card-img";
    const compactAttr = options.compact ? ' data-compact="true"' : "";
    return `<img src="${escapeHtml(src)}" alt="${escapeHtml(name)}" loading="lazy" decoding="async" data-fallback-brand="${escapeHtml(brand)}" data-fallback-name="${escapeHtml(name)}"${compactAttr} class="${cls}" onerror="handleImageError(this, '${escapeJsSingleQuotedAttr(brand)}', '${escapeJsSingleQuotedAttr(name)}')" />`;
  }

  function hasNoChargerTrap(phone) {
    return /no\s+(?:\w+\s+)?charger/i.test(phone.hiddenTrap || "");
  }

  function getAntutuScore(processor, price = 20000, explicitScore = null) {
    if (explicitScore && Number(explicitScore) > 0) return Number(explicitScore);
    const p = String(processor || "").toLowerCase();
    const eff = Number(price) || 20000;

    if (/8\s*elite\s*gen\s*5|a20\s*pro/.test(p)) return 3280000;
    if (/8\s*elite|dimensity\s*9500|dimensity\s*9400|a19\s*pro/.test(p)) return 2750000;
    if (/8\s*gen\s*3|a18\s*pro|\ba19\b|exynos\s*2500/.test(p)) return 2060000;
    if (/8\s*gen\s*2|8s\s*gen\s*4|8s\s*gen\s*3|dimensity\s*8400|\ba18\b|exynos\s*2400/.test(p)) return 1640000;
    if (/7\+\s*gen\s*3|dimensity\s*8350|dimensity\s*8300|\ba16\b/.test(p)) return 1390000;
    if (/7\s*gen\s*3|7s\s*gen\s*3|tensor\s*g[345]|dimensity\s*9000|dimensity\s*8200|\ba15\b/.test(p)) return 1020000;
    if (/dimensity\s*7400|dimensity\s*7300|dimensity\s*7200|7s\s*gen\s*2|exynos\s*1480/.test(p)) return 690000;
    if (/6\s*gen\s*1|6s\s*gen\s*3|4\s*gen\s*2|dimensity\s*7025|dimensity\s*7020|dimensity\s*6080|exynos\s*1380/.test(p)) return 465000;

    // Price-tier fallback for generic or legacy SoCs
    if (eff >= 140000) return 3180000;
    if (eff >= 75000) return 2620000;
    if (eff >= 45000) return 1820000;
    if (eff >= 28000) return 1340000;
    if (eff >= 16000) return 680000;
    if (eff >= 10000) return 440000;
    return 235000;
  }

  function formatAntutu(score) {
    const num = Number(score) || 0;
    if (num >= 1000000) return `${(num / 1000000).toFixed(2)}M`;
    return `${Math.round(num / 1000)}K`;
  }

  function getAntutuTier(score) {
    if (score >= 3000000) return "🏆 Flagship Ultra";
    if (score >= 2400000) return "🔥 Flagship Pro";
    if (score >= 1900000) return "⚡ Flagship";
    if (score >= 1450000) return "🚀 Performance";
    if (score >= 1200000) return "🎮 Upper Mid";
    if (score >= 780000) return "⚖️ Midrange";
    if (score >= 580000) return "👍 Smooth Daily";
    if (score >= 350000) return "🛡️ Essential";
    return "📱 Entry";
  }

  function getDxomarkRating(phone) {
    if (phone.dxomarkScore && Number(phone.dxomarkScore) > 0) {
      return {
        score: Number(phone.dxomarkScore),
        rank: phone.dxomarkRank || (Number(phone.dxomarkScore) >= 150 ? "Top 25 Global" : "Verified Camera")
      };
    }

    const camPower = getCameraPower(phone);
    const eff = Number(phone.effectivePrice) || 20000;
    const year = Number(phone.launchYear || phone.releaseYear) || 2024;
    let score = 88 + Math.round((camPower - 45) * 1.12);
    if (eff >= 95000) score += 8;
    else if (eff >= 50000) score += 5;
    if (year <= 2020) score -= 8;
    score = Math.max(82, Math.min(165, score));

    let rank = "Basic Camera";
    if (score >= 160) rank = "Top 10 Global";
    else if (score >= 150) rank = "Top 25 Global";
    else if (score >= 140) rank = "Top 40 Global";
    else if (score >= 130) rank = "Flagship Grade";
    else if (score >= 118) rank = "Midrange Pro";
    else if (score >= 104) rank = "Good Daylight";

    return { score, rank };
  }

  function getBuyLinks(phoneName, existingAmazonUrl, existingFlipkartUrl) {
    const cleanName = String(phoneName || "").trim() || "Smartphone";
    const encoded = encodeURIComponent(cleanName);
    const validAmazon = typeof existingAmazonUrl === "string" && /^https:\/\/www\.amazon\.in\//i.test(existingAmazonUrl.trim());
    const validFlipkart = typeof existingFlipkartUrl === "string" && /^https:\/\/www\.flipkart\.com\//i.test(existingFlipkartUrl.trim());

    return {
      amazonUrl: validAmazon ? existingAmazonUrl.trim() : `https://www.amazon.in/s?k=${encoded}`,
      flipkartUrl: validFlipkart ? existingFlipkartUrl.trim() : `https://www.flipkart.com/search?q=${encoded}`
    };
  }

  function renderBuyButtonsHtml(phone, compact = false) {
    const links = getBuyLinks(phone.name, phone.amazonUrl, phone.flipkartUrl);
    const cls = compact ? "btn-buy compact" : "btn-buy";
    return `
      <div class="buy-links-row">
        <a href="${escapeHtml(links.amazonUrl)}" target="_blank" rel="noopener noreferrer" class="${cls} amazon" onclick="event.stopPropagation()">
          Buy on Amazon ↗
        </a>
        <a href="${escapeHtml(links.flipkartUrl)}" target="_blank" rel="noopener noreferrer" class="${cls} flipkart" onclick="event.stopPropagation()">
          Buy on Flipkart ↗
        </a>
      </div>
    `;
  }

  // =========================================================================
  // Automated Smart Trap & TrueCost Engine (for ANY phone model)
  // =========================================================================

  function inferBrandFromName(name, explicitBrand) {
    if (explicitBrand && explicitBrand.trim()) {
      const lower = explicitBrand.trim().toLowerCase();
      const matched = baseIndiaBrands.find((b) => b.toLowerCase() === lower);
      if (matched) return matched;
      if (lower === "cmf" || lower === "cmf by nothing") return "Nothing";
      return explicitBrand.trim();
    }

    const q = (name || "").toLowerCase();
    for (const b of baseIndiaBrands) {
      if (q.includes(b.toLowerCase())) return b;
    }
    if (/iphone|ipad/.test(q)) return "Apple";
    if (/galaxy|z fold|z flip/.test(q)) return "Samsung";
    if (/pixel/.test(q)) return "Google";
    if (/nord/.test(q)) return "OnePlus";
    if (/xperia/.test(q)) return "Sony";
    if (/lumia/.test(q)) return "Nokia";
    if (/skyline|crest/.test(q)) return "HMD";
    if (/rog |zenfone/.test(q)) return "ASUS";
    if (/redmagic/.test(q)) return "Nubia";
    if (/agni|blaze|yuva|storm/.test(q)) return "Lava";
    if (/camon|spark|pova|phantom/.test(q)) return "Tecno";
    if (/hot |zero |gt 20|gt 30/.test(q)) return "Infinix";
    if (/reno|find x|find n/.test(q)) return "OPPO";
    if (/narzo/.test(q)) return "Realme";
    if (/razr|edge |moto /.test(q)) return "Motorola";
    if (/magic|x9b|x9c/.test(q)) return "Honor";
    if (/mate |pura /.test(q)) return "Huawei";
    if (/legion|thinkphone/.test(q)) return "Lenovo";
    if (/desire|wildfire/.test(q)) return "HTC";
    if (/canvas|bharat|in note/.test(q)) return "Micromax";
    if (/titanium|karbonn/.test(q)) return "Karbonn";
    return "Other";
  }

  const CURRENT_YEAR = 2026;

  function detectLaunchYear(name, brand = "", rawRelease = "") {
    const combined = `${rawRelease || ""} ${name || ""}`;
    const explicitYear = combined.match(/\b(199\d|20[0-2]\d)\b/);
    if (explicitYear) {
      const yr = Number(explicitYear[1]);
      if (yr >= 2007 && yr <= CURRENT_YEAR) return yr;
    }

    const q = `${brand || ""} ${name || ""}`.toLowerCase();

    // Apple iPhone
    if (/\biphone\b/.test(q) || brand === "Apple") {
      if (/\b(18|duo)\b/.test(q)) return 2026;
      if (/\b(16e|17)\b/.test(q)) return 2025;
      if (/\b16\b/.test(q)) return 2024;
      if (/\b15\b/.test(q)) return 2023;
      if (/\b(14|se\s*3|se3)\b/.test(q)) return 2022;
      if (/\b13\b/.test(q)) return 2021;
      if (/\b(12|se\s*2|se2)\b/.test(q)) return 2020;
      if (/\b11\b/.test(q)) return 2019;
      if (/\b(xs|xr)\b/.test(q)) return 2018;
      if (/\b(8|x)\b/.test(q)) return 2017;
      if (/\b7\b/.test(q)) return 2016;
      if (/\b(6|6s)\b/.test(q)) return 2015;
      if (/\b(5|5s|5c)\b/.test(q)) return 2013;
    }

    // Samsung Galaxy
    if (/\b(galaxy|samsung|z\s*fold|z\s*flip)\b/.test(q) || brand === "Samsung") {
      if (/\b(s26|a57|z\s*fold\s*8|fold\s*8|z\s*flip\s*8)\b/.test(q)) return 2026;
      if (/\b(s25|a56|a36|a26|a16|a06|m36|f56|z\s*fold\s*7|fold\s*7|z\s*flip\s*7|flip\s*7)\b/.test(q)) return 2025;
      if (/\b(s24|a55|a35|a25|a15|a05|m35|m55|m15|m05|f55|f15|z\s*fold\s*6|fold\s*6|z\s*flip\s*6|flip\s*6)\b/.test(q)) return 2024;
      if (/\b(s23|a54|a34|a24|a14|m34|m54|m14|f54|f34|f14|z\s*fold\s*5|fold\s*5|z\s*flip\s*5|flip\s*5)\b/.test(q)) return 2023;
      if (/\b(s22|a53|a33|a73|a23|a13|m33|m53|f23|z\s*fold\s*4|fold\s*4|z\s*flip\s*4|flip\s*4)\b/.test(q)) return 2022;
      if (/\b(s21|a52|a32|a22|m32|m42|m52|f62|z\s*fold\s*3|fold\s*3|z\s*flip\s*3|flip\s*3)\b/.test(q)) return 2021;
      if (/\b(s20|a51|a31|a21|m31|m31s|m21|m51|f41|note\s*20)\b/.test(q)) return 2020;
      if (/\b(s10|a50|m30|note\s*10)\b/.test(q)) return 2019;
      if (/\b(s9|note\s*9|j6|j8)\b/.test(q)) return 2018;
      if (/\b(s8|j7)\b/.test(q)) return 2017;
      if (/\b(s7|on7)\b/.test(q)) return 2016;
      if (/\bs6\b/.test(q)) return 2015;
    }

    // OnePlus
    if (/\b(oneplus|nord)\b/.test(q) || brand === "OnePlus") {
      if (/\b15\b/.test(q)) return 2026;
      if (/\b(13|13r|13t|nord\s*5|ce\s*5|open\s*2)\b/.test(q)) return 2025;
      if (/\b(12|12r|nord\s*4|ce\s*4)\b/.test(q)) return 2024;
      if (/\b(11|11r|nord\s*3|ce\s*3|open)\b/.test(q)) return 2023;
      if (/\b(10|10r|10t|nord\s*2t|ce\s*2)\b/.test(q)) return 2022;
      if (/\b(9|9r|9rt|nord\s*2|nord\s*ce)\b/.test(q)) return 2021;
      if (/\b(8|8t|nord)\b/.test(q)) return 2020;
      if (/\b(7|7t)\b/.test(q)) return 2019;
      if (/\b(6|6t)\b/.test(q)) return 2018;
      if (/\b(5|5t)\b/.test(q)) return 2017;
      if (/\b(3|3t)\b/.test(q)) return 2016;
    }

    // Xiaomi / Redmi / POCO
    if (/\b(xiaomi|redmi|poco|mi\s)\b/.test(q) || ["Xiaomi", "Redmi", "POCO"].includes(brand)) {
      if (/\b(note\s*15|xiaomi\s*17|poco\s*f8|poco\s*x8)\b/.test(q)) return 2026;
      if (/\b(note\s*14|xiaomi\s*15|poco\s*f7|poco\s*x7|poco\s*m7|poco\s*c7)\b/.test(q)) return 2025;
      if (/\b(note\s*13|xiaomi\s*14|14\s*civi|poco\s*f6|poco\s*x6|poco\s*m6|poco\s*c6|redmi\s*13|redmi\s*14c|a3|a4)\b/.test(q)) return 2024;
      if (/\b(note\s*12|xiaomi\s*13|poco\s*f5|poco\s*x5|poco\s*m5|poco\s*c5|redmi\s*12|a2)\b/.test(q)) return 2023;
      if (/\b(note\s*11|xiaomi\s*12|poco\s*f4|poco\s*x4|poco\s*m4|k50|redmi\s*11|11t)\b/.test(q)) return 2022;
      if (/\b(note\s*10|xiaomi\s*11|mi\s*11|11i|poco\s*f3|poco\s*x3\s*pro|poco\s*m3|redmi\s*10)\b/.test(q)) return 2021;
      if (/\b(note\s*9|mi\s*10|poco\s*x2|poco\s*x3|poco\s*m2|redmi\s*9)\b/.test(q)) return 2020;
      if (/\b(note\s*7|note\s*8|k20|mi\s*a3|redmi\s*7|redmi\s*8)\b/.test(q)) return 2019;
      if (/\b(note\s*5|note\s*6|poco\s*f1|mi\s*a2|redmi\s*6)\b/.test(q)) return 2018;
      if (/\b(note\s*4|mi\s*a1|redmi\s*4|redmi\s*5)\b/.test(q)) return 2017;
    }

    // Google Pixel
    if (/\bpixel\b/.test(q) || brand === "Google") {
      if (/\b11\b/.test(q)) return 2026;
      if (/\b(10|9a)\b/.test(q)) return 2025;
      if (/\b(9|8a)\b/.test(q)) return 2024;
      if (/\b(8|7a)\b/.test(q)) return 2023;
      if (/\b(7|6a)\b/.test(q)) return 2022;
      if (/\b(6|5a)\b/.test(q)) return 2021;
      if (/\b4a\b/.test(q)) return 2020;
      if (/\b3a\b/.test(q)) return 2019;
    }

    // iQOO / Vivo / OPPO / Realme / Motorola / Nothing / Lava / ASUS / Sony / Nokia / HMD / Tecno / Infinix / itel / Honor
    if (/\b(iqoo\s*15|x\s*fold\s*6|find\s*x9|edge\s*60|phone\s*\(3\))\b/.test(q)) return 2026;
    if (/\b(x300|v50|reno\s*13|f29|realme\s*14|neo\s*10|z10|agni\s*4|gt\s*30|phone\s*\(3a\)|cmf\s*phone\s*2|pova\s*7|camon\s*40)\b/.test(q)) return 2025;
    if (/\b(iqoo\s*13|neo\s*9|z9|x200|v40|t3|find\s*x8|reno\s*12|f27|gt\s*7|gt\s*6|p2\s*pro|realme\s*13|edge\s*50|razr\s*50|g85|g64|g45|phone\s*\(2a\)|cmf\s*phone\s*1|agni\s*3|blaze\s*duo|rog\s*phone\s*9|skyline|crest|gt\s*20|zero\s*40|camon\s*30|phantom\s*v\s*fold\s*2|xperia\s*1\s*vi|honor\s*200)\b/.test(q)) return 2024;
    if (/\b(iqoo\s*12|iqoo\s*11|neo\s*7|z7|x90|v29|v30|t2|reno\s*10|reno\s*11|realme\s*11|edge\s*40|razr\s*40|phone\s*\(2\)|agni\s*2|rog\s*phone\s*7|rog\s*phone\s*8|xperia\s*1\s*v)\b/.test(q)) return 2023;
    if (/\b(iqoo\s*9|neo\s*6|z6|x80|v25|reno\s*8|realme\s*9|realme\s*10|edge\s*30|phone\s*\(1\)|rog\s*phone\s*6|xperia\s*1\s*iv|in\s*note\s*2)\b/.test(q)) return 2022;
    if (/\b(iqoo\s*7|z3|z5|x70|v21|v23|reno\s*6|realme\s*8|edge\s*20|agni\s*5g|rog\s*phone\s*5|xperia\s*1\s*iii)\b/.test(q)) return 2021;
    if (/\b(iqoo\s*3|v19|v20|x60|reno\s*3|reno\s*4|realme\s*6|realme\s*7|rog\s*phone\s*3|in\s*note\s*1|xperia\s*1\s*ii)\b/.test(q)) return 2020;
    if (/\b(v15|v17|z1\s*pro|f11|reno\s*2|realme\s*3|realme\s*5|xperia\s*1\b|zenfone\s*6)\b/.test(q)) return 2019;
    if (/\b(zenfone\s*5z|zenfone\s*max\s*pro|realme\s*2|xperia\s*xz|canvas|karbonn)\b/.test(q)) return 2018;

    return 2024;
  }

  function estimatePricing(raw, brand, name, year) {
    if (raw.mrp && raw.effectivePrice) {
      return { mrp: raw.mrp, effectivePrice: raw.effectivePrice };
    }

    let mrp = raw.mrp || 0;
    const rawPriceText = String(raw.price || raw.specifications?.Price || "");
    if (!mrp && rawPriceText) {
      const eurM = rawPriceText.match(/(\d[\d,\.]*)\s*EUR/i);
      const usdM = rawPriceText.match(/(?:\$|USD\s*)(\d[\d,\.]*)/i);
      const inrM = rawPriceText.match(/(?:₹|INR\s*)(\d[\d,\.]*)/i);
      if (inrM) mrp = Number(inrM[1].replaceAll(",", ""));
      else if (eurM) mrp = Math.round(Number(eurM[1].replaceAll(",", "")) * 90);
      else if (usdM) mrp = Math.round(Number(usdM[1].replaceAll(",", "")) * 84);
    }

    const q = name.toLowerCase();
    if (!mrp) {
      // 1. Ultra-Premium / Foldables (₹1.4L – ₹3.0L+)
      if (/\b(duo|mate\s*xt|fold.*ultra|2tb)\b/.test(q)) mrp = 289900;
      else if (/\b(fold|open|magic\s*v|phantom\s*v\s*fold)\b/.test(q)) mrp = 159999;
      else if (/\b(pro\s*max|s2\d\s*ultra|find\s*x\d+\s*ultra|15\s*ultra|14\s*ultra)\b/.test(q)) mrp = 139900;
      // 2. Flagships (₹65k – ₹1.35L)
      else if (/\b(iphone\s*(15|16|17|18)\s*pro|pixel\s*(8|9|10|11)\s*pro|x200\s*pro|x300\s*pro|find\s*x\d+\s*pro|rog\s*phone\s*[789]|xperia\s*1|magic\s*\d+\s*pro|mate\s*\d+\s*pro|pura\s*\d+)\b/.test(q)) mrp = 109900;
      else if (/\b(galaxy\s*s2[1-6](\+|plus)?|iphone\s*(14|15|16|17|18)|pixel\s*(7|8|9|10)|oneplus\s*(11|12|13|15)\b|xiaomi\s*(13|14|15)|vivo\s*x\d+0|find\s*x\d+|zenfone\s*(9|10|11)|razr\s*(40|50)\s*ultra|z\s*flip)\b/.test(q)) mrp = 74999;
      // 3. Flagship Killers (₹35k – ₹55k)
      else if (/\b(11r|12r|13r|13t|iqoo\s*(11|12|13|15)|neo\s*9\s*pro|neo\s*10|gt\s*7\s*pro|s2[345]\s*fe|pixel\s*(7a|8a|9a)|14\s*civi|reno\s*1[23]\s*pro|v[345]0\s*pro|phone\s*\((2|3)\)|honor\s*200\s*pro|edge\s*\d+\s*ultra|iphone\s*(11|12|13|se))\b/.test(q)) mrp = 44999;
      // 4. Mid-range (₹18k – ₹32k)
      else if (/\b(note\s*1[1-5]\s*pro|poco\s*[xf]\d|nord\s*(2|3|4|5|ce\s*[345])|gt\s*6t|p2\s*pro|realme\s*1[1-4]\s*pro|iqoo\s*(z7|z9|z9s|neo\s*[67])|v[2345]0\b|t[34]\s*ultra|galaxy\s*(a3[456]|a5[3456]|m5[345])|phone\s*\((2a|3a)\)|edge\s*(40|50|60)|agni\s*[234]|zero\s*(30|40)|gt\s*[23]0|camon\s*[234]0|skyline)\b/.test(q)) mrp = 24999;
      // 5. Budget (₹8k – ₹16k)
      else if (brand === "Karbonn" || brand === "Micromax" || brand === "itel") mrp = 8999;
      else if (/\b(a0|a1|a2|m0|m1|m3|f1|c5|c6|c7|narzo|spark|yuva|blaze|smart|hot|redmi\s*\d|note\s*[4-9]|poco\s*[mc]|moto\s*[eg]|cmf|z9x|z10x|crest|pulse|desire)\b/.test(q)) mrp = 12999;
      else if (brand === "Apple") mrp = year >= 2024 ? 79900 : year >= 2021 ? 49900 : 34900;
      else mrp = 21999;

      if (/512gb/i.test(q) && mrp < 180000) mrp += 12000;
      else if (/256gb/i.test(q) && mrp < 100000) mrp += 3000;
    }

    mrp = Math.min(450000, Math.max(5499, Math.round(mrp / 100) * 100 - 1));
    const discountRate = mrp >= 100000 ? 0.06 : mrp >= 35000 ? 0.10 : 0.09;
    const effectivePrice = Math.max(5000, Math.round((mrp * (1 - discountRate)) / 100) * 100 - 1);
    return { mrp, effectivePrice };
  }

  function analyzePhoneModel(raw, options = {}) {
    const name = String(raw.name || raw.model_name || "").trim();
    const brand = inferBrandFromName(name, raw.brand);
    const year = raw.launchYear || detectLaunchYear(name, brand, raw.released_at || raw.scraped_at);
    const { mrp, effectivePrice } = estimatePricing(raw, brand, name, year);
    const q = name.toLowerCase();

    const specs = raw.specifications || {};
    const dispRaw = String(raw.display_size || specs.Size || specs.Type || raw.display || "");
    const chipRaw = String(raw.chipset || specs.Chipset || raw.processor || "");
    const memRaw = String(raw.memory || specs.Internal || raw.storage || "");
    const camRaw = String(raw.camera || specs.Quad || specs.Triple || specs.Dual || specs.Single || "");
    const batRaw = String(raw.battery || specs.Type || raw.battery_size || "");

    // Infer clean category
    let category = raw.category || "All-Rounder";
    if (!raw.category) {
      if (/rog|redmagic|gt |neo|poco x|poco f|legion|iqoo \d/.test(q)) category = "Gaming";
      else if (/ultra|pro max|periscope|zeiss|leica|camon|v\d0|pixel|xperia|reno|zero/.test(q)) category = "Camera";
      else if (effectivePrice <= 17000 || /yuva|spark|smart|m1|m3|a3|a5|blaze|crest|c\d|itel|karbonn|micromax|nokia/.test(q)) {
        category = "Parents/Simple";
      }
    }

    const processor = chipRaw || (
      effectivePrice >= 90000 ? (brand === "Apple" ? "Apple A-Series Pro Silicon" : "Flagship Snapdragon 8-Series / Dimensity 9000+")
        : effectivePrice >= 40000 ? (brand === "Apple" ? "Apple A-Series Bionic" : brand === "Google" ? "Google Tensor Series" : "Upper-Mid Flagship SoC")
          : effectivePrice >= 18000 ? "Snapdragon 7 / Dimensity 7000-8000 Series"
            : "Entry 4G/5G Octa-Core SoC"
    );

    const is60HzApple = brand === "Apple" && !/pro|17|18|duo/i.test(q);
    const isBudgetLcd = effectivePrice < 14000 && /itel|redmi \d|z9x|karbonn|micromax|spark|nokia c|g\d/.test(q);
    const display = dispRaw
      ? `${dispRaw}${/hz/i.test(dispRaw) ? "" : is60HzApple ? ", 60Hz OLED" : isBudgetLcd ? ", 90Hz IPS LCD" : ", 120Hz AMOLED"}`
      : is60HzApple
        ? "6.1-inch Super Retina XDR OLED, 60Hz"
        : isBudgetLcd
          ? "6.6-inch HD+/FHD+ IPS LCD, 90Hz"
          : effectivePrice >= 60000
            ? "6.7-inch LTPO AMOLED, 120Hz"
            : "6.67-inch FHD+ AMOLED, 120Hz";

    const hasOis = /ois/i.test(camRaw) || effectivePrice >= 22000 || /galaxy s|pixel|iphone|edge|xperia|reno|v\d0|camon/.test(q);
    const camera = camRaw || (
      effectivePrice >= 80000 ? "50MP/200MP OIS + Telephoto + Ultra-wide"
        : effectivePrice >= 25000 ? "50MP OIS Main + Ultra-wide"
          : hasOis ? "50MP OIS Main + Depth/UW"
            : "50MP AI Main (No OIS)"
    );

    const battery = batRaw || (
      brand === "Apple" ? "3500–4800 mAh, MagSafe / USB-C"
        : effectivePrice >= 50000 ? "5000–6000 mAh, Fast Wired/Wireless"
          : "5000 mAh, Fast Charging"
    );

    const cleanUIScore = BRAND_CLEAN_UI_SCORES[brand] ?? 7.5;
    const gamingFPS = category === "Gaming" || effectivePrice >= 65000
      ? (is60HzApple ? "60 FPS Ultra Stable" : "120 FPS High/Ultra")
      : effectivePrice >= 22000 ? "60–90 FPS Smooth" : "45–60 FPS Casual";

    // Automated Hidden Trap Detector rules
    const traps = [];
    const noChargerBrands = ["Apple", "Samsung", "Google", "Nothing", "Sony", "HMD"];
    if (noChargerBrands.includes(brand) && (brand === "Apple" || brand === "Google" || brand === "Nothing" || effectivePrice >= 14000)) {
      traps.push("No charger in box (+₹1,900 extra)");
    }
    if (is60HzApple && effectivePrice > 20000) {
      traps.push("60Hz display above ₹20k feels sluggish");
    }
    if (isBudgetLcd && effectivePrice >= 15000) {
      traps.push("LCD display above ₹15k instead of AMOLED");
    }
    if (!hasOis && effectivePrice >= 18000) {
      traps.push("No OIS in camera above ₹18k");
    }
    if (/ufs\s*2\.2/i.test(memRaw) || (!/ufs\s*[34]/i.test(memRaw) && effectivePrice >= 16000 && effectivePrice <= 33000 && !["Apple", "Google"].includes(brand))) {
      traps.push("Likely UFS 2.2 slower storage");
    }
    if (year <= 2022) {
      traps.push(`Legacy ${year} release: outdated OS & limited security updates remaining`);
    }
    if (cleanUIScore <= 6.5) {
      traps.push("Pre-installed bloatware & lockscreen ad prompts");
    }
    if (traps.length === 0) {
      traps.push("Verify bank-offer T&Cs and regional service center availability before checkout.");
    }

    const buySignal = year <= 2021
      ? "Wait for Sale"
      : effectivePrice >= 140000 ? "Wait for Sale" : "Buy Now";

    const pros = [
      `${brand} ${category.toLowerCase()} focus around ${formatINR(effectivePrice)}`,
      cleanUIScore >= 8.5 ? `Clean, low-bloat UI (${cleanUIScore}/10)` : `${battery.split(",")[0]} endurance`,
      hasOis ? "OIS-stabilized camera hardware" : "Value-focused street pricing"
    ];
    const cons = [
      traps[0],
      year <= 2022 ? "Older hardware generation vs 2025/2026 peers" : "Check storage tier before ordering"
    ];

    const buyLinks = getBuyLinks(name, raw.amazonUrl, raw.flipkartUrl);
    const antutuScore = getAntutuScore(processor, effectivePrice, raw.antutuScore);
    const dxo = getDxomarkRating({
      name,
      brand,
      category,
      camera,
      hiddenTrap: traps.join(" • "),
      effectivePrice,
      launchYear: year,
      dxomarkScore: raw.dxomarkScore,
      dxomarkRank: raw.dxomarkRank
    });
    const id = raw.id || nextDynamicId++;

    const enriched = {
      id,
      name,
      brand,
      category,
      mrp,
      effectivePrice,
      processor,
      display,
      camera,
      battery,
      gamingFPS,
      cleanUIScore,
      antutuScore,
      dxomarkScore: dxo.score,
      dxomarkRank: dxo.rank,
      buySignal,
      hiddenTrap: traps.join(" • "),
      pros,
      cons,
      launchYear: year,
      releaseYear: year,
      isCurated: Boolean(raw.isCurated),
      isAnalyzedCustom: Boolean(options.isAnalyzedCustom || raw.isAnalyzedCustom),
      amazonUrl: buyLinks.amazonUrl,
      flipkartUrl: buyLinks.flipkartUrl
    };

    enriched._searchHaystack = `${enriched.name} ${enriched.brand} ${enriched.category} ${enriched.processor} ${enriched.display} ${enriched.camera} ${enriched.hiddenTrap}`.toLowerCase();
    return enriched;
  }

  function addPhoneToCatalog(phoneObj, prepend = false) {
    const key = `${phoneObj.brand.toLowerCase()}::${phoneObj.name.toLowerCase()}`;
    if (dedupKeys.has(key)) return null;
    dedupKeys.add(key);

    if (!phoneObj._searchHaystack) {
      phoneObj._searchHaystack = `${phoneObj.name} ${phoneObj.brand} ${phoneObj.category} ${phoneObj.processor} ${phoneObj.display} ${phoneObj.camera} ${phoneObj.hiddenTrap}`.toLowerCase();
    }

    if (prepend) allPhones.unshift(phoneObj);
    else allPhones.push(phoneObj);
    phoneById.set(phoneObj.id, phoneObj);
    return phoneObj;
  }

  function initializeBaseCatalog() {
    // 1. Add 62 curated flagship/popular phones with manual verdicts
    for (const p of curatedPhones) {
      const ly = p.launchYear || detectLaunchYear(p.name, p.brand, "");
      const antutuScore = getAntutuScore(p.processor, p.effectivePrice, p.antutuScore);
      const dxo = getDxomarkRating({ ...p, launchYear: ly });
      addPhoneToCatalog({
        ...p,
        isCurated: true,
        launchYear: ly,
        releaseYear: ly,
        antutuScore,
        dxomarkScore: dxo.score,
        dxomarkRank: dxo.rank
      });
    }

    // 2. Add offline universal 28-brand fallback catalog (3,000+ models across ₹5K–₹4.5L)
    if (typeof generateUniversalFallbackCatalog === "function") {
      const fallback = generateUniversalFallbackCatalog(curatedPhones);
      for (const raw of fallback) {
        addPhoneToCatalog(analyzePhoneModel(raw));
      }
    }
  }

  // =========================================================================
  // Live Open-Source Mobile Phones JSON Fetch (GitHub GSMArena Datasets)
  // =========================================================================

  async function fetchJsonWithTimeout(url, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { signal: controller.signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } finally {
      clearTimeout(timer);
    }
  }

  async function hydrateOpenMobileDatasets() {
    let addedLive = 0;

    // Source A: Fast modern+legacy scraped GSMArena JSON (~2,750 models)
    try {
      const skRecords = await fetchJsonWithTimeout(
        "https://raw.githubusercontent.com/sksalapur/gsmarena-scraper/main/all_devices.json",
        9000
      );
      if (Array.isArray(skRecords)) {
        for (const rec of skRecords) {
          if (!rec || !rec.name) continue;
          const analyzed = analyzePhoneModel({
            name: rec.brand && !rec.name.toLowerCase().startsWith(rec.brand.toLowerCase())
              ? `${rec.brand} ${rec.name}`
              : rec.name,
            brand: rec.brand,
            display_size: rec.display_size,
            chipset: rec.chipset,
            memory: rec.memory,
            battery: rec.battery,
            camera: rec.camera,
            scraped_at: rec.scraped_at
          });
          if (addPhoneToCatalog(analyzed)) addedLive++;
        }
      }
    } catch {
      // Offline or blocked; continue seamlessly with fallback + next source
    }

    // Source B: ilyasozkurt 10,633-device full GSMArena JSON
    try {
      const [brandsPayload, devicesPayload] = await Promise.all([
        fetchJsonWithTimeout("https://raw.githubusercontent.com/ilyasozkurt/mobilephone-brands-and-models/master/brands.json", 12000),
        fetchJsonWithTimeout("https://raw.githubusercontent.com/ilyasozkurt/mobilephone-brands-and-models/master/devices.json", 15000)
      ]);
      const brandRows = brandsPayload?.RECORDS || brandsPayload || [];
      const brandById = new Map();
      for (const b of brandRows) {
        if (b.id && b.name) brandById.set(String(b.id), String(b.name));
      }

      const deviceRows = devicesPayload?.RECORDS || devicesPayload || [];
      for (const rec of deviceRows) {
        if (!rec || !rec.name) continue;
        const brandName = brandById.get(String(rec.brand_id || "")) || "";
        let specs = {};
        if (typeof rec.specifications === "string" && rec.specifications.trim().startsWith("{")) {
          try {
            specs = JSON.parse(rec.specifications);
          } catch {
            specs = {};
          }
        }
        const analyzed = analyzePhoneModel({
          name: rec.name,
          brand: brandName,
          display_size: rec.display_size || specs.Size || "",
          chipset: rec.chipset || specs.Chipset || "",
          memory: rec.storage || specs.Internal || "",
          battery: rec.battery_size || specs.Type || "",
          camera: rec.camera_pixels || specs.Quad || specs.Triple || specs.Single || "",
          released_at: rec.released_at || "",
          specifications: specs
        });
        if (addPhoneToCatalog(analyzed)) addedLive++;
      }
    } catch {
      // Graceful fallback remains active
    }

    if (addedLive > 0) {
      datasetStatusPill.textContent = `✅ ${allPhones.length.toLocaleString("en-IN")} Models Synced`;
      datasetStatusPill.classList.add("ready");
      populateBrandDropdown();
      renderCatalog();
    } else {
      datasetStatusPill.textContent = `⚡ ${allPhones.length.toLocaleString("en-IN")} Universal Models Ready`;
      datasetStatusPill.classList.add("ready");
    }
  }

  // =========================================================================
  // Evaluators, Filters, & Top 2 Recommendations
  // =========================================================================

  function getGamingPower(phone) {
    let score = 50;
    const fps = (phone.gamingFPS || "").toLowerCase();
    const proc = (phone.processor || "").toLowerCase();

    if (fps.includes("185")) score += 32;
    else if (fps.includes("165")) score += 30;
    else if (fps.includes("144")) score += 28;
    else if (fps.includes("120")) score += 22;
    else if (fps.includes("90")) score += 14;
    else if (fps.includes("60")) score += 6;
    else score += 2;

    if (proc.includes("8 elite gen 5") || proc.includes("a20 pro") || proc.includes("9500")) score += 27;
    else if (proc.includes("8 elite") || proc.includes("a19 pro") || proc.includes("a18 pro") || proc.includes("9400")) score += 24;
    else if (proc.includes("8 gen 3") || proc.includes("8s gen 4") || proc.includes("a19") || proc.includes("a18")) score += 21;
    else if (proc.includes("8 gen 2") || proc.includes("8400") || proc.includes("8350")) score += 18;
    else if (proc.includes("8300") || proc.includes("8s gen 3") || proc.includes("7+ gen 3") || proc.includes("2400e") || proc.includes("9000+")) score += 15;
    else if (proc.includes("8200") || proc.includes("a16") || proc.includes("a15")) score += 13;
    else if (proc.includes("tensor g5")) score += 11;
    else if (proc.includes("7 gen 3") || proc.includes("7s gen 3") || proc.includes("7300") || proc.includes("7200")) score += 9;
    else if (proc.includes("tensor")) score += 6;
    else if (proc.includes("7s gen 2") || proc.includes("7025") || proc.includes("7020") || proc.includes("1480") || proc.includes("1380")) score += 5;
    else score += 2;

    if (fps.includes("heat") || fps.includes("throttle") || fps.includes("warm")) score -= 6;
    if (phone.category === "Gaming") score += 4;
    if (phone.isCurated) score += 4;
    return Math.min(100, Math.max(30, score));
  }

  function getCameraPower(phone) {
    let score = 50;
    const cam = (phone.camera || "").toLowerCase();
    const trap = (phone.hiddenTrap || "").toLowerCase();

    if (cam.includes("periscope") || cam.includes("5x")) score += 24;
    else if (cam.includes("3x telephoto") || cam.includes("telephoto")) score += 18;
    else if (cam.includes("2x")) score += 12;

    if (cam.includes("variable aperture")) score += 8;
    if (cam.includes("leica") || cam.includes("zeiss") || cam.includes("hasselblad") || cam.includes("fusion") || cam.includes("gimbal")) score += 12;
    if (cam.includes("ois")) score += 10;
    if (cam.includes("200mp")) score += 8;
    else if (cam.includes("50mp") || cam.includes("48mp") || cam.includes("64mp")) score += 6;

    if (phone.brand === "Apple" || phone.brand === "Google") score += 14;
    if (phone.category === "Camera") score += 5;
    if (trap.includes("no ois")) score -= 14;
    if (trap.includes("marketing")) score -= 5;
    if (phone.isCurated) score += 4;
    return Math.min(100, Math.max(30, score));
  }

  function getRecommendScore(phone, need, budgetCap) {
    const gaming = getGamingPower(phone);
    const camera = getCameraPower(phone);
    const clean = phone.cleanUIScore * 10;
    const buyBonus = phone.buySignal === "Buy Now" ? 5 : 0;
    const curatedBonus = phone.isCurated ? 12 : 0;
    const customBonus = phone.isAnalyzedCustom ? 500 : 0;
    const budgetFit = budgetCap > 0 ? Math.min(10, (phone.effectivePrice / budgetCap) * 10) : 0;

    if (need === "Gaming") {
      return customBonus + curatedBonus + gaming * 1.25 + clean * 0.15 + buyBonus + (phone.category === "Gaming" ? 12 : 0);
    }
    if (need === "Camera") {
      return customBonus + curatedBonus + camera * 1.25 + clean * 0.2 + buyBonus + (phone.category === "Camera" ? 12 : 0);
    }
    if (need === "Parents/Simple") {
      const batteryBonus = /6000|5500/.test(phone.battery) ? 10 : 0;
      return customBonus + curatedBonus + clean * 1.15 + camera * 0.2 + batteryBonus + buyBonus + (phone.category === "Parents/Simple" ? 14 : 0);
    }
    if (need === "All-Rounder") {
      return customBonus + curatedBonus + gaming * 0.38 + camera * 0.38 + clean * 0.24 + buyBonus + budgetFit * 0.5 + (phone.category === "All-Rounder" ? 10 : 0);
    }
    return customBonus + curatedBonus + gaming * 0.34 + camera * 0.34 + clean * 0.32 + buyBonus + budgetFit * 0.6;
  }

  function getFilteredPhones() {
    const query = state.search.trim().toLowerCase();
    const tokens = query ? query.split(/\s+/).filter(Boolean) : [];

    const baseFiltered = allPhones.filter((phone) => {
      if (phone.effectivePrice > state.budget) return false;
      if (state.brand !== "ALL" && phone.brand !== state.brand) return false;
      if (tokens.length > 0) {
        for (const tok of tokens) {
          if (!phone._searchHaystack.includes(tok)) return false;
        }
      }
      return true;
    });

    let needFiltered = baseFiltered;
    let fallbackUsed = false;
    if (state.need !== "All") {
      const exactNeed = baseFiltered.filter((p) => p.category === state.need);
      if (exactNeed.length > 0) {
        needFiltered = exactNeed;
      } else if (baseFiltered.length > 0) {
        needFiltered = baseFiltered;
        fallbackUsed = true;
      }
    }

    // Score efficiently (curated + custom analyzed first, plus top subset scoring)
    const scored = [...needFiltered].sort(
      (a, b) => getRecommendScore(b, state.need, state.budget) - getRecommendScore(a, state.need, state.budget)
    );

    const top2Ids = scored.slice(0, 2).map((p) => p.id);

    let displayList = scored;
    if (state.sortBy === "antutu-desc") {
      displayList = [...scored].sort((a, b) => getAntutuScore(b.processor, b.effectivePrice, b.antutuScore) - getAntutuScore(a.processor, a.effectivePrice, a.antutuScore));
    } else if (state.sortBy === "dxo-desc") {
      displayList = [...scored].sort((a, b) => getDxomarkRating(b).score - getDxomarkRating(a).score);
    } else if (state.sortBy === "price-asc") {
      displayList = [...scored].sort((a, b) => a.effectivePrice - b.effectivePrice);
    } else if (state.sortBy === "price-desc") {
      displayList = [...scored].sort((a, b) => b.effectivePrice - a.effectivePrice);
    } else if (state.sortBy === "clean-desc") {
      displayList = [...scored].sort((a, b) => b.cleanUIScore - a.cleanUIScore || a.effectivePrice - b.effectivePrice);
    }

    return {
      list: displayList,
      top2Ids,
      top2Phones: scored.slice(0, 2),
      fallbackUsed
    };
  }

  function populateBrandDropdown() {
    const current = state.brand;
    const counts = new Map();
    for (const p of allPhones) {
      counts.set(p.brand, (counts.get(p.brand) || 0) + 1);
    }

    const orderedBrands = [
      ...baseIndiaBrands.filter((b) => counts.has(b)),
      ...[...counts.keys()].filter((b) => !baseIndiaBrands.includes(b)).sort()
    ];

    brandSelect.innerHTML =
      `<option value="ALL">All Brands (${allPhones.length.toLocaleString("en-IN")})</option>` +
      orderedBrands
        .map((b) => `<option value="${escapeHtml(b)}">${escapeHtml(b)} (${counts.get(b)})</option>`)
        .join("");

    if (current !== "ALL" && counts.has(current)) {
      brandSelect.value = current;
    }
  }

  function renderAnalyzePrompt(filteredList) {
    const rawQuery = state.search.trim();
    if (rawQuery.length < 2) {
      analyzePromptSlot.classList.add("hidden");
      analyzePromptSlot.innerHTML = "";
      return;
    }

    const lowerQuery = rawQuery.toLowerCase();
    const hasExactVisibleMatch = filteredList.some((p) => p.name.toLowerCase() === lowerQuery);
    if (hasExactVisibleMatch) {
      analyzePromptSlot.classList.add("hidden");
      analyzePromptSlot.innerHTML = "";
      return;
    }

    analyzePromptSlot.classList.remove("hidden");
    analyzePromptSlot.innerHTML = `
      <div class="analyze-prompt-card">
        <div>
          <h3>🤖 Looking for "${escapeHtml(rawQuery)}"?</h3>
          <p>Run the Smart Trap &amp; TrueCost Engine to generate instant specs, estimated India street price, hidden trap warnings, and Amazon/Flipkart buy links.</p>
        </div>
        <button type="button" id="instant-analyze-btn" class="btn-analyze-instant">
          ⚡ Analyze '${escapeHtml(rawQuery)}' with AI Trap Detector
        </button>
      </div>
    `;

    const btn = document.getElementById("instant-analyze-btn");
    if (btn) {
      btn.addEventListener("click", () => runInstantAnalyze(rawQuery));
    }
  }

  function runInstantAnalyze(modelQuery) {
    const cleanName = modelQuery.trim();
    if (!cleanName) return;

    const existing = allPhones.find((p) => p.name.toLowerCase() === cleanName.toLowerCase());
    let targetPhone = existing;
    if (!targetPhone) {
      targetPhone = analyzePhoneModel({ name: cleanName }, { isAnalyzedCustom: true });
      addPhoneToCatalog(targetPhone, true);
      state.analyzedIds.add(targetPhone.id);
      populateBrandDropdown();
    } else {
      targetPhone.isAnalyzedCustom = true;
      state.analyzedIds.add(targetPhone.id);
    }

    // Ensure budget & filters allow the analyzed phone to appear immediately
    if (targetPhone.effectivePrice > state.budget) {
      setBudget(Math.min(MAX_BUDGET, Math.ceil(targetPhone.effectivePrice / 1000) * 1000));
    }
    state.brand = "ALL";
    brandSelect.value = "ALL";
    state.need = "All";
    needTabs.forEach((t) => {
      const active = t.dataset.need === "All";
      t.classList.toggle("active", active);
      t.setAttribute("aria-pressed", String(active));
    });
    state.sortBy = "recommended";
    sortSelect.value = "recommended";
    state.search = targetPhone.name;
    searchInput.value = targetPhone.name;
    state.visibleCount = PAGE_SIZE;

    renderCatalog();
    showToast(`Analyzed ${targetPhone.name}!`);
  }

  function countDetectedTraps(phone) {
    if (Array.isArray(phone?.traps)) return phone.traps.length;
    const t = String(phone?.hiddenTrap || "").toLowerCase();
    let count = 0;
    if (/no\s+(?:\w+\s+)?charger|charger sold separately/.test(t)) count += 1;
    if (/60hz|lcd display|not amoled/.test(t)) count += 1;
    if (/ufs\s*2\.2|rebranded|heats?\s*up|overpriced|steep .*jump|18w charging/.test(t)) count += 1;
    if (/bloatware|ads in|pushes.*ads|no ois|mono speaker|single.*speaker|gimmick/.test(t)) count += 1;
    if (count === 0 && phone?.buySignal === "Wait for Sale") count += 1;
    return count;
  }

  function getAdvisorScoreMeter(phone) {
    const explicit = phone?.score ?? phone?.advisorScore;
    let rawScore;
    if (explicit !== undefined && explicit !== null && Number.isFinite(Number(explicit))) {
      rawScore = Number(explicit);
    } else {
      rawScore = 82;
      const year =
        parseInt(phone?.launchYear || phone?.year || phone?.releaseYear, 10) ||
        detectLaunchYear(phone?.name, phone?.brand, "") ||
        2025;
      const age = Math.max(0, CURRENT_YEAR - year);
      if (age >= 3) rawScore -= 22;
      else if (age === 2) rawScore -= 8;

      const trapCount = countDetectedTraps(phone);
      rawScore -= 12 * trapCount;
    }

    const score = Math.max(25, Math.min(98, Math.round(rawScore)));
    if (score >= 75) {
      return { score, label: "Safe Buy", color: "#16A34A" };
    }
    if (score >= 55) {
      return { score, label: "Check Traps", color: "#EA580C" };
    }
    return { score, label: "High Risk", color: "#DC2626" };
  }

  function renderPhoneCard(phone, top2Ids) {
    const isTop = top2Ids.includes(phone.id);
    const topRank = top2Ids.indexOf(phone.id) + 1;
    const isAnalyzed = state.analyzedIds.has(phone.id) || phone.isAnalyzedCustom;
    const isCompared = state.compareIds.includes(phone.id);
    const buyClass = phone.buySignal === "Buy Now" ? "badge-buy-now" : "badge-wait-sale";
    const marketStatus = analyzePhoneMarketStatus(phone);
    const usedGoodVal = getSecondHandValuation(phone, "good");
    const advisorMeter = getAdvisorScoreMeter(phone);

    return `
      <article class="phone-card ${isTop ? "is-top-recommended" : ""}">
        <div class="phone-card-media">
          ${renderPhoneImgHtml(phone)}
        </div>

        <div class="card-badges">
          <div class="badge-row">
            ${isAnalyzed ? `<span class="badge badge-ai-analyzed">🤖 AI Analyzed</span>` : ""}
            ${isTop ? `<span class="badge badge-top-glow">⭐ Top Recommended #${topRank}</span>` : ""}
            <span class="badge badge-cat">${escapeHtml(phone.category)}</span>
            ${marketStatus.isDiscontinued ? `<span class="badge badge-discontinued">Discontinued (${marketStatus.year})</span>` : ""}
          </div>
          <span class="badge ${buyClass}">${escapeHtml(phone.buySignal)}</span>
        </div>

        <div class="card-title-row">
          <div>
            <div class="brand-label">${escapeHtml(phone.brand)} • ${marketStatus.year}</div>
            <h3 class="phone-title">${escapeHtml(phone.name)}</h3>
          </div>
          <div class="price-col">
            <div class="eff-price">${formatINR(phone.effectivePrice)}</div>
            <div class="mrp-strike">${formatINR(phone.mrp)}</div>
          </div>
        </div>

        <div class="metrics-strip">
          <span class="metric-tag badge-price-${marketStatus.priceStatus.type}">${escapeHtml(marketStatus.priceStatus.label)}</span>
          <span class="metric-tag fps">🎮 ${escapeHtml(phone.gamingFPS)}</span>
          <span class="metric-tag clean-ui">✨ Clean UI: ${phone.cleanUIScore}/10</span>
        </div>

        <div class="benchmark-strip">
          <div class="bench-box antutu">
            <div class="bench-top">
              <span class="bench-label">AnTuTu v10</span>
              <a href="https://nanoreview.net/en/phone-list/best-antutu" target="_blank" rel="noopener noreferrer" class="bench-verify" onclick="event.stopPropagation()">NanoReview ↗</a>
            </div>
            <div class="bench-val-row">
              <span class="bench-score">${formatAntutu(getAntutuScore(phone.processor, phone.effectivePrice, phone.antutuScore))}</span>
              <span class="bench-tier">${getAntutuTier(getAntutuScore(phone.processor, phone.effectivePrice, phone.antutuScore))}</span>
            </div>
          </div>
          <div class="bench-box dxo">
            <div class="bench-top">
              <span class="bench-label">DXOMARK Cam</span>
              <a href="https://www.dxomark.com/smartphones/" target="_blank" rel="noopener noreferrer" class="bench-verify" onclick="event.stopPropagation()">DXO ↗</a>
            </div>
            <div class="bench-val-row">
              <span class="bench-score">${getDxomarkRating(phone).score} pts</span>
              <span class="bench-tier">${escapeHtml(getDxomarkRating(phone).rank)}</span>
            </div>
          </div>
        </div>

        <div class="specs-box">
          <div class="spec-item"><span class="spec-k">Chip</span><span>${escapeHtml(phone.processor)}</span></div>
          <div class="spec-item"><span class="spec-k">Display</span><span>${escapeHtml(phone.display)}</span></div>
          <div class="spec-item"><span class="spec-k">Camera</span><span>${escapeHtml(phone.camera)}</span></div>
          <div class="spec-item"><span class="spec-k">Battery</span><span>${escapeHtml(phone.battery)}</span></div>
        </div>

        <div class="advisor-score-meter" aria-label="Advisor Score ${advisorMeter.score} out of 100, ${advisorMeter.label}">
          <div class="advisor-meter-head">
            <span class="advisor-meter-title">ADVISOR SCORE</span>
            <span class="advisor-meter-val" style="color:${advisorMeter.color}">${advisorMeter.score}/100 • ${advisorMeter.label}</span>
          </div>
          <div class="advisor-meter-track">
            <div class="advisor-meter-fill" style="width:${advisorMeter.score}%;background:${advisorMeter.color};"></div>
          </div>
        </div>

        <div class="pros-cons-grid">
          <div class="pc-col pros">
            <h4>Pros</h4>
            <ul>${phone.pros.map((p) => `<li>+ ${escapeHtml(p)}</li>`).join("")}</ul>
          </div>
          <div class="pc-col cons">
            <h4>Cons</h4>
            <ul>${phone.cons.map((c) => `<li>- ${escapeHtml(c)}</li>`).join("")}</ul>
          </div>
        </div>

        <div class="trap-alert-box" role="alert">
          <div>
            <span class="trap-badge-title">🚨 Hidden Trap Alert</span>
            <span class="trap-text">${escapeHtml(phone.hiddenTrap)}</span>
          </div>
        </div>

        <div class="used-market-strip">
          <span class="used-avg-badge">♻️ ${usedGoodVal.isDiscontinued ? "Fair 2026 Used" : "Used Avg"} (${usedGoodVal.launchYear}): ~${formatINR(usedGoodVal.avgPrice)}</span>
          <button type="button" class="btn-used-market" data-used-id="${phone.id}">
            Check Used Market &amp; Deals
          </button>
        </div>

        <div class="card-tools-row">
          <button type="button" class="btn-asli" data-asli-id="${phone.id}">
            🧮 TrueCost Calculator
          </button>
          <label class="compare-check-label ${isCompared ? "checked" : ""}">
            <input type="checkbox" data-compare-id="${phone.id}" ${isCompared ? "checked" : ""} />
            <span>Compare</span>
          </label>
        </div>

        ${renderBuyButtonsHtml(phone)}
      </article>
    `;
  }

  function renderCatalog() {
    const { list, top2Ids, top2Phones, fallbackUsed } = getFilteredPhones();
    resultsCountPill.textContent = `Showing ${list.length.toLocaleString("en-IN")} of ${allPhones.length.toLocaleString("en-IN")} phones`;

    if (top2Phones.length > 0) {
      const topNames = top2Phones
        .map((p, i) => `<strong>#${i + 1} ${escapeHtml(p.name)}</strong> (${formatINR(p.effectivePrice)})`)
        .join(" &amp; ");
      topRecommendedBanner.innerHTML = fallbackUsed
        ? `⚠️ No dedicated <strong>${escapeHtml(state.need)}</strong> phone under ${formatINR(state.budget)}. Showing best alternatives: ${topNames}`
        : `⭐ <strong>Top Recommended</strong> for <strong>${escapeHtml(state.need)}</strong> under ${formatINR(state.budget)}: ${topNames}`;
    } else {
      topRecommendedBanner.innerHTML = `No phones in catalog match under ${formatINR(state.budget)}. Use <strong>Analyze Any Phone</strong> below or widen your filters.`;
    }

    renderAnalyzePrompt(list);

    if (list.length === 0) {
      phonesGrid.innerHTML = `
        <div class="empty-state">
          <p>No pre-listed smartphones match "${escapeHtml(state.search)}" under ${formatINR(state.budget)}.</p>
          <button type="button" id="empty-reset-btn" class="btn-ghost" style="margin-top: 12px;">Reset Filters</button>
        </div>
      `;
      catalogPagination.innerHTML = "";
      const btn = document.getElementById("empty-reset-btn");
      if (btn) btn.addEventListener("click", resetFilters);
      return;
    }

    const slice = list.slice(0, state.visibleCount);
    phonesGrid.innerHTML = slice.map((p) => renderPhoneCard(p, top2Ids)).join("");

    const remaining = list.length - slice.length;
    if (remaining > 0) {
      const nextBatch = Math.min(PAGE_SIZE, remaining);
      catalogPagination.innerHTML = `
        <button type="button" id="load-more-btn" class="btn-load-more">
          Load ${nextBatch} More Phones (${remaining.toLocaleString("en-IN")} remaining)
        </button>
      `;
      const loadBtn = document.getElementById("load-more-btn");
      if (loadBtn) {
        loadBtn.addEventListener("click", () => {
          state.visibleCount += PAGE_SIZE;
          renderCatalog();
        });
      }
    } else {
      catalogPagination.innerHTML = list.length > PAGE_SIZE
        ? `<span class="catalog-hint">Showing all ${list.length.toLocaleString("en-IN")} matching models.</span>`
        : "";
    }
  }

  // =========================================================================
  // Battle Arena (Searchable Autocomplete + Analyze Any Unlisted Phone)
  // =========================================================================

  function findBattleSuggestions(queryText) {
    const q = queryText.trim().toLowerCase();
    if (!q) {
      return allPhones.filter((p) => p.isCurated).slice(0, 10);
    }

    const tokens = q.split(/\s+/).filter(Boolean);
    const matches = [];
    for (const p of allPhones) {
      let ok = true;
      for (const tok of tokens) {
        if (!p._searchHaystack.includes(tok)) {
          ok = false;
          break;
        }
      }
      if (ok) matches.push(p);
    }

    matches.sort((a, b) => {
      const aExact = a.name.toLowerCase() === q ? 1 : 0;
      const bExact = b.name.toLowerCase() === q ? 1 : 0;
      if (aExact !== bExact) return bExact - aExact;

      const aStarts = a.name.toLowerCase().startsWith(q) ? 1 : 0;
      const bStarts = b.name.toLowerCase().startsWith(q) ? 1 : 0;
      if (aStarts !== bStarts) return bStarts - aStarts;

      if (a.isCurated !== b.isCurated) return (b.isCurated ? 1 : 0) - (a.isCurated ? 1 : 0);
      return b.effectivePrice - a.effectivePrice;
    });

    return matches.slice(0, 10);
  }

  function selectOrAnalyzeForBattle(slotIndex, rawNameOrId, isExplicitId = false) {
    let chosen = null;
    if (isExplicitId) {
      chosen = phoneById.get(Number(rawNameOrId)) || null;
    } else {
      const cleanName = String(rawNameOrId || "").trim();
      if (!cleanName) return;

      chosen = allPhones.find((p) => p.name.toLowerCase() === cleanName.toLowerCase()) || null;
      if (!chosen) {
        chosen = analyzePhoneModel({ name: cleanName }, { isAnalyzedCustom: true });
        addPhoneToCatalog(chosen, true);
        state.analyzedIds.add(chosen.id);
        populateBrandDropdown();
        showToast(`Analyzed & loaded ${chosen.name}!`);
      }
    }

    if (!chosen) return;
    state.compareIds[slotIndex] = chosen.id;
    renderCatalog();
    renderBattle();
  }

  function renderBattleDropdown(slotIndex, queryText, dropdownEl) {
    const cleanQuery = queryText.trim();
    const suggestions = findBattleSuggestions(cleanQuery);
    const hasExact = cleanQuery.length > 0 && suggestions.some((p) => p.name.toLowerCase() === cleanQuery.toLowerCase());

    let html = "";
    if (cleanQuery.length >= 2 && !hasExact) {
      html += `
        <button type="button" class="battle-ac-item battle-ac-analyze" data-ac-analyze="${escapeHtml(cleanQuery)}" role="option">
          <span class="ac-name">⚡ Analyze &amp; Select "${escapeHtml(cleanQuery)}"</span>
          <span class="ac-meta">Smart Trap Engine</span>
        </button>
      `;
    }

    if (suggestions.length === 0 && cleanQuery.length < 2) {
      html += `<div class="battle-ac-item"><span class="ac-meta">Type any phone model name...</span></div>`;
    } else {
      html += suggestions
        .map(
          (p) => `
            <button type="button" class="battle-ac-item" data-ac-id="${p.id}" role="option">
              <span class="ac-name">${escapeHtml(p.name)}</span>
              <span class="ac-meta">${escapeHtml(p.brand)} • <span class="ac-price">${formatINR(p.effectivePrice)}</span></span>
            </button>
          `
        )
        .join("");
    }

    dropdownEl.innerHTML = html;
    dropdownEl.classList.remove("hidden");
  }

  function setupBattleAutocomplete(slotIndex, inputEl, dropdownEl) {
    let activeIdx = -1;

    const closeDropdown = () => {
      dropdownEl.classList.add("hidden");
      activeIdx = -1;
    };

    inputEl.addEventListener("focus", () => {
      inputEl.select();
      renderBattleDropdown(slotIndex, "", dropdownEl);
    });

    inputEl.addEventListener("input", () => {
      activeIdx = -1;
      renderBattleDropdown(slotIndex, inputEl.value, dropdownEl);
    });

    inputEl.addEventListener("keydown", (e) => {
      const items = Array.from(dropdownEl.querySelectorAll(".battle-ac-item[data-ac-id], .battle-ac-item[data-ac-analyze]"));

      if (e.key === "ArrowDown" && items.length > 0) {
        e.preventDefault();
        activeIdx = (activeIdx + 1) % items.length;
        items.forEach((el, i) => el.classList.toggle("active", i === activeIdx));
      } else if (e.key === "ArrowUp" && items.length > 0) {
        e.preventDefault();
        activeIdx = (activeIdx - 1 + items.length) % items.length;
        items.forEach((el, i) => el.classList.toggle("active", i === activeIdx));
      } else if (e.key === "Escape") {
        closeDropdown();
        renderBattle();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (activeIdx >= 0 && items[activeIdx]) {
          items[activeIdx].click();
          return;
        }
        const raw = inputEl.value.trim();
        if (!raw) return;
        const exact = allPhones.find((p) => p.name.toLowerCase() === raw.toLowerCase());
        if (exact) {
          selectOrAnalyzeForBattle(slotIndex, exact.id, true);
        } else {
          selectOrAnalyzeForBattle(slotIndex, raw, false);
        }
        closeDropdown();
      }
    });

    dropdownEl.addEventListener("mousedown", (e) => {
      // Prevent blur before click completes
      e.preventDefault();
    });

    dropdownEl.addEventListener("click", (e) => {
      const analyzeBtn = e.target.closest("[data-ac-analyze]");
      if (analyzeBtn) {
        selectOrAnalyzeForBattle(slotIndex, analyzeBtn.dataset.acAnalyze, false);
        closeDropdown();
        inputEl.blur();
        return;
      }
      const itemBtn = e.target.closest("[data-ac-id]");
      if (itemBtn) {
        selectOrAnalyzeForBattle(slotIndex, itemBtn.dataset.acId, true);
        closeDropdown();
        inputEl.blur();
      }
    });

    inputEl.addEventListener("blur", () => {
      setTimeout(() => {
        closeDropdown();
        const currentPhone = phoneById.get(state.compareIds[slotIndex]);
        if (currentPhone && document.activeElement !== inputEl) {
          inputEl.value = currentPhone.name;
        }
      }, 150);
    });
  }

  function buildVerdictSummary(phoneA, phoneB) {
    const gA = getGamingPower(phoneA);
    const gB = getGamingPower(phoneB);
    const cA = getCameraPower(phoneA);
    const cB = getCameraPower(phoneB);
    const antutuA = getAntutuScore(phoneA.processor, phoneA.effectivePrice, phoneA.antutuScore);
    const antutuB = getAntutuScore(phoneB.processor, phoneB.effectivePrice, phoneB.antutuScore);
    const dxoA = getDxomarkRating(phoneA);
    const dxoB = getDxomarkRating(phoneB);

    const gamingWinner = gA === gB
      ? (antutuA === antutuB ? null : antutuA > antutuB ? phoneA : phoneB)
      : gA > gB ? phoneA : phoneB;
    const cameraWinner = dxoA.score !== dxoB.score
      ? (dxoA.score > dxoB.score ? phoneA : phoneB)
      : (cA === cB ? null : cA > cB ? phoneA : phoneB);
    const uiWinner =
      phoneA.cleanUIScore === phoneB.cleanUIScore
        ? null
        : phoneA.cleanUIScore > phoneB.cleanUIScore
          ? phoneA
          : phoneB;

    return {
      antutuA,
      antutuB,
      dxoA,
      dxoB,
      gamingWinner,
      gamingText: gamingWinner
        ? `${gamingWinner.name} (AnTuTu ${formatAntutu(gamingWinner === phoneA ? antutuA : antutuB)}, ${gamingWinner.gamingFPS})`
        : `Tie — both offer comparable gaming (${phoneA.gamingFPS})`,
      cameraWinner,
      cameraText: cameraWinner
        ? `${cameraWinner.name} (DXO ${(cameraWinner === phoneA ? dxoA : dxoB).score} pts • ${cameraWinner.camera})`
        : `Tie — similar camera capability (DXO ${dxoA.score} pts)`,
      uiWinner,
      uiText: uiWinner
        ? `${uiWinner.name} (${uiWinner.cleanUIScore}/10 Clean UI vs ${(uiWinner === phoneA ? phoneB : phoneA).cleanUIScore}/10)`
        : `Tie (${phoneA.cleanUIScore}/10 Clean UI score)`
    };
  }

  function renderBattle() {
    const phoneA = phoneById.get(state.compareIds[0]) || allPhones[0];
    const phoneB = phoneById.get(state.compareIds[1]) || allPhones[1];
    if (!phoneA || !phoneB) return;

    if (document.activeElement !== battleSearchA) {
      battleSearchA.value = phoneA.name;
    }
    if (document.activeElement !== battleSearchB) {
      battleSearchB.value = phoneB.name;
    }

    quickPickPills.forEach((pill) => {
      const slot = Number(pill.dataset.slot);
      const targetName = (pill.dataset.phone || "").toLowerCase();
      const activeName = (slot === 0 ? phoneA.name : phoneB.name).toLowerCase();
      pill.classList.toggle("active", targetName === activeName);
    });

    compareBadgeCount.textContent = String(new Set([phoneA.id, phoneB.id]).size);

    thPhoneA.innerHTML = `
      <div class="battle-th-phone">
        <div class="phone-thumb-box">${renderPhoneImgHtml(phoneA, { compact: true, className: "phone-thumb-img" })}</div>
        <div>
          <div>${escapeHtml(phoneA.name)}</div>
          <small style="color:var(--emerald);font-weight:700;">${formatINR(phoneA.effectivePrice)}</small>
        </div>
      </div>
    `;
    thPhoneB.innerHTML = `
      <div class="battle-th-phone">
        <div class="phone-thumb-box">${renderPhoneImgHtml(phoneB, { compact: true, className: "phone-thumb-img" })}</div>
        <div>
          <div>${escapeHtml(phoneB.name)}</div>
          <small style="color:var(--emerald);font-weight:700;">${formatINR(phoneB.effectivePrice)}</small>
        </div>
      </div>
    `;

    if (phoneA.id === phoneB.id) {
      battleVerdictBanner.innerHTML = `
        <h3>Plain-English Verdict</h3>
        <p style="font-size:0.88rem;color:var(--muted);">Select two different phones via the dropdowns or <strong>Compare</strong> checkboxes to see Gaming, Camera, and Clean UI winners.</p>
      `;
    } else {
      const verdict = buildVerdictSummary(phoneA, phoneB);
      const priceDiff = Math.abs(phoneA.effectivePrice - phoneB.effectivePrice);
      const cheaper = phoneA.effectivePrice <= phoneB.effectivePrice ? phoneA : phoneB;
      const priceNote =
        priceDiff === 0
          ? `Both share the exact same effective price (${formatINR(phoneA.effectivePrice)}).`
          : `${cheaper.name} is ${formatINR(priceDiff)} cheaper after bank offers.`;

      battleVerdictBanner.innerHTML = `
        <h3>⚖️ Plain-English Verdict: ${escapeHtml(phoneA.name)} vs ${escapeHtml(phoneB.name)}</h3>
        <div class="verdict-cards">
          <div class="verdict-mini">
            <div class="verdict-mini-label">🎮 Gaming Winner</div>
            <div class="verdict-mini-win">${escapeHtml(verdict.gamingWinner ? verdict.gamingWinner.name : "Tie")}</div>
            <div class="verdict-mini-desc">${escapeHtml(verdict.gamingText)}</div>
          </div>
          <div class="verdict-mini">
            <div class="verdict-mini-label">📸 Camera Winner</div>
            <div class="verdict-mini-win">${escapeHtml(verdict.cameraWinner ? verdict.cameraWinner.name : "Tie")}</div>
            <div class="verdict-mini-desc">${escapeHtml(verdict.cameraText)}</div>
          </div>
          <div class="verdict-mini">
            <div class="verdict-mini-label">✨ Clean UI Winner</div>
            <div class="verdict-mini-win">${escapeHtml(verdict.uiWinner ? verdict.uiWinner.name : "Tie")}</div>
            <div class="verdict-mini-desc">${escapeHtml(verdict.uiText)}</div>
          </div>
        </div>
        <p style="margin-top:10px;font-size:0.83rem;color:var(--muted);"><strong>Price Check:</strong> ${escapeHtml(priceNote)}</p>
      `;
    }

    const antutuA = getAntutuScore(phoneA.processor, phoneA.effectivePrice, phoneA.antutuScore);
    const antutuB = getAntutuScore(phoneB.processor, phoneB.effectivePrice, phoneB.antutuScore);
    const dxoA = getDxomarkRating(phoneA);
    const dxoB = getDxomarkRating(phoneB);
    const marketA = analyzePhoneMarketStatus(phoneA);
    const marketB = analyzePhoneMarketStatus(phoneB);

    const rows = [
      {
        label: "Effective Price",
        a: `<strong class="eff-price" style="font-size:1rem;">${formatINR(phoneA.effectivePrice)}</strong> <span class="mrp-strike">${formatINR(phoneA.mrp)}</span>`,
        b: `<strong class="eff-price" style="font-size:1rem;">${formatINR(phoneB.effectivePrice)}</strong> <span class="mrp-strike">${formatINR(phoneB.mrp)}</span>`
      },
      {
        label: "2026 Market & Deal Check",
        a: `${marketA.isDiscontinued ? `<span class="badge badge-discontinued">Discontinued (${marketA.year})</span>` : `Active (${marketA.year})`} • <span class="badge badge-price-${marketA.priceStatus.type}">${escapeHtml(marketA.priceStatus.label)}</span>`,
        b: `${marketB.isDiscontinued ? `<span class="badge badge-discontinued">Discontinued (${marketB.year})</span>` : `Active (${marketB.year})`} • <span class="badge badge-price-${marketB.priceStatus.type}">${escapeHtml(marketB.priceStatus.label)}</span>`
      },
      { label: "Brand & Category", a: `${escapeHtml(phoneA.brand)} • ${escapeHtml(phoneA.category)}`, b: `${escapeHtml(phoneB.brand)} • ${escapeHtml(phoneB.category)}` },
      { label: "Buy Signal", a: escapeHtml(phoneA.buySignal), b: escapeHtml(phoneB.buySignal) },
      {
        label: `AnTuTu v10 (<a href="https://nanoreview.net/en/phone-list/best-antutu" target="_blank" rel="noopener noreferrer" class="bench-verify">Verify ↗</a>)`,
        a: `<span class="${antutuA >= antutuB ? "battle-win-cell" : ""}">${formatAntutu(antutuA)} • ${getAntutuTier(antutuA)}</span>`,
        b: `<span class="${antutuB >= antutuA ? "battle-win-cell" : ""}">${formatAntutu(antutuB)} • ${getAntutuTier(antutuB)}</span>`
      },
      {
        label: `DXOMARK Cam (<a href="https://www.dxomark.com/smartphones/" target="_blank" rel="noopener noreferrer" class="bench-verify">Verify ↗</a>)`,
        a: `<span class="${dxoA.score >= dxoB.score ? "battle-win-cell" : ""}">${dxoA.score} pts • ${escapeHtml(dxoA.rank)}</span>`,
        b: `<span class="${dxoB.score >= dxoA.score ? "battle-win-cell" : ""}">${dxoB.score} pts • ${escapeHtml(dxoB.rank)}</span>`
      },
      { label: "Processor", a: escapeHtml(phoneA.processor), b: escapeHtml(phoneB.processor) },
      { label: "Display", a: escapeHtml(phoneA.display), b: escapeHtml(phoneB.display) },
      { label: "Camera", a: escapeHtml(phoneA.camera), b: escapeHtml(phoneB.camera) },
      { label: "Battery", a: escapeHtml(phoneA.battery), b: escapeHtml(phoneB.battery) },
      { label: "Gaming FPS", a: escapeHtml(phoneA.gamingFPS), b: escapeHtml(phoneB.gamingFPS) },
      {
        label: "Clean UI Score",
        a: `<span class="${phoneA.cleanUIScore >= phoneB.cleanUIScore ? "battle-win-cell" : ""}">${phoneA.cleanUIScore}/10</span>`,
        b: `<span class="${phoneB.cleanUIScore >= phoneA.cleanUIScore ? "battle-win-cell" : ""}">${phoneB.cleanUIScore}/10</span>`
      },
      {
        label: "Pros",
        a: phoneA.pros.map((p) => `+ ${escapeHtml(p)}`).join("<br>"),
        b: phoneB.pros.map((p) => `+ ${escapeHtml(p)}`).join("<br>")
      },
      {
        label: "Cons",
        a: phoneA.cons.map((c) => `- ${escapeHtml(c)}`).join("<br>"),
        b: phoneB.cons.map((c) => `- ${escapeHtml(c)}`).join("<br>")
      },
      {
        label: "🚨 Hidden Trap",
        a: `<span style="color:var(--trap-inline, #fca5a5);font-weight:600;">${escapeHtml(phoneA.hiddenTrap)}</span>`,
        b: `<span style="color:var(--trap-inline, #fca5a5);font-weight:600;">${escapeHtml(phoneB.hiddenTrap)}</span>`
      },
      {
        label: "Buy Online",
        a: renderBuyButtonsHtml(phoneA, true),
        b: renderBuyButtonsHtml(phoneB, true)
      }
    ];

    battleTableBody.innerHTML = rows
      .map((r) => `<tr><td>${r.label}</td><td>${r.a}</td><td>${r.b}</td></tr>`)
      .join("");
  }

  function copyWhatsAppVerdict() {
    const phoneA = phoneById.get(state.compareIds[0]) || allPhones[0];
    const phoneB = phoneById.get(state.compareIds[1]) || allPhones[1];
    const verdict = buildVerdictSummary(phoneA, phoneB);

    const summary = [
      `📱 *SmartPhone Battle: ${phoneA.name} vs ${phoneB.name}*`,
      `• *${phoneA.name}*: ${formatINR(phoneA.effectivePrice)} | AnTuTu: ${formatAntutu(verdict.antutuA)} | DXO: ${verdict.dxoA.score} | Clean UI: ${phoneA.cleanUIScore}/10 (${phoneA.buySignal})`,
      `• *${phoneB.name}*: ${formatINR(phoneB.effectivePrice)} | AnTuTu: ${formatAntutu(verdict.antutuB)} | DXO: ${verdict.dxoB.score} | Clean UI: ${phoneB.cleanUIScore}/10 (${phoneB.buySignal})`,
      ``,
      `🏆 *Verdict*`,
      `🎮 Gaming Winner: ${verdict.gamingWinner ? verdict.gamingWinner.name : "Tie"}`,
      `📸 Camera Winner: ${verdict.cameraWinner ? verdict.cameraWinner.name : "Tie"}`,
      `✨ Clean UI Winner: ${verdict.uiWinner ? verdict.uiWinner.name : "Tie"}`,
      ``,
      `🚨 *Hidden Traps to Watch*`,
      `• ${phoneA.name}: ${phoneA.hiddenTrap}`,
      `• ${phoneB.name}: ${phoneB.hiddenTrap}`
    ].join("\n");

    const onSuccess = () => showToast("Copied!");
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(summary).then(onSuccess).catch(() => fallbackCopy(summary, onSuccess));
    } else {
      fallbackCopy(summary, onSuccess);
    }
  }

  function fallbackCopy(text, onSuccess) {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try {
      document.execCommand("copy");
      onSuccess();
    } catch {
      showToast("Copy blocked by browser");
    }
    document.body.removeChild(ta);
  }

  // =========================================================================
  // TrueCost / Asli Kharcha Calculator Modal
  // =========================================================================

  function openAsliModal(phoneId) {
    const phone = phoneById.get(Number(phoneId));
    if (!phone) return;
    state.modalPhoneId = phone.id;

    if (modalPhoneThumb) {
      modalPhoneThumb.innerHTML = renderPhoneImgHtml(phone, { compact: true, className: "phone-thumb-img" });
    }
    modalPhoneName.textContent = phone.name;
    modalMrp.textContent = formatINR(phone.mrp);
    modalBasePrice.textContent = formatINR(phone.effectivePrice);
    if (exchangeOfferInput) exchangeOfferInput.value = "";
    const buyLinks = getBuyLinks(phone.name, phone.amazonUrl, phone.flipkartUrl);
    modalAmazonLink.href = buyLinks.amazonUrl;
    modalFlipkartLink.href = buyLinks.flipkartUrl;

    modalTrapReminder.innerHTML = `
      <div>
        <span class="trap-badge-title">🚨 Hidden Trap</span>
        <span class="trap-text">${escapeHtml(phone.hiddenTrap)}</span>
      </div>
    `;

    updateAsliCalculation();
    asliModal.classList.remove("hidden");
  }

  function updateAsliCalculation() {
    const phone = phoneById.get(state.modalPhoneId);
    if (!phone) return;

    const rawExchange = parseFloat(exchangeOfferInput ? exchangeOfferInput.value : 0);
    const exchangeValue = Number.isFinite(rawExchange) && rawExchange > 0 ? Math.round(rawExchange) : 0;
    const needsCharger = hasNoChargerTrap(phone);
    const chargerCost = needsCharger ? 1900 : 0;

    modalExchangeVal.textContent = `-${formatINR(exchangeValue)}`;

    if (needsCharger) {
      modalChargerRow.classList.add("has-cost");
      modalChargerNote.textContent = "Hidden trap detected: No charger in box (+₹1,900 auto-added)";
      modalChargerCost.textContent = "+₹1,900";
      modalChargerCost.classList.add("charger-cost-add");
    } else {
      modalChargerRow.classList.remove("has-cost");
      modalChargerNote.textContent = "Charger included in retail box (₹0 extra)";
      modalChargerCost.textContent = "+₹0";
      modalChargerCost.classList.remove("charger-cost-add");
    }

    const finalPayable = Math.max(0, phone.effectivePrice - exchangeValue + chargerCost);
    modalFinalPrice.textContent = formatINR(finalPayable);
  }

  function closeAsliModal() {
    asliModal.classList.add("hidden");
    state.modalPhoneId = null;
  }

  // =========================================================================
  // Second-Hand & Refurbished Market Hub (Valuation + Trusted Sources + Traps)
  // =========================================================================

  function analyzePhoneMarketStatus(phone) {
    const year =
      parseInt(phone.launchYear || phone.year || phone.releaseYear, 10) ||
      detectLaunchYear(phone.name, phone.brand, "") ||
      2025;
    const age = Math.max(0, CURRENT_YEAR - year);

    const isApple = (phone.brand || "").toLowerCase().includes("apple");
    const isDiscontinued = isApple ? age >= 4 : age >= 3;

    const price = parseFloat(phone.effectivePrice || phone.price) || 0;
    const mrp = parseFloat(phone.mrp || phone.launchPrice) || (price * 1.15);
    const ratio = mrp > 0 ? price / mrp : 1;

    let priceStatus = { label: "Mid • Fair Price", type: "mid" };
    if (ratio <= 0.80) {
      priceStatus = { label: "Low • Great Deal", type: "low" };
    } else if (ratio >= 0.96 || (age >= 2 && ratio >= 0.88)) {
      priceStatus = { label: "High • Overpriced", type: "high" };
    }

    return { year, age, isDiscontinued, priceStatus };
  }

  function getSecondHandValuation(phone, condition = "good") {
    const brand = (phone.brand || "").trim();
    const market = analyzePhoneMarketStatus(phone);
    const launchYear = market.year;
    const ageYears = market.age;
    const isDiscontinued = market.isDiscontinued;

    let rates;
    let ageDecayTable;
    if (brand === "Apple") {
      rates = { superb: 0.68, good: 0.58, fair: 0.46 };
      ageDecayTable = [1.0, 0.94, 0.86, 0.72, 0.62, 0.52, 0.44, 0.36, 0.30];
    } else if (["Samsung", "OnePlus", "Google"].includes(brand)) {
      rates = { superb: 0.60, good: 0.50, fair: 0.40 };
      ageDecayTable = [1.0, 0.90, 0.80, 0.64, 0.52, 0.42, 0.34, 0.28, 0.23];
    } else {
      rates = { superb: 0.54, good: 0.44, fair: 0.35 };
      ageDecayTable = [0.98, 0.86, 0.74, 0.58, 0.46, 0.36, 0.28, 0.22, 0.18];
    }

    const baseRate = rates[condition] ?? rates.good;
    const ageFactor = ageDecayTable[Math.min(ageYears, ageDecayTable.length - 1)];
    const effectiveRate = baseRate * ageFactor;

    // Active models (>=2024) depreciate from current street effectivePrice;
    // Discontinued models (<=2023) depreciate from original Launch MRP.
    const refPrice = isDiscontinued
      ? Math.max(3000, Number(phone.mrp) || Number(phone.effectivePrice) || 15000)
      : Math.max(3000, Number(phone.effectivePrice) || 15000);
    const roundStep = refPrice >= 40000 ? 500 : 100;
    const roundVal = (n) => Math.max(2000, Math.round(n / roundStep) * roundStep);

    const avgPrice = roundVal(refPrice * effectiveRate);
    const minPrice = roundVal(avgPrice * 0.93);
    const maxPrice = roundVal(avgPrice * 1.07);
    const overpricedThreshold = isDiscontinued
      ? roundVal(maxPrice * 1.1)
      : Math.min(roundVal(refPrice * 0.92), roundVal(maxPrice * 1.1));

    const savingsMin = isDiscontinued ? 0 : Math.max(0, refPrice - maxPrice);
    const savingsMax = isDiscontinued ? 0 : Math.max(0, refPrice - minPrice);

    return {
      condition,
      launchYear,
      ageYears,
      isDiscontinued,
      retentionPct: Math.round(effectiveRate * 100),
      avgPrice,
      minPrice,
      maxPrice,
      rangeText: `${formatINR(minPrice)} – ${formatINR(maxPrice)}`,
      overpricedThreshold,
      savingsMin,
      savingsMax
    };
  }

  function sanitizeUsedSearchName(phoneName) {
    return String(phoneName || "")
      .replace(/\(\s*(?:\d+\s*GB\s*\/\s*)?\d+\s*(?:GB|TB)\s*\)/gi, " ")
      .replace(/\(\s*Value Pick\s*\)/gi, " ")
      .replace(/\+/g, " Plus ")
      .replace(/[^a-zA-Z0-9\s-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Smartphone";
  }

  function getSecondHandSources(phoneName) {
    const cleanPhoneName = sanitizeUsedSearchName(phoneName);
    return {
      cashify: `https://www.cashify.in/buy-refurbished-mobile-phones?search=${encodeURIComponent(cleanPhoneName)}`,
      amazonRenewed: `https://www.amazon.in/s?k=${encodeURIComponent(`${cleanPhoneName} renewed`)}`,
      flipkartRefurbished: `https://www.flipkart.com/search?q=${encodeURIComponent(`${cleanPhoneName} refurbished`)}`,
      olxIndia: `https://www.google.com/search?q=${encodeURIComponent(cleanPhoneName + ' second hand olx india')}`
    };
  }

  function getSecondHandTrapChecklist(phone) {
    const brand = (phone.brand || "").toLowerCase();
    const nameDisp = `${phone.name} ${phone.display}`.toLowerCase();
    const checks = [
      "Dial *#06# to verify IMEI matches the box & original GST invoice, and run a free Sanchar Saathi (CEIR) stolen-device check.",
      "Test touch sensitivity across all corners, speaker loudness, mic clarity on a call, and charging port wiggle."
    ];

    if (brand === "apple") {
      checks.push("Check Settings > Battery Health (avoid <84% unless priced ₹4,000+ lower for an official battery swap).");
      checks.push("Verify True Tone & Face ID (or side Touch ID on iPhone Duo) plus Settings > General > About for any 'Unknown Part' display/camera alert.");
      checks.push("Confirm Find My iPhone / iCloud Activation Lock is completely signed out before paying.");
    } else {
      checks.push("Open a pure white & pure grey image at low and max brightness to spot AMOLED green/pink lines, tint, or keyboard burn-in.");
      checks.push("Test the in-display/side fingerprint sensor 5 times—replacement third-party screens often break optical fingerprint calibration.");
    }

    if (/fold|flip|duo|razr/i.test(nameDisp)) {
      checks.push("Open and close the hinge slowly to feel for grit/crunching, and inspect the inner folding crease for hairline cracks or peeling film.");
    }
    if (hasNoChargerTrap(phone)) {
      checks.push("Verify whether the seller includes an original PD/PPS charger—if missing, deduct ~₹1,500–₹1,900 from your offer.");
    }
    checks.push(`Model-specific watchout: ${phone.hiddenTrap}`);
    return checks;
  }

  function openUsedModal(phoneId) {
    const phone = phoneById.get(Number(phoneId));
    if (!phone) return;
    state.usedModalPhoneId = phone.id;
    state.usedCondition = "good";

    const initialVal = getSecondHandValuation(phone, "good");
    const marketStatus = analyzePhoneMarketStatus(phone);
    if (usedModalThumb) {
      usedModalThumb.innerHTML = renderPhoneImgHtml(phone, { compact: true, className: "phone-thumb-img" });
    }
    usedModalPhoneName.textContent = phone.name;
    if (initialVal.isDiscontinued) {
      usedModalNewRef.innerHTML = `<strong>New Price (2026): Discontinued</strong> • Launch MRP (~${formatINR(phone.mrp)} in ${initialVal.launchYear})`;
    } else {
      const ageLabel = initialVal.ageYears === 0
        ? "2026 Latest Release"
        : `${initialVal.launchYear} Model (${initialVal.ageYears} yr${initialVal.ageYears > 1 ? "s" : ""} old)`;
      usedModalNewRef.innerHTML = `<strong>New Price (2026): ${formatINR(phone.effectivePrice)}</strong> • MRP ${formatINR(phone.mrp)} • ${ageLabel} • <span class="badge badge-price-${marketStatus.priceStatus.type}">${escapeHtml(marketStatus.priceStatus.label)}</span>`;
    }

    const sources = getSecondHandSources(phone.name);
    [
      [usedLinkCashify, sources.cashify],
      [usedLinkAmazon, sources.amazonRenewed],
      [usedLinkFlipkart, sources.flipkartRefurbished],
      [usedLinkOlx, sources.olxIndia]
    ].forEach(([el, href]) => {
      el.href = href;
      el.target = "_blank";
      el.rel = "noopener noreferrer";
    });

    const checklist = getSecondHandTrapChecklist(phone);
    usedChecklistItems.innerHTML = checklist
      .map((item) => `<li><label><input type="checkbox" /><span>${escapeHtml(item)}</span></label></li>`)
      .join("");

    updateUsedModalView();
    usedModal.classList.remove("hidden");
  }

  function updateUsedModalView() {
    const phone = phoneById.get(state.usedModalPhoneId);
    if (!phone) return;

    usedConditionTabs.querySelectorAll(".cond-btn").forEach((btn) => {
      const active = btn.dataset.condition === state.usedCondition;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
    });

    const val = getSecondHandValuation(phone, state.usedCondition);
    if (val.isDiscontinued) {
      usedValLabel.innerHTML = `Fair 2026 Used Price (<span id="used-retention-pct">${val.retentionPct}%</span> of launch MRP)`;
      usedSavingsBadge.classList.add("hidden");
      usedSavingsBadge.textContent = "";
    } else {
      usedValLabel.innerHTML = `Fair 2026 Used Price (<span id="used-retention-pct">${val.retentionPct}%</span> retention)`;
      usedSavingsBadge.classList.remove("hidden");
      usedSavingsBadge.textContent = `💰 Save ${formatINR(val.savingsMin)}–${formatINR(val.savingsMax)} vs New`;
    }
    usedPriceRange.textContent = val.rangeText;
    usedOverpricedCap.textContent = formatINR(val.overpricedThreshold);
  }

  function closeUsedModal() {
    usedModal.classList.add("hidden");
    state.usedModalPhoneId = null;
  }

  // =========================================================================
  // Goodphone AI (Conversational Memory + 5-Intent NLU Engine)
  // =========================================================================

  const advisorMemory = {
    chatHistory: [],
    lastDiscussedPhones: []
  };

  const TECH_EXPLAINERS = [
    {
      keys: ["ufs 2.2", "ufs 3.1", "ufs 4.0", "ufs"],
      title: "UFS 2.2 vs UFS 3.1 vs UFS 4.0 Storage Speed",
      body: "<strong>UFS</strong> is your phone's flash storage speed (like SSD vs old HDD). <strong>UFS 2.2</strong> (~500 MB/s) is fine under ₹15k, but above ₹20k it's a major cost-cutting trap: large BGMI/COD updates, 4K video saving, and gallery scrolling start lagging noticeably after 1.5–2 years. <strong>UFS 3.1</strong> (~1,800 MB/s) and <strong>UFS 4.0</strong> (~4,000 MB/s) keep phones snappy long-term.",
      followUps: ["Best gaming phone under ₹30k", "Compare OnePlus 13 vs iQOO 13"]
    },
    {
      keys: ["ois", "eis", "optical image stabilization"],
      title: "What is OIS (Optical Image Stabilization)?",
      body: "<strong>OIS</strong> physically moves the camera lens/sensor to cancel hand shake. Without OIS above ₹18,000, night photos turn blurry and walking 4K videos look jittery. Always avoid '108MP/200MP without OIS' marketing traps—a real <strong>50MP sensor with OIS</strong> beats a shaky 108MP lens every time.",
      followUps: ["Best camera phone under ₹45k", "Full specs & traps of iPhone 16"]
    },
    {
      keys: ["amoled", "lcd", "ips", "ltpo", "poled", "refresh rate", "60hz", "120hz"],
      title: "AMOLED vs LCD & LTPO (60Hz vs 120Hz)",
      body: "<strong>AMOLED/pOLED</strong> turns off pixels for true blacks, punchy colors, and better outdoor brightness, while <strong>IPS LCD</strong> looks washed out at angles. Above ₹15k, avoid LCD. <strong>120Hz</strong> makes scrolling twice as smooth as <strong>60Hz</strong>, and <strong>LTPO AMOLED</strong> drops down to 1Hz when reading to save battery. Paying ₹50k+ for a 60Hz screen (like older base iPhones) is a classic trap.",
      followUps: ["Full specs & traps of iPhone 16", "Best all-rounder under ₹40k"]
    },
    {
      keys: ["charger trap", "no charger", "adapter", "charging"],
      title: "The 'No Charger in Box' Hidden Trap",
      body: "Brands like <strong>Apple, Samsung, Google, and Nothing</strong> omit the power brick from retail boxes. Buying an official 25W–45W PD/PPS charger adds <strong>₹1,500–₹2,500</strong> to your real bill. Our <strong>TrueCost Calculator</strong> automatically adds +₹1,900 whenever a phone lacks an in-box charger.",
      followUps: ["Does iPhone 16 come with a charger?", "Best phone under ₹25k with charger"]
    },
    {
      keys: ["green line", "display line"],
      title: "AMOLED Green Line Issue Explained",
      body: "Vertical green/pink lines occur on certain older AMOLED panels due to heat + voltage spikes (especially during OS updates while charging). OnePlus now offers lifetime screen replacement on affected Indian models, while newer LTPO/BOE/M14 panels have lower failure rates. Avoid updating your phone while fast-charging in hot weather.",
      followUps: ["Compare OnePlus 12R vs iQOO Neo 9 Pro", "Best phone under ₹40k"]
    },
    {
      keys: ["snapdragon", "dimensity", "exynos", "tensor", "processor", "chipset", "nm"],
      title: "Mobile Processors: Snapdragon vs Dimensity vs Tensor vs Exynos",
      body: "<strong>Snapdragon 8-series & Apple A-series</strong> lead in sustained gaming optimization and thermal stability. <strong>MediaTek Dimensity 8300/8400/9400/9500</strong> match Snapdragon performance at lower prices. <strong>Google Tensor</strong> excels at AI & camera HDR but heats faster in 3D games. <strong>Exynos</strong> mid-range chips lag behind rivals in gaming FPS.",
      followUps: ["Best gaming phone under ₹30k", "Best camera phone under ₹45k"]
    }
  ];

  function cleanModelPhrase(phrase) {
    return String(phrase || "")
      .replace(/^(?:the|a|an|this|that)\s+/i, "")
      .replace(/^(?:tell me about|specs of|full specs of|full specs & traps of|full specs and traps of|review of|details of|info on|about|check|analyze|compare)\s+/i, "")
      .replace(/[?!.]+$/g, "")
      .trim();
  }

  function resolvePhoneMention(rawPhrase) {
    const cleaned = cleanModelPhrase(rawPhrase);
    if (!cleaned || cleaned.length < 2) return null;
    const q = cleaned.toLowerCase();

    // 1. Exact name match
    const exact = allPhones.find((p) => p.name.toLowerCase() === q);
    if (exact) return exact;

    // 2. Smart partial/token match (curated first, then full catalog)
    const tokens = q.split(/\s+/).filter((t) => t.length > 0);
    const candidates = allPhones.filter((p) => {
      const hay = `${p.brand} ${p.name}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });

    if (candidates.length > 0) {
      candidates.sort((a, b) => {
        const aCur = a.isCurated ? 1 : 0;
        const bCur = b.isCurated ? 1 : 0;
        if (aCur !== bCur) return bCur - aCur;
        const aExactish = a.name.toLowerCase().includes(q) ? 1 : 0;
        const bExactish = b.name.toLowerCase().includes(q) ? 1 : 0;
        if (aExactish !== bExactish) return bExactish - aExactish;
        return a.name.length - b.name.length;
      });
      return candidates[0];
    }

    // 3. Generate on-the-fly via Universal Phone Analyzer
    const generated = analyzePhoneModel({ name: cleaned }, { isAnalyzedCustom: true });
    addPhoneToCatalog(generated, true);
    state.analyzedIds.add(generated.id);
    populateBrandDropdown();
    return generated;
  }

  function parseAdvisorBudget(q) {
    const parseMoneyToken = (numStr, unit) => {
      const n = parseFloat(numStr.replaceAll(",", ""));
      if (!Number.isFinite(n)) return null;
      if (unit && /^l/i.test(unit)) return Math.round(n * 100000);
      if (unit && /^k/i.test(unit)) return Math.round(n * 1000);
      return Math.round(n);
    };

    // Range: "between 40k and 60k" or "from 20k to 35k" or "40k-60k"
    const rangeM = q.match(
      /(?:between|from)?\s*₹?\s*(\d+(?:[.,]\d+)?)\s*(k|l|lac|lakh|lakhs)?\s*(?:and|to|-)\s*₹?\s*(\d+(?:[.,]\d+)?)\s*(k|l|lac|lakh|lakhs)?/i
    );
    if (rangeM && (rangeM[2] || rangeM[4] || rangeM[1].length >= 4)) {
      const minB = parseMoneyToken(rangeM[1], rangeM[2] || rangeM[4]);
      const maxB = parseMoneyToken(rangeM[3], rangeM[4] || rangeM[2]);
      if (minB !== null && maxB !== null && maxB >= minB) {
        return { minBudget: minB, maxBudget: maxB };
      }
    }

    const lakhM = q.match(/(\d+(?:\.\d+)?)\s*(?:l|lac|lakh|lakhs)\b/i);
    if (lakhM) return { minBudget: 0, maxBudget: Math.round(parseFloat(lakhM[1]) * 100000) };

    const kM = q.match(/(\d+(?:\.\d+)?)\s*k\b/i);
    if (kM) return { minBudget: 0, maxBudget: Math.round(parseFloat(kM[1]) * 1000) };

    const numM = q.match(/(?:under|below|within|around|max|upto|budget|rs\.?|₹)\s*(\d[\d,]{3,6})/i);
    if (numM) return { minBudget: 0, maxBudget: parseInt(numM[1].replaceAll(",", ""), 10) };

    const plainM = q.match(/\b(\d{5,6})\b/);
    if (plainM) return { minBudget: 0, maxBudget: parseInt(plainM[1], 10) };

    return { minBudget: 0, maxBudget: MAX_BUDGET };
  }

  function renderDeepDiveReply(phone, prefixNote = "") {
    advisorMemory.lastDiscussedPhones = [phone];
    const hasCharger = !hasNoChargerTrap(phone);
    const usedVal = getSecondHandValuation(phone, "good");
    const priceHeader = usedVal.isDiscontinued ? `Used ~${formatINR(usedVal.avgPrice)}` : formatINR(phone.effectivePrice);
    const launchMeta = usedVal.isDiscontinued
      ? `New (2026): <strong>Discontinued</strong> • Launch MRP ~${formatINR(phone.mrp)} (${usedVal.launchYear})`
      : `Launched: <strong>${usedVal.launchYear}</strong> • MRP: <span class="mrp-strike">${formatINR(phone.mrp)}</span>`;
    const followUps = [
      `Does ${phone.name} come with a charger?`,
      `How is its gaming?`,
      `Compare it with OnePlus 13`
    ];

    return {
      html: `
        ${prefixNote ? `<p style="margin-bottom:6px;">${prefixNote}</p>` : ""}
        <div class="advisor-rec">
          <div class="advisor-rec-head">
            <span>📱 ${escapeHtml(phone.name)} (${escapeHtml(phone.brand)})</span>
            <span>${priceHeader}</span>
          </div>
          <div class="advisor-rec-meta">
            ${launchMeta} • Category: <strong>${escapeHtml(phone.category)}</strong> • Signal: <strong>${escapeHtml(phone.buySignal)}</strong>
          </div>
          <table class="advisor-spec-table">
            <tr><td>Chipset</td><td>${escapeHtml(phone.processor)}</td></tr>
            <tr><td>AnTuTu v10</td><td><strong>${formatAntutu(getAntutuScore(phone.processor, phone.effectivePrice, phone.antutuScore))}</strong> (${getAntutuTier(getAntutuScore(phone.processor, phone.effectivePrice, phone.antutuScore))}) <a href="https://nanoreview.net/en/phone-list/best-antutu" target="_blank" rel="noopener noreferrer" class="bench-verify">Verify ↗</a></td></tr>
            <tr><td>DXOMARK</td><td><strong>${getDxomarkRating(phone).score} pts</strong> (${escapeHtml(getDxomarkRating(phone).rank)}) <a href="https://www.dxomark.com/smartphones/" target="_blank" rel="noopener noreferrer" class="bench-verify">Verify ↗</a></td></tr>
            <tr><td>Display</td><td>${escapeHtml(phone.display)}</td></tr>
            <tr><td>Camera</td><td>${escapeHtml(phone.camera)}</td></tr>
            <tr><td>Battery</td><td>${escapeHtml(phone.battery)} (${hasCharger ? "Charger check passed" : "No charger in box"})</td></tr>
            <tr><td>Gaming</td><td>${escapeHtml(phone.gamingFPS)}</td></tr>
            <tr><td>Clean UI</td><td><strong>${phone.cleanUIScore}/10</strong></td></tr>
          </table>
          <div class="advisor-rec-meta" style="margin-top:6px;">
            <strong style="color:var(--emerald);">Pros:</strong> ${phone.pros.map(escapeHtml).join(" • ")}<br>
            <strong style="color:var(--amber);">Cons:</strong> ${phone.cons.map(escapeHtml).join(" • ")}
          </div>
          <div class="advisor-rec-trap">
            🚨 <strong>Hidden Trap:</strong> ${escapeHtml(phone.hiddenTrap)}
          </div>
          <div class="advisor-actions-row">
            <button type="button" class="prompt-chip" data-asli-id="${phone.id}">🧮 TrueCost</button>
            <button type="button" class="prompt-chip" data-used-id="${phone.id}">♻️ Used (~${formatINR(getSecondHandValuation(phone, "good").avgPrice)})</button>
            <button type="button" class="prompt-chip" data-open-showdown="${phone.id},${state.compareIds[1]}">⚔️ Load in Showdown</button>
          </div>
          <div style="margin-top:8px;">
            ${renderBuyButtonsHtml(phone, true)}
          </div>
        </div>
        <div class="advisor-followup-row">
          ${followUps.map((fq) => `<button type="button" class="prompt-chip" data-advisor-query="${escapeHtml(fq)}">${escapeHtml(fq)}</button>`).join("")}
        </div>
      `
    };
  }

  function renderComparisonReply(phoneA, phoneB) {
    advisorMemory.lastDiscussedPhones = [phoneA, phoneB];
    const verdict = buildVerdictSummary(phoneA, phoneB);
    const priceDiff = Math.abs(phoneA.effectivePrice - phoneB.effectivePrice);
    const cheaper = phoneA.effectivePrice <= phoneB.effectivePrice ? phoneA : phoneB;

    return {
      html: `
        <div><strong>⚔️ ${escapeHtml(phoneA.name)} vs ${escapeHtml(phoneB.name)}</strong></div>
        <div class="advisor-rec">
          <table class="advisor-spec-table">
            <thead>
              <tr><th>Metric</th><th>${escapeHtml(phoneA.name)}</th><th>${escapeHtml(phoneB.name)}</th></tr>
            </thead>
            <tbody>
              <tr><td>Price</td><td><strong>${formatINR(phoneA.effectivePrice)}</strong></td><td><strong>${formatINR(phoneB.effectivePrice)}</strong></td></tr>
              <tr><td>AnTuTu v10</td><td>${formatAntutu(verdict.antutuA)}</td><td>${formatAntutu(verdict.antutuB)}</td></tr>
              <tr><td>DXOMARK</td><td>${verdict.dxoA.score} pts</td><td>${verdict.dxoB.score} pts</td></tr>
              <tr><td>Chip</td><td>${escapeHtml(phoneA.processor)}</td><td>${escapeHtml(phoneB.processor)}</td></tr>
              <tr><td>Display</td><td>${escapeHtml(phoneA.display)}</td><td>${escapeHtml(phoneB.display)}</td></tr>
              <tr><td>Camera</td><td>${escapeHtml(phoneA.camera)}</td><td>${escapeHtml(phoneB.camera)}</td></tr>
              <tr><td>Battery</td><td>${escapeHtml(phoneA.battery)}</td><td>${escapeHtml(phoneB.battery)}</td></tr>
              <tr><td>Gaming</td><td>${escapeHtml(phoneA.gamingFPS)}</td><td>${escapeHtml(phoneB.gamingFPS)}</td></tr>
              <tr><td>Clean UI</td><td>${phoneA.cleanUIScore}/10</td><td>${phoneB.cleanUIScore}/10</td></tr>
            </tbody>
          </table>
          <div class="advisor-rec-meta" style="margin-top:7px;">
            🎮 <strong>Gaming Winner:</strong> ${escapeHtml(verdict.gamingWinner ? verdict.gamingWinner.name : "Tie")}<br>
            📸 <strong>Camera Winner:</strong> ${escapeHtml(verdict.cameraWinner ? verdict.cameraWinner.name : "Tie")}<br>
            ✨ <strong>Clean UI Winner:</strong> ${escapeHtml(verdict.uiWinner ? verdict.uiWinner.name : "Tie")}<br>
            💰 <strong>Price:</strong> ${priceDiff === 0 ? "Same price" : `${escapeHtml(cheaper.name)} saves ${formatINR(priceDiff)}`}
          </div>
          <div class="advisor-rec-trap">
            🚨 <strong>Traps:</strong> ${escapeHtml(phoneA.name)}: ${escapeHtml(phoneA.hiddenTrap)}<br>
            • ${escapeHtml(phoneB.name)}: ${escapeHtml(phoneB.hiddenTrap)}
          </div>
          <div class="advisor-actions-row">
            <button type="button" class="prompt-chip" data-open-showdown="${phoneA.id},${phoneB.id}">⚔️ Open in Full Showdown</button>
            <button type="button" class="prompt-chip" data-asli-id="${phoneA.id}">🧮 ${escapeHtml(phoneA.name)} Cost</button>
            <button type="button" class="prompt-chip" data-asli-id="${phoneB.id}">🧮 ${escapeHtml(phoneB.name)} Cost</button>
          </div>
          <div style="margin-top:8px;display:grid;gap:6px;">
            <div style="font-size:0.72rem;color:var(--muted);font-weight:700;">${escapeHtml(phoneA.name)}:</div>
            ${renderBuyButtonsHtml(phoneA, true)}
            <div style="font-size:0.72rem;color:var(--muted);font-weight:700;">${escapeHtml(phoneB.name)}:</div>
            ${renderBuyButtonsHtml(phoneB, true)}
          </div>
        </div>
      `
    };
  }

  function generateAdvisorResponse(rawQuery) {
    const trimmed = rawQuery.trim();
    const q = trimmed.toLowerCase();

    // 0. Check conversational follow-up referencing lastDiscussedPhones
    const primary = advisorMemory.lastDiscussedPhones[0] || null;
    if (primary) {
      // "compare it with OnePlus 13" / "vs OnePlus 13"
      const followCompareM = q.match(/^(?:compare\s+)?(?:it|this|that)\s+(?:with|vs|against|to)\s+(.+)$/i)
        || q.match(/^vs\s+(.+)$/i);
      if (followCompareM) {
        const other = resolvePhoneMention(followCompareM[1]);
        if (other) return renderComparisonReply(primary, other);
      }

      const mentionsExplicitOtherPhone = /\b(iphone|samsung|galaxy|oneplus|iqoo|redmi|poco|realme|vivo|oppo|moto|motorola|nothing|pixel|lava|tecno|infinix)\b/i.test(q)
        && !q.includes(primary.name.toLowerCase())
        && !q.includes(primary.brand.toLowerCase());

      if (!mentionsExplicitOtherPhone) {
        if (/\b(charger|adapter|box|brick)\b/.test(q) && !/trap explained|what is/.test(q)) {
          const missing = hasNoChargerTrap(primary);
          return {
            html: `
              <div><strong>🔌 Charger Check for ${escapeHtml(primary.name)}:</strong></div>
              <div class="advisor-explainer-box">
                ${missing
                  ? `❌ <strong>No charger in the box!</strong> You'll need to spend roughly <strong>+₹1,900</strong> extra for an official adapter. TrueCost starts around <strong>${formatINR(primary.effectivePrice + 1900)}</strong>.`
                  : `✅ <strong>Charger included in the box</strong> (${escapeHtml(primary.battery)}). No extra adapter cost needed!`}
              </div>
              <div class="advisor-actions-row">
                <button type="button" class="prompt-chip" data-asli-id="${primary.id}">🧮 Open TrueCost Calculator</button>
              </div>
            `
          };
        }

        if (/\b(gaming|bgmi|fps|pubg|cod|genshin|heat|thermal)\b/.test(q) && !/under|between|best|recommend/.test(q)) {
          const gScore = getGamingPower(primary);
          return {
            html: `
              <div><strong>🎮 Gaming Verdict for ${escapeHtml(primary.name)}:</strong></div>
              <div class="advisor-explainer-box">
                Powered by <strong>${escapeHtml(primary.processor)}</strong> with <strong>${escapeHtml(primary.gamingFPS)}</strong> (Gaming Rating: <strong>${gScore}/100</strong>).<br>
                ${gScore >= 85 ? "Built for smooth high-FPS competitive gaming." : gScore >= 70 ? "Handles casual-to-medium gaming comfortably." : "Best suited for light/casual games rather than long 90fps sessions."}
              </div>
              <div class="advisor-followup-row">
                <button type="button" class="prompt-chip" data-advisor-query="What are its hidden traps?">What are its hidden traps?</button>
                <button type="button" class="prompt-chip" data-advisor-query="Compare it with iQOO 13">Compare with iQOO 13</button>
              </div>
            `
          };
        }

        if (/\b(camera|photo|selfie|video|zoom|ois)\b/.test(q) && !/under|between|best|recommend|what is/.test(q)) {
          const cScore = getCameraPower(primary);
          return {
            html: `
              <div><strong>📸 Camera Check for ${escapeHtml(primary.name)}:</strong></div>
              <div class="advisor-explainer-box">
                Setup: <strong>${escapeHtml(primary.camera)}</strong> (Camera Rating: <strong>${cScore}/100</strong>).<br>
                ${/no ois/i.test(primary.hiddenTrap) ? "⚠️ Note: Lacks OIS, so low-light shots and walking video can blur." : "Solid optics for daylight & stabilized social video."}
              </div>
            `
          };
        }

        if (/\b(trap|traps|cons|flaw|problem|issue|drawback|bad)\b/.test(q) && !/avoid|what is|why|green line|ufs/.test(q)) {
          return {
            html: `
              <div><strong>🚨 Hidden Traps &amp; Cons of ${escapeHtml(primary.name)}:</strong></div>
              <div class="advisor-rec-trap" style="margin-top:6px;">
                <strong>Trap Alert:</strong> ${escapeHtml(primary.hiddenTrap)}
              </div>
              <div class="advisor-rec-meta" style="margin-top:6px;">
                <strong>Cons:</strong> ${primary.cons.map(escapeHtml).join(" • ")}
              </div>
            `
          };
        }

        if (/\b(price|cost|truecost|asli|worth|buy)\b/.test(q) && !/under|between/.test(q)) {
          const chargerExtra = hasNoChargerTrap(primary) ? 1900 : 0;
          return {
            html: `
              <div><strong>💰 Price Breakdown for ${escapeHtml(primary.name)}:</strong></div>
              <div class="advisor-explainer-box">
                • MRP: <span class="mrp-strike">${formatINR(primary.mrp)}</span><br>
                • Effective Street Price: <strong style="color:var(--emerald);">${formatINR(primary.effectivePrice)}</strong><br>
                • Charger Cost: <strong>${chargerExtra ? "+₹1,900 (No charger in box)" : "₹0 (Included)"}</strong><br>
                • Buy Signal: <strong>${escapeHtml(primary.buySignal)}</strong>
              </div>
              <div class="advisor-actions-row">
                <button type="button" class="prompt-chip" data-asli-id="${primary.id}">🧮 Calculate TrueCost</button>
              </div>
            `
          };
        }
      }
    }

    // 1. Tech & Hardware Explainer (Intent D)
    const isExplainerQuestion = /^(?:what is|what's|why|explain|how does|meaning of)\b/i.test(q)
      || /\b(ois|eis|ufs|amoled vs lcd|ltpo|charger trap|green line)\b/i.test(q);
    if (isExplainerQuestion && !/\b(under|between|below|tell me about|specs of|review of)\b/.test(q)) {
      const matchedExplainer = TECH_EXPLAINERS.find((exp) => exp.keys.some((k) => q.includes(k)));
      if (matchedExplainer) {
        return {
          html: `
            <div><strong>🧠 ${escapeHtml(matchedExplainer.title)}</strong></div>
            <div class="advisor-explainer-box">${matchedExplainer.body}</div>
            <div class="advisor-followup-row">
              ${matchedExplainer.followUps.map((fq) => `<button type="button" class="prompt-chip" data-advisor-query="${escapeHtml(fq)}">${escapeHtml(fq)}</button>`).join("")}
            </div>
          `
        };
      }
    }

    // 2. Head-to-Head Chat Comparison (Intent B)
    const compareSplitM = trimmed.match(/^(?:compare\s+)?(.+?)\s+(?:vs\.?|versus|or|and)\s+(.+?)$/i);
    if (compareSplitM && !/\b(between|amoled|lcd|ufs|ois|eis)\b/i.test(q)) {
      const phoneA = resolvePhoneMention(compareSplitM[1]);
      const phoneB = resolvePhoneMention(compareSplitM[2]);
      if (phoneA && phoneB) {
        return renderComparisonReply(phoneA, phoneB);
      }
    }

    // 3. Smart Budget & Need Recommendations (Intent C)
    const hasBudgetWords = /\b(under|below|within|around|between|from|max|upto|budget|rs|₹)\b/i.test(q)
      || /\b\d+(?:\.\d+)?\s*(?:k|l|lac|lakh|lakhs)\b/i.test(q);
    const hasRecommendWords = /\b(best|top|recommend|suggest|which phone|good phone|phones for|phone for)\b/i.test(q);

    if (hasBudgetWords || hasRecommendWords) {
      const { minBudget, maxBudget } = parseAdvisorBudget(q);
      let need = "All";
      if (/gaming|bgmi|cod|genshin|fps|pubg|performance|gamer/.test(q)) need = "Gaming";
      else if (/camera|photo|selfie|video|portrait|zoom|vlog/.test(q)) need = "Camera";
      else if (/parent|mom|dad|mother|father|simple|elder|clean|no ads|ad-free|bloat/.test(q)) need = "Parents/Simple";
      else if (/all-rounder|allrounder|balanced|daily|overall/.test(q)) need = "All-Rounder";

      const wantsBattery = /\bbattery|backup|mah|charging\b/.test(q);
      const wantsFoldable = /\bfold|foldable|flip|duo\b/.test(q);
      const wantsCompact = /\bcompact|small|one-hand|handy\b/.test(q);
      const wantsCleanUI = /\bclean|ad-free|no ads|stock\b/.test(q);
      const wantsInBoxCharger = /\bwith charger|charger in box|charger included\b/i.test(q);

      const brands = [...new Set(allPhones.map((p) => p.brand))];
      const matchedBrand = brands.find((b) => new RegExp(`\\b${b.toLowerCase()}\\b`).test(q)) || null;

      let candidates = allPhones.filter((p) => p.effectivePrice >= minBudget && p.effectivePrice <= maxBudget);
      if (wantsInBoxCharger) {
        const wc = candidates.filter((p) => !hasNoChargerTrap(p));
        if (wc.length > 0) candidates = wc;
      }
      if (matchedBrand) {
        const bm = candidates.filter((p) => p.brand === matchedBrand);
        if (bm.length > 0) candidates = bm;
      }
      if (wantsFoldable) {
        const fm = candidates.filter((p) => /fold|flip|duo|razr/i.test(`${p.name} ${p.display}`));
        if (fm.length > 0) candidates = fm;
      }
      if (wantsCompact) {
        const cm = candidates.filter((p) => /6\.[0-3]\s*-?\s*inch|compact/i.test(`${p.display} ${p.pros.join(" ")}`));
        if (cm.length > 0) candidates = cm;
      }
      if (need !== "All") {
        const nm = candidates.filter((p) => p.category === need);
        if (nm.length > 0) candidates = nm;
      }

      const ranked = [...candidates]
        .sort((a, b) => {
          let scoreA = getRecommendScore(a, need, maxBudget);
          let scoreB = getRecommendScore(b, need, maxBudget);
          if (wantsCleanUI) {
            scoreA += a.cleanUIScore * 8;
            scoreB += b.cleanUIScore * 8;
          }
          if (wantsBattery && /6000|6500|7000|7300|7550/.test(a.battery)) scoreA += 18;
          if (wantsBattery && /6000|6500|7000|7300|7550/.test(b.battery)) scoreB += 18;
          return scoreB - scoreA;
        })
        .slice(0, 3);

      if (ranked.length === 0) {
        const cheapest = [...allPhones].sort((a, b) => a.effectivePrice - b.effectivePrice)[0];
        return {
          html: `I couldn't find any phone in that price range (${formatINR(minBudget)}–${formatINR(maxBudget)}). Our lowest-priced model is <strong>${escapeHtml(cheapest.name)}</strong> at <strong>${formatINR(cheapest.effectivePrice)}</strong>.`
        };
      }

      advisorMemory.lastDiscussedPhones = ranked;
      const scopeLabel = [
        matchedBrand ? `${matchedBrand} ` : "",
        wantsFoldable ? "Foldable " : "",
        wantsCompact ? "Compact " : "",
        need !== "All" ? `${need} ` : "",
        minBudget > 0 ? `between ${formatINR(minBudget)} and ${formatINR(maxBudget)}` : `under ${formatINR(maxBudget)}`
      ].join("");

      const cardsHtml = ranked
        .map((phone, i) => {
          const reason = need === "Gaming"
            ? `${phone.processor} + ${phone.gamingFPS}`
            : need === "Camera"
              ? `${phone.camera}`
              : need === "Parents/Simple" || wantsCleanUI
                ? `Clean UI ${phone.cleanUIScore}/10 + ${phone.battery}`
                : `${phone.pros[0]}`;
          return `
            <div class="advisor-rec">
              <div class="advisor-rec-head">
                <span>#${i + 1} ${escapeHtml(phone.name)}</span>
                <span>${formatINR(phone.effectivePrice)}</span>
              </div>
              <div class="advisor-rec-meta">
                <strong>Why it wins:</strong> ${escapeHtml(reason)} • AnTuTu: <strong>${formatAntutu(getAntutuScore(phone.processor, phone.effectivePrice, phone.antutuScore))}</strong> • DXO: <strong>${getDxomarkRating(phone).score}</strong> • <strong>${escapeHtml(phone.buySignal)}</strong>
              </div>
              <div class="advisor-rec-trap">
                🚨 <strong>Trap:</strong> ${escapeHtml(phone.hiddenTrap)}
              </div>
              <div class="advisor-actions-row">
                <button type="button" class="prompt-chip" data-asli-id="${phone.id}">🧮 TrueCost</button>
                <button type="button" class="prompt-chip" data-advisor-query="Full specs of ${escapeHtml(phone.name)}">📋 Full Specs</button>
              </div>
              <div style="margin-top:8px;">
                ${renderBuyButtonsHtml(phone, true)}
              </div>
            </div>
          `;
        })
        .join("");

      const comparePairBtn = ranked.length >= 2
        ? `<button type="button" class="prompt-chip" data-open-showdown="${ranked[0].id},${ranked[1].id}">⚔️ Compare #1 vs #2 in Showdown</button>`
        : "";

      return {
        html: `
          <div>Top picks for <strong>${escapeHtml(scopeLabel)}</strong>:</div>
          ${cardsHtml}
          <div class="advisor-followup-row">
            ${comparePairBtn}
            <button type="button" class="prompt-chip" data-advisor-query="Does ${escapeHtml(ranked[0].name)} come with a charger?">Charger check?</button>
          </div>
        `
      };
    }

    // 4. Full Device Deep-Dive (Intent A)
    const isGreeting = /^(?:hi|hello|hey|hii|yo|namaste|good morning|good evening|help|who are you|what can you do)\b/i.test(q);
    if (!isGreeting) {
      const explicitDeepDive = /^(?:tell me about|specs of|full specs|review of|details of|info on|about|check)\b/i.test(q);
      const looksLikePhoneName = explicitDeepDive
        || /\b(iphone|samsung|galaxy|oneplus|iqoo|redmi|poco|realme|vivo|oppo|moto|motorola|nothing|cmf|pixel|lava|tecno|infinix|itel|honor|asus|rog|sony|xperia|nokia|hmd|nubia|redmagic|lenovo|huawei|htc|karbonn)\b/i.test(q)
        || (trimmed.split(/\s+/).length <= 4 && /\d/.test(trimmed));

      if (looksLikePhoneName) {
        const phone = resolvePhoneMention(trimmed);
        if (phone) {
          return renderDeepDiveReply(phone);
        }
      }
    }

    // 5. General Greetings & Guidance (Intent E)
    return {
      html: `
        <div>👋 Hey! I'm <strong>Goodphone AI</strong> — your trap-detecting smartphone expert across <strong>${allPhones.length.toLocaleString("en-IN")}+ models</strong> &amp; all 28 Indian brands.</div>
        <div class="advisor-explainer-box">
          Ask me to:<br>
          • Recommend by budget &amp; need (<em>"best camera phone between 40k and 60k"</em>)<br>
          • Deep-dive any model (<em>"full specs of Redmi Note 7 Pro"</em>)<br>
          • Battle 2 phones (<em>"compare iQOO 13 vs OnePlus 13"</em>)<br>
          • Explain hardware traps (<em>"what is OIS?"</em>, <em>"green line issue"</em>)
        </div>
        <div class="advisor-followup-row">
          <button type="button" class="prompt-chip" data-advisor-query="Best gaming phone under ₹30k">🎮 Best gaming &lt; ₹30k</button>
          <button type="button" class="prompt-chip" data-advisor-query="Ad-free phone for parents under 18k">🛡️ Parents &lt; ₹18k</button>
          <button type="button" class="prompt-chip" data-advisor-query="Compare S24 FE vs iPhone 15">⚔️ S24 FE vs iPhone 15</button>
        </div>
      `
    };
  }

  function appendAdvisorMessage(sender, htmlContent, extraClass = "") {
    const msg = document.createElement("div");
    msg.className = `chat-msg ${sender} ${extraClass}`.trim();
    msg.innerHTML = htmlContent;
    advisorMessages.appendChild(msg);
    advisorMessages.scrollTop = advisorMessages.scrollHeight;
    return msg;
  }

  function seedAdvisorGreeting() {
    advisorMessages.innerHTML = "";
    appendAdvisorMessage(
      "bot",
      `👋 Hi! I'm <strong>Goodphone AI</strong>. Ask me about any of <strong>${allPhones.length.toLocaleString("en-IN")}+ phones</strong> — specs, comparisons, budgets, or hidden traps like <em>UFS 2.2</em> &amp; missing chargers!`
    );
  }

  function handleAdvisorSubmit(queryText) {
    const trimmed = queryText.trim();
    if (!trimmed) return;

    advisorMemory.chatHistory.push({ role: "user", text: trimmed, ts: Date.now() });
    appendAdvisorMessage("user", escapeHtml(trimmed));

    const typingNode = appendAdvisorMessage(
      "bot",
      `<div class="typing-indicator" aria-label="Goodphone AI is typing"><span class="typing-dot"></span><span class="typing-dot"></span><span class="typing-dot"></span></div>`
    );

    setTimeout(() => {
      typingNode.remove();
      const response = generateAdvisorResponse(trimmed);
      advisorMemory.chatHistory.push({ role: "bot", text: trimmed, ts: Date.now() });
      appendAdvisorMessage("bot", response.html);
    }, 240);
  }

  function toggleAdvisorPanel(forceOpen) {
    const isHidden = advisorPanel.classList.contains("hidden");
    const shouldOpen = typeof forceOpen === "boolean" ? forceOpen : isHidden;
    advisorPanel.classList.toggle("hidden", !shouldOpen);
    advisorFab.setAttribute("aria-expanded", String(shouldOpen));
    if (shouldOpen) advisorInput.focus();
  }

  function setBudget(val) {
    state.budget = Number(val);
    state.visibleCount = PAGE_SIZE;
    budgetSlider.value = String(state.budget);
    budgetValue.textContent = formatINR(state.budget);
    presetBtns.forEach((b) => b.classList.toggle("active", Number(b.dataset.budget) === state.budget));
    renderCatalog();
  }

  function resetFilters() {
    state.search = "";
    state.brand = "ALL";
    autoSelectedBrand = null;
    state.budget = MAX_BUDGET;
    state.need = "All";
    state.sortBy = "recommended";
    state.visibleCount = PAGE_SIZE;

    searchInput.value = "";
    brandSelect.value = "ALL";
    sortSelect.value = "recommended";
    budgetSlider.value = String(MAX_BUDGET);
    budgetValue.textContent = formatINR(MAX_BUDGET);
    presetBtns.forEach((b) => b.classList.toggle("active", Number(b.dataset.budget) === MAX_BUDGET));
    needTabs.forEach((t) => {
      const active = t.dataset.need === "All";
      t.classList.toggle("active", active);
      t.setAttribute("aria-pressed", String(active));
    });

    renderCatalog();
  }

  const BRAND_SEARCH_KEYWORDS = [
    ["iphone", "Apple"],
    ["ipad", "Apple"],
    ["galaxy", "Samsung"],
    ["samsung", "Samsung"],
    ["z fold", "Samsung"],
    ["z flip", "Samsung"],
    ["s23", "Samsung"],
    ["s24", "Samsung"],
    ["s25", "Samsung"],
    ["s26", "Samsung"],
    ["oneplus", "OnePlus"],
    ["nord", "OnePlus"],
    ["redmi", "Redmi"],
    ["xiaomi", "Xiaomi"],
    [/\bmi\s/i, "Xiaomi"],
    ["poco", "POCO"],
    ["realme", "Realme"],
    ["narzo", "Realme"],
    ["pixel", "Google"],
    ["google", "Google"],
    ["iqoo", "iQOO"],
    ["vivo", "Vivo"],
    ["oppo", "OPPO"],
    ["reno", "OPPO"],
    ["motorola", "Motorola"],
    ["moto", "Motorola"],
    ["edge", "Motorola"],
    ["razr", "Motorola"],
    ["nothing", "Nothing"],
    ["cmf", "Nothing"],
    ["lava", "Lava"],
    ["agni", "Lava"],
    ["blaze", "Lava"],
    ["infinix", "Infinix"],
    ["tecno", "Tecno"],
    ["honor", "Honor"],
    ["rog", "ASUS"],
    ["xperia", "Sony"],
    ["hmd", "HMD"],
    ["itel", "itel"]
  ];

  let autoSelectedBrand = null;

  function detectBrandFromSearchQuery(query) {
    for (const [pattern, brand] of BRAND_SEARCH_KEYWORDS) {
      if (pattern instanceof RegExp) {
        if (pattern.test(query)) return brand;
      } else if (query.includes(pattern)) {
        return brand;
      }
    }

    if (Array.isArray(allPhones) && allPhones.length > 0) {
      const tokens = query.split(/\s+/).filter(Boolean);
      const matchingPhones = allPhones.filter((p) => {
        const nameLower = (p.name || "").toLowerCase();
        return nameLower.includes(query) || tokens.every((t) => p._searchHaystack.includes(t));
      });
      const uniqueBrands = [...new Set(matchingPhones.map((p) => p.brand))];
      if (uniqueBrands.length === 1) {
        return uniqueBrands[0];
      }
    }

    return null;
  }

  // Event Listeners
  searchInput.addEventListener("input", (e) => {
    const rawVal = e.target.value;
    const query = rawVal.toLowerCase().trim();
    state.search = rawVal;
    state.visibleCount = PAGE_SIZE;

    if (query === "") {
      brandSelect.value = "ALL";
      state.brand = "ALL";
      autoSelectedBrand = null;
      renderCatalog();
      return;
    }

    const detectedBrand = detectBrandFromSearchQuery(query);
    if (detectedBrand) {
      const options = Array.from(brandSelect.options);
      const matchedOpt =
        options.find((opt) => opt.value.toLowerCase() === detectedBrand.toLowerCase()) ||
        options.find((opt) => opt.value !== "ALL" && opt.text.toLowerCase().includes(detectedBrand.toLowerCase()));
      if (matchedOpt) {
        brandSelect.value = matchedOpt.value;
        state.brand = matchedOpt.value;
        autoSelectedBrand = matchedOpt.value;
      }
    } else if (autoSelectedBrand && state.brand === autoSelectedBrand) {
      brandSelect.value = "ALL";
      state.brand = "ALL";
      autoSelectedBrand = null;
    }

    renderCatalog();
  });

  brandSelect.addEventListener("change", (e) => {
    state.brand = e.target.value;
    autoSelectedBrand = null;
    state.visibleCount = PAGE_SIZE;
    renderCatalog();
  });

  sortSelect.addEventListener("change", (e) => {
    state.sortBy = e.target.value;
    state.visibleCount = PAGE_SIZE;
    renderCatalog();
  });

  budgetSlider.addEventListener("input", (e) => setBudget(e.target.value));
  presetBtns.forEach((btn) => btn.addEventListener("click", () => setBudget(btn.dataset.budget)));

  needTabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      state.need = tab.dataset.need;
      state.visibleCount = PAGE_SIZE;
      needTabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle("active", active);
        t.setAttribute("aria-pressed", String(active));
      });
      renderCatalog();
    });
  });

  resetFiltersBtn.addEventListener("click", resetFilters);

    document.addEventListener("click", (e) => {
    const copyImeiBtn = e.target.closest("[data-copy-imei]");
    if (copyImeiBtn) {
      copyImeiToClipboard(copyImeiBtn.dataset.copyImei, "IMEI copied! Paste it directly on the verification portal.");
      return;
    }
    const autoCopyPortal = e.target.closest("[data-auto-copy-imei]");
    if (autoCopyPortal) {
      e.stopPropagation();
      copyImeiToClipboard(autoCopyPortal.dataset.autoCopyImei, "IMEI copied! Paste it directly on the opened page.");
      return;
    }
    const buyLink = e.target.closest(".btn-buy, .btn-source, .bench-verify, a.btn-portal");
    if (buyLink) {
      e.stopPropagation();
      return;
    }
    const usedBtn = e.target.closest("[data-used-id]");
    if (usedBtn) {
      e.stopPropagation();
      openUsedModal(usedBtn.dataset.usedId);
      return;
    }
    const asliBtn = e.target.closest("[data-asli-id]");
    if (asliBtn) {
      openAsliModal(asliBtn.dataset.asliId);
    }
  });

  phonesGrid.addEventListener("change", (e) => {
    const checkbox = e.target.closest("[data-compare-id]");
    if (!checkbox) return;
    const id = Number(checkbox.dataset.compareId);

    if (checkbox.checked) {
      if (!state.compareIds.includes(id)) {
        state.compareIds = [state.compareIds[1], id];
      }
    } else {
      const remaining = state.compareIds.filter((cid) => cid !== id);
      if (remaining.length === 1) {
        const fallback = allPhones.find((p) => p.id !== remaining[0]);
        state.compareIds = [remaining[0], fallback ? fallback.id : remaining[0]];
      }
    }
    renderCatalog();
    renderBattle();
  });

  setupBattleAutocomplete(0, battleSearchA, battleDropdownA);
  setupBattleAutocomplete(1, battleSearchB, battleDropdownB);

  quickPickPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      const slot = Number(pill.dataset.slot);
      const phoneName = pill.dataset.phone;
      selectOrAnalyzeForBattle(slot, phoneName, false);
    });
  });

  swapBattleBtn.addEventListener("click", () => {
    state.compareIds = [state.compareIds[1], state.compareIds[0]];
    renderCatalog();
    renderBattle();
  });

  copyWhatsappBtn.addEventListener("click", copyWhatsAppVerdict);

  window.calculateTrueCost = updateAsliCalculation;
  if (exchangeOfferInput) {
    exchangeOfferInput.addEventListener("input", updateAsliCalculation);
  }
  closeModalBtn.addEventListener("click", closeAsliModal);
  asliModal.addEventListener("click", (e) => {
    if (e.target === asliModal) closeAsliModal();
  });

  closeUsedModalBtn.addEventListener("click", closeUsedModal);
  usedModal.addEventListener("click", (e) => {
    if (e.target === usedModal) closeUsedModal();
  });
  usedConditionTabs.addEventListener("click", (e) => {
    const btn = e.target.closest(".cond-btn[data-condition]");
    if (!btn) return;
    state.usedCondition = btn.dataset.condition;
    updateUsedModalView();
  });

  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (!asliModal.classList.contains("hidden")) closeAsliModal();
      if (!usedModal.classList.contains("hidden")) closeUsedModal();
      if (!advisorPanel.classList.contains("hidden")) toggleAdvisorPanel(false);
    }
  });

  advisorFab.addEventListener("click", () => toggleAdvisorPanel());
  openAdvisorHeaderBtn.addEventListener("click", () => toggleAdvisorPanel(true));
  closeAdvisorBtn.addEventListener("click", () => toggleAdvisorPanel(false));

  clearAdvisorBtn.addEventListener("click", () => {
    advisorMemory.chatHistory = [];
    advisorMemory.lastDiscussedPhones = [];
    seedAdvisorGreeting();
  });

  promptChips.forEach((chip) => {
    chip.addEventListener("click", () => handleAdvisorSubmit(chip.dataset.query));
  });

  advisorMessages.addEventListener("click", (e) => {
    const queryBtn = e.target.closest("[data-advisor-query]");
    if (queryBtn) {
      handleAdvisorSubmit(queryBtn.dataset.advisorQuery);
      return;
    }
    const showdownBtn = e.target.closest("[data-open-showdown]");
    if (showdownBtn) {
      const [idA, idB] = showdownBtn.dataset.openShowdown.split(",").map(Number);
      if (idA && idB) {
        state.compareIds = [idA, idB];
        renderCatalog();
        renderBattle();
        toggleAdvisorPanel(false);
        document.getElementById("battle-section").scrollIntoView({ behavior: "smooth" });
      }
    }
  });

  advisorForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const val = advisorInput.value;
    advisorInput.value = "";
    handleAdvisorSubmit(val);
  });

  // =========================================================
  // IMEI CHECKER, LUHN VALIDATOR & TAC DECODER ENGINE
  // =========================================================
  const IMEI_TAC_PREFIX_MAP = {
    "35": {
      reportingBody: "BABT (UK / Global GSMA)",
      groupLabel: "Global / Apple / Samsung / Google / Motorola / Nothing",
      likelyBrands: ["Apple", "Samsung", "Google", "Motorola", "Nothing", "Nokia", "Sony"]
    },
    "86": {
      reportingBody: "TAF (China MIIT / Global GSMA)",
      groupLabel: "Chinese OEMs (OnePlus / Xiaomi / Vivo / iQOO / Realme / OPPO)",
      likelyBrands: ["OnePlus", "Xiaomi", "Redmi", "POCO", "Vivo", "iQOO", "Realme", "OPPO"]
    },
    "01": {
      reportingBody: "CTIA (North America GSMA)",
      groupLabel: "North America / Apple / Samsung / Google / Motorola",
      likelyBrands: ["Apple", "Samsung", "Google", "Motorola"]
    },
    "91": {
      reportingBody: "MSAI (India DoT Allocation)",
      groupLabel: "India Domestic OEMs (Lava / Micromax / Karbonn)",
      likelyBrands: ["Lava", "Micromax", "Karbonn", "India-Assembled Devices"]
    },
    "99": {
      reportingBody: "Multi-Mode / CDMA GSMA",
      groupLabel: "Multi-band Global Smartphones",
      likelyBrands: ["Multi-band Global Smartphones"]
    },
    "45": {
      reportingBody: "NTA (Japan GSMA)",
      groupLabel: "Japanese OEMs (Sony / Sharp)",
      likelyBrands: ["Sony", "Sharp", "Japan Carrier Models"]
    },
    "49": {
      reportingBody: "BZT / CETECOM (Germany)",
      groupLabel: "European / Industrial GSM Devices",
      likelyBrands: ["European / Industrial GSM Devices"]
    },
    "00": {
      reportingBody: "Test / Engineering Allocation",
      groupLabel: "Pre-production / Engineering Sample",
      likelyBrands: ["Pre-production / Engineering Sample"]
    }
  };

  const tacDatabase = {
    // Apple iPhones
    "35726509": {
      brand: "Apple",
      model: "iPhone XS",
      origin: "BABT • Apple iPhone XS TAC",
      storageVariants: ["64GB", "256GB", "512GB"],
      colorOptions: ["Space Gray", "Silver", "Gold"]
    },
    "35610428": {
      brand: "Apple",
      model: "iPhone 13 (Value Pick)",
      origin: "BABT • Apple iPhone 13 TAC",
      storageVariants: ["128GB", "256GB", "512GB"],
      colorOptions: ["Midnight", "Starlight", "Blue", "Pink", "Green", "Product Red"]
    },
    "35482917": {
      brand: "Apple",
      model: "iPhone 14",
      origin: "BABT • Apple iPhone 14 TAC",
      storageVariants: ["128GB", "256GB", "512GB"],
      colorOptions: ["Midnight", "Starlight", "Blue", "Purple", "Yellow", "Product Red"]
    },
    "35391510": {
      brand: "Apple",
      model: "iPhone 15",
      origin: "BABT • Apple iPhone 15 TAC",
      storageVariants: ["128GB", "256GB", "512GB"],
      colorOptions: ["Black", "Blue", "Green", "Yellow", "Pink"]
    },
    "35541289": {
      brand: "Apple",
      model: "iPhone 16",
      origin: "BABT • Apple iPhone 16 TAC",
      storageVariants: ["128GB", "256GB", "512GB"],
      colorOptions: ["Black", "White", "Pink", "Teal", "Ultramarine"]
    },
    "35714896": {
      brand: "Apple",
      model: "iPhone 16 Pro",
      origin: "BABT • Apple iPhone 16 Pro TAC",
      storageVariants: ["128GB", "256GB", "512GB", "1TB"],
      colorOptions: ["Natural Titanium", "Black Titanium", "White Titanium", "Desert Titanium"]
    },
    "35891402": {
      brand: "Apple",
      model: "iPhone 17",
      origin: "BABT • Apple iPhone 17 TAC",
      storageVariants: ["128GB", "256GB", "512GB"],
      colorOptions: ["Obsidian Black", "Silver Mist", "Sky Blue", "Sage Green"]
    },
    "35920481": {
      brand: "Apple",
      model: "iPhone 17 Pro",
      origin: "BABT • Apple iPhone 17 Pro TAC",
      storageVariants: ["256GB", "512GB", "1TB"],
      colorOptions: ["Space Titanium", "Natural Titanium", "Deep Blue Titanium", "Pearl Titanium"]
    },

    // Samsung Galaxy
    "35812490": {
      brand: "Samsung",
      model: "Samsung Galaxy S23 5G",
      origin: "BABT • Samsung Galaxy S23 TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Phantom Black", "Cream", "Green", "Lavender"]
    },
    "35049273": {
      brand: "Samsung",
      model: "Samsung Galaxy S24 FE",
      origin: "BABT • Samsung Galaxy S24 FE TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Blue", "Graphite", "Gray", "Mint"]
    },
    "35284611": {
      brand: "Samsung",
      model: "Samsung Galaxy S24 Ultra",
      origin: "BABT • Samsung Galaxy S24 Ultra TAC",
      storageVariants: ["256GB", "512GB", "1TB"],
      colorOptions: ["Titanium Gray", "Titanium Black", "Titanium Violet", "Titanium Yellow"]
    },
    "35621849": {
      brand: "Samsung",
      model: "Samsung Galaxy S25 Ultra",
      origin: "BABT • Samsung Galaxy S25 Ultra TAC",
      storageVariants: ["256GB", "512GB", "1TB"],
      colorOptions: ["Titanium Silverblue", "Titanium Black", "Titanium Whitesilver", "Titanium Gray"]
    },

    // OnePlus
    "86843205": {
      brand: "OnePlus",
      model: "OnePlus 12R",
      origin: "TAF • OnePlus 12R TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Iron Gray", "Cool Blue", "Sunset Dune"]
    },
    "86529406": {
      brand: "OnePlus",
      model: "OnePlus 13",
      origin: "TAF • OnePlus 13 TAC",
      storageVariants: ["256GB", "512GB", "1TB"],
      colorOptions: ["Midnight Ocean", "Arctic Dawn", "Black Eclipse"]
    },
    "86371204": {
      brand: "OnePlus",
      model: "OnePlus 13R",
      origin: "TAF • OnePlus 13R TAC",
      storageVariants: ["256GB", "512GB"],
      colorOptions: ["Nebula Noir", "Astral Trail"]
    },
    "86401925": {
      brand: "OnePlus",
      model: "OnePlus Nord 4",
      origin: "TAF • OnePlus Nord 4 TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Obsidian Midnight", "Mercurial Silver", "Oasis Green"]
    },

    // iQOO & Vivo
    "86318406": {
      brand: "iQOO",
      model: "iQOO Neo 9 Pro",
      origin: "TAF • iQOO Neo 9 Pro TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Fiery Red", "Conqueror Black"]
    },
    "86914206": {
      brand: "iQOO",
      model: "iQOO 13",
      origin: "TAF • iQOO 13 TAC",
      storageVariants: ["256GB", "512GB"],
      colorOptions: ["Legend White", "Nardo Grey"]
    },
    "86791306": {
      brand: "Vivo",
      model: "Vivo X200 Pro",
      origin: "TAF • Vivo X200 Pro TAC",
      storageVariants: ["512GB"],
      colorOptions: ["Titanium Grey", "Cosmos Black"]
    },

    // Redmi / Xiaomi / POCO
    "86738105": {
      brand: "Redmi",
      model: "Redmi Note 13 Pro+ 5G",
      origin: "TAF • Redmi Note 13 Pro+ TAC",
      storageVariants: ["256GB", "512GB"],
      colorOptions: ["Fusion Purple", "Fusion White", "Fusion Black", "World Champions Edition"]
    },
    "86519307": {
      brand: "Redmi",
      model: "Redmi Note 14 Pro",
      origin: "TAF • Redmi Note 14 Pro TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Ivy Green", "Titan Black", "Spectre Blue", "Phantom Purple"]
    },
    "86429106": {
      brand: "Xiaomi",
      model: "Xiaomi 15 Ultra",
      origin: "TAF • Xiaomi 15 Ultra TAC",
      storageVariants: ["512GB", "1TB"],
      colorOptions: ["Silver Chrome", "Black", "White"]
    },
    "86192406": {
      brand: "POCO",
      model: "POCO F7",
      origin: "TAF • POCO F7 TAC",
      storageVariants: ["256GB", "512GB"],
      colorOptions: ["Phantom Black", "Frost White", "Cyber Silver"]
    },

    // Nothing
    "35682190": {
      brand: "Nothing",
      model: "Nothing Phone (2a)",
      origin: "BABT • Nothing Phone (2a) TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Black", "Milk", "Blue", "Special Edition"]
    },
    "35741820": {
      brand: "Nothing",
      model: "Nothing Phone (3a)",
      origin: "BABT • Nothing Phone (3a) TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Black", "White", "Blue"]
    },

    // Google Pixel
    "35194612": {
      brand: "Google",
      model: "Google Pixel 8a",
      origin: "BABT • Google Pixel 8a TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Obsidian", "Porcelain", "Bay", "Aloe"]
    },
    "35269014": {
      brand: "Google",
      model: "Google Pixel 9",
      origin: "BABT • Google Pixel 9 TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Obsidian", "Porcelain", "Wintergreen", "Peony"]
    },
    "35841209": {
      brand: "Google",
      model: "Google Pixel 10 Pro",
      origin: "BABT • Google Pixel 10 Pro TAC",
      storageVariants: ["256GB", "512GB"],
      colorOptions: ["Obsidian", "Porcelain", "Moonstone", "Jade"]
    },

    // Realme / OPPO / Motorola / Lava
    "86285106": {
      brand: "Realme",
      model: "Realme GT 7 Pro",
      origin: "TAF • Realme GT 7 Pro TAC",
      storageVariants: ["256GB", "512GB"],
      colorOptions: ["Mars Orange", "Galaxy Grey"]
    },
    "86649206": {
      brand: "OPPO",
      model: "OPPO Find X8 Pro",
      origin: "TAF • OPPO Find X8 Pro TAC",
      storageVariants: ["512GB"],
      colorOptions: ["Space Black", "Pearl White"]
    },
    "35472911": {
      brand: "Motorola",
      model: "Motorola Edge 50 Fusion",
      origin: "BABT • Motorola Edge 50 Fusion TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Marshmallow Blue", "Hot Pink", "Forest Blue"]
    },
    "91482035": {
      brand: "Lava",
      model: "Lava Agni 4 5G",
      origin: "MSAI • Lava Agni 4 5G TAC",
      storageVariants: ["128GB", "256GB"],
      colorOptions: ["Lunar Mist", "Phantom Black"]
    }
  };

  function getColorSwatchHex(colorName) {
    const c = String(colorName || "").toLowerCase();
    if (/desert|dune|gold|sand/.test(c)) return "#c8a47e";
    if (/natural titanium|titanium gray|titanium grey|grey|gray|nardo|graphite|silver|chrome|mist|moonstone/.test(c)) return "#9ca3af";
    if (/black|obsidian|midnight|eclipse|noir|space|cosmos/.test(c)) return "#1f2937";
    if (/white|starlight|milk|porcelain|pearl|frost|cream|arctic/.test(c)) return "#f1f5f9";
    if (/blue|ultramarine|ocean|bay|marshmallow|spectre/.test(c)) return "#3b82f6";
    if (/teal|green|sage|mint|oasis|ivy|wintergreen|jade|aloe/.test(c)) return "#10b981";
    if (/violet|purple|lavender|fusion purple/.test(c)) return "#8b5cf6";
    if (/pink|peony/.test(c)) return "#ec4899";
    if (/red|fiery/.test(c)) return "#ef4444";
    if (/orange|mars/.test(c)) return "#f97316";
    if (/yellow/.test(c)) return "#eab308";
    return "#64748b";
  }

  function copyImeiToClipboard(imeiCode, toastMessage) {
    const text = String(imeiCode || "").trim();
    if (!text) return;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text)
        .then(() => showToast(toastMessage))
        .catch(() => fallbackCopy(text, () => showToast(toastMessage)));
    } else {
      fallbackCopy(text, () => showToast(toastMessage));
    }
  }

  function sanitizeImeiDigits(raw) {
    return String(raw || "").replace(/\D/g, "").slice(0, 15);
  }

  function updateImeiCounter(digits) {
    if (!imeiCounter) return;
    const len = digits.length;
    imeiCounter.textContent = `${len} / 15 digits`;
    imeiCounter.classList.toggle("ready", len === 15);
  }

  function validateImeiLuhn(imei15) {
    let sum14 = 0;
    for (let i = 0; i < 14; i += 1) {
      let digit = Number(imei15[i]);
      if (i % 2 === 1) {
        digit *= 2;
        if (digit >= 10) digit -= 9;
      }
      sum14 += digit;
    }
    const expectedCheckDigit = (10 - (sum14 % 10)) % 10;
    const actualCheckDigit = Number(imei15[14]);
    return {
      isValid: actualCheckDigit === expectedCheckDigit,
      tac: imei15.slice(0, 8),
      snr: imei15.slice(8, 14),
      checkDigit: actualCheckDigit,
      expectedCheckDigit,
      prefix2: imei15.slice(0, 2)
    };
  }

  function resolvePhoneForTac(tacEntry) {
    const target = tacEntry.model.toLowerCase();
    const curatedMatch = allPhones.find((p) => p.isCurated && p.name.toLowerCase() === target);
    if (curatedMatch) return curatedMatch;
    const exactMatch = allPhones.find((p) => p.name.toLowerCase() === target);
    if (exactMatch) return exactMatch;

    const generated = analyzePhoneModel(
      { name: tacEntry.model, brand: tacEntry.brand },
      { isAnalyzedCustom: true }
    );
    addPhoneToCatalog(generated, true);
    state.analyzedIds.add(generated.id);
    populateBrandDropdown();
    return generated;
  }

  function renderImeiPlaceholder() {
    if (!imeiResult) return;
    imeiResult.innerHTML = `
      <div class="imei-placeholder">
        Enter any <strong>15-digit IMEI</strong> or click a <strong>Try Real Sample IMEI</strong> chip above to validate the <strong>Luhn checksum</strong>, decode <strong>Brand, Model, Storage &amp; Official Colour Variants</strong>, pull <strong>2026 Used Price</strong>, and verify on <strong>IMEICheck</strong>, <strong>iUnlocker</strong>, or <strong>Govt. Sanchar Saathi KYM</strong>.
      </div>
    `;
  }

  function runImeiScan(rawInput) {
    const digits = sanitizeImeiDigits(rawInput);
    if (imeiInput && imeiInput.value !== digits) {
      imeiInput.value = digits;
    }
    updateImeiCounter(digits);

    if (digits.length !== 15) {
      imeiResult.innerHTML = `
        <div class="imei-status-banner invalid">
          <div>
            <h3>⚠️ Incomplete IMEI (${digits.length} / 15 digits)</h3>
            <p>A standard GSMA IMEI must contain exactly <strong>15 numeric digits</strong>. Dial <strong>*#06#</strong> on any phone keypad to view it.</p>
          </div>
          <div class="imei-status-badges">
            <span class="imei-mini-pill">Entered: ${digits.length} digits</span>
          </div>
        </div>
      `;
      return;
    }

    const luhn = validateImeiLuhn(digits);
    const prefixInfo = IMEI_TAC_PREFIX_MAP[luhn.prefix2] || {
      reportingBody: `GSMA Reporting Body (${luhn.prefix2})`,
      groupLabel: `GSMA Prefix ${luhn.prefix2} Registered Manufacturer`,
      likelyBrands: ["GSMA Registered Brand"]
    };
    const exactTac = tacDatabase[luhn.tac] || null;
    const matchedPhone = exactTac ? resolvePhoneForTac(exactTac) : null;

    const detectedBrand = matchedPhone
      ? matchedPhone.brand
      : (exactTac ? exactTac.brand : (prefixInfo.likelyBrands.length === 1 ? prefixInfo.likelyBrands[0] : ""));
    const isAppleTac = detectedBrand === "Apple" || exactTac?.brand === "Apple";

    const statusHtml = luhn.isValid
      ? `
        <div class="imei-status-banner valid">
          <div>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:4px;">
              <span class="imei-valid-badge">✓ Valid IMEI</span>
              <h3 style="margin-bottom:0;">Luhn Checksum Passed</h3>
            </div>
            <p>Digit 15 (<strong>${luhn.checkDigit}</strong>) matches the GSMA Luhn checksum for TAC <strong>${luhn.tac}</strong>.</p>
          </div>
          <div class="imei-status-badges">
            <span class="imei-mini-pill">TAC: ${luhn.tac}</span>
            <span class="imei-mini-pill">Serial: ${luhn.snr}</span>
            <span class="imei-mini-pill">CD: ${luhn.checkDigit} ✓</span>
            <button type="button" class="btn-copy-imei-badge" data-copy-imei="${digits}">📋 Copy IMEI</button>
          </div>
        </div>
      `
      : `
        <div class="imei-status-banner invalid">
          <div>
            <h3>🚨 Invalid / Fake IMEI (Luhn Checksum Failed)</h3>
            <p>Digit 15 is <strong>${luhn.checkDigit}</strong>, but a valid GSMA IMEI with these first 14 digits must end in <strong>${luhn.expectedCheckDigit}</strong>. Check for a typo or avoid purchasing.</p>
          </div>
          <div class="imei-status-badges">
            <span class="imei-mini-pill">Found CD: ${luhn.checkDigit} ✗</span>
            <span class="imei-mini-pill">Expected CD: ${luhn.expectedCheckDigit}</span>
            <span class="imei-mini-pill">${escapeHtml(prefixInfo.reportingBody)}</span>
            <button type="button" class="btn-copy-imei-badge" data-copy-imei="${digits}">📋 Copy IMEI</button>
          </div>
        </div>
      `;

    const anatomyHtml = `
      <div class="imei-anatomy-grid">
        <div class="imei-digit-block tac">
          <span class="imei-part-label">TAC • Digits 1–8 (Model Code)</span>
          <div class="imei-digit-code">${luhn.tac}</div>
          <span class="imei-part-desc">${exactTac ? escapeHtml(exactTac.origin) : `Prefix ${luhn.prefix2} • ${escapeHtml(prefixInfo.reportingBody)}`}</span>
        </div>
        <div class="imei-digit-block snr">
          <span class="imei-part-label">SNR • Digits 9–14 (Serial Number)</span>
          <div class="imei-digit-code">${luhn.snr}</div>
          <span class="imei-part-desc">Unique factory unit serial assigned by ${escapeHtml(detectedBrand || "OEM")}.</span>
        </div>
        <div class="imei-digit-block ${luhn.isValid ? "cd-valid" : "cd-invalid"}">
          <span class="imei-part-label">CD • Digit 15 (Check Digit)</span>
          <div class="imei-digit-code">
            ${luhn.checkDigit}
            <span class="imei-cd-badge ${luhn.isValid ? "valid" : "invalid"}">
              ${luhn.isValid ? "Valid ✓" : `Invalid (Exp ${luhn.expectedCheckDigit})`}
            </span>
          </div>
          <span class="imei-part-desc">Luhn Mod-10 checksum verification digit.</span>
        </div>
      </div>
    `;

    let deviceCardHtml = "";
    if (exactTac && matchedPhone) {
      const antutu = getAntutuScore(matchedPhone.processor, matchedPhone.effectivePrice, matchedPhone.antutuScore);
      const dxo = getDxomarkRating(matchedPhone);
      const usedVal = getSecondHandValuation(matchedPhone, "good");
      const marketStatus = analyzePhoneMarketStatus(matchedPhone);
      const priceLabel = usedVal.isDiscontinued
        ? `Discontinued (Launch MRP ~${formatINR(matchedPhone.mrp)})`
        : `${formatINR(matchedPhone.effectivePrice)} (${marketStatus.priceStatus.label})`;

      const storageHtml = (exactTac.storageVariants || [])
        .map((st) => `<span class="storage-pill">${escapeHtml(st)}</span>`)
        .join("");
      const colorHtml = (exactTac.colorOptions || [])
        .map((clr) => `<span class="color-pill"><span class="color-dot" style="background:${getColorSwatchHex(clr)}"></span>${escapeHtml(clr)}</span>`)
        .join("");

      deviceCardHtml = `
        <div class="imei-device-card">
          <div class="imei-device-head">
            <div>
              <span class="eyebrow">DECODED HARDWARE DETAILS • ${escapeHtml(exactTac.brand.toUpperCase())}</span>
              <h4>${escapeHtml(matchedPhone.name)} <small>(${escapeHtml(exactTac.brand)} • ${usedVal.launchYear})</small></h4>
              <p class="imei-device-meta">New Street Price: <strong>${priceLabel}</strong> • 2026 Fair Used Price (Good): <strong>${usedVal.rangeText}</strong></p>
            </div>
            <span class="signal-badge ${matchedPhone.buySignal === "Buy Now" ? "signal-buy" : "signal-wait"}">${escapeHtml(matchedPhone.buySignal)}</span>
          </div>

          <div class="imei-variants-block">
            <div>
              <span class="variant-group-label">Available Storage Variants</span>
              <div class="storage-pills-row">${storageHtml}</div>
            </div>
            <div>
              <span class="variant-group-label">Official Colours (Verify exact unit colour via IMEICheck / iUnlocker)</span>
              <div class="color-pills-row">${colorHtml}</div>
            </div>
          </div>

          <div class="imei-specs-mini">
            <div class="imei-spec-pill"><span>Processor</span><strong>${escapeHtml(matchedPhone.processor)}</strong></div>
            <div class="imei-spec-pill"><span>Display</span><strong>${escapeHtml(matchedPhone.display)}</strong></div>
            <div class="imei-spec-pill"><span>AnTuTu v10 Score</span><strong>${formatAntutu(antutu)} (${getAntutuTier(antutu)})</strong></div>
            <div class="imei-spec-pill"><span>DXOMARK &amp; Camera</span><strong>${dxo.score} pts • ${escapeHtml(matchedPhone.camera)}</strong></div>
          </div>

          <div class="trap-alert-box">
            <div>
              <span class="trap-badge-title">⚠️ Hidden Trap Alert</span>
              <span class="trap-text">${escapeHtml(matchedPhone.hiddenTrap)}</span>
            </div>
          </div>

          <div class="imei-card-actions">
            <button type="button" class="btn-used-market" data-used-id="${matchedPhone.id}">♻️ Check Used Market &amp; Deals</button>
            <button type="button" class="btn-asli" data-asli-id="${matchedPhone.id}">🧮 TrueCost Calculator</button>
            ${renderBuyButtonsHtml(matchedPhone, true)}
          </div>
        </div>
      `;
    } else {
      deviceCardHtml = `
        <div class="imei-device-card">
          <div class="imei-device-head">
            <div>
              <span class="eyebrow">MANUFACTURER GROUP DETECTED • PREFIX ${luhn.prefix2}</span>
              <h4>${escapeHtml(prefixInfo.groupLabel)}</h4>
              <p class="imei-device-meta">${escapeHtml(prefixInfo.reportingBody)} • TAC <strong>${luhn.tac}</strong></p>
            </div>
          </div>
          <div class="imei-specs-mini">
            <div class="imei-spec-pill"><span>Manufacturer Group (Prefix ${luhn.prefix2})</span><strong>${escapeHtml(prefixInfo.likelyBrands.join(", "))}</strong></div>
            <div class="imei-spec-pill"><span>TAC Code (Digits 1–8)</span><strong>${luhn.tac}</strong></div>
          </div>
          <div class="imei-disclaimer">
            ${luhn.isValid
              ? "Valid IMEI format! Exact factory colour &amp; storage require live GSMA/OEM lookup."
              : "Check digit is invalid, and TAC is not in the local model dictionary. Verify live on IMEICheck or Sanchar Saathi KYM."}
          </div>
        </div>
      `;
    }

    const officialCardHtml = `
      <div class="imei-official-card">
        <div>
          <span class="eyebrow">LIVE GSMA &amp; OFFICIAL VERIFICATION</span>
          <h4>Factory Colour, Storage &amp; Blacklist Status</h4>
        </div>

        <div class="imei-disclaimer">
          <strong>Auto-Copy Convenience:</strong> Clicking any portal below automatically copies <strong>${digits}</strong> to your clipboard — just paste it directly on the opened page!
        </div>

        <div class="imei-portal-grid">
          <a href="https://imeicheck.com/imei-check?imei=${encodeURIComponent(digits)}" target="_blank" rel="noopener noreferrer" class="btn-portal imeicheck" data-auto-copy-imei="${digits}">
            <span>🔍 IMEICheck (Model, Colour &amp; Storage — All Brands)</span>
            <span>↗</span>
          </a>
          <a href="https://iunlocker.com/check_imei.php?imei=${encodeURIComponent(digits)}" target="_blank" rel="noopener noreferrer" class="btn-portal iunlocker${isAppleTac ? " apple-highlight" : ""}" data-auto-copy-imei="${digits}">
            <span>🍎 iUnlocker (Best for Apple iPhone Colour/Storage)${isAppleTac ? '<span class="portal-apple-tag">★ Apple TAC Detected</span>' : ""}</span>
            <span>↗</span>
          </a>
          <a href="https://ceir.sancharsaathi.gov.in/Device/SancharSaathiKym.jsp" target="_blank" rel="noopener noreferrer" class="btn-portal ceir" data-auto-copy-imei="${digits}">
            <span>🇮🇳 Govt. Sanchar Saathi KYM (Stolen / Blacklist Check)</span>
            <span>↗</span>
          </a>
        </div>
      </div>
    `;

    imeiResult.innerHTML = `
      ${statusHtml}
      ${anatomyHtml}
      <div class="imei-decode-grid">
        ${deviceCardHtml}
        ${officialCardHtml}
      </div>
    `;
  }

  // Boot immediately with curated + universal fallback catalog, then hydrate open GitHub datasets
  initializeBaseCatalog();
  populateBrandDropdown();
  renderCatalog();
  renderBattle();
  seedAdvisorGreeting();
  renderImeiPlaceholder();

  // IMEI Scanner Event Listeners
  if (navImeiLink && imeiInput) {
    navImeiLink.addEventListener("click", () => {
      setTimeout(() => imeiInput.focus(), 250);
    });
  }
  if (imeiInput) {
    imeiInput.addEventListener("input", (e) => {
      const cleaned = sanitizeImeiDigits(e.target.value);
      if (e.target.value !== cleaned) e.target.value = cleaned;
      updateImeiCounter(cleaned);
    });
  }
  if (imeiForm) {
    imeiForm.addEventListener("submit", (e) => {
      e.preventDefault();
      runImeiScan(imeiInput.value);
    });
  }
  if (imeiClearBtn) {
    imeiClearBtn.addEventListener("click", () => {
      imeiInput.value = "";
      updateImeiCounter("");
      renderImeiPlaceholder();
      imeiInput.focus();
    });
  }
  imeiSampleChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      const sampleImei = chip.dataset.imei || "";
      imeiInput.value = sampleImei;
      runImeiScan(sampleImei);
    });
  });

  hydrateOpenMobileDatasets();
})();
