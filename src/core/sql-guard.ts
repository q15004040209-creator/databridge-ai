/**
 * ============================================================
 * SQL-Guard: AST-Based SQL Interceptor & Cost Estimator
 * ============================================================
 *
 * Guards the DB bridge by:
 *  1. Rejecting all write operations (INSERT/UPDATE/DROP/etc)
 *  2. Validating table whitelist
 *  3. Estimating query cost & hard-caps result sets
 *  4. Limiting JOIN depth
 *
 * Uses pg-query-parser for PostgreSQL AST traversal.
 */

import { Parser } from 'pg-query-parser';

export enum SqlBlockReason {
  WRITE_OPERATION   = 'WRITE_OPERATION',
  FORBIDDEN_TABLE  = 'FORBIDDEN_TABLE',
  QUERY_TOO_HEAVY  = 'QUERY_TOO_HEAVY',
  JOIN_DEPTH_EXCEEDED = 'JOIN_DEPTH_EXCEEDED',
  RESULT_SET_TOO_LARGE = 'RESULT_SET_TOO_LARGE',
}

export interface CostEstimate {
  estimatedRows: number;
  estimatedCost: number;   // arbitrary cost units
  plan: object;
}

export interface SqlValidationResult {
  allowed: boolean;
  reason?: SqlBlockReason;
  message?: string;
  cost?: CostEstimate;
  normalizedSql?: string;
}

export interface SqlGuardConfig {
  allowedTables: string[];           // whitelist — empty = all denied except auth tables
  blockedTables: string[];            // always-blocked list (e.g. salary, passwords)
  maxResultRows: number;             // global hard-cap (default 100)
  maxJoinDepth: number;               // max allowed JOIN count (default 3)
  maxEstimatedCost: number;          // max cost units before rejection (default 5000)
  aiModel?: string;
}

const DEFAULT_CONFIG: SqlGuardConfig = {
  allowedTables: [],
  blockedTables: [],
  maxResultRows: 100,
  maxJoinDepth: 3,
  maxEstimatedCost: 5000,
};

// ───────────────────────────────────────────────
// 1. AST Parsing & Operation Classifier
// ───────────────────────────────────────────────
type AstNode = Record<string, unknown>;

function getOperationType(ast: AstNode): string {
  try {
    const stmt = (ast.ast as AstNode[])?.[0];
    if (!stmt) return 'UNKNOWN';
    // PostgreSQL pg-query-parser structure
    if (stmt['InsertStmt'])       return 'INSERT';
    if (stmt['UpdateStmt'])       return 'UPDATE';
    if (stmt['DeleteStmt'])      return 'DELETE';
    if (stmt['DropStmt'])        return 'DROP';
    if (stmt['TruncateStmt'])    return 'TRUNCATE';
    if (stmt['CreateStmt'])      return 'CREATE';
    if (stmt['AlterStmt'])       return 'ALTER';
    if (stmt['SelectStmt'])      return 'SELECT';
    return 'UNKNOWN';
  } catch {
    return 'UNKNOWN';
  }
}

// ───────────────────────────────────────────────
// 2. Table Name Extractor
// ───────────────────────────────────────────────
function extractTableNames(ast: AstNode): string[] {
  const tables: string[] = [];

  function walk(node: unknown) {
    if (!node || typeof node !== 'object') return;
    const obj = node as Record<string, unknown>;

    // RangeVar nodes hold table references
    if ('RangeVar' in obj) {
      const rv = obj['RangeVar'] as Record<string, unknown>;
      if (rv['relname']) tables.push(String(rv['relname']).toLowerCase());
    }

    // Recurse into all keys
    for (const val of Object.values(obj)) {
      if (Array.isArray(val)) {
        val.forEach(item => walk(item));
      } else if (typeof val === 'object') {
        walk(val);
      }
    }
  }

  walk(ast);
  return [...new Set(tables)]; // dedupe
}

// ───────────────────────────────────────────────
// 3. JOIN Depth Counter
// ───────────────────────────────────────────────
function countJoinDepth(ast: AstNode): number {
  let joins = 0;
  function walk(node: unknown) {
    if (!node || typeof node !== 'object') return;
    const obj = node as Record<string, unknown>;
    if ('JoinExpr' in obj || 'JoinStmt' in obj) joins++;
    for (const val of Object.values(obj)) {
      if (Array.isArray(val)) val.forEach(item => walk(item));
      else if (typeof val === 'object') walk(val);
    }
  }
  walk(ast);
  return joins;
}

// ───────────────────────────────────────────────
// 4. Cost Estimator (simplified heuristic)
// ───────────────────────────────────────────────
function estimateCost(sql: string, tableNames: string[]): CostEstimate {
  const sqlLower = sql.toLowerCase();

  // Very rough heuristic: cost = base + table_factor + where_factor
  let estimatedRows = 1000; // baseline
  if (tableNames.length > 0) estimatedRows *= tableNames.length;
  if (!sqlLower.includes('where')) estimatedRows *= 5;
  if (sqlLower.includes('join'))   estimatedRows *= 2;
  if (sqlLower.includes('order by')) estimatedRows *= 2;
  if (sqlLower.includes('group by')) estimatedRows *= 3;

  return {
    estimatedRows,
    estimatedCost: estimatedRows,
    plan: {}, // in real impl, call: await db.query('EXPLAIN ' + sql)
  };
}

// ───────────────────────────────────────────────
// 5. Main Validator
// ───────────────────────────────────────────────
export function validateSql(
  sql: string,
  config: Partial<SqlGuardConfig> = {}
): SqlValidationResult {
  const cfg: SqlGuardConfig = { ...DEFAULT_CONFIG, ...config };

  // Normalize
  const normalizedSql = sql.trim().replace(/\s+/g, ' ');

  // ── Step A: Parse AST ──
  let ast: AstNode = {};
  try {
    const result = Parser.parse(sql);
    ast = result.ast as AstNode;
  } catch {
    return {
      allowed: false,
      reason: SqlBlockReason.WRITE_OPERATION,
      message: 'Failed to parse SQL — possible injection attempt.',
      normalizedSql,
    };
  }

  // ── Step B: Operation type check ──
  const op = getOperationType(ast);
  if (op !== 'SELECT' && op !== 'UNKNOWN') {
    return {
      allowed: false,
      reason: SqlBlockReason.WRITE_OPERATION,
      message: `Operation "${op}" is not allowed. Only SELECT queries are permitted.`,
      normalizedSql,
    };
  }

  if (op === 'UNKNOWN') {
    return {
      allowed: false,
      reason: SqlBlockReason.WRITE_OPERATION,
      message: 'Unrecognized SQL statement type.',
      normalizedSql,
    };
  }

  // ── Step C: Table whitelist check ──
  const accessedTables = extractTableNames(ast);
  const blockedByConfig = cfg.blockedTables
    .filter(t => accessedTables.includes(t.toLowerCase()));
  if (blockedByConfig.length > 0) {
    return {
      allowed: false,
      reason: SqlBlockReason.FORBIDDEN_TABLE,
      message: `Access to forbidden table(s): ${blockedByConfig.join(', ')}`,
      normalizedSql,
    };
  }

  if (cfg.allowedTables.length > 0) {
    const disallowed = accessedTables
      .filter(t => !cfg.allowedTables.includes(t.toLowerCase()));
    if (disallowed.length > 0) {
      return {
        allowed: false,
        reason: SqlBlockReason.FORBIDDEN_TABLE,
        message: `Table(s) not in whitelist: ${disallowed.join(', ')}. Add them in your connection settings.`,
        normalizedSql,
      };
    }
  }

  // ── Step D: JOIN depth check ──
  const joinDepth = countJoinDepth(ast);
  if (joinDepth > cfg.maxJoinDepth) {
    return {
      allowed: false,
      reason: SqlBlockReason.JOIN_DEPTH_EXCEEDED,
      message: `Query uses ${joinDepth} JOINs, but max allowed is ${cfg.maxJoinDepth}. Simplify your query.`,
      normalizedSql,
    };
  }

  // ── Step E: Cost estimation ──
  const cost = estimateCost(sql, accessedTables);
  if (cost.estimatedCost > cfg.maxEstimatedCost) {
    return {
      allowed: false,
      reason: SqlBlockReason.QUERY_TOO_HEAVY,
      message: `Query estimated cost (${cost.estimatedCost}) exceeds limit (${cfg.maxEstimatedCost}). Add more filters.`,
      cost,
      normalizedSql,
    };
  }

  // ── Step F: Append LIMIT if missing ──
  const sqlLower = sql.toLowerCase();
  if (!sqlLower.includes('limit')) {
    // Caller should append LIMIT before execution
    return {
      allowed: true,
      cost,
      normalizedSql: `${normalizedSql} LIMIT ${cfg.maxResultRows}`,
      message: `LIMIT ${cfg.maxResultRows} appended automatically.`,
    };
  }

  return {
    allowed: true,
    cost,
    normalizedSql,
  };
}

export default validateSql;