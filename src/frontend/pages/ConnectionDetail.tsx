import React, { useState, useEffect } from 'react';

interface WhitelistEntry {
  tableName: string;
  permission: 'read' | 'none';
}

const MOCK_WHITELIST: WhitelistEntry[] = [
  { tableName: 'orders',       permission: 'read' },
  { tableName: 'products',     permission: 'read' },
  { tableName: 'customers',    permission: 'read' },
  { tableName: 'salary',       permission: 'none' },
];

const MOCK_AUDIT = [
  { id: '1', time: '2026-05-28 16:35', sql: 'SELECT date, SUM(amount) FROM orders GROUP BY date LIMIT 100', status: 'allowed', cost: 850 },
  { id: '2', time: '2026-05-28 16:30', sql: 'SELECT * FROM salary', status: 'blocked', reason: 'FORBIDDEN_TABLE' },
  { id: '3', time: '2026-05-28 16:25', sql: 'UPDATE orders SET status = \'cancelled\'', status: 'blocked', reason: 'WRITE_OPERATION' },
  { id: '4', time: '2026-05-28 16:20', sql: 'SELECT * FROM orders JOIN customers JOIN products JOIN x JOIN y JOIN z', status: 'blocked', reason: 'JOIN_DEPTH_EXCEEDED' },
];

const MOCK_CONFIG = `{
  "mcpServers": {
    "databridge-postgres": {
      "transport": "streamable-http",
      "url": "http://localhost:4001"
    }
  }
}`;

export default function ConnectionDetail({ connectionId, onBack }: {
  connectionId: string;
  onBack: () => void;
}) {
  const [whitelist, setWhitelist] = useState<WhitelistEntry[]>([]);
  const [newTable, setNewTable] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    // Try API, else mock
    fetch(`http://localhost:3001/api/connections/${connectionId}/whitelist`, {
      headers: { Authorization: 'Bearer mock-token' },
    })
      .then(res => res.ok ? res.json() : Promise.reject())
      .catch(() => null);
    setWhitelist(MOCK_WHITELIST);
  }, [connectionId]);

  function togglePermission(table: string) {
    setWhitelist(prev =>
      prev.map(e => e.tableName === table
        ? { ...e, permission: e.permission === 'read' ? 'none' : 'read' }
        : e
      )
    );
  }

  function addTable() {
    if (!newTable.trim()) return;
    if (whitelist.some(e => e.tableName === newTable.trim())) return;
    setWhitelist(prev => [...prev, { tableName: newTable.trim(), permission: 'read' }]);
    setNewTable('');
  }

  async function copyConfig() {
    await navigator.clipboard.writeText(MOCK_CONFIG);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <>
      <div className="top-bar">
        <button className="btn btn-ghost" onClick={onBack}>← Back</button>
        <h1 className="top-bar-title" style={{ marginLeft: '12px' }}>Connection Detail</h1>
      </div>

      <div className="page-content">
        {/* Info Card */}
        <div className="detail-section">
          <div className="card">
            <div className="card-header">
              <span className="card-title">Connection Info</span>
            </div>
            <div style={{ padding: '20px' }}>
              <div className="info-grid">
                <span className="info-label">ID</span>
                <span className="info-value" style={{ fontFamily: 'monospace', fontSize: '13px' }}>{connectionId}</span>
                <span className="info-label">Type</span>
                <span className="info-value">PostgreSQL</span>
                <span className="info-label">Host</span>
                <span className="info-value">db.acmecorp.com:5432</span>
                <span className="info-label">Status</span>
                <span><span className="status-dot active"></span>active</span>
                <span className="info-label">Local Port</span>
                <span className="info-value"><code>4001</code></span>
              </div>
            </div>
          </div>
        </div>

        {/* Whitelist */}
        <div className="detail-section">
          <div className="detail-section-title">Table Whitelist (Permission Guard)</div>
          <div className="card">
            <div className="card-body" style={{ padding: '16px 20px' }}>
              {whitelist.map(entry => (
                <div key={entry.tableName} className="whitelist-item">
                  <span className="whitelist-table-name">{entry.tableName}</span>
                  <div className="permission-toggle">
                    <button
                      className={`toggle-btn ${entry.permission === 'read' ? 'read' : ''}`}
                      onClick={() => entry.permission !== 'read' && togglePermission(entry.tableName)}
                    >
                      read
                    </button>
                    <button
                      className={`toggle-btn ${entry.permission === 'none' ? 'none' : ''}`}
                      onClick={() => entry.permission !== 'none' && togglePermission(entry.tableName)}
                    >
                      none
                    </button>
                  </div>
                </div>
              ))}

              <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                <input
                  className="form-input"
                  placeholder="table_name"
                  value={newTable}
                  onChange={e => setNewTable(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && addTable()}
                  style={{ flex: 1 }}
                />
                <button className="btn btn-primary" onClick={addTable}>Add Table</button>
              </div>
            </div>
          </div>
        </div>

        {/* MCP Config Export */}
        <div className="detail-section">
          <div className="detail-section-title">MCP Config Export</div>
          <div className="code-block">
            {MOCK_CONFIG}
            <button className="code-copy-btn" onClick={copyConfig}>
              {copied ? '✅ Copied!' : 'Copy'}
            </button>
          </div>
          <p style={{ marginTop: '8px', fontSize: '13px', color: '#888' }}>
            Paste this into your <code>~/.cursor/mcp.json</code> or <code>~/.claude/mcp.json</code> to enable AI access.
          </p>
        </div>

        {/* Audit Log */}
        <div className="detail-section">
          <div className="detail-section-title">Recent Audit Log</div>
          <div className="card">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>SQL</th>
                  <th>Status</th>
                  <th>Cost</th>
                </tr>
              </thead>
              <tbody>
                {MOCK_AUDIT.map(log => (
                  <tr key={log.id}>
                    <td style={{ fontSize: '13px', color: '#888' }}>{log.time}</td>
                    <td>
                      <code style={{ fontSize: '12px', maxWidth: '300px', display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {log.sql}
                      </code>
                    </td>
                    <td>
                      <span className={`audit-status ${log.status}`}>
                        {log.status}
                      </span>
                    </td>
                    <td style={{ fontSize: '13px', color: '#888' }}>{log.cost || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </>
  );
}