import { useState, useEffect, CSSProperties } from 'react'

// ── Types ────────────────────────────────────────────────

export interface IncidentData {
  incident_id:       string
  short_description: string
  priority:          'P1' | 'P2' | 'P3' | 'P4'
  sla: {
    deadline_epoch:    number
    remaining_seconds: number
    sla_hours:         number
    breach_risk:       'high' | 'medium' | 'low'
  }
  diagnosis:         string
  root_cause:        string
  resolution_steps:  ResolutionStep[]
  matched_incidents: string[]
  confidence:        number
  recommended_assignee: Assignee
  escalate:          boolean
  escalation_reason?: string | null
  processed_at:      string
}

interface ResolutionStep {
  step:      number
  action:    string
  source:    string
  source_id: string
}

interface Assignee {
  name:   string
  team:   string
  reason: string
}

// ── Priority config ───────────────────────────────────────

const PRIORITY_CONFIG: Record<string, { color: string; bg: string; glow: string; label: string }> = {
  P1: { color: '#ff4d6d', bg: 'rgba(255,77,109,0.15)',  glow: 'rgba(255,77,109,0.4)',  label: 'Critical' },
  P2: { color: '#fbbf24', bg: 'rgba(251,191,36,0.15)',  glow: 'rgba(251,191,36,0.35)', label: 'High' },
  P3: { color: '#34d399', bg: 'rgba(52,211,153,0.15)',  glow: 'rgba(52,211,153,0.3)',  label: 'Medium' },
  P4: { color: '#94a3b8', bg: 'rgba(148,163,184,0.15)', glow: 'rgba(148,163,184,0.2)', label: 'Low' },
}

// ── Helper: section label ─────────────────────────────────

const SectionLabel = ({ icon, text }: { icon: string; text: string }) => (
  <div style={{
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 11,
    fontWeight: 700,
    color: 'var(--text-muted)',
    textTransform: 'uppercase',
    letterSpacing: '0.1em',
    marginBottom: 18,
  }}>
    <span style={{ fontSize: 14 }}>{icon}</span>
    {text}
  </div>
)

// ── SLA Countdown ─────────────────────────────────────────

function SLACountdown({ sla }: { sla: IncidentData['sla'] }) {
  const [remaining, setRemaining] = useState(sla.remaining_seconds)

  useEffect(() => {
    const t = setInterval(() => setRemaining(p => Math.max(0, p - 1)), 1000)
    return () => clearInterval(t)
  }, [])

  const h = Math.floor(remaining / 3600)
  const m = Math.floor((remaining % 3600) / 60)
  const s = remaining % 60

  const riskConfig = {
    high:   { color: 'var(--danger)',  bg: 'rgba(255,77,109,0.12)',  border: 'rgba(255,77,109,0.3)' },
    medium: { color: 'var(--warning)', bg: 'rgba(251,191,36,0.12)',  border: 'rgba(251,191,36,0.3)' },
    low:    { color: 'var(--success)', bg: 'rgba(52,211,153,0.12)',  border: 'rgba(52,211,153,0.3)' },
  }[sla.breach_risk]

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'flex-end',
      gap: 5,
    }}>
      <div style={{
        fontFamily: 'var(--mono)',
        fontSize: 22,
        fontWeight: 500,
        color: riskConfig.color,
        letterSpacing: '0.02em',
        lineHeight: 1,
        ...(sla.breach_risk === 'high' ? { animation: 'slaFlicker 1.5s ease-in-out infinite' } : {}),
      }}>
        {remaining === 0
          ? '⚠ BREACHED'
          : `${h}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`}
      </div>
      <span style={{
        fontSize: 10,
        fontWeight: 700,
        padding: '3px 9px',
        borderRadius: 6,
        background: riskConfig.bg,
        color: riskConfig.color,
        border: `1px solid ${riskConfig.border}`,
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
      }}>
        {sla.breach_risk} risk
      </span>
    </div>
  )
}

// ── Confidence Ring ───────────────────────────────────────

function ConfidenceBar({ confidence }: { confidence: number }) {
  const pct = Math.round(confidence * 100)
  const color =
    confidence >= 0.7 ? 'var(--success)' :
    confidence >= 0.4 ? 'var(--warning)' : 'var(--danger)'

  const gradMap = {
    high:   'linear-gradient(90deg, #22c55e, #34d399)',
    medium: 'linear-gradient(90deg, #f59e0b, #fbbf24)',
    low:    'linear-gradient(90deg, #ef4444, #ff4d6d)',
  }
  const grad = confidence >= 0.7 ? gradMap.high : confidence >= 0.4 ? gradMap.medium : gradMap.low

  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 }}>
      <span style={{ fontSize: 12, color: 'var(--text-muted)', minWidth: 80 }}>Confidence</span>
      <div style={{ flex: 1, height: 6, background: 'rgba(99,120,170,0.15)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{
          height: '100%',
          width: `${pct}%`,
          background: grad,
          borderRadius: 4,
          transition: 'width 1.2s cubic-bezier(0.25, 1, 0.5, 1)',
          boxShadow: `0 0 8px ${color}66`,
        }} />
      </div>
      <span style={{
        fontFamily: 'var(--mono)',
        fontSize: 13,
        fontWeight: 600,
        color,
        minWidth: 38,
        textAlign: 'right',
      }}>
        {pct}%
      </span>
    </div>
  )
}

// ── Main component ────────────────────────────────────────

interface Props { data: IncidentData; onReset: () => void }
type Action = 'default' | 'accepted' | 'escalated'

const inlineCard: CSSProperties = {
  background: 'var(--bg-card)',
  backdropFilter: 'blur(16px)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-lg)',
  padding: '24px',
  boxShadow: 'var(--shadow-card)',
}

export function IncidentCard({ data, onReset }: Props) {
  const [action, setAction] = useState<Action>('default')

  const pCfg = PRIORITY_CONFIG[data.priority] ?? PRIORITY_CONFIG.P4

  return (
    <>
      {/* SLA flicker keyframe */}
      <style>{`
        @keyframes slaFlicker {
          0%, 100% { opacity: 1; }
          50%       { opacity: 0.65; }
        }
        @keyframes slideIn {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .incident-grid { display: flex; flex-direction: column; gap: 14px; }
        .step-row:hover { background: rgba(59,130,246,0.04); border-radius: 10px; }
      `}</style>

      <div className="incident-grid">

        {/* ── Header card ──────────────────────────────── */}
        <div
          className="anim-fade-up anim-stagger-1"
          style={{
            ...inlineCard,
            borderTop: `3px solid ${pCfg.color}`,
            boxShadow: `var(--shadow-card), 0 -2px 20px ${pCfg.glow}`,
          }}
        >
          {/* Top row: priority + ID vs SLA */}
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 18 }}>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              {/* Priority pill */}
              <span style={{
                fontSize: 11,
                fontWeight: 800,
                background: pCfg.bg,
                color: pCfg.color,
                border: `1px solid ${pCfg.glow}`,
                padding: '4px 10px',
                borderRadius: 6,
                letterSpacing: '0.08em',
              }}>
                {data.priority} · {pCfg.label}
              </span>

              {/* Incident ID */}
              <span style={{
                fontFamily: 'var(--mono)',
                fontSize: 12,
                color: 'var(--text-muted)',
                background: 'rgba(99,120,170,0.08)',
                border: '1px solid var(--border)',
                padding: '3px 9px',
                borderRadius: 6,
              }}>
                {data.incident_id}
              </span>

              {/* Escalation warning */}
              {data.escalate && (
                <span style={{
                  fontSize: 11,
                  fontWeight: 700,
                  background: 'rgba(255,77,109,0.12)',
                  color: 'var(--danger)',
                  border: '1px solid rgba(255,77,109,0.3)',
                  padding: '3px 9px',
                  borderRadius: 6,
                  letterSpacing: '0.04em',
                  animation: 'slaFlicker 2s ease-in-out infinite',
                }}>
                  ↑ ESCALATE
                </span>
              )}
            </div>

            {/* SLA countdown */}
            <SLACountdown sla={data.sla} />
          </div>

          {/* Description */}
          <h2 style={{
            fontFamily: 'var(--font-display)',
            fontSize: 18,
            fontWeight: 600,
            color: 'var(--text)',
            lineHeight: 1.5,
            letterSpacing: '-0.01em',
            marginBottom: 4,
          }}>
            {data.short_description}
          </h2>

          {/* Timestamp */}
          <div style={{ fontSize: 11, color: 'var(--text-dim)', marginBottom: 8 }}>
            Processed {new Date(data.processed_at).toLocaleString()}
          </div>

          {/* Confidence bar */}
          <ConfidenceBar confidence={data.confidence} />
        </div>

        {/* ── Diagnosis card ─────────────────────────── */}
        <div className="anim-fade-up anim-stagger-2" style={inlineCard}>
          <SectionLabel icon="🔍" text="Diagnosis" />

          <p style={{ fontSize: 14.5, color: 'var(--text)', lineHeight: 1.8, marginBottom: 16 }}>
            {data.diagnosis}
          </p>

          {data.root_cause && (
            <div style={{
              background: 'rgba(99,120,170,0.06)',
              border: '1px solid var(--border)',
              borderLeft: '3px solid var(--accent)',
              borderRadius: '0 8px 8px 0',
              padding: '12px 16px',
            }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--accent)', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 6 }}>
                Root Cause
              </div>
              <p style={{ fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.7 }}>
                {data.root_cause}
              </p>
            </div>
          )}
        </div>

        {/* ── Resolution steps card ───────────────────── */}
        <div className="anim-fade-up anim-stagger-3" style={inlineCard}>
          <SectionLabel icon="📋" text="Resolution Steps" />

          {data.resolution_steps.length === 0 ? (
            <p style={{ fontSize: 13, color: 'var(--text-dim)' }}>No steps retrieved — escalate to L2.</p>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
              {data.resolution_steps.map((step, idx) => (
                <div
                  key={step.step}
                  className="step-row"
                  style={{
                    display: 'flex',
                    gap: 16,
                    padding: '12px 8px',
                    borderBottom: idx < data.resolution_steps.length - 1 ? '1px solid var(--border)' : 'none',
                    transition: 'background 0.15s',
                  }}
                >
                  {/* Step number */}
                  <div style={{
                    minWidth: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, var(--accent), #8b5cf6)',
                    color: '#fff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 11,
                    fontWeight: 700,
                    flexShrink: 0,
                    marginTop: 2,
                    boxShadow: '0 2px 8px rgba(59,130,246,0.35)',
                  }}>
                    {step.step}
                  </div>

                  <div style={{ flex: 1 }}>
                    <p style={{ fontSize: 14, color: 'var(--text)', lineHeight: 1.7, marginBottom: 8 }}>
                      {step.action}
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontFamily: 'var(--mono)',
                        fontSize: 11,
                        background: 'rgba(59,130,246,0.08)',
                        border: '1px solid rgba(59,130,246,0.2)',
                        color: 'var(--accent-hi)',
                        padding: '2px 9px',
                        borderRadius: 5,
                      }}>
                        📄 {step.source}
                      </span>
                      {step.source_id && (
                        <span style={{ fontSize: 10, color: 'var(--text-dim)', fontFamily: 'var(--mono)' }}>
                          #{step.source_id}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* ── Matched incidents + Assignee grid ────────── */}
        <div
          className="anim-fade-up anim-stagger-4"
          style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}
        >
          {/* Matched incidents */}
          <div style={inlineCard}>
            <SectionLabel icon="🔗" text="Matched Incidents" />
            {data.matched_incidents.length === 0 ? (
              <p style={{ fontSize: 12, color: 'var(--text-dim)' }}>No similar incidents found</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {data.matched_incidents.map((inc, i) => (
                  <div key={i} style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: 10,
                    fontSize: 12,
                    color: 'var(--text-muted)',
                    lineHeight: 1.6,
                    padding: '8px 12px',
                    background: 'rgba(99,120,170,0.05)',
                    borderRadius: 8,
                    border: '1px solid var(--border)',
                  }}>
                    <span style={{ color: 'var(--accent)', flexShrink: 0, marginTop: 1 }}>⊙</span>
                    {inc}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Assignee */}
          <div style={inlineCard}>
            <SectionLabel icon="👤" text="Recommended Assignee" />
            {data.recommended_assignee?.name ? (
              <>
                {/* Avatar initials */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 14 }}>
                  <div style={{
                    width: 44,
                    height: 44,
                    borderRadius: '50%',
                    background: 'linear-gradient(135deg, var(--accent), #8b5cf6)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: 16,
                    fontWeight: 700,
                    color: '#fff',
                    flexShrink: 0,
                    boxShadow: '0 4px 12px rgba(59,130,246,0.3)',
                  }}>
                    {data.recommended_assignee.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                  </div>
                  <div>
                    <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>
                      {data.recommended_assignee.name}
                    </div>
                    <div style={{
                      fontSize: 11,
                      fontWeight: 600,
                      color: 'var(--accent)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                    }}>
                      {data.recommended_assignee.team}
                    </div>
                  </div>
                </div>
                <div style={{
                  fontSize: 12,
                  color: 'var(--text-muted)',
                  lineHeight: 1.7,
                  padding: '10px 12px',
                  background: 'rgba(99,120,170,0.05)',
                  borderRadius: 8,
                  border: '1px solid var(--border)',
                }}>
                  {data.recommended_assignee.reason}
                </div>
              </>
            ) : (
              <p style={{ fontSize: 12, color: 'var(--text-dim)' }}>No recommendation available</p>
            )}
          </div>
        </div>

        {/* ── Action bar ───────────────────────────────── */}
        <div
          className="anim-fade-up anim-stagger-5"
          style={{
            ...inlineCard,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          {action === 'default' && (
            <>
              <button
                id="btn-accept-assign"
                className="btn-accept"
                onClick={() => setAction('accepted')}
              >
                ✓ Accept &amp; Assign to {data.recommended_assignee?.name?.split(' ')[0] ?? 'L2'}
              </button>
              <button
                id="btn-override"
                className="btn-override"
              >
                ✎ Override
              </button>
              <button
                id="btn-escalate"
                className="btn-escalate"
                onClick={() => setAction('escalated')}
              >
                ↑ Escalate
              </button>
            </>
          )}

          {action === 'accepted' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                animation: 'slideIn 0.35s ease both',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: 'rgba(52,211,153,0.15)',
                  border: '1px solid rgba(52,211,153,0.4)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 14,
                }}>
                  ✓
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--success)' }}>
                    Assigned to {data.recommended_assignee?.name}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {data.recommended_assignee?.team}
                  </div>
                </div>
              </div>
              <button
                id="btn-new-incident-after-accept"
                onClick={onReset}
                style={{
                  fontSize: 12,
                  color: 'var(--text-dim)',
                  background: 'rgba(99,120,170,0.08)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: '7px 14px',
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                  fontFamily: 'var(--font)',
                }}
              >
                ← New incident
              </button>
            </div>
          )}

          {action === 'escalated' && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                width: '100%',
                animation: 'slideIn 0.35s ease both',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  background: 'rgba(255,77,109,0.12)',
                  border: '1px solid rgba(255,77,109,0.35)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 14,
                  color: 'var(--danger)',
                }}>
                  ↑
                </div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--danger)' }}>
                    Escalated to IT Manager
                  </div>
                  {data.escalation_reason && (
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {data.escalation_reason}
                    </div>
                  )}
                </div>
              </div>
              <button
                id="btn-new-incident-after-escalate"
                onClick={onReset}
                style={{
                  fontSize: 12,
                  color: 'var(--text-dim)',
                  background: 'rgba(99,120,170,0.08)',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: '7px 14px',
                  cursor: 'pointer',
                  transition: 'all 0.15s',
                  fontFamily: 'var(--font)',
                }}
              >
                ← New incident
              </button>
            </div>
          )}
        </div>

      </div>
    </>
  )
}
