"""SQLite + FTS5 database manager, brand normalization, and deduplicating upserts."""

from __future__ import annotations

import json
import re
import sqlite3
from pathlib import Path
from typing import Any, Optional

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_DB_PATH = PROJECT_ROOT / "data" / "smartphones.db"
SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"

CANONICAL_BRANDS: dict[str, str] = {
    "apple": "Apple",
    "samsung": "Samsung",
    "xiaomi": "Xiaomi",
    "redmi": "Redmi",
    "poco": "POCO",
    "oneplus": "OnePlus",
    "iqoo": "iQOO",
    "vivo": "Vivo",
    "oppo": "OPPO",
    "realme": "Realme",
    "motorola": "Motorola",
    "moto": "Motorola",
    "nothing": "Nothing",
    "cmf": "CMF by Nothing",
    "google": "Google",
    "pixel": "Google",
    "lava": "Lava",
    "tecno": "Tecno",
    "infinix": "Infinix",
    "itel": "itel",
    "honor": "Honor",
    "huawei": "Huawei",
    "asus": "ASUS",
    "hmd": "HMD",
    "nokia": "Nokia",
    "sony": "Sony",
    "lg": "LG",
    "htc": "HTC",
    "zte": "ZTE",
    "tcl": "TCL",
    "lenovo": "Lenovo",
    "meizu": "Meizu",
    "alcatel": "Alcatel",
    "blackberry": "BlackBerry",
    "micromax": "Micromax",
    "acer": "Acer",
    "ulefone": "Ulefone",
    "oukitel": "Oukitel",
    "doogee": "Doogee",
    "blackview": "Blackview",
    "cubot": "Cubot",
    "umidigi": "Umidigi",
    "nubia": "Nubia",
    "redmagic": "RedMagic",
    "fairphone": "Fairphone",
    "sharp": "Sharp",
}


def slugify(text: str) -> str:
    """Create a lowercase URL/database slug from arbitrary text."""
    cleaned = re.sub(r"[^a-z0-9]+", "-", text.strip().lower())
    return cleaned.strip("-") or "unknown"


def normalize_brand_key(brand_name: str) -> str:
    """Return lowercase alphanumeric key used for brand deduplication."""
    return re.sub(r"[^a-z0-9]+", "", brand_name.strip().lower())


def canonical_brand_name(brand_name: str) -> str:
    """Normalize brand casing/aliases while preserving unknown brand names cleanly."""
    raw = " ".join(brand_name.strip().split())
    if not raw:
        return "Unknown"
    key = normalize_brand_key(raw)
    if key in CANONICAL_BRANDS:
        return CANONICAL_BRANDS[key]
    return raw.title() if raw.islower() or raw.isupper() else raw


def build_dedup_key(brand_name: str, model_name: str) -> str:
    """Generate a canonical deduplication key across sources."""
    norm_brand = normalize_brand_key(canonical_brand_name(brand_name))
    norm_model = re.sub(r"[^a-z0-9]+", "", model_name.strip().lower())
    if norm_brand and norm_model.startswith(norm_brand):
        norm_model = norm_model[len(norm_brand):] or norm_model
    return f"{norm_brand}::{norm_model}"


def get_connection(db_path: Path | str = DEFAULT_DB_PATH) -> sqlite3.Connection:
    """Open a SQLite connection configured for fast concurrent ingestion & queries."""
    path = Path(db_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(path), timeout=30.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA busy_timeout = 10000;")
    return conn


def init_db(db_path: Path | str = DEFAULT_DB_PATH) -> sqlite3.Connection:
    """Initialize schema tables, indexes, and FTS5 triggers."""
    conn = get_connection(db_path)
    schema_sql = SCHEMA_PATH.read_text(encoding="utf-8")
    conn.executescript(schema_sql)
    conn.commit()
    return conn


def upsert_brand(
    conn: sqlite3.Connection,
    brand_name: str,
    slug: Optional[str] = None,
    source_url: Optional[str] = None,
    reported_device_count: int = 0,
) -> int:
    """Insert or update a normalized brand record and return its brand_id."""
    canon_name = canonical_brand_name(brand_name)
    norm_key = normalize_brand_key(canon_name)
    brand_slug = slugify(slug or canon_name)

    conn.execute(
        """
        INSERT INTO brands (name, normalized_name, slug, source_url, reported_device_count)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(normalized_name) DO UPDATE SET
            source_url = COALESCE(excluded.source_url, brands.source_url),
            reported_device_count = MAX(brands.reported_device_count, excluded.reported_device_count),
            updated_at = datetime('now')
        """,
        (canon_name, norm_key, brand_slug, source_url, int(reported_device_count or 0)),
    )
    row = conn.execute(
        "SELECT id FROM brands WHERE normalized_name = ?",
        (norm_key,),
    ).fetchone()
    return int(row["id"])


def upsert_phone(conn: sqlite3.Connection, phone: dict[str, Any]) -> int:
    """Insert or update a standardized phone record, deduplicating on dedup_key and slug."""
    canon_brand = canonical_brand_name(phone["brand"])
    brand_id = upsert_brand(conn, canon_brand)
    model_name = " ".join(str(phone["model_name"]).strip().split())
    dedup_key = build_dedup_key(canon_brand, model_name)
    base_slug = slugify(phone.get("slug") or f"{canon_brand}-{model_name}")

    # Ensure slug doesn't collide across distinct dedup_keys
    existing_slug = conn.execute(
        "SELECT dedup_key FROM phones WHERE slug = ?",
        (base_slug,),
    ).fetchone()
    slug = base_slug if (not existing_slug or existing_slug["dedup_key"] == dedup_key) else f"{base_slug}-{abs(hash(dedup_key)) % 100000}"

    display = phone.get("display") or {}
    processor = phone.get("processor") or {}
    rear_cam = phone.get("rear_camera") or {}
    front_cam = phone.get("front_camera") or {}
    battery = phone.get("battery") or {}
    network = phone.get("network") or {}
    price = phone.get("price") or {}
    images = phone.get("images") or []
    variants = phone.get("ram_storage_variants") or []
    raw_specs = phone.get("raw_specs") or {}

    thumbnail = phone.get("thumbnail_url") or (images[0] if images else None)

    conn.execute(
        """
        INSERT INTO phones (
            brand_id, brand_name, model_name, slug, dedup_key, source, source_url,
            release_year, release_date_raw, thumbnail_url, images_json,
            display_json, processor_json, ram_storage_json, rear_camera_json,
            front_camera_json, battery_json, network_json, price_json, raw_specs_json,
            display_size_inches, display_refresh_hz, display_text,
            processor_text, rear_camera_text, front_camera_text,
            battery_mah, battery_text, os, has_5g, has_4g, network_text,
            price_raw, price_usd
        ) VALUES (
            ?, ?, ?, ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?,
            ?, ?, ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?,
            ?, ?, ?, ?, ?, ?,
            ?, ?
        )
        ON CONFLICT(dedup_key) DO UPDATE SET
            brand_id = excluded.brand_id,
            brand_name = excluded.brand_name,
            model_name = excluded.model_name,
            source = excluded.source,
            source_url = COALESCE(excluded.source_url, phones.source_url),
            release_year = COALESCE(excluded.release_year, phones.release_year),
            release_date_raw = COALESCE(excluded.release_date_raw, phones.release_date_raw),
            thumbnail_url = COALESCE(excluded.thumbnail_url, phones.thumbnail_url),
            images_json = CASE WHEN excluded.images_json != '[]' THEN excluded.images_json ELSE phones.images_json END,
            display_json = CASE WHEN excluded.display_text != '' THEN excluded.display_json ELSE phones.display_json END,
            processor_json = CASE WHEN excluded.processor_text != '' THEN excluded.processor_json ELSE phones.processor_json END,
            ram_storage_json = CASE WHEN excluded.ram_storage_json != '[]' THEN excluded.ram_storage_json ELSE phones.ram_storage_json END,
            rear_camera_json = CASE WHEN excluded.rear_camera_text != '' THEN excluded.rear_camera_json ELSE phones.rear_camera_json END,
            front_camera_json = CASE WHEN excluded.front_camera_text != '' THEN excluded.front_camera_json ELSE phones.front_camera_json END,
            battery_json = CASE WHEN excluded.battery_text != '' THEN excluded.battery_json ELSE phones.battery_json END,
            network_json = CASE WHEN excluded.network_text != '' THEN excluded.network_json ELSE phones.network_json END,
            price_json = CASE WHEN excluded.price_raw != '' THEN excluded.price_json ELSE phones.price_json END,
            raw_specs_json = CASE WHEN excluded.raw_specs_json != '{}' THEN excluded.raw_specs_json ELSE phones.raw_specs_json END,
            display_size_inches = COALESCE(excluded.display_size_inches, phones.display_size_inches),
            display_refresh_hz = COALESCE(excluded.display_refresh_hz, phones.display_refresh_hz),
            display_text = CASE WHEN excluded.display_text != '' THEN excluded.display_text ELSE phones.display_text END,
            processor_text = CASE WHEN excluded.processor_text != '' THEN excluded.processor_text ELSE phones.processor_text END,
            rear_camera_text = CASE WHEN excluded.rear_camera_text != '' THEN excluded.rear_camera_text ELSE phones.rear_camera_text END,
            front_camera_text = CASE WHEN excluded.front_camera_text != '' THEN excluded.front_camera_text ELSE phones.front_camera_text END,
            battery_mah = COALESCE(excluded.battery_mah, phones.battery_mah),
            battery_text = CASE WHEN excluded.battery_text != '' THEN excluded.battery_text ELSE phones.battery_text END,
            os = CASE WHEN excluded.os != '' THEN excluded.os ELSE phones.os END,
            has_5g = MAX(phones.has_5g, excluded.has_5g),
            has_4g = MAX(phones.has_4g, excluded.has_4g),
            network_text = CASE WHEN excluded.network_text != '' THEN excluded.network_text ELSE phones.network_text END,
            price_raw = CASE WHEN excluded.price_raw != '' THEN excluded.price_raw ELSE phones.price_raw END,
            price_usd = COALESCE(excluded.price_usd, phones.price_usd),
            updated_at = datetime('now')
        """,
        (
            brand_id,
            canon_brand,
            model_name,
            slug,
            dedup_key,
            phone.get("source", "unknown"),
            phone.get("source_url"),
            phone.get("release_year"),
            phone.get("release_date_raw"),
            thumbnail,
            json.dumps(images, ensure_ascii=False),
            json.dumps(display, ensure_ascii=False),
            json.dumps(processor, ensure_ascii=False),
            json.dumps(variants, ensure_ascii=False),
            json.dumps(rear_cam, ensure_ascii=False),
            json.dumps(front_cam, ensure_ascii=False),
            json.dumps(battery, ensure_ascii=False),
            json.dumps(network, ensure_ascii=False),
            json.dumps(price, ensure_ascii=False),
            json.dumps(raw_specs, ensure_ascii=False),
            display.get("size_inches"),
            display.get("refresh_rate_hz"),
            display.get("raw", ""),
            processor.get("raw", ""),
            rear_cam.get("raw", ""),
            front_cam.get("raw", ""),
            battery.get("capacity_mah"),
            battery.get("raw", ""),
            str(phone.get("os") or ""),
            1 if network.get("has_5g") else 0,
            1 if network.get("has_4g") else 0,
            network.get("raw", ""),
            price.get("raw", ""),
            price.get("usd_estimate"),
        ),
    )

    row = conn.execute("SELECT id FROM phones WHERE dedup_key = ?", (dedup_key,)).fetchone()
    return int(row["id"])

