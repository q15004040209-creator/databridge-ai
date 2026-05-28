/**
 * DataBridge AI — Main App Entry
 * A simple single-file React app that wires all pages together.
 * In production, replace with Next.js router.
 */

import React, { useState } from 'react';
import './styles.css';

import Login from './pages/Login';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import ConnectionDetail from './pages/ConnectionDetail';
import AddConnectionModal from './pages/AddConnectionModal';

export default function App() {
  const [loggedIn, setLoggedIn] = useState(false);
  const [page, setPage] = useState('dashboard');
  const [selectedConnId, setSelectedConnId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  function handleLogin() {
    setLoggedIn(true);
  }

  function handleViewConnection(id: string) {
    setSelectedConnId(id);
    setPage('detail');
  }

  function handleAddConnection() {
    setShowAddModal(true);
  }

  function handleSaveConnection(data: any) {
    console.log('[App] New connection:', data);
    setShowAddModal(false);
    // In production: POST to /api/connections
  }

  function handleBack() {
    setSelectedConnId(null);
    setPage('dashboard');
  }

  if (!loggedIn) {
    return <Login onLogin={handleLogin} />;
  }

  const pageContent = (() => {
    if (page === 'detail' && selectedConnId) {
      return <ConnectionDetail connectionId={selectedConnId} onBack={handleBack} />;
    }
    if (page === 'audit') {
      return (
        <>
          <div className="top-bar">
            <h1 className="top-bar-title">Audit Log</h1>
          </div>
          <div className="page-content">
            <div className="card">
              <table className="data-table">
                <thead>
                  <tr><th>Time</th><th>User</th><th>Connection</th><th>SQL</th><th>Status</th></tr>
                </thead>
                <tbody>
                  <tr><td colSpan={5} style={{ textAlign: 'center', padding: '40px', color: '#888' }}>Connect to backend to view logs</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </>
      );
    }
    if (page === 'settings') {
      return (
        <>
          <div className="top-bar">
            <h1 className="top-bar-title">Settings</h1>
          </div>
          <div className="page-content">
            <div className="card" style={{ padding: '24px' }}>
              <h3 style={{ marginBottom: '16px' }}>Plan: Free</h3>
              <p style={{ color: '#888', marginBottom: '16px' }}>Upgrade to Pro for unlimited connections and queries.</p>
              <button className="btn btn-primary">Upgrade to Pro — $49/mo</button>
              <hr style={{ margin: '24px 0', border: 'none', borderTop: '1px solid #f0' }} />
              <h4 style={{ marginBottom: '12px' }}>API Keys</h4>
              <p style={{ color: '#aaa', fontSize: '13px' }}>API keys will appear here once generated.</p>
            </div>
          </div>
        </>
      );
    }
    // default: dashboard
    return (
      <Dashboard
        onViewConnection={handleViewConnection}
        onAddConnection={handleAddConnection}
      />
    );
  })();

  return (
    <Layout activePage={page} onNavigate={p => { setPage(p); setSelectedConnId(null); }}>
      {pageContent}
    </Layout>
  );
}