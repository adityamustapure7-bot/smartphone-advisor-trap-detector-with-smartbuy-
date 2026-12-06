-- =============================================================================
-- Smartphone Catalog & Buying-Guide Database Schema (SQLite 3 + FTS5)
-- Supports 15,000+ devices, brand normalization, deduplication, and resume state
-- =============================================================================

PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA synchronous = NORMAL;

-- 1. Normalized Brand Directory
CREATE TABLE IF NOT EXISTS brands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    normalized_name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    source_url TEXT,
    reported_device_count INTEGER DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_brands_slug ON brands(slug);

-- 2. Standardized Phones Table (15,000+ devices ready)
CREATE TABLE IF NOT EXISTS phones (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    brand_id INTEGER NOT NULL REFERENCES brands(id) ON DELETE CASCADE,
    brand_name TEXT NOT NULL,
    model_name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    dedup_key TEXT NOT NULL UNIQUE,          -- normalized_brand::normalized_model
    source TEXT NOT NULL,                    -- gsmarena-api | gsmarena-html | github-dataset
    source_url TEXT,

    release_year INTEGER,
    release_date_raw TEXT,

    thumbnail_url TEXT,
    images_json TEXT NOT NULL DEFAULT '[]',

    -- Structured JSON specs
    display_json TEXT NOT NULL DEFAULT '{}',
    processor_json TEXT NOT NULL DEFAULT '{}',
    ram_storage_json TEXT NOT NULL DEFAULT '[]',
    rear_camera_json TEXT NOT NULL DEFAULT '{}',
    front_camera_json TEXT NOT NULL DEFAULT '{}',
    battery_json TEXT NOT NULL DEFAULT '{}',
    network_json TEXT NOT NULL DEFAULT '{}',
    price_json TEXT NOT NULL DEFAULT '{}',
    raw_specs_json TEXT NOT NULL DEFAULT '{}',

    -- Flattened indexed columns for fast filtering & FTS5 indexing
    display_size_inches REAL,
    display_refresh_hz INTEGER,
    display_text TEXT NOT NULL DEFAULT '',
    processor_text TEXT NOT NULL DEFAULT '',
    rear_camera_text TEXT NOT NULL DEFAULT '',
    front_camera_text TEXT NOT NULL DEFAULT '',
    battery_mah INTEGER,
    battery_text TEXT NOT NULL DEFAULT '',
    os TEXT NOT NULL DEFAULT '',
    has_5g INTEGER NOT NULL DEFAULT 0,
    has_4g INTEGER NOT NULL DEFAULT 0,
    network_text TEXT NOT NULL DEFAULT '',
    price_raw TEXT NOT NULL DEFAULT '',
    price_usd REAL,

    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_phones_brand_year ON phones(brand_id, release_year DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_phones_year ON phones(release_year DESC);
CREATE INDEX IF NOT EXISTS idx_phones_5g ON phones(has_5g);
CREATE INDEX IF NOT EXISTS idx_phones_price_usd ON phones(price_usd);
CREATE INDEX IF NOT EXISTS idx_phones_dedup ON phones(dedup_key);

-- 3. FTS5 Full-Text Search Index (External Content Table)
CREATE VIRTUAL TABLE IF NOT EXISTS phones_fts USING fts5(
    model_name,
    brand_name,
    processor_text,
    display_text,
    rear_camera_text,
    front_camera_text,
    battery_text,
    os,
    network_text,
    content='phones',
    content_rowid='id',
    tokenize='unicode61 remove_diacritics 2'
);

CREATE TRIGGER IF NOT EXISTS trg_phones_ai AFTER INSERT ON phones BEGIN
    INSERT INTO phones_fts(
        rowid, model_name, brand_name, processor_text, display_text,
        rear_camera_text, front_camera_text, battery_text, os, network_text
    ) VALUES (
        new.id, new.model_name, new.brand_name, new.processor_text, new.display_text,
        new.rear_camera_text, new.front_camera_text, new.battery_text, new.os, new.network_text
    );
END;

CREATE TRIGGER IF NOT EXISTS trg_phones_ad AFTER DELETE ON phones BEGIN
    INSERT INTO phones_fts(
        phones_fts, rowid, model_name, brand_name, processor_text, display_text,
        rear_camera_text, front_camera_text, battery_text, os, network_text
    ) VALUES (
        'delete', old.id, old.model_name, old.brand_name, old.processor_text, old.display_text,
        old.rear_camera_text, old.front_camera_text, old.battery_text, old.os, old.network_text
    );
END;

CREATE TRIGGER IF NOT EXISTS trg_phones_au AFTER UPDATE ON phones BEGIN
    INSERT INTO phones_fts(
        phones_fts, rowid, model_name, brand_name, processor_text, display_text,
        rear_camera_text, front_camera_text, battery_text, os, network_text
    ) VALUES (
        'delete', old.id, old.model_name, old.brand_name, old.processor_text, old.display_text,
        old.rear_camera_text, old.front_camera_text, old.battery_text, old.os, old.network_text
    );
    INSERT INTO phones_fts(
        rowid, model_name, brand_name, processor_text, display_text,
        rear_camera_text, front_camera_text, battery_text, os, network_text
    ) VALUES (
        new.id, new.model_name, new.brand_name, new.processor_text, new.display_text,
        new.rear_camera_text, new.front_camera_text, new.battery_text, new.os, new.network_text
    );
END;

-- 4. Ingestion Pipeline Checkpoint & Resume State
CREATE TABLE IF NOT EXISTS ingest_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    source TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'running',
    brands_discovered INTEGER DEFAULT 0,
    devices_queued INTEGER DEFAULT 0,
    devices_ingested INTEGER DEFAULT 0,
    devices_failed INTEGER DEFAULT 0,
    started_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT
);

CREATE TABLE IF NOT EXISTS brand_checkpoints (
    brand_slug TEXT PRIMARY KEY,
    brand_name TEXT NOT NULL,
    source TEXT NOT NULL,
    brand_url TEXT NOT NULL,
    last_page_fetched INTEGER NOT NULL DEFAULT 0,
    total_pages INTEGER DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS device_queue (
    slug TEXT PRIMARY KEY,
    brand_slug TEXT NOT NULL,
    brand_name TEXT NOT NULL,
    model_name TEXT NOT NULL,
    source TEXT NOT NULL,
    detail_url TEXT NOT NULL,
    thumbnail_url TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    attempts INTEGER NOT NULL DEFAULT 0,
    last_error TEXT,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_device_queue_status ON device_queue(status, attempts, brand_slug);

