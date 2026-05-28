import React, { useState } from 'react';

interface FormData {
  label: string;
  dbType: string;
  host: string;
  port: string;
  database: string;
  username: string;
  password: string;
}

const INITIAL: FormData = {
  label: '',
  dbType: 'postgres',
  host: '',
  port: '5432',
  database: '',
  username: '',
  password: '',
};

export default function AddConnectionModal({ onClose, onSave }: {
  onClose: () => void;
  onSave: (data: FormData) => void;
}) {
  const [form, setForm] = useState<FormData>(INITIAL);
  const [testStatus, setTestStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [saving, setSaving] = useState(false);

  function update(field: keyof FormData, value: string) {
    setForm(prev => ({ ...prev, [field]: value }));
    setTestStatus('idle');
  }

  async function handleTest() {
    // Mock connection test
    await new Promise(r => setTimeout(r, 1200));
    setTestStatus(form.host ? 'success' : 'error');
  }

  function handleSave() {
    if (!form.label || !form.host) return;
    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      onSave(form);
    }, 600);
  }

  return (
    <div className="modal-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="modal">
        <div className="modal-header">
          <h2 className="modal-title">Add Database Connection</h2>
          <button className="modal-close" onClick={onClose}>×</button>
        </div>

        <div className="modal-body">
          <div className="form-group">
            <label className="form-label">Connection Label *</label>
            <input className="form-input" placeholder="e.g. Production PostgreSQL"
              value={form.label} onChange={e => update('label', e.target.value)} />
          </div>

          <div className="form-group">
            <label className="form-label">Database Type *</label>
            <select className="form-select" value={form.dbType} onChange={e => update('dbType', e.target.value)}>
              <option value="postgres">PostgreSQL</option>
              <option value="mysql">MySQL</option>
              <option value="sqlite">SQLite</option>
            </select>
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Host *</label>
              <input className="form-input" placeholder="db.example.com"
                value={form.host} onChange={e => update('host', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Port</label>
              <input className="form-input" placeholder="5432"
                value={form.port} onChange={e => update('port', e.target.value)} />
            </div>
          </div>

          <div className="form-group">
            <label className="form-label">Database Name *</label>
            <input className="form-input" placeholder="mydb"
              value={form.database} onChange={e => update('database', e.target.value)} />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Username</label>
              <input className="form-input" placeholder="readonly_user"
                value={form.username} onChange={e => update('username', e.target.value)} />
            </div>
            <div className="form-group">
              <label className="form-label">Password</label>
              <input className="form-input" type="password" placeholder="••••••••"
                value={form.password} onChange={e => update('password', e.target.value)} />
            </div>
          </div>

          <button className="btn btn-ghost" style={{ marginTop: '4px' }} onClick={handleTest} type="button">
            {testStatus === 'idle' ? '🔍 Test Connection' : testStatus === 'success' ? '✅ Connection successful!' : '❌ Connection failed'}
          </button>
        </div>

        <div className="modal-footer">
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-success" onClick={handleSave} disabled={saving || !form.label || !form.host}>
            {saving ? 'Saving…' : 'Save Connection'}
          </button>
        </div>
      </div>
    </div>
  );
}