#!/usr/bin/env python3
"""
Automated Smartphone Catalog Ingestion Pipeline (`fetch_all_phones.py`)

Pulls complete brand directories and all device models from open-source smartphone
databases/APIs:
  - gsmarena-api   : azharimm/phone-specs-api compatible REST endpoint
  - gsmarena-html  : Direct GSMArena HTML scraping (BeautifulSoup or stdlib fallback)
  - github-dataset : Open JSON/CSV/NDJSON smartphone datasets (e.g. ilyasozkurt, foykes, TechAPI)
  - auto           : Tries gsmarena-api, falls back to gsmarena-html if unavailable

Features:
  - Pagination across all brands & pages
  - Rate-limiting with random jitter & exponential backoff on HTTP 429/5xx
  - Atomic SQLite checkpoint/resume (`brand_checkpoints` + `device_queue`)
  - Full standardized spec extraction & deduplicated SQLite + FTS5 storage
"""

from __future__ import annotations

import argparse
import ast
import csv
import gzip
import html as html_lib
import io
import json
import logging
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from html.parser import HTMLParser
from pathlib import Path
from typing import Any, Optional

PROJECT_ROOT = Path(__file__).resolve().parent.parent
if str(PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(PROJECT_ROOT))

from db.database import (
    DEFAULT_DB_PATH,
    canonical_brand_name,
    init_db,
    slugify,
    upsert_brand,
    upsert_phone,
)

try:
    import requests  # type: ignore
except ImportError:
    requests = None  # type: ignore

try:
    from bs4 import BeautifulSoup  # type: ignore
except ImportError:
    BeautifulSoup = None  # type: ignore


DEFAULT_API_BASE = "https://phone-specs-api.azharimm.dev"
DEFAULT_HTML_BASE = "https://www.gsmarena.com"
DEFAULT_ILYAS_BRANDS_URL = "https://raw.githubusercontent.com/ilyasozkurt/mobilephone-brands-and-models/master/brands.json"
DEFAULT_ILYAS_DEVICES_URL = "https://raw.githubusercontent.com/ilyasozkurt/mobilephone-brands-and-models/master/devices.json"

USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    "Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0",
]

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(message)s",
    datefmt="%H:%M:%S",
)
logger = logging.getLogger("fetch_all_phones")


class HttpClientError(RuntimeError):
    """Raised when HTTP fetching fails after all retries."""


@dataclass
class FetchConfig:
    source: str = "auto"
    api_base: str = DEFAULT_API_BASE
    html_base: str = DEFAULT_HTML_BASE
    dataset_url: Optional[str] = None
    brands_url: Optional[str] = None
    dataset_file: Optional[Path] = None
    db_path: Path = DEFAULT_DB_PATH
    min_delay: float = 0.55
    max_delay: float = 1.25
    max_retries: int = 5
    backoff_base: float = 1.5
    timeout: float = 25.0
    limit_brands: Optional[int] = None
    limit_phones: Optional[int] = None
    index_only: bool = False
    retry_failed: bool = False
    reset_checkpoint: bool = False


class ResilientHttpClient:
    """Rate-limited HTTP client with exponential backoff, jitter, and stdlib fallback."""

    def __init__(self, cfg: FetchConfig) -> None:
        self.cfg = cfg
        self._last_request_ts = 0.0
        self._session = requests.Session() if requests is not None else None

    def _respect_rate_limit(self) -> None:
        elapsed = time.monotonic() - self._last_request_ts
        target_delay = random.uniform(self.cfg.min_delay, self.cfg.max_delay)
        if elapsed < target_delay:
            time.sleep(target_delay - elapsed)

    def get_text(self, url: str, accept_json: bool = False) -> str:
        last_exc: Optional[Exception] = None
        for attempt in range(self.cfg.max_retries + 1):
            self._respect_rate_limit()
            headers = {
                "User-Agent": random.choice(USER_AGENTS),
                "Accept": "application/json" if accept_json else "text/html,application/xhtml+xml,*/*",
                "Accept-Encoding": "gzip, deflate",
                "Accept-Language": "en-US,en;q=0.9",
            }
            try:
                self._last_request_ts = time.monotonic()
                if self._session is not None:
                    resp = self._session.get(url, headers=headers, timeout=self.cfg.timeout)
                    if resp.status_code in (429, 500, 502, 503, 504):
                        raise urllib.error.HTTPError(
                            url, resp.status_code, resp.reason, resp.headers, None  # type: ignore[arg-type]
                        )
                    resp.raise_for_status()
                    return resp.text
                req = urllib.request.Request(url, headers=headers)
                with urllib.request.urlopen(req, timeout=self.cfg.timeout) as resp:
                    raw = resp.read()
                    if resp.headers.get("Content-Encoding", "").lower() == "gzip":
                        raw = gzip.decompress(raw)
                    charset = resp.headers.get_content_charset() or "utf-8"
                    return raw.decode(charset, errors="replace")
            except urllib.error.HTTPError as exc:
                last_exc = exc
                if exc.code in (400, 404) and attempt == 0:
                    raise HttpClientError(f"HTTP {exc.code} for {url}") from exc
                retry_after = None
                if exc.headers and "Retry-After" in exc.headers:
                    try:
                        retry_after = float(exc.headers["Retry-After"])
                    except ValueError:
                        retry_after = None
                sleep_s = retry_after if retry_after is not None else (
                    self.cfg.backoff_base * (2 ** attempt) + random.uniform(0.15, 0.85)
                )
                logger.warning("HTTP %s on %s (attempt %d/%d) — backing off %.1fs",
                               exc.code, url, attempt + 1, self.cfg.max_retries + 1, sleep_s)
                time.sleep(sleep_s)
            except Exception as exc:  # noqa: BLE001
                last_exc = exc
                sleep_s = self.cfg.backoff_base * (2 ** attempt) + random.uniform(0.15, 0.85)
                logger.warning("Request error on %s (%s, attempt %d/%d) — retrying in %.1fs",
                               url, exc, attempt + 1, self.cfg.max_retries + 1, sleep_s)
                time.sleep(sleep_s)
        raise HttpClientError(f"Failed to fetch {url}: {last_exc}")

    def get_json(self, url: str) -> dict[str, Any] | list[Any]:
        text = self.get_text(url, accept_json=True)
        return json.loads(text)


# =============================================================================
# Spec Extraction & Standardization Helpers
# =============================================================================

def clean_html_entities(text: str) -> str:
    return " ".join(html_lib.unescape(str(text or "")).replace("\xa0", " ").split())


def parse_release_year(release_text: str) -> Optional[int]:
    if not release_text:
        return None
    matches = re.findall(r"\b(199\d|20[0-3]\d)\b", release_text)
    return int(matches[0]) if matches else None


def parse_display_specs(size_str: str, type_str: str, res_str: str) -> dict[str, Any]:
    size_clean = clean_html_entities(size_str)
    type_clean = clean_html_entities(type_str)
    res_clean = clean_html_entities(res_str)
    raw_parts = [p for p in (type_clean, size_clean, res_clean) if p]
    raw = " | ".join(raw_parts)

    size_match = re.search(r'(\d+(?:\.\d+)?)\s*(?:inches|"|″)', size_clean or raw, re.IGNORECASE)
    hz_match = re.search(r"(\d{2,3})\s*Hz", type_clean or raw, re.IGNORECASE)
    res_match = re.search(r"(\d{3,4}\s*x\s*\d{3,4}\s*pixels?)", res_clean or raw, re.IGNORECASE)

    return {
        "size": size_clean,
        "size_inches": float(size_match.group(1)) if size_match else None,
        "type": type_clean,
        "refresh_rate": f"{hz_match.group(1)}Hz" if hz_match else "",
        "refresh_rate_hz": int(hz_match.group(1)) if hz_match else None,
        "resolution": res_match.group(1).strip() if res_match else res_clean,
        "raw": raw,
    }


def parse_processor_specs(chipset: str, cpu: str, gpu: str) -> dict[str, Any]:
    chip_c = clean_html_entities(chipset)
    cpu_c = clean_html_entities(cpu)
    gpu_c = clean_html_entities(gpu)
    raw_parts = [p for p in (chip_c, cpu_c, gpu_c) if p]
    return {
        "chipset": chip_c,
        "cpu": cpu_c,
        "gpu": gpu_c,
        "raw": " | ".join(raw_parts),
    }


def parse_ram_storage_variants(internal_str: str) -> list[str]:
    cleaned = clean_html_entities(internal_str)
    if not cleaned:
        return []
    return [p.strip() for p in re.split(r"[,;/]", cleaned) if p.strip()]


def parse_camera_specs(modules: str, features: str, video: str) -> dict[str, Any]:
    mod_c = clean_html_entities(modules)
    feat_c = clean_html_entities(features)
    vid_c = clean_html_entities(video)
    raw_parts = [p for p in (mod_c, vid_c, feat_c) if p]
    return {
        "modules": mod_c,
        "features": feat_c,
        "video": vid_c,
        "raw": " | ".join(raw_parts),
    }


def parse_battery_specs(battery_type: str, charging: str) -> dict[str, Any]:
    bat_c = clean_html_entities(battery_type)
    chg_c = clean_html_entities(charging)
    raw_parts = [p for p in (bat_c, chg_c) if p]
    raw = " | ".join(raw_parts)
    mah_match = re.search(r"(\d{3,5})\s*mAh", raw, re.IGNORECASE)
    watt_matches = [float(w) for w in re.findall(r"(\d+(?:\.\d+)?)\s*W\b", chg_c or raw, re.IGNORECASE)]
    return {
        "capacity_mah": int(mah_match.group(1)) if mah_match else None,
        "charging_watts": max(watt_matches) if watt_matches else None,
        "raw": raw,
    }


def parse_network_specs(tech: str, bands_5g: str = "", bands_4g: str = "") -> dict[str, Any]:
    tech_c = clean_html_entities(tech)
    b5_c = clean_html_entities(bands_5g)
    b4_c = clean_html_entities(bands_4g)
    combined = " ".join(p for p in (tech_c, b5_c, b4_c) if p).strip()
    has_5g = bool(re.search(r"\b5G\b", combined, re.IGNORECASE) or b5_c)
    has_4g = bool(re.search(r"\b(4G|LTE)\b", combined, re.IGNORECASE) or b4_c)
    return {
        "technology": tech_c,
        "has_5g": has_5g,
        "has_4g": has_4g,
        "raw": tech_c or combined,
    }


def parse_price_specs(price_raw: str) -> dict[str, Any]:
    raw = clean_html_entities(price_raw)
    if not raw:
        return {"amount": None, "currency": "", "usd_estimate": None, "raw": ""}

    eur_match = re.search(r"(\d[\d,\.]*)\s*EUR", raw, re.IGNORECASE)
    usd_match = re.search(r"(?:\$|USD\s*)(\d[\d,\.]*)|(\d[\d,\.]*)\s*USD", raw, re.IGNORECASE)
    inr_match = re.search(r"(?:₹|INR\s*)(\d[\d,\.]*)|(\d[\d,\.]*)\s*INR", raw, re.IGNORECASE)

    amount: Optional[float] = None
    currency = ""
    usd_est: Optional[float] = None

    if usd_match:
        val_str = (usd_match.group(1) or usd_match.group(2)).replace(",", "")
        amount = float(val_str)
        currency = "USD"
        usd_est = amount
    elif eur_match:
        amount = float(eur_match.group(1).replace(",", ""))
        currency = "EUR"
        usd_est = round(amount * 1.08, 2)
    elif inr_match:
        val_str = (inr_match.group(1) or inr_match.group(2)).replace(",", "")
        amount = float(val_str)
        currency = "INR"
        usd_est = round(amount / 84.0, 2)

    return {
        "amount": amount,
        "currency": currency,
        "usd_estimate": usd_est,
        "raw": raw,
    }


def build_standardized_phone(
    *,
    brand: str,
    model_name: str,
    slug: str,
    source: str,
    source_url: str,
    thumbnail_url: Optional[str],
    images: list[str],
    release_date_raw: str,
    display: dict[str, Any],
    processor: dict[str, Any],
    ram_storage_variants: list[str],
    rear_camera: dict[str, Any],
    front_camera: dict[str, Any],
    battery: dict[str, Any],
    os_name: str,
    network: dict[str, Any],
    price: dict[str, Any],
    raw_specs: dict[str, Any],
) -> dict[str, Any]:
    return {
        "brand": canonical_brand_name(brand),
        "model_name": clean_html_entities(model_name),
        "slug": slug,
        "source": source,
        "source_url": source_url,
        "release_year": parse_release_year(release_date_raw),
        "release_date_raw": clean_html_entities(release_date_raw),
        "thumbnail_url": thumbnail_url,
        "images": [img for img in dict.fromkeys(images) if img],
        "display": display,
        "processor": processor,
        "ram_storage_variants": ram_storage_variants,
        "rear_camera": rear_camera,
        "front_camera": front_camera,
        "battery": battery,
        "os": clean_html_entities(os_name),
        "network": network,
        "price": price,
        "raw_specs": raw_specs,
    }


def parse_gsmarena_tooltip_summary(item: dict[str, Any], source_name: str) -> dict[str, Any]:
    """Parse GSMArena brand listing <img title='...'> summary into standardized phone."""
    title = html_lib.unescape(item.get("summary_title") or "")
    announced_m = re.search(r"Announced\s+([^.]+)\.", title, re.I)
    disp_m = re.search(r"Features\s+([^,]+display)", title, re.I)
    chip_m = re.search(r",\s*([^,]+chipset)", title, re.I)
    bat_m = re.search(r",\s*(\d+\s*mAh\s*battery)", title, re.I)
    storage_m = re.search(r"battery,\s*([^.]+?)\.", title, re.I)

    release_raw = announced_m.group(1).strip() if announced_m else ""
    disp_raw = disp_m.group(1).strip() if disp_m else ""
    chip_raw = chip_m.group(1).replace("chipset", "").strip() if chip_m else ""
    bat_raw = bat_m.group(1).strip() if bat_m else ""
    variants = parse_ram_storage_variants(storage_m.group(1)) if storage_m else []

    return build_standardized_phone(
        brand=item["brand_name"],
        model_name=item["model_name"],
        slug=item["slug"],
        source=source_name,
        source_url=item["detail_url"],
        thumbnail_url=item.get("thumbnail_url"),
        images=[item["thumbnail_url"]] if item.get("thumbnail_url") else [],
        release_date_raw=release_raw,
        display=parse_display_specs(disp_raw, "", ""),
        processor=parse_processor_specs(chip_raw, "", ""),
        ram_storage_variants=variants,
        rear_camera=parse_camera_specs("", "", ""),
        front_camera=parse_camera_specs("", "", ""),
        battery=parse_battery_specs(bat_raw, ""),
        os_name="",
        network=parse_network_specs("5G" if "5G" in item["model_name"] else ""),
        price=parse_price_specs(""),
        raw_specs={"tooltip_summary": title} if title else {},
    )


# =============================================================================
# Source 1: azharimm/phone-specs-api Adapter
# =============================================================================

class PhoneSpecsApiAdapter:
    """Adapter for GSMArena-backed REST APIs (azharimm/phone-specs-api)."""

    source_name = "gsmarena-api"

    def __init__(self, http: ResilientHttpClient, base_url: str) -> None:
        self.http = http
        self.base_url = base_url.rstrip("/")

    def fetch_brands(self) -> list[dict[str, Any]]:
        payload = self.http.get_json(f"{self.base_url}/brands")
        items = payload.get("data", []) if isinstance(payload, dict) else []
        brands = []
        for item in items:
            slug = item.get("brand_slug") or slugify(item.get("brand_name", ""))
            brands.append({
                "brand_name": item.get("brand_name", "").strip(),
                "brand_slug": slug,
                "brand_url": item.get("detail") or f"{self.base_url}/brands/{slug}",
                "device_count": int(item.get("device_count") or 0),
            })
        return brands

    def fetch_brand_page(self, brand: dict[str, Any], page: int) -> tuple[list[dict[str, Any]], int]:
        sep = "&" if "?" in brand["brand_url"] else "?"
        url = f"{brand['brand_url']}{sep}page={page}"
        payload = self.http.get_json(url)
        data = payload.get("data", {}) if isinstance(payload, dict) else {}
        last_page = int(data.get("last_page") or 1)
        phones = []
        for p in data.get("phones", []):
            slug = p.get("slug") or slugify(p.get("phone_name", ""))
            phones.append({
                "slug": slug,
                "brand_slug": brand["brand_slug"],
                "brand_name": brand["brand_name"],
                "model_name": p.get("phone_name", "").strip(),
                "detail_url": p.get("detail") or f"{self.base_url}/{slug}",
                "thumbnail_url": p.get("image"),
            })
        return phones, last_page

    def fetch_phone_detail(self, queue_item: dict[str, Any]) -> dict[str, Any]:
        payload = self.http.get_json(queue_item["detail_url"])
        data = payload.get("data", {}) if isinstance(payload, dict) else {}

        spec_map: dict[str, dict[str, str]] = {}
        for section in data.get("specifications", []):
            title = str(section.get("title") or "").strip().lower()
            entries: dict[str, str] = {}
            for sp in section.get("specs", []):
                key = str(sp.get("key") or "").strip().lower()
                val = ", ".join(str(v).strip() for v in (sp.get("val") or []) if str(v).strip())
                entries[key] = val
            spec_map[title] = entries

        net = spec_map.get("network", {})
        launch = spec_map.get("launch", {})
        disp = spec_map.get("display", {})
        plat = spec_map.get("platform", {})
        mem = spec_map.get("memory", {})
        main_cam = spec_map.get("main camera", {})
        selfie_cam = spec_map.get("selfie camera", {})
        bat = spec_map.get("battery", {})
        misc = spec_map.get("misc", {})

        rear_modules = next((v for k, v in main_cam.items() if k in ("single", "dual", "triple", "quad", "penta")), "")
        front_modules = next((v for k, v in selfie_cam.items() if k in ("single", "dual", "triple")), "")

        images = list(data.get("phone_images") or [])
        thumb = data.get("thumbnail") or queue_item.get("thumbnail_url")
        if thumb and thumb not in images:
            images.insert(0, thumb)

        return build_standardized_phone(
            brand=data.get("brand") or queue_item["brand_name"],
            model_name=data.get("phone_name") or queue_item["model_name"],
            slug=queue_item["slug"],
            source=self.source_name,
            source_url=queue_item["detail_url"],
            thumbnail_url=thumb,
            images=images,
            release_date_raw=data.get("release_date") or launch.get("status") or launch.get("announced", ""),
            display=parse_display_specs(disp.get("size", ""), disp.get("type", ""), disp.get("resolution", "")),
            processor=parse_processor_specs(plat.get("chipset", ""), plat.get("cpu", ""), plat.get("gpu", "")),
            ram_storage_variants=parse_ram_storage_variants(mem.get("internal", "") or data.get("storage", "")),
            rear_camera=parse_camera_specs(rear_modules, main_cam.get("features", ""), main_cam.get("video", "")),
            front_camera=parse_camera_specs(front_modules, selfie_cam.get("features", ""), selfie_cam.get("video", "")),
            battery=parse_battery_specs(bat.get("type", ""), bat.get("charging", "")),
            os_name=data.get("os") or plat.get("os", ""),
            network=parse_network_specs(net.get("technology", ""), net.get("5g bands", ""), net.get("4g bands", "")),
            price=parse_price_specs(misc.get("price", "")),
            raw_specs=spec_map,
        )


# =============================================================================
# Source 2: Direct GSMArena HTML Scraper (BeautifulSoup + Stdlib Fallback)
# =============================================================================

class _StdlibSpecTableParser(HTMLParser):
    """Zero-dependency fallback HTML parser for GSMArena device spec pages."""

    def __init__(self) -> None:
        super().__init__()
        self.in_h1 = False
        self.h1_text: list[str] = []
        self.in_td_ttl = False
        self.in_td_nfo = False
        self.in_th = False
        self.current_section = "general"
        self.current_key = ""
        self.current_val_parts: list[str] = []
        self.spec_tables: dict[str, dict[str, str]] = {}
        self.main_photo_src: Optional[str] = None
        self.in_photo_div = False

    def handle_starttag(self, tag: str, attrs: list[tuple[str, Optional[str]]]) -> None:
        attr_dict = dict(attrs)
        cls = attr_dict.get("class") or ""
        if tag == "div" and "specs-photo-main" in cls:
            self.in_photo_div = True
        elif tag == "img" and self.in_photo_div and not self.main_photo_src:
            self.main_photo_src = attr_dict.get("src")
        elif tag == "h1" and "specs-phone-name-title" in cls:
            self.in_h1 = True
        elif tag == "th":
            self.in_th = True
            self.current_val_parts = []
        elif tag == "td" and "ttl" in cls:
            self.in_td_ttl = True
            self.current_val_parts = []
        elif tag == "td" and "nfo" in cls:
            self.in_td_nfo = True
            self.current_val_parts = []

    def handle_endtag(self, tag: str) -> None:
        if tag == "div":
            self.in_photo_div = False
        elif tag == "h1":
            self.in_h1 = False
        elif tag == "th" and self.in_th:
            self.current_section = " ".join("".join(self.current_val_parts).split()).lower() or "general"
            self.spec_tables.setdefault(self.current_section, {})
            self.in_th = False
        elif tag == "td" and self.in_td_ttl:
            self.current_key = " ".join("".join(self.current_val_parts).split()).lower()
            self.in_td_ttl = False
        elif tag == "td" and self.in_td_nfo:
            val = " ".join("".join(self.current_val_parts).split())
            if self.current_key:
                self.spec_tables.setdefault(self.current_section, {})[self.current_key] = val
            self.in_td_nfo = False

    def handle_data(self, data: str) -> None:
        if self.in_h1:
            self.h1_text.append(data)
        if self.in_th or self.in_td_ttl or self.in_td_nfo:
            self.current_val_parts.append(data)


class GsmaHtmlScraperAdapter:
    """Direct GSMArena HTML scraper supporting BeautifulSoup or stdlib fallback."""

    source_name = "gsmarena-html"

    def __init__(self, http: ResilientHttpClient, base_url: str) -> None:
        self.http = http
        self.base_url = base_url.rstrip("/")

    def fetch_brands(self) -> list[dict[str, Any]]:
        html = self.http.get_text(f"{self.base_url}/makers.php3")
        brands: list[dict[str, Any]] = []

        if BeautifulSoup is not None:
            soup = BeautifulSoup(html, "html.parser")
            for td in soup.select("div.st-text td"):
                a = td.find("a")
                if not a or not a.get("href"):
                    continue
                span = a.find("span")
                count = 0
                if span:
                    m = re.search(r"(\d+)", span.get_text())
                    count = int(m.group(1)) if m else 0
                    span.extract()
                name = " ".join(a.get_text().split())
                href = urllib.parse.urljoin(self.base_url + "/", a["href"])
                slug = a["href"].split("-phones-")[0]
                brands.append({
                    "brand_name": name,
                    "brand_slug": slug,
                    "brand_url": href,
                    "device_count": count,
                })
        else:
            for match in re.finditer(
                r'<a\s+href=["\']?([^\s"\'>]+-phones-\d+\.php)["\']?[^>]*>([^<]+)<br\s*/?>\s*<span>(\d+)\s+devices</span></a>',
                html,
                re.IGNORECASE,
            ):
                href_rel, name, cnt = match.groups()
                brands.append({
                    "brand_name": clean_html_entities(name),
                    "brand_slug": href_rel.split("-phones-")[0],
                    "brand_url": urllib.parse.urljoin(self.base_url + "/", href_rel),
                    "device_count": int(cnt),
                })

        return brands

    @staticmethod
    def _build_page_url(brand_url: str, page: int) -> str:
        if page <= 1:
            return brand_url
        m = re.search(r"^(.*)-phones-(\d+)\.php$", brand_url)
        if m:
            return f"{m.group(1)}-phones-f-{m.group(2)}-0-p{page}.php"
        return brand_url

    def fetch_brand_page(self, brand: dict[str, Any], page: int) -> tuple[list[dict[str, Any]], int]:
        url = self._build_page_url(brand["brand_url"], page)
        html = self.http.get_text(url)
        phones: list[dict[str, Any]] = []
        last_page = 1

        if BeautifulSoup is not None:
            soup = BeautifulSoup(html, "html.parser")
            for a in soup.select("div.makers li a"):
                href = a.get("href")
                if not href:
                    continue
                img = a.find("img")
                model = " ".join(a.get_text().split())
                phones.append({
                    "slug": href.replace(".php", ""),
                    "brand_slug": brand["brand_slug"],
                    "brand_name": brand["brand_name"],
                    "model_name": model,
                    "detail_url": urllib.parse.urljoin(self.base_url + "/", href),
                    "thumbnail_url": img.get("src") if img else None,
                    "summary_title": img.get("title") if img else "",
                })
            page_nums = [int(x.get_text()) for x in soup.select("div.nav-pages a") if x.get_text().strip().isdigit()]
            if page_nums:
                last_page = max(page_nums)
        else:
            makers_block = html
            m_makers = re.search(r'<div\s+class=["\']makers["\'][^>]*>(.*?)</div>', html, re.I | re.S)
            if m_makers:
                makers_block = m_makers.group(1)

            for m in re.finditer(
                r'<a\s+href=["\']?([^\s"\'>]+\.php)["\']?[^>]*>\s*<img\s+([^>]+)>\s*<strong><span>(.*?)</span></strong>',
                makers_block,
                re.I | re.S,
            ):
                href, img_attrs, model_raw = m.groups()
                src_m = re.search(r'src=["\']?([^\s"\'>]+)', img_attrs, re.I)
                title_m = re.search(r'title="([^"]*)"', img_attrs, re.I)
                model = clean_html_entities(re.sub(r"<[^>]+>", "", model_raw))
                phones.append({
                    "slug": href.replace(".php", ""),
                    "brand_slug": brand["brand_slug"],
                    "brand_name": brand["brand_name"],
                    "model_name": model,
                    "detail_url": urllib.parse.urljoin(self.base_url + "/", href),
                    "thumbnail_url": src_m.group(1) if src_m else None,
                    "summary_title": title_m.group(1) if title_m else "",
                })

            m_nav = re.search(r'<div\s+class=["\']nav-pages["\'][^>]*>(.*?)</div>', html, re.I | re.S)
            if m_nav:
                nums = [int(x) for x in re.findall(r'-p(\d+)\.php', m_nav.group(1))]
                if nums:
                    last_page = max(nums)

        return phones, last_page

    def fetch_phone_detail(self, queue_item: dict[str, Any]) -> dict[str, Any]:
        html = self.http.get_text(queue_item["detail_url"])
        spec_map: dict[str, dict[str, str]] = {}
        title = queue_item["model_name"]
        thumb = queue_item.get("thumbnail_url")

        if BeautifulSoup is not None:
            soup = BeautifulSoup(html, "html.parser")
            h1 = soup.select_one("h1.specs-phone-name-title")
            if h1:
                title = " ".join(h1.get_text().split())
            img = soup.select_one("div.specs-photo-main img")
            if img and img.get("src"):
                thumb = img["src"]
            for table in soup.select("div#specs-list table"):
                th = table.find("th")
                section = " ".join(th.get_text().split()).lower() if th else "general"
                entries = spec_map.setdefault(section, {})
                for tr in table.find_all("tr"):
                    ttl = tr.find("td", class_="ttl")
                    nfo = tr.find("td", class_="nfo")
                    if ttl and nfo:
                        entries[" ".join(ttl.get_text().split()).lower()] = " ".join(nfo.get_text().split())
        else:
            parser = _StdlibSpecTableParser()
            parser.feed(html)
            if parser.h1_text:
                title = " ".join("".join(parser.h1_text).split())
            if parser.main_photo_src:
                thumb = parser.main_photo_src
            spec_map = parser.spec_tables

        net = spec_map.get("network", {})
        launch = spec_map.get("launch", {})
        disp = spec_map.get("display", {})
        plat = spec_map.get("platform", {})
        mem = spec_map.get("memory", {})
        main_cam = spec_map.get("main camera", {})
        selfie_cam = spec_map.get("selfie camera", {})
        bat = spec_map.get("battery", {})
        misc = spec_map.get("misc", {})

        rear_modules = next((v for k, v in main_cam.items() if k in ("single", "dual", "triple", "quad", "penta")), "")
        front_modules = next((v for k, v in selfie_cam.items() if k in ("single", "dual", "triple")), "")

        return build_standardized_phone(
            brand=queue_item["brand_name"],
            model_name=title,
            slug=queue_item["slug"],
            source=self.source_name,
            source_url=queue_item["detail_url"],
            thumbnail_url=thumb,
            images=[thumb] if thumb else [],
            release_date_raw=launch.get("status") or launch.get("announced", ""),
            display=parse_display_specs(disp.get("size", ""), disp.get("type", ""), disp.get("resolution", "")),
            processor=parse_processor_specs(plat.get("chipset", ""), plat.get("cpu", ""), plat.get("gpu", "")),
            ram_storage_variants=parse_ram_storage_variants(mem.get("internal", "")),
            rear_camera=parse_camera_specs(rear_modules, main_cam.get("features", ""), main_cam.get("video", "")),
            front_camera=parse_camera_specs(front_modules, selfie_cam.get("features", ""), selfie_cam.get("video", "")),
            battery=parse_battery_specs(bat.get("type", ""), bat.get("charging", "")),
            os_name=plat.get("os", ""),
            network=parse_network_specs(net.get("technology", ""), net.get("5g bands", ""), net.get("4g bands", "")),
            price=parse_price_specs(misc.get("price", "")),
            raw_specs=spec_map,
        )


# =============================================================================
# Source 3: Open-Source Bulk JSON/CSV/NDJSON Dataset Loader
# =============================================================================

def _decode_csv_cell(val: str) -> str:
    s = (val or "").strip()
    if (s.startswith("b'") and s.endswith("'")) or (s.startswith('b"') and s.endswith('"')):
        try:
            decoded = ast.literal_eval(s)
            if isinstance(decoded, bytes):
                return decoded.decode("utf-8", errors="replace").strip()
        except Exception:  # noqa: BLE001
            pass
    return s


def ingest_bulk_json_dataset(
    conn: Any,
    http: ResilientHttpClient,
    dataset_url: Optional[str],
    dataset_file: Optional[Path],
    brands_url: Optional[str] = None,
    limit_phones: Optional[int] = None,
) -> int:
    """Ingest a bulk open-source JSON, CSV, or NDJSON smartphone dataset into SQLite."""
    brand_map: dict[str, str] = {}
    if brands_url:
        logger.info("Fetching brands map from %s...", brands_url)
        b_raw = http.get_json(brands_url)
        b_items = b_raw.get("RECORDS", []) if isinstance(b_raw, dict) else b_raw
        for b in b_items:
            bid = str(b.get("id") or "")
            bname = str(b.get("name") or "").strip()
            if bid and bname:
                brand_map[bid] = bname
                upsert_brand(conn, bname)
        conn.commit()
        logger.info("Loaded %d brands from brands directory.", len(brand_map))

    if dataset_file is not None:
        raw_text = Path(dataset_file).read_text(encoding="utf-8", errors="replace")
        source_url = str(dataset_file)
    elif dataset_url:
        logger.info("Downloading dataset from %s...", dataset_url)
        raw_text = http.get_text(dataset_url, accept_json=True)
        source_url = dataset_url
    else:
        raise ValueError("Provide --dataset-url or --dataset-file for github-dataset source.")

    stripped = raw_text.lstrip()
    records: list[dict[str, Any]]
    if (dataset_url and dataset_url.lower().endswith(".csv")) or (
        dataset_file and str(dataset_file).lower().endswith(".csv")
    ):
        reader = csv.DictReader(io.StringIO(raw_text))
        records = [{k: _decode_csv_cell(v) for k, v in row.items() if k} for row in reader]
    elif stripped.startswith("["):
        records = json.loads(raw_text)
    elif stripped.startswith("{"):
        parsed = json.loads(raw_text)
        records = (
            parsed.get("RECORDS")
            or parsed.get("data")
            or parsed.get("phones")
            or parsed.get("devices")
            or [parsed]
        )
    else:
        records = [json.loads(line) for line in raw_text.splitlines() if line.strip()]

    ingested = 0
    for idx, rec in enumerate(records):
        if limit_phones is not None and ingested >= limit_phones:
            break

        # Support ilyasozkurt nested `specifications` JSON string
        nested_specs: dict[str, Any] = {}
        if isinstance(rec.get("specifications"), str) and rec["specifications"].strip().startswith("{"):
            try:
                nested_specs = json.loads(rec["specifications"])
            except json.JSONDecodeError:
                nested_specs = {}
        elif isinstance(rec.get("specifications"), dict):
            nested_specs = rec["specifications"]

        brand_id_ref = str(rec.get("brand_id") or "")
        brand = str(
            rec.get("brand")
            or brand_map.get(brand_id_ref, "")
            or rec.get("oem")
            or rec.get("Brand")
            or "Unknown"
        )
        model = str(
            rec.get("model_name")
            or rec.get("model")
            or rec.get("Model Name")
            or rec.get("name")
            or rec.get("Device")
            or ""
        ).strip()
        if not model:
            continue

        slug = slugify(rec.get("slug") or f"{brand}-{model}-{idx}")
        images = rec.get("images") or []
        if isinstance(images, str):
            images = [images]
        pic = rec.get("picture") or rec.get("image") or rec.get("Model Image") or rec.get("thumbnail")
        if pic and pic not in images:
            images = [pic, *images]

        disp_raw = rec.get("display")
        if isinstance(disp_raw, dict):
            display = parse_display_specs(
                str(disp_raw.get("size", "")),
                str(disp_raw.get("type", "")),
                str(disp_raw.get("resolution", "")),
            )
        else:
            display = parse_display_specs(
                str(nested_specs.get("Size") or rec.get("display_size") or rec.get("Size") or ""),
                str(nested_specs.get("Type") or rec.get("Type") or disp_raw or ""),
                str(nested_specs.get("Resolution") or rec.get("display_resolution") or rec.get("Resolution") or ""),
            )

        proc_raw = rec.get("processor")
        if isinstance(proc_raw, dict):
            processor = parse_processor_specs(
                str(proc_raw.get("chipset", "")),
                str(proc_raw.get("cpu", "")),
                str(proc_raw.get("gpu", "")),
            )
        else:
            processor = parse_processor_specs(
                str(nested_specs.get("Chipset") or rec.get("chipset") or rec.get("Chipset") or proc_raw or ""),
                str(nested_specs.get("CPU") or rec.get("cpu") or rec.get("CPU") or ""),
                str(nested_specs.get("GPU") or rec.get("gpu") or rec.get("GPU") or ""),
            )

        storage_str = (
            nested_specs.get("Internal")
            or rec.get("Internal")
            or rec.get("storage")
            or rec.get("memory")
            or ""
        )
        variants = rec.get("ram_storage_variants") or parse_ram_storage_variants(str(storage_str))
        if not variants and rec.get("ram"):
            variants = [clean_html_entities(str(rec.get("ram")))]

        rear_modules = (
            nested_specs.get("Quad")
            or nested_specs.get("Triple")
            or nested_specs.get("Dual")
            or nested_specs.get("Single")
            or rec.get("Quad")
            or rec.get("camera_pixels")
            or rec.get("rear_camera")
            or rec.get("camera")
            or ""
        )
        front_modules = (
            rec.get("front_camera")
            or rec.get("selfie_camera")
            or rec.get("Single")
            or ""
        )
        bat_size = str(nested_specs.get("Type") or rec.get("battery_size") or rec.get("battery") or "")
        if rec.get("battery_type") and str(rec["battery_type"]) not in bat_size:
            bat_size = f"{bat_size} {rec['battery_type']}".strip()
        charging_str = str(nested_specs.get("Charging") or rec.get("charging") or "")

        net_tech = str(nested_specs.get("Technology") or rec.get("Technology") or rec.get("network") or "")
        bands_5g = str(nested_specs.get("5G bands") or "")
        bands_4g = str(nested_specs.get("4G bands") or rec.get("4G bands") or "")
        price_str = str(nested_specs.get("Price") or rec.get("price") or "")
        rel_str = str(
            rec.get("released_at")
            or nested_specs.get("Status")
            or nested_specs.get("Announced")
            or rec.get("Announced")
            or rec.get("release_date")
            or rec.get("release_year")
            or ""
        )

        phone_obj = build_standardized_phone(
            brand=brand,
            model_name=model,
            slug=slug,
            source="github-dataset",
            source_url=str(rec.get("url") or source_url),
            thumbnail_url=pic,
            images=images,
            release_date_raw=rel_str,
            display=display,
            processor=processor,
            ram_storage_variants=variants if isinstance(variants, list) else [str(variants)],
            rear_camera=rear_modules if isinstance(rear_modules, dict) else parse_camera_specs(
                str(rear_modules),
                str(nested_specs.get("Features") or rec.get("Features") or ""),
                str(nested_specs.get("Video") or rec.get("video_pixels") or ""),
            ),
            front_camera=front_modules if isinstance(front_modules, dict) else parse_camera_specs(
                str(front_modules), "", str(rec.get("Video_1") or "")
            ),
            battery=rec["battery"] if isinstance(rec.get("battery"), dict) else parse_battery_specs(bat_size, charging_str),
            os_name=str(nested_specs.get("OS") or rec.get("os") or rec.get("OS") or ""),
            network=rec["network"] if isinstance(rec.get("network"), dict) else parse_network_specs(net_tech, bands_5g, bands_4g),
            price=rec["price"] if isinstance(rec.get("price"), dict) else parse_price_specs(price_str),
            raw_specs=nested_specs or rec,
        )
        upsert_phone(conn, phone_obj)
        ingested += 1
        if ingested % 1000 == 0:
            conn.commit()
            logger.info("Bulk dataset ingested %d devices...", ingested)

    conn.commit()
    return ingested


# =============================================================================
# Checkpointed Orchestrator
# =============================================================================

def clear_checkpoints(conn: Any) -> None:
    conn.execute("DELETE FROM device_queue")
    conn.execute("DELETE FROM brand_checkpoints")
    conn.commit()


def run_ingestion(cfg: FetchConfig) -> None:
    conn = init_db(cfg.db_path)
    http = ResilientHttpClient(cfg)

    if cfg.reset_checkpoint:
        logger.info("Resetting pipeline checkpoints and device queue...")
        clear_checkpoints(conn)

    cur = conn.execute(
        "INSERT INTO ingest_runs (source, status) VALUES (?, 'running')",
        (cfg.source,),
    )
    run_id = cur.lastrowid
    conn.commit()

    brands_discovered = 0
    devices_queued = 0
    devices_ingested = 0
    devices_failed = 0

    try:
        if cfg.source == "github-dataset":
            devices_ingested = ingest_bulk_json_dataset(
                conn, http, cfg.dataset_url, cfg.dataset_file, cfg.brands_url, cfg.limit_phones
            )
            conn.execute(
                """
                UPDATE ingest_runs
                SET status = 'completed', devices_ingested = ?, finished_at = datetime('now')
                WHERE id = ?
                """,
                (devices_ingested, run_id),
            )
            conn.commit()
            logger.info("Dataset ingestion complete: %d phones stored in %s", devices_ingested, cfg.db_path)
            return

        adapter: Any
        if cfg.source == "gsmarena-html":
            adapter = GsmaHtmlScraperAdapter(http, cfg.html_base)
            brands = adapter.fetch_brands()
        elif cfg.source == "gsmarena-api":
            adapter = PhoneSpecsApiAdapter(http, cfg.api_base)
            brands = adapter.fetch_brands()
        else:
            api_adapter = PhoneSpecsApiAdapter(http, cfg.api_base)
            try:
                brands = api_adapter.fetch_brands()
                adapter = api_adapter
                logger.info("Connected to primary REST API: %s (%d brands)", cfg.api_base, len(brands))
            except Exception as exc:  # noqa: BLE001
                logger.warning("Primary API unavailable (%s). Falling back to GSMArena HTML scraper.", exc)
                adapter = GsmaHtmlScraperAdapter(http, cfg.html_base)
                brands = adapter.fetch_brands()

        if cfg.limit_brands is not None:
            brands = brands[: cfg.limit_brands]

        brands_discovered = len(brands)
        logger.info("Discovered %d brands via %s", brands_discovered, adapter.source_name)

        # Phase 1: Brand directory & paginated device queue (checkpointed per page)
        for brand in brands:
            upsert_brand(
                conn,
                brand["brand_name"],
                slug=brand["brand_slug"],
                source_url=brand["brand_url"],
                reported_device_count=brand.get("device_count", 0),
            )
            conn.execute(
                """
                INSERT INTO brand_checkpoints (brand_slug, brand_name, source, brand_url)
                VALUES (?, ?, ?, ?)
                ON CONFLICT(brand_slug) DO NOTHING
                """,
                (brand["brand_slug"], brand["brand_name"], adapter.source_name, brand["brand_url"]),
            )
            conn.commit()

            cp = conn.execute(
                "SELECT last_page_fetched, total_pages, status FROM brand_checkpoints WHERE brand_slug = ?",
                (brand["brand_slug"],),
            ).fetchone()

            if cp["status"] == "completed":
                continue

            page = int(cp["last_page_fetched"]) + 1
            total_pages = int(cp["total_pages"] or 1)

            while True:
                logger.info("Fetching %s page %d/%s...", brand["brand_name"], page, total_pages or "?")
                page_phones, discovered_last_page = adapter.fetch_brand_page(brand, page)
                total_pages = max(total_pages, discovered_last_page)

                for item in page_phones:
                    conn.execute(
                        """
                        INSERT INTO device_queue (slug, brand_slug, brand_name, model_name, source, detail_url, thumbnail_url)
                        VALUES (?, ?, ?, ?, ?, ?, ?)
                        ON CONFLICT(slug) DO NOTHING
                        """,
                        (
                            item["slug"],
                            item["brand_slug"],
                            item["brand_name"],
                            item["model_name"],
                            adapter.source_name,
                            item["detail_url"],
                            item.get("thumbnail_url"),
                        ),
                    )
                    if item.get("summary_title"):
                        upsert_phone(conn, parse_gsmarena_tooltip_summary(item, adapter.source_name))
                    devices_queued += 1

                conn.execute(
                    """
                    UPDATE brand_checkpoints
                    SET last_page_fetched = ?, total_pages = ?,
                        status = ?, updated_at = datetime('now')
                    WHERE brand_slug = ?
                    """,
                    (
                        page,
                        total_pages,
                        "completed" if page >= total_pages or not page_phones else "in_progress",
                        brand["brand_slug"],
                    ),
                )
                conn.commit()

                if page >= total_pages or not page_phones:
                    break
                page += 1

        if cfg.index_only:
            conn.execute(
                """
                UPDATE ingest_runs
                SET status = 'completed', brands_discovered = ?, devices_queued = ?,
                    devices_ingested = ?, finished_at = datetime('now')
                WHERE id = ?
                """,
                (brands_discovered, devices_queued, devices_queued, run_id),
            )
            conn.commit()
            logger.info("Index-only catalog sync complete: %d brands, %d devices queued/indexed.",
                        brands_discovered, devices_queued)
            return

        # Phase 2: Fetch full specs for every pending device in queue
        statuses = "('pending', 'failed')" if cfg.retry_failed else "('pending')"
        query = f"""
            SELECT slug, brand_slug, brand_name, model_name, source, detail_url, thumbnail_url
            FROM device_queue
            WHERE status IN {statuses}
            ORDER BY brand_slug, slug
        """
        if cfg.limit_phones is not None:
            query += f" LIMIT {int(cfg.limit_phones)}"

        pending = [dict(row) for row in conn.execute(query).fetchall()]
        logger.info("Pending devices in queue to deep-fetch: %d", len(pending))

        for idx, item in enumerate(pending, start=1):
            try:
                phone_data = adapter.fetch_phone_detail(item)
                upsert_phone(conn, phone_data)
                conn.execute(
                    """
                    UPDATE device_queue
                    SET status = 'done', attempts = attempts + 1, last_error = NULL, updated_at = datetime('now')
                    WHERE slug = ?
                    """,
                    (item["slug"],),
                )
                devices_ingested += 1
            except Exception as exc:  # noqa: BLE001
                devices_failed += 1
                logger.error("Failed [%s]: %s", item["slug"], exc)
                conn.execute(
                    """
                    UPDATE device_queue
                    SET status = 'failed', attempts = attempts + 1, last_error = ?, updated_at = datetime('now')
                    WHERE slug = ?
                    """,
                    (str(exc), item["slug"]),
                )

            if idx % 20 == 0 or idx == len(pending):
                conn.commit()
                logger.info("Progress: %d/%d processed (ok=%d, failed=%d)",
                            idx, len(pending), devices_ingested, devices_failed)

        conn.execute(
            """
            UPDATE ingest_runs
            SET status = 'completed', brands_discovered = ?, devices_queued = ?,
                devices_ingested = ?, devices_failed = ?, finished_at = datetime('now')
            WHERE id = ?
            """,
            (brands_discovered, devices_queued, devices_ingested, devices_failed, run_id),
        )
        conn.commit()
        logger.info("Finished run #%d: ok=%d, failed=%d, db=%s",
                    run_id, devices_ingested, devices_failed, cfg.db_path)

    except KeyboardInterrupt:
        conn.commit()
        conn.execute(
            """
            UPDATE ingest_runs
            SET status = 'interrupted', brands_discovered = ?, devices_queued = ?,
                devices_ingested = ?, devices_failed = ?, finished_at = datetime('now')
            WHERE id = ?
            """,
            (brands_discovered, devices_queued, devices_ingested, devices_failed, run_id),
        )
        conn.commit()
        logger.warning("Interrupted by user — checkpoint saved! Re-run to resume seamlessly.")
    finally:
        conn.close()


def parse_args(argv: Optional[list[str]] = None) -> FetchConfig:
    parser = argparse.ArgumentParser(
        description="Ingest all smartphone brands & devices into SQLite FTS5 with checkpoint/resume."
    )
    parser.add_argument(
        "--source",
        choices=["auto", "gsmarena-api", "gsmarena-html", "github-dataset"],
        default="auto",
        help="Data source adapter (default: auto).",
    )
    parser.add_argument("--api-base", default=DEFAULT_API_BASE, help="Base URL for phone-specs-api.")
    parser.add_argument("--html-base", default=DEFAULT_HTML_BASE, help="Base URL for GSMArena HTML.")
    parser.add_argument("--dataset-url", default=None, help="Remote JSON/CSV/NDJSON URL for github-dataset mode.")
    parser.add_argument("--brands-url", default=None, help="Optional remote brands.json URL for github-dataset mode.")
    parser.add_argument("--dataset-file", type=Path, default=None, help="Local JSON/CSV/NDJSON file for github-dataset mode.")
    parser.add_argument("--db-path", type=Path, default=DEFAULT_DB_PATH, help="SQLite database output path.")
    parser.add_argument("--min-delay", type=float, default=0.55, help="Minimum delay (seconds) between requests.")
    parser.add_argument("--max-delay", type=float, default=1.25, help="Maximum delay (seconds) between requests.")
    parser.add_argument("--max-retries", type=int, default=5, help="Max retries with exponential backoff.")
    parser.add_argument("--limit-brands", type=int, default=None, help="Optional cap on brands (useful for testing).")
    parser.add_argument("--limit-phones", type=int, default=None, help="Optional cap on phone details per run.")
    parser.add_argument("--index-only", action="store_true", help="Crawl all brand pages & index summaries without deep-fetching individual pages.")
    parser.add_argument("--retry-failed", action="store_true", help="Retry previously failed queue entries.")
    parser.add_argument("--reset-checkpoint", action="store_true", help="Clear checkpoints and re-queue from scratch.")

    ns = parser.parse_args(argv)
    return FetchConfig(
        source=ns.source,
        api_base=ns.api_base,
        html_base=ns.html_base,
        dataset_url=ns.dataset_url,
        brands_url=ns.brands_url,
        dataset_file=ns.dataset_file,
        db_path=ns.db_path,
        min_delay=ns.min_delay,
        max_delay=ns.max_delay,
        max_retries=ns.max_retries,
        limit_brands=ns.limit_brands,
        limit_phones=ns.limit_phones,
        index_only=ns.index_only,
        retry_failed=ns.retry_failed,
        reset_checkpoint=ns.reset_checkpoint,
    )


if __name__ == "__main__":
    run_ingestion(parse_args())

