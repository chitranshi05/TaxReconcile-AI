import type {
  MatchExplanation,
  TransactionExplanation,
  TransactionRiskScore,
} from '../services/analysis'

interface ExplainModalProps {
  isOpen: boolean
  loading: boolean
  error?: string
  title?: string
  transactionExplanation?: TransactionExplanation | null
  transactionRisk?: TransactionRiskScore | null
  matchExplanation?: MatchExplanation | null
  onClose: () => void
}

export function ExplainModal({
  isOpen,
  loading,
  error,
  title = 'AI Audit Explainability & Risk Assessment',
  transactionExplanation,
  transactionRisk,
  matchExplanation,
  onClose,
}: ExplainModalProps) {
  if (!isOpen) return null

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(28, 27, 24, 0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 220,
        padding: '24px',
      }}
      onClick={onClose}
    >
      <div
        className="paper-panel"
        style={{ maxWidth: '760px', width: '100%', maxHeight: '86vh', overflowY: 'auto' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-header">
          <div className="panel-title-group">
            <h3 className="panel-title">{title}</h3>
            <span className="panel-subtitle">Deterministic audit reasoning, statutory triggers & confidence breakdown</span>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>

        {loading ? (
          <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Generating explainability & risk assessment…
          </div>
        ) : error ? (
          <div
            style={{
              padding: '12px',
              backgroundColor: 'var(--semantic-error-bg)',
              color: 'var(--semantic-error)',
              border: '1px solid var(--semantic-error-border)',
              borderRadius: 'var(--radius-sm)',
              fontSize: '12.5px',
            }}
          >
            {error}
          </div>
        ) : transactionExplanation ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {/* Headline & Risk Score */}
            <div
              style={{
                padding: '14px',
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                <div>
                  <div style={{ fontSize: '14px', fontWeight: 600 }}>{transactionExplanation.headline}</div>
                  <div className="mono-cell" style={{ fontSize: '11.5px', color: 'var(--text-muted)', marginTop: '4px' }}>
                    {transactionExplanation.transaction_date?.slice(0, 10)} · {transactionExplanation.description} · ₹
                    {Math.abs(transactionExplanation.amount || 0).toLocaleString('en-IN')}
                  </div>
                </div>
                {transactionRisk && (
                  <div style={{ textAlign: 'right', flexShrink: 0 }}>
                    <span
                      className={`status-badge ${
                        transactionRisk.risk_tier === 'CRITICAL' || transactionRisk.risk_tier === 'HIGH'
                          ? 'failed'
                          : transactionRisk.risk_tier === 'MEDIUM'
                          ? 'pending'
                          : 'processed'
                      }`}
                    >
                      Risk: {transactionRisk.risk_score}/100 ({transactionRisk.risk_tier})
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Classification & Tax Head */}
            {transactionExplanation.classification && (
              <div style={{ padding: '12px 14px', border: '1px solid var(--border-hairline)', borderRadius: 'var(--radius-sm)' }}>
                <div className="kpi-label">Classification & Tax Treatment</div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', margin: '6px 0' }}>
                  <span className="format-pill">{transactionExplanation.classification.category}</span>
                  <span className="format-pill">{transactionExplanation.classification.tax_head}</span>
                  <span className="format-pill">
                    Confidence: {((transactionExplanation.classification.confidence ?? 0) * 100).toFixed(0)}%
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {transactionExplanation.classification.classification_reason}
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--brand-green)', marginTop: '4px' }}>
                  {transactionExplanation.classification.deductibility_rationale}
                </div>
              </div>
            )}

            {/* Reconciliation & Anomaly */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div style={{ padding: '12px', border: '1px solid var(--border-hairline)', borderRadius: 'var(--radius-sm)' }}>
                <div className="kpi-label">Reconciliation State</div>
                <div style={{ fontWeight: 600, fontSize: '12.5px', marginTop: '4px' }}>
                  {transactionExplanation.reconciliation?.reconciliation_status || 'NOT_EVALUATED'}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  {transactionExplanation.reconciliation?.summary || 'No reconciliation data available.'}
                </div>
              </div>

              <div style={{ padding: '12px', border: '1px solid var(--border-hairline)', borderRadius: 'var(--radius-sm)' }}>
                <div className="kpi-label">Anomaly Signals</div>
                <div style={{ fontWeight: 600, fontSize: '12.5px', marginTop: '4px' }}>
                  {transactionExplanation.anomaly?.is_anomalous
                    ? `Flagged (${transactionExplanation.anomaly.severity})`
                    : 'Normal Baseline'}
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  {transactionExplanation.anomaly?.summary || 'No anomaly signals recorded.'}
                </div>
              </div>
            </div>

            {/* Risk Factors */}
            {((transactionRisk?.risk_factors?.length ?? 0) > 0 ||
              (transactionExplanation.risk_assessment?.risk_factors?.length ?? 0) > 0) && (
              <div style={{ padding: '12px 14px', border: '1px solid var(--border-hairline)', borderRadius: 'var(--radius-sm)' }}>
                <div className="kpi-label">Statutory & Risk Factors</div>
                <ul style={{ margin: '6px 0 0 18px', fontSize: '12px', color: 'var(--text-secondary)' }}>
                  {Array.from(
                    new Set([
                      ...(transactionRisk?.risk_factors || []),
                      ...(transactionExplanation.risk_assessment?.risk_factors || []),
                    ]),
                  ).map((rf, i) => (
                    <li key={i} style={{ marginBottom: '4px' }}>
                      {rf}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Audit Trail */}
            {transactionExplanation.audit_trail?.length > 0 && (
              <div>
                <div className="kpi-label" style={{ marginBottom: '6px' }}>
                  Evaluation Audit Trail
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {transactionExplanation.audit_trail.map((step, i) => (
                    <div
                      key={i}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '12px',
                        padding: '8px 10px',
                        backgroundColor: 'var(--bg-subtle)',
                        borderRadius: 'var(--radius-sm)',
                        fontSize: '12px',
                      }}
                    >
                      <div>
                        <strong>{step.step}:</strong> {step.observation}
                      </div>
                      <span className="format-pill" style={{ flexShrink: 0 }}>
                        {step.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : matchExplanation ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div
              style={{
                padding: '14px',
                backgroundColor: 'var(--bg-subtle)',
                border: '1px solid var(--border-hairline)',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span className="format-pill">{matchExplanation.match_type}</span>
                  <span className="format-pill" style={{ marginLeft: '6px' }}>
                    {matchExplanation.decision_recommendation}
                  </span>
                </div>
                <span className="status-badge processed">
                  Confidence: {(matchExplanation.confidence_score * 100).toFixed(0)}% ({matchExplanation.confidence_level})
                </span>
              </div>
              <div style={{ fontSize: '13px', marginTop: '10px', fontWeight: 500 }}>
                {matchExplanation.reconciliation_summary}
              </div>
            </div>

            {matchExplanation.key_matching_factors?.length > 0 && (
              <div style={{ padding: '12px 14px', border: '1px solid var(--border-hairline)', borderRadius: 'var(--radius-sm)' }}>
                <div className="kpi-label">Key Matching Factors</div>
                <ul style={{ margin: '6px 0 0 18px', fontSize: '12.5px', color: 'var(--text-secondary)' }}>
                  {matchExplanation.key_matching_factors.map((f, i) => (
                    <li key={i} style={{ marginBottom: '4px' }}>
                      {f}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </div>
  )
}
