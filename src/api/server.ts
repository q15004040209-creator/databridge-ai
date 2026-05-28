/**
 * ============================================================
 * DataBridge AI — Express API Gateway (Full Implementation)
 * ============================================================
 *
 * Endpoints:
 *  POST /api/auth/login         — Get JWT token (dev stub)
 *  POST /api/connections        — Create DB connection
 *  GET  /api/connections        — List user's connections
 *  GET  /api/connections/:id    — Get single connection
 *  DELETE /api/connections/:id — Remove connection
 *  POST /api/connections/:id/whitelist — Update table whitelist
 *  POST /api/query              — Execute validated query
 *  GET  /api/query/audit        — Fetch audit log
 *  GET  /api/health            — Health check
 */

import express from 'express';
import { Pool } from 'pg';
import { v4 as uuidv4 } from 'uuid';
import { requireAuth, devToken } from './auth';
import { validateSql, SqlGuardConfig } from '../core/sql-guard';
import { startMcpServer, stopMcpServer, getMcpServerStatus } from '../core/mcp-proxy';
import { encrypt } from '../core/crypto';

const app = express();
app.use(express.json());

// ───────────────────────────────────────────────
// Database Pool
// ───────────────────────────────────────────────
const pool = new Pool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     parseInt(process.env.DB_PORT || '5432'),
  database: process.env.DB_NAME     || 'databridge',
  user:     process.env.DB_USER     || 'databridge',
  password: process.env.DB_PASSWORD || 'databridge',
  max: 10,
});

// ───────────────────────────────────────────────
// Helper: run a query on the metadata DB
// ───────────────────────────────────────────────
async function dbQuery(text: string, params?: any[]) {
  const client = await pool.connect();
  try {
    return await client.query(text, params);
  } finally {
    client.release();
  }
}

// ───────────────────────────────────────────────
// Dev-only: mint a test JWT
// ───────────────────────────────────────────────
app.post('/api/auth/login', (_req, res) => {
  const token = devToken();
  res.json({ token, plan: 'enterprise', message: 'Development token (do not use in production)' });
});

// ───────────────────────────────────────────────
// GET /api/health
// ───────────────────────────────────────────────
app.get('/api/health', async (_req, res) => {
  try {
    await dbQuery('SELECT 1');
    res.json({ status: 'ok', db: 'connected', timestamp: new Date().toISOString() });
  } catch {
    res.json({ status: 'ok', db: 'disconnected', timestamp: new Date().toISOString() });
  }
});

// ───────────────────────────────────────────────
// POST /api/connections
// ───────────────────────────────────────────────
app.post('/api/connections', requireAuth, async (req: any, res: any) => {
  try {
    const { label, dbType, host, port, database, username, password } = req.body;
    const userId = req.user.userId;

    if (!label || !dbType || !host || !port || !database || !username || !password) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    // Encrypt connection string before storing
    const connString = `${dbType}://${username}:${password}@${host}:${port}/${database}`;
    const encryptedConn = encrypt(connString);

    const id = uuidv4();

    // Save to metadata DB
    await dbQuery(
      `INSERT INTO connections (id, user_id, label, db_type, host, port, database_name, username, connection_string_encrypted, port_mapping, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 0, 'inactive')`,
      [id, userId, label, dbType, host, port, database, username, encryptedConn]
    );

    // Start MCP server for this connection
    const handle = await startMcpServer({ connectionId: id, dbType, host, port, database, username, password });

    // Update port_mapping
    await dbQuery('UPDATE connections SET port_mapping = $1, status = $2 WHERE id = $3', [handle.localPort, handle.status, id]);

    res.status(201).json({
      id, label, dbType,
      status: handle.status,
      localPort: handle.localPort,
      message: 'Connection created and MCP server started.',
    });
  } catch (err: any) {
    console.error('[POST /connections]', err);
    res.status(500).json({ error: err.message });
  }
});

// ───────────────────────────────────────────────
// GET /api/connections
// ───────────────────────────────────────────────
app.get('/api/connections', requireAuth, async (req: any, res: any) => {
  try {
    const result = await dbQuery(
      `SELECT id, label, db_type, host, port, database_name, port_mapping, status, created_at
       FROM connections WHERE user_id = $1 ORDER BY created_at DESC`,
      [req.user.userId]
    );
    res.json({ connections: result.rows });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ───────────────────────────────────────────────
// GET /api/connections/:id
// ───────────────────────────────────────────────
app.get('/api/connections/:id', requireAuth, async (req: any, res: any) => {
  try {
    const result = await dbQuery(
      `SELECT id, label, db_type, host, port, database_name, port_mapping, status, created_at
       FROM connections WHERE id = $1 AND user_id = $2`,
      [req.params.id, req.user.userId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Connection not found' });
    res.json({ connection: result.rows[0] });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ───────────────────────────────────────────────
// DELETE /api/connections/:id
// ───────────────────────────────────────────────
app.delete('/api/connections/:id', requireAuth, async (req: any, res: any) => {
  try {
    await stopMcpServer(req.params.id);
    await dbQuery('DELETE FROM connections WHERE id = $1 AND user_id = $2', [req.params.id, req.user.userId]);
    res.json({ message: 'Connection and MCP server deleted.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ───────────────────────────────────────────────
// POST /api/connections/:id/whitelist
// ───────────────────────────────────────────────
app.post('/api/connections/:id/whitelist', requireAuth, async (req: any, res: any) => {
  try {
    const { tables } = req.body; // [{ tableName: 'orders', permission: 'read' }]
    if (!Array.isArray(tables)) return res.status(400).json({ error: 'tables must be an array' });

    // Delete existing whitelist entries for this connection
    await dbQuery('DELETE FROM table_whitelist WHERE connection_id = $1', [req.params.id]);

    // Insert new ones
    for (const entry of tables) {
      await dbQuery(
        `INSERT INTO table_whitelist (connection_id, table_name, permission)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [req.params.id, entry.tableName, entry.permission || 'read']
      );
    }

    res.json({ connectionId: req.params.id, allowedTables: tables });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ───────────────────────────────────────────────
// GET /api/connections/:id/whitelist
// ───────────────────────────────────────────────
app.get('/api/connections/:id/whitelist', requireAuth, async (req: any, res: any) => {
  try {
    const result = await dbQuery(
      'SELECT table_name, permission FROM table_whitelist WHERE connection_id = $1',
      [req.params.id]
    );
    res.json({ tables: result.rows });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ───────────────────────────────────────────────
// Rate Limiting Check
// ───────────────────────────────────────────────
async function checkRateLimit(userId: string, plan: string): Promise<{ allowed: boolean; message: string }> {
  if (plan !== 'free') return { allowed: true, message: '' };

  const today = new Date().toISOString().slice(0, 10); // YYYY-MM-DD
  const result = await dbQuery(
    `SELECT query_count FROM rate_limits
     WHERE user_id = $1 AND DATE(window_start) = $2`,
    [userId, today]
  );

  const count = result.rows[0]?.query_count ?? 0;
  if (count >= 50) {
    return { allowed: false, message: 'Daily query limit (50) reached. Upgrade to Pro for unlimited.' };
  }

  // Increment counter
  await dbQuery(
    `INSERT INTO rate_limits (user_id, window_start, query_count)
     VALUES ($1, NOW(), 1)
     ON CONFLICT (user_id, window_start)
     DO UPDATE SET query_count = rate_limits.query_count + 1`,
    [userId]
  );

  return { allowed: true, message: '' };
}

// ───────────────────────────────────────────────
// POST /api/query
// ───────────────────────────────────────────────
app.post('/api/query', requireAuth, async (req: any, res: any) => {
  try {
    const { connectionId, sql, aiModel } = req.body;
    if (!connectionId || !sql) {
      return res.status(400).json({ error: 'connectionId and sql are required' });
    }

    // Rate limit check
    const rateCheck = await checkRateLimit(req.user.userId, req.user.plan);
    if (!rateCheck.allowed) {
      return res.status(429).json({ error: rateCheck.message });
    }

    // Load whitelist for this connection
    const whitelistResult = await dbQuery(
      `SELECT table_name FROM table_whitelist WHERE connection_id = $1 AND permission = 'read'`,
      [connectionId]
    );
    const allowedTables = whitelistResult.rows.map(r => r.table_name);
    const blockedTables = ['salary', 'passwords', 'user_credentials']; // hard-coded

    const config: Partial<SqlGuardConfig> = {
      allowedTables,
      blockedTables,
      maxResultRows: 100,
      maxJoinDepth: 3,
      maxEstimatedCost: 5000,
    };

    const validation = validateSql(sql, config);

    // Log to audit
    await dbQuery(
      `INSERT INTO query_audit_logs (user_id, connection_id, original_sql, normalized_sql, blocked_reason, execution_time_ms, scanned_rows, status, ai_model)
       VALUES ($1, $2, $3, $4, $5, 0, $6, $7, $8)`,
      [
        req.user.userId,
        connectionId,
        sql,
        validation.normalizedSql ?? sql,
        validation.reason ?? null,
        validation.cost?.estimatedRows ?? null,
        validation.allowed ? 'allowed' : 'blocked',
        aiModel ?? null,
      ]
    );

    if (!validation.allowed) {
      return res.status(403).json({
        error: 'Query blocked',
        reason: validation.reason,
        message: validation.message,
        normalizedSql: validation.normalizedSql,
      });
    }

    res.json({
      allowed: true,
      normalizedSql: validation.normalizedSql,
      cost: validation.cost,
      message: 'Query passed guards. Execute against target DB in production.',
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ───────────────────────────────────────────────
// GET /api/query/audit
// ───────────────────────────────────────────────
app.get('/api/query/audit', requireAuth, async (req: any, res: any) => {
  try {
    const limit = parseInt(req.query.limit as string) || 50;
    const result = await dbQuery(
      `SELECT id, created_at, original_sql, normalized_sql, blocked_reason, status, ai_model
       FROM query_audit_logs WHERE user_id = $1
       ORDER BY created_at DESC LIMIT $2`,
      [req.user.userId, limit]
    );
    res.json({ logs: result.rows });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ───────────────────────────────────────────────
// Start server
// ───────────────────────────────────────────────
const PORT = parseInt(process.env.PORT || '3001');
app.listen(PORT, () => {
  console.log(`[DataBridge API] Gateway running on http://localhost:${PORT}`);
  console.log(`[DataBridge API] PostgreSQL metadata DB: ${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || '5432'}/${process.env.DB_NAME || 'databridge'}`);
});

export default app;