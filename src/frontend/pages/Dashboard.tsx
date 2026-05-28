import React, { useState, useEffect } from 'react';

interface Connection {
  id: string;
  label: string;
  dbType: string;
  status: string;
  localPort: number;
  host: string;
}

interface Stats {
  activeConnections: number;
  queriesToday: number;
  blockedQueries: number;
}

const MOCK_STATS: Stats = {
  activeConnections: 3,
  queriesToday: 147,
  blockedQueries: 12,
};

const MOCK_CONNECTIONS: Connection[] = [
  { id: 'conn-1', label: 'Production PostgreSQL', dbType: 'postgres', status: 'active', localPort: 4001, host: 'db.acmecorp.com' },
  { id: 'conn-2', label: 'Analytics MySQL', dbType: 'mysql', status: 'active', localPort: 4002, host: 'mysql.analytics.io' },
  { id: 'conn-3', label: 'Local SQLite', dbType: 'sqlite', status: 'inactive', localPort: 4003, host: '/local/data.db' },
];

export default function Dashboard({ onViewConnection, onAddConnection }: {
  onViewConnection: (id: string) => void;
  onAddConnection: () => void;
}) {
  const [stats] = useState<Stats>(MOCK_STATS);
  const [connections, setConnections] = useState<Connection[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Try API, fall back to mock
    fetch('http://localhost:3001/api/connections', {
      headers: { Authorization: 'Bearer mock-token' },
    })
      .then(res => {
        if (!res.ok) throw new Error('not connected');
        return res.json();
      })
      .then(data => {
        setConnections(data.connections || []);
        setLoading(false);
      })
      .catch(() => {
        setConnections(MOCK_CONNECTIONS);
        setLoading(false);
      });
  }, []);

  return (
    <>
      {/* Top Bar */}
      <div className="top-bar">
        <h1 className="top-bar-title">Dashboard</h1>
        <div className="top-bar-actions">
          <span className="plan-badge free">Free Plan</span>
          <button className="btn btn-ghost">admin@databridge.ai</button>
        </div>
      </div>

      <div className="page-content">
        {/* Stats Row */}
        <div className="stats-row">
          <div className="stat-card connections">
            <div className="stat-label">Active Connections</div>
            <div className="stat-value">{stats.activeConnections}</div>
          </div>
          <div className="stat-card queries">
            <div className="stat-label">Queries Today</div>
            <div className="stat-value">{stats.queriesToday}</div>
          </div>
          <div className="stat-card blocked">
            <div className="stat-label">Blocked Queries</div>
            <div className="stat-value">{stats.blockedQueries}</div>
          </div>
        </div>

        {/* Connection List */}
        <div className="card">
          <div className="card-header">
            <span className="card-title">Database Connections</span>
            <button className="btn btn-primary" onClick={onAddConnection}>
              ＋ Add Connection
            </button>
          </div>

          {loading ? (
            <div style={{ padding: '40px', textAlign: 'center', color: '#888' }}>Loading…</div>
          ) : connections.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">🔌</div>
              <h3>No connections yet</h3>
              <p>Connect your first database to enable AI querying with guardrails.</p>
              <button className="btn btn-primary" onClick={onAddConnection}>
                ＋ Add Your First Connection
              </button>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Host / Port</th>
                  <th>Local Port</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {connections.map(conn => (
                  <tr key={conn.id}>
                    <td style={{ fontWeight: 500 }}>{conn.label}</td>
                    <td><code style={{ fontSize: '12px', background: '#f0f0f0', padding: '2px 6px', borderRadius: '4px' }}>{conn.dbType}</code></td>
                    <td>
                      <span className={`status-dot ${conn.status}`}></span>
                      {conn.status}
                    </td>
                    <td style={{ fontSize: '13px', color: '#666' }}>{conn.host}</td>
                    <td><code>{conn.localPort}</code></td>
                    <td>
                      <button
                        className="btn btn-ghost"
                        style={{ marginRight: '6px', padding: '4px 10px', fontSize: '13px' }}
                        onClick={() => onViewConnection(conn.id)}
                      >
                        View
                      </button>
                      <button className="btn btn-danger" style={{ padding: '4px 10px', fontSize: '13px' }}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </>
  );
}