# ============================================================
# DataBridge AI — Product Requirements Document (PRD 2.0)
# ============================================================

## 1. Product Vision & Goal

**Vision:** "Make business data accessible to AI without sacrificing security."

DataBridge AI bridges the gap between powerful AI assistants (Cursor, Claude, etc.) and sensitive business databases. We provide a managed, secured, and auditable MCP gateway so teams can safely let AI query their data — without granting AI full database access.

**Success Metric:** A non-technical user can connect their database and get a valid business intelligence query result from an AI in under 5 minutes.

---

## 2. Problem Statement

- **AI can't access live business data:** AI assistants are limited to training data or manual uploads.
- **Granting direct DB access is reckless:** A single AI prompt could `DROP TABLE orders;`.
- **Existing solutions are too technical:** MCP servers require JSON config, Node.js, Docker, and CLI expertise.
- **No audit trail:** When AI queries a database, there's no record of what was asked or returned.

---

## 3. Target Users

1. **Data-curious teams** using Cursor/Claude who need live data queries.
2. **Startups/SMBs** wanting AI-powered reporting without a dedicated data engineering team.
3. **Enterprise IT** needing compliant, auditable AI-to-DB access.

---

## 4. Core Features

### 4.1 Connection Management
- Connect to PostgreSQL, MySQL, SQLite via UI (no CLI).
- Encrypted credential storage (AES-256-GCM).
- Each connection runs in an isolated Docker container.
- Connection status monitoring (active/inactive/error).

### 4.2 Permission Guard (SQL-Guard)
- **AST-based SQL parsing** — reject non-SELECT operations at the grammar level.
- **Table whitelist** — AI can only query tables the user has explicitly approved.
- **Blocked tables** — hard block on `salary`, `passwords`, `user_credentials`.
- **JOIN depth limit** — max 3 JOINs per query.
- **Cost estimation** — heavy scans (>5000 estimated rows) are rejected.
- **Auto LIMIT** — all queries capped at 100 rows unless user overrides.
- **Full audit log** — every query (allowed or blocked) is recorded with timestamp, user, SQL, and cost.

### 4.3 MCP Proxy (Distribution)
- One-click export of `mcp-config.json` for Cursor and Claude Desktop.
- Cloud-hosted MCP servers — users don't run anything locally.
- Per-connection local port mapping via Docker.

### 4.4 Rate Limiting & Quotas
- Free tier: 1 connection, 50 queries/day.
- Pro tier: 10 connections, unlimited queries.
- Enterprise tier: unlimited + private deployment.

---

## 5. Edge Cases & Error Handling

| Scenario | Handling |
| :--- | :--- |
| AI sends `DROP TABLE users;` | Blocked at AST level, logged as blocked |
| AI sends `SELECT * FROM huge_table;` | Cost estimator rejects before execution |
| User tries to query `salary` table | Blocked by hard-block list |
| AI sends `SELECT * FROM orders JOIN customer JOIN product JOIN x JOIN y JOIN z;` | JOIN depth check rejects |
| DB host is unreachable | MCP server status → FAILED, user notified |
| Query returns >10,000 rows | LIMIT cap triggers, AI notified |
| User exceeds daily quota | 429 Too Many Requests returned |

---

## 6. Technical Stack

| Layer | Technology |
| :--- | :--- |
| Frontend | Next.js 14 + Tailwind CSS |
| API Gateway | Node.js + Express + TypeScript |
| SQL Guard | pg-query-parser (AST) |
| MCP Management | @modelcontextprotocol/sdk |
| Metadata DB | PostgreSQL 16 |
| Session Cache | Redis 7 |
| Container Runtime | Docker + Docker Compose |
| Auth | JWT (Bearer tokens) |
| Credential Encryption | AES-256-GCM (Node.js crypto) |

---

## 7. Success Metrics (MVP)

- [ ] User can create a DB connection in < 3 minutes.
- [ ] `SELECT` query to whitelisted table returns data within 2 seconds.
- [ ] `UPDATE` or `DROP` query is blocked and logged within 100ms.
- [ ] Audit log shows every query with correct status.
- [ ] `mcp-config.json` export works with Cursor and Claude Desktop.
- [ ] Docker Compose `up` brings up full stack in < 2 minutes.

---

## 8. Out of Scope (MVP)

- AI SQL query optimizer / query suggestion.
- Multi-cloud database support beyond PostgreSQL/MySQL/SQLite.
- Complex result visualization (charts, graphs).
- Full-text search on audit logs.
- SSO / SAML enterprise auth (roadmap v0.5.0).

---

## 9. Pricing Model

### Free Tier — $0/mo
- 1 database connection
- Up to 5 whitelisted tables
- 50 queries/day
- Community support

### Pro Tier — $49/mo
- 10 database connections
- Unlimited whitelisted tables
- Unlimited queries
- Priority support
- Cost analysis dashboard

### Enterprise Tier — Custom
- Unlimited connections
- Private VPC deployment
- SOC2 compliance reporting
- Dedicated support
- Custom rate limits

---

*Last updated: 2026-05-28 | Version: 2.0*