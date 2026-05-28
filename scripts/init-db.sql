-- ============================================================
-- DataBridge AI: Database Schema (PostgreSQL)
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ───────────────────────────────────────────────
-- Users
-- ───────────────────────────────────────────────
CREATE TABLE users (
    id            UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
    email         TEXT         UNIQUE NOT NULL,
    password_hash TEXT         NOT NULL,
    plan          TEXT         NOT NULL DEFAULT 'free',  -- 'free' | 'pro' | 'enterprise'
    created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ───────────────────────────────────────────────
-- DB Connections (encrypted connection strings)
-- ───────────────────────────────────────────────
CREATE TABLE connections (
    id                        UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id                    UUID         REFERENCES users(id) ON DELETE CASCADE,
    label                      TEXT         NOT NULL,                      -- e.g. "Production MySQL"
    db_type                    TEXT         NOT NULL,                      -- 'postgres' | 'mysql' | 'sqlite'
    host                       TEXT         NOT NULL,
    port                       INTEGER      NOT NULL,
    database_name              TEXT         NOT NULL,
    username                   TEXT         NOT NULL,
    connection_string_encrypted TEXT         NOT NULL,                      -- AES-256-GCM encrypted
    port_mapping               INTEGER      NOT NULL,                      -- Docker host port mapped for this conn
    status                     TEXT         NOT NULL DEFAULT 'active',     -- 'active' | 'inactive'
    created_at                 TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at                 TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ───────────────────────────────────────────────
-- Table-Level Whitelist (permission guard)
-- ───────────────────────────────────────────────
CREATE TABLE table_whitelist (
    id              UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
    connection_id   UUID         REFERENCES connections(id) ON DELETE CASCADE,
    table_name      TEXT         NOT NULL,
    permission      TEXT         NOT NULL DEFAULT 'read',  -- 'read' | 'none'
    created_at      TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE(connection_id, table_name)
);

-- ───────────────────────────────────────────────
-- Query Audit Log (full traceability)
-- ───────────────────────────────────────────────
CREATE TABLE query_audit_logs (
    id                  UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id             UUID         REFERENCES users(id),
    connection_id       UUID         REFERENCES connections(id),
    original_sql        TEXT         NOT NULL,
    normalized_sql      TEXT         NOT NULL,                      -- lower-cased, trimmed
    blocked_reason      TEXT,                                      -- NULL = allowed, non-NULL = blocked
    execution_time_ms   INTEGER,
    scanned_rows        BIGINT,
    status              TEXT         NOT NULL,                      -- 'allowed' | 'blocked' | 'error'
    ai_model            TEXT,
    created_at          TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- ───────────────────────────────────────────────
-- Rate Limiting (query-count based)
-- ───────────────────────────────────────────────
CREATE TABLE rate_limits (
    id              UUID         PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id         UUID         REFERENCES users(id) ON DELETE CASCADE,
    window_start    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    query_count     INTEGER      NOT NULL DEFAULT 0,
    UNIQUE(user_id, window_start)
);

-- ───────────────────────────────────────────────
-- Indexes (performance)
-- ───────────────────────────────────────────────
CREATE INDEX idx_connections_user_id    ON connections(user_id);
CREATE INDEX idx_whitelist_conn_id     ON table_whitelist(connection_id);
CREATE INDEX idx_audit_logs_user_id     ON query_audit_logs(user_id);
CREATE INDEX idx_audit_logs_conn_id     ON query_audit_logs(connection_id);
CREATE INDEX idx_audit_logs_created_at  ON query_audit_logs(created_at DESC);
CREATE INDEX idx_rate_limits_user_id    ON rate_limits(user_id);

-- ============================================================
-- Seed Data (default free-tier limits)
-- ============================================================
INSERT INTO users (id, email, password_hash, plan)
VALUES (
    '00000000-0000-0000-0000-000000000001',
    'admin@databridge.ai',
    '--bcrypt-hash-placeholder--',
    'enterprise'
) ON CONFLICT (email) DO NOTHING;