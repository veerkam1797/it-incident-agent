import { useState } from 'react'
import { IncidentCard } from './components/IncidentCard'
import type { IncidentData } from './components/IncidentCard'

const API = 'http://localhost:8000'

export default function App() {
  const [incident, setIncident] = useState<IncidentData | null>(null)
  const [loading, setLoading]   = useState(false)
  const [error, setError]       = useState<string | null>(null)

  const triggerDemo = async () => {
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`${API}/incidents/demo`)
      if (!res.ok) throw new Error(`Server error ${res.status}`)
      const data: IncidentData = await res.json()
      setIncident(data)
    } catch {
      setError(
        'Cannot reach backend. Make sure FastAPI is running:\n' +
        'cd backend && uvicorn main:app --reload'
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="app">
      {/* ── Header ─── */}
      <header className="app-header">
        <div className="app-header-left">
          <div className="header-icon">⚡</div>
          <div>
            <h1>IT Incident <span>Intelligence</span></h1>
            <p>Autonomous triage · Azure AI Foundry · Microsoft Agents League 2026</p>
          </div>
        </div>
        <div className="iq-badge">
          <span className="iq-badge-dot" />
          Foundry IQ
        </div>
      </header>

      {/* ── Hero / Empty state ─── */}
      {!incident && !loading && (
        <div className="empty-state">
          <div className="hero-orb">
            <div className="hero-orb-inner">🤖</div>
          </div>

          <h2 className="hero-title">
            AI-Powered <span>Incident Triage</span>
          </h2>

          <p className="hero-desc">
            Simulate an incoming ServiceNow incident. The agent retrieves cited sources
            from Foundry IQ, diagnoses the root cause, and recommends a resolver —
            all in one shot.
          </p>

          <div className="hero-tags">
            <span className="hero-tag">📡 Azure AI Foundry</span>
            <span className="hero-tag">🔍 RAG-powered</span>
            <span className="hero-tag">⚡ Real-time triage</span>
            <span className="hero-tag">🎯 Root cause analysis</span>
          </div>

          <button
            id="trigger-demo-btn"
            className="btn-primary"
            onClick={triggerDemo}
            disabled={loading}
          >
            <span>⚡</span>
            Trigger Demo Incident
          </button>

          {error && (
            <div className="error-banner" style={{ marginTop: 20 }}>{error}</div>
          )}
        </div>
      )}

      {/* ── Loading ─── */}
      {loading && (
        <div className="empty-state">
          <div className="loading-state">
            <div style={{ fontSize: 48, animation: 'orbFloat 2s ease-in-out infinite' }}>🔍</div>
            <p className="loading-text">Foundry IQ retrieving from knowledge base…</p>
            <div className="loading-track">
              <div className="loading-fill" />
            </div>
            <div className="loading-dots">
              <span /><span /><span />
            </div>
          </div>
        </div>
      )}

      {/* ── Incident card ─── */}
      {incident && !loading && (
        <IncidentCard data={incident} onReset={() => setIncident(null)} />
      )}
    </div>
  )
}
