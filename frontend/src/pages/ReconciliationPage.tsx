import { useEffect, useRef, useState } from 'react'
import type { DocumentMetadata } from '../types/api'
import { listDocuments } from '../services/documents'
import {
  downloadReconciliationReport,
  getReconciliation,
  listReconciliations,
  runReconciliation,
  type ReconciliationRun,
  type ReconciliationSummary,
} from '../services/reconciliation'
import {
  explainReconciliationMatch,
  explainTransaction,
  generateFindingsPortfolio,
  scoreReconciliationRun,
  scoreTransactionRisk,
  type GenerateFindingsResponse,
  type MatchExplanation,
  type ReconciliationRiskScore,
  type TransactionExplanation,
  type TransactionRiskScore,
} from '../services/analysis'
import { DownloadIcon, ReconcileIcon } from '../components/Icons'
import { ExplainModal } from '../components/ExplainModal'

export function ReconciliationPage() {
  const [documents, setDocuments] = useState<DocumentMetadata[]>([])
  const [bankDocId, setBankDocId] = useState<string>('')
  const [ledgerDocId, setLedgerDocId] = useState<string>('')
  const [isRunning, setIsRunning] = useState(false)
  const [activeResult, setActiveResult] = useState<any | null>(null)
  const [runRisk, setRunRisk] = useState<ReconciliationRiskScore | null>(null)
  const [reconFindings, setReconFindings] = useState<GenerateFindingsResponse | null>(null)
  const [historicalRuns, setHistoricalRuns] = useState<ReconciliationRun[]>([])
  const [activeTab, setActiveTab] = useState<'MATCHES' | 'BANK_ONLY' | 'LEDGER_ONLY'>('MATCHES')
  const [downloadingFormat, setDownloadingFormat] = useState<string | null>(null)
  const [inspectingRunId, setInspectingRunId] = useState<string | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  // Explainability modal state
  const [explainOpen, setExplainOpen] = useState(false)
  const [explainLoading, setExplainLoading] = useState(false)
  const [explainError, setExplainError] = useState('')
  const [matchExp, setMatchExp] = useState<MatchExplanation | null>(null)
  const [txExp, setTxExp] = useState<TransactionExplanation | null>(null)
  const [txRisk, setTxRisk] = useState<TransactionRiskScore | null>(null)

  function loadData() {
    listDocuments()
      .then((docs) => {
        const proc = docs.filter((d) => d.status === 'PROCESSED')
        setDocuments(proc)
        if (proc.length >= 2 && proc[0] && proc[1]) {
          if (!bankDocId) setBankDocId(proc[0].id)
          if (!ledgerDocId) setLedgerDocId(proc[1].id)
        } else if (proc.length === 1 && !bankDocId && proc[0]) {
          setBankDocId(proc[0].id)
        }
      })
      .catch(() => {})

    listReconciliations()
      .then((res) => {
        setHistoricalRuns(res.reconciliations || [])
      })
      .catch(() => {})
  }

  useEffect(() => {
    loadData()
  }, [])

  useEffect(() => {
    if (activeResult) {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [activeResult])

  async function enrichReconciliationInsights(recData: any) {
    try {
      const [riskRes, findRes] = await Promise.allSettled([
        scoreReconciliationRun({
          summary: recData.summary || {},
          matches: recData.matches || [],
          bank_only: recData.bank_only || [],
          ledger_only: recData.ledger_only || [],
        }),
        generateFindingsPortfolio({ reconciliation_result: recData }),
      ])
      if (riskRes.status === 'fulfilled') setRunRisk(riskRes.value)
      if (findRes.status === 'fulfilled') setReconFindings(findRes.value)
    } catch {
      // Optional enrichment
    }
  }

  async function handleExecute() {
    if (!bankDocId || !ledgerDocId) {
      alert('Please select both a Bank statement and an Accounting Ledger statement.')
      return
    }
    if (bankDocId === ledgerDocId) {
      alert('Bank statement and Ledger statement must be two distinct documents.')
      return
    }

    setIsRunning(true)
    setRunRisk(null)
    setReconFindings(null)
    setActiveTab('MATCHES')
    try {
      const res = await runReconciliation(bankDocId, ledgerDocId)
      setActiveResult(res)
      await enrichReconciliationInsights(res)
      loadData()
    } catch (err: any) {
      alert(err.message || 'Reconciliation failed.')
    } finally {
      setIsRunning(false)
    }
  }

  async function handleLoadRun(recId: string) {
    setInspectingRunId(recId)
    setActiveResult(null)
    setActiveTab('MATCHES')
    setRunRisk(null)
    setReconFindings(null)
    try {
      const rec = await getReconciliation(recId)
      setActiveResult(rec)
      setRunRisk(null)
      setReconFindings(null)
      await enrichReconciliationInsights(rec)
    } catch (err: any) {
      alert(err.message || 'Failed to load reconciliation.')
    } finally {
      setInspectingRunId(null)
    }
  }

  async function handleDownload(recId: string, format: 'xlsx' | 'pdf') {
    setDownloadingFormat(format)
    try {
      await downloadReconciliationReport(recId, format)
    } catch (err: any) {
      alert(err.message || 'Download failed.')
    } finally {
      setDownloadingFormat(null)
    }
  }

  async function handleExplainMatch(matchRecord: Record<string, unknown>) {
    setExplainOpen(true)
    setExplainLoading(true)
    setExplainError('')
    setMatchExp(null)
    setTxExp(null)
    setTxRisk(null)
    try {
      const exp = await explainReconciliationMatch(matchRecord)
      setMatchExp(exp)
    } catch (err: unknown) {
      setExplainError(err instanceof Error ? err.message : 'Unable to explain match.')
    } finally {
      setExplainLoading(false)
    }
  }

  async function handleExplainUnmatched(tx: Record<string, unknown>, sideStatus: 'BANK_ONLY' | 'LEDGER_ONLY') {
    setExplainOpen(true)
    setExplainLoading(true)
    setExplainError('')
    setMatchExp(null)
    setTxExp(null)
    setTxRisk(null)

    const enriched = { ...tx, status: sideStatus }
    try {
      const [exp, risk] = await Promise.all([
        explainTransaction(enriched),
        scoreTransactionRisk(enriched),
      ])
      setTxExp(exp)
      setTxRisk(risk)
    } catch (err: unknown) {
      setExplainError(err instanceof Error ? err.message : 'Unable to explain transaction.')
    } finally {
      setExplainLoading(false)
    }
  }

  const summary: ReconciliationSummary | null = activeResult?.summary || null

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div className="ledger-header">
        <div className="ledger-header-text">
          <h1>Reconciliation Engine</h1>
          <p>
            Multi-pass matching (Exact, Fuzzy, Semantic TF-IDF) with confidence scoring, risk grading & explainability.
          </p>
        </div>
      </div>

      {/* Two-Statement Selector Panel */}
      <div className="paper-panel">
        <div className="panel-header">
          <div className="panel-title-group">
            <h2 className="panel-title">Statement Pairing</h2>
            <span className="panel-subtitle">Select distinct bank and accounting ledger documents</span>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: '20px', alignItems: 'flex-end' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">1. Primary Bank Statement Source</label>
            <select className="form-select" value={bankDocId} onChange={(e) => setBankDocId(e.target.value)}>
              <option value="">Select bank statement…</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.filename} ({d.file_type})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">2. Internal Accounting Books / Ledger</label>
            <select className="form-select" value={ledgerDocId} onChange={(e) => setLedgerDocId(e.target.value)}>
              <option value="">Select books/ledger…</option>
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.filename} ({d.file_type})
                </option>
              ))}
            </select>
          </div>

          <div>
            <button
              className="btn btn-primary"
              onClick={handleExecute}
              disabled={isRunning || !bankDocId || !ledgerDocId}
              style={{ minHeight: '38px' }}
            >
              <ReconcileIcon size={14} className={isRunning ? 'spin' : ''} />
              {isRunning ? 'Reconciling Ledger…' : 'Execute Reconciliation'}
            </button>
          </div>
        </div>
      </div>

      {/* Summary KPI grid if result is present */}
      {summary && (
        <div ref={resultRef} tabIndex={-1}>
          <div className="kpi-grid">
            <div className="kpi-item">
              <span className="kpi-label">Reconciliation Rate</span>
              <span className="kpi-value" style={{ color: 'var(--brand-green)' }}>
                {(summary.reconciliation_rate ?? 0).toFixed(1)}%
              </span>
              <span className="kpi-sub">{summary.matched_count ?? 0} verified matching pairs</span>
            </div>

            <div className="kpi-item">
              <span className="kpi-label">Audit Health Grade</span>
              <span
                className="kpi-value"
                style={{
                  color:
                    runRisk?.health_grade === 'A' || runRisk?.health_grade === 'B'
                      ? 'var(--semantic-success)'
                      : runRisk?.health_grade === 'C'
                      ? 'var(--semantic-warning)'
                      : 'var(--semantic-error)',
                }}
              >
                {runRisk ? `${runRisk.health_grade} (${runRisk.overall_risk_score}/100)` : '—'}
              </span>
              <span className="kpi-sub">
                {runRisk ? `${runRisk.risk_level} risk exposure` : 'Calculating run risk…'}
              </span>
            </div>

            <div className="kpi-item">
              <span className="kpi-label">Unmatched Entries</span>
              <span
                className="kpi-value"
                style={{
                  color:
                    (summary.bank_only_count ?? 0) + (summary.ledger_only_count ?? 0) > 0
                      ? 'var(--semantic-warning)'
                      : 'var(--text-primary)',
                }}
              >
                {(summary.bank_only_count ?? 0) + (summary.ledger_only_count ?? 0)}
              </span>
              <span className="kpi-sub">
                {summary.bank_only_count ?? 0} bank-only · {summary.ledger_only_count ?? 0} ledger-only
              </span>
            </div>

            <div className="kpi-item">
              <span className="kpi-label">Net Discrepancy</span>
              <span
                className="kpi-value"
                style={{
                  color: (summary.net_discrepancy ?? 0) !== 0 ? 'var(--semantic-error)' : 'var(--semantic-success)',
                }}
              >
                ₹{Math.abs(summary.net_discrepancy ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
              </span>
              <span className="kpi-sub">
                {(summary.net_discrepancy ?? 0) === 0 ? 'Zero variance (Balanced)' : 'Unreconciled balance differential'}
              </span>
            </div>
          </div>

          {/* Report Download Toolbar */}
          <div className="paper-panel" style={{ padding: '16px 20px', backgroundColor: 'var(--bg-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <div style={{ fontWeight: 600, fontSize: '14px' }}>
                  Reconciliation Run ID: {activeResult.reconciliation_id}
                </div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Matched: {activeResult.bank_filename} ↔ {activeResult.ledger_filename}
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => handleDownload(activeResult.reconciliation_id, 'xlsx')}
                  disabled={downloadingFormat === 'xlsx'}
                >
                  <DownloadIcon size={13} />
                  {downloadingFormat === 'xlsx' ? 'Generating…' : 'Export Excel (.xlsx)'}
                </button>

                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => handleDownload(activeResult.reconciliation_id, 'pdf')}
                  disabled={downloadingFormat === 'pdf'}
                >
                  <DownloadIcon size={13} />
                  {downloadingFormat === 'pdf' ? 'Compiling…' : 'Export PDF Report (.pdf)'}
                </button>
              </div>
            </div>
          </div>

          {/* Reconciliation Findings & Recommendations */}
          {reconFindings && reconFindings.findings.length > 0 && (
            <div className="paper-panel">
              <div className="panel-header">
                <div className="panel-title-group">
                  <h2 className="panel-title">Reconciliation Findings & Remediation</h2>
                  <span className="panel-subtitle">
                    {reconFindings.summary.total_findings} finding(s) · Status: {reconFindings.summary.overall_audit_status}
                  </span>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {reconFindings.findings.map((f) => (
                  <div
                    key={f.finding_id}
                    style={{
                      padding: '12px 16px',
                      backgroundColor: 'var(--bg-subtle)',
                      border: '1px solid var(--border-hairline)',
                      borderRadius: 'var(--radius-sm)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span className="format-pill">{f.finding_id}</span>
                        <strong style={{ fontSize: '13px' }}>{f.title}</strong>
                      </div>
                      <span
                        className={`status-badge ${
                          f.severity === 'CRITICAL' || f.severity === 'HIGH' ? 'failed' : 'pending'
                        }`}
                      >
                        {f.severity} · Risk {f.risk_score}
                      </span>
                    </div>
                    <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                      {f.description}
                    </div>
                    <div style={{ fontSize: '11.5px', color: 'var(--brand-green)', marginTop: '4px' }}>
                      Recommendation: {f.remediation}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Breakdown Tabs */}
          <div className="paper-panel">
            <div
              style={{
                display: 'flex',
                gap: '8px',
                borderBottom: '1px solid var(--border-hairline)',
                paddingBottom: '12px',
                marginBottom: '16px',
              }}
            >
              {(['MATCHES', 'BANK_ONLY', 'LEDGER_ONLY'] as const).map((t) => (
                <button
                  key={t}
                  className={`btn btn-sm ${activeTab === t ? 'btn-primary' : 'btn-secondary'}`}
                  onClick={() => setActiveTab(t)}
                >
                  {t === 'MATCHES'
                    ? `Matched Pairs (${summary.matched_count})`
                    : t === 'BANK_ONLY'
                    ? `Bank Only (${summary.bank_only_count})`
                    : `Ledger Only (${summary.ledger_only_count})`}
                </button>
              ))}
            </div>

            <div className="table-container">
              <table className="ledger-table">
                {activeTab === 'MATCHES' ? (
                  <>
                    <thead>
                      <tr>
                        <th>Bank Date</th>
                        <th>Bank Narration</th>
                        <th className="num-col">Bank Amount</th>
                        <th>Ledger Date</th>
                        <th>Ledger Particulars</th>
                        <th className="num-col">Ledger Amount</th>
                        <th>Match & Confidence</th>
                        <th style={{ textAlign: 'right' }}>Explain</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(activeResult.matches || []).length === 0 ? (
                        <tr>
                          <td colSpan={8} style={{ textAlign: 'center', padding: '24px' }}>
                            No matched transactions found.
                          </td>
                        </tr>
                      ) : (
                        activeResult.matches.map((m: any, i: number) => (
                          <tr key={i}>
                            <td className="mono-cell">{m.bank_transaction?.transaction_date?.slice(0, 10) || '—'}</td>
                            <td>{m.bank_transaction?.description || '—'}</td>
                            <td className="num-col">
                              ₹
                              {Math.abs(
                                m.bank_transaction?.amount ??
                                  m.bank_transaction?.deposit ??
                                  m.bank_transaction?.withdrawal ??
                                  0,
                              ).toLocaleString()}
                            </td>
                            <td className="mono-cell">{m.ledger_transaction?.transaction_date?.slice(0, 10) || '—'}</td>
                            <td>{m.ledger_transaction?.description || '—'}</td>
                            <td className="num-col">
                              ₹
                              {Math.abs(
                                m.ledger_transaction?.amount ??
                                  m.ledger_transaction?.debit ??
                                  m.ledger_transaction?.credit ??
                                  0,
                              ).toLocaleString()}
                            </td>
                            <td>
                              <span className="status-badge processed">{m.match_type || 'EXACT'}</span>
                              {m.confidence_score !== undefined && (
                                <span className="format-pill" style={{ marginLeft: '6px' }}>
                                  {(Number(m.confidence_score) * 100).toFixed(0)}%
                                </span>
                              )}
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <button className="btn btn-secondary btn-sm" onClick={() => handleExplainMatch(m)}>
                                Explain
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </>
                ) : activeTab === 'BANK_ONLY' ? (
                  <>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Narration</th>
                        <th className="num-col">Withdrawal</th>
                        <th className="num-col">Deposit</th>
                        <th>Reason</th>
                        <th style={{ textAlign: 'right' }}>Explain</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(activeResult.bank_only || []).length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: '24px' }}>
                            Zero bank-only discrepancies.
                          </td>
                        </tr>
                      ) : (
                        activeResult.bank_only.map((b: any, i: number) => (
                          <tr key={i}>
                            <td className="mono-cell">{b.transaction_date?.slice(0, 10) || '—'}</td>
                            <td>{b.description || '—'}</td>
                            <td className="debit-amount">
                              {b.withdrawal || b.debit ? `₹${(b.withdrawal || b.debit).toLocaleString()}` : '—'}
                            </td>
                            <td className="credit-amount">
                              {b.deposit || b.credit ? `₹${(b.deposit || b.credit).toLocaleString()}` : '—'}
                            </td>
                            <td>
                              <span className="status-badge warning">Missing in Books</span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleExplainUnmatched(b, 'BANK_ONLY')}
                              >
                                Explain
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </>
                ) : (
                  <>
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Particulars</th>
                        <th className="num-col">Debit</th>
                        <th className="num-col">Credit</th>
                        <th>Reason</th>
                        <th style={{ textAlign: 'right' }}>Explain</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(activeResult.ledger_only || []).length === 0 ? (
                        <tr>
                          <td colSpan={6} style={{ textAlign: 'center', padding: '24px' }}>
                            Zero ledger-only discrepancies.
                          </td>
                        </tr>
                      ) : (
                        activeResult.ledger_only.map((l: any, i: number) => (
                          <tr key={i}>
                            <td className="mono-cell">{l.transaction_date?.slice(0, 10) || '—'}</td>
                            <td>{l.description || '—'}</td>
                            <td className="debit-amount">{l.debit ? `₹${l.debit.toLocaleString()}` : '—'}</td>
                            <td className="credit-amount">{l.credit ? `₹${l.credit.toLocaleString()}` : '—'}</td>
                            <td>
                              <span className="status-badge warning">Uncleared in Bank</span>
                            </td>
                            <td style={{ textAlign: 'right' }}>
                              <button
                                className="btn btn-secondary btn-sm"
                                onClick={() => handleExplainUnmatched(l, 'LEDGER_ONLY')}
                              >
                                Explain
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </>
                )}
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Historical Reconciliation Runs */}
      {historicalRuns.length > 0 && (
        <div className="paper-panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2 className="panel-title">Prior Reconciliation Archives</h2>
              <span className="panel-subtitle">Archival runs recorded with inspect & download links</span>
            </div>
          </div>

          <div className="table-container">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Run ID</th>
                  <th>Execution Timestamp</th>
                  <th>Matched Pairs</th>
                  <th className="num-col">Match Rate</th>
                  <th className="num-col">Net Discrepancy</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {historicalRuns.map((run) => (
                  <tr key={run.reconciliation_id}>
                    <td className="mono-cell">{run.reconciliation_id.slice(-8)}…</td>
                    <td className="mono-cell">
                      {run.created_at ? new Date(run.created_at).toLocaleString() : '—'}
                    </td>
                    <td>
                      <span className="status-badge processed">{run.summary?.matched_count || 0} pairs</span>
                    </td>
                    <td className="num-col">{run.summary?.reconciliation_rate?.toFixed(1) || '0.0'}%</td>
                    <td
                      className="num-col"
                      style={{
                        color: run.summary?.net_discrepancy !== 0 ? 'var(--semantic-error)' : 'inherit',
                      }}
                    >
                      ₹{Math.abs(run.summary?.net_discrepancy || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '6px' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleLoadRun(run.reconciliation_id)}
                          disabled={inspectingRunId === run.reconciliation_id}
                        >
                          {inspectingRunId === run.reconciliation_id ? 'Loading…' : 'Inspect'}
                        </button>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => handleDownload(run.reconciliation_id, 'xlsx')}
                        >
                          XLSX
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => handleDownload(run.reconciliation_id, 'pdf')}
                        >
                          PDF
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ExplainModal
        isOpen={explainOpen}
        loading={explainLoading}
        error={explainError}
        matchExplanation={matchExp}
        transactionExplanation={txExp}
        transactionRisk={txRisk}
        onClose={() => setExplainOpen(false)}
      />
    </div>
  )
}
