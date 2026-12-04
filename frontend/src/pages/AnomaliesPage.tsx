import { useEffect, useState } from 'react'
import type { DocumentMetadata } from '../types/api'
import {
  getDocumentAnomalies,
  getDocumentTransactions,
  listDocuments,
  type StoredTransaction,
} from '../services/documents'
import { validateDocumentTaxCompliance, type TaxComplianceResult } from '../services/taxValidation'
import {
  explainTransaction,
  getDocumentFindings,
  getDocumentMissingIncome,
  runMLAnomalyDetection,
  scoreTransactionRisk,
  type GenerateFindingsResponse,
  type IsolationForestResponse,
  type TransactionExplanation,
  type TransactionRiskScore,
} from '../services/analysis'
import { ExplainModal } from '../components/ExplainModal'
import { TdsDiscrepancyPanel } from '../components/TdsDiscrepancyPanel'

interface AnomaliesPageProps {
  onNavigate: (page: string) => void
}

export function AnomaliesPage({ onNavigate }: AnomaliesPageProps) {
  const [documents, setDocuments] = useState<DocumentMetadata[]>([])
  const [selectedDocId, setSelectedDocId] = useState<string>('')
  const [documentsLoaded, setDocumentsLoaded] = useState(false)
  const [loadingDocuments, setLoadingDocuments] = useState(false)
  const [loading, setLoading] = useState(false)
  const [validatingTax, setValidatingTax] = useState(false)
  const [taxError, setTaxError] = useState('')
  const [anomalyResult, setAnomalyResult] = useState<any | null>(null)
  const [mlResult, setMlResult] = useState<IsolationForestResponse | null>(null)
  const [taxResult, setTaxResult] = useState<TaxComplianceResult | null>(null)
  const [findingsResult, setFindingsResult] = useState<GenerateFindingsResponse | null>(null)
  const [missingIncomeResult, setMissingIncomeResult] = useState<{
    summary: Record<string, unknown>
    findings: Array<Record<string, unknown>>
  } | null>(null)
  const [financialYear, setFinancialYear] = useState<string>('2025-26')

  // Editable ITR Declared Income & Chapter VI-A Deductions
  const [salaryIncome, setSalaryIncome] = useState<number>(500000)
  const [businessIncome, setBusinessIncome] = useState<number>(0)
  const [otherIncome, setOtherIncome] = useState<number>(0)
  const [deduction80c, setDeduction80c] = useState<number>(150000)
  const [deduction80d, setDeduction80d] = useState<number>(25000)
  const [deduction80ccd1b, setDeduction80ccd1b] = useState<number>(0)
  const [isSeniorCitizen, setIsSeniorCitizen] = useState<boolean>(false)

  // Explainability modal state
  const [explainOpen, setExplainOpen] = useState(false)
  const [explainLoading, setExplainLoading] = useState(false)
  const [explainError, setExplainError] = useState('')
  const [txExplanation, setTxExplanation] = useState<TransactionExplanation | null>(null)
  const [txRisk, setTxRisk] = useState<TransactionRiskScore | null>(null)

  const declaredIncomePayload: Record<string, number> = {
    salary: salaryIncome || 0,
    ...(businessIncome > 0 ? { business: businessIncome } : {}),
    ...(otherIncome > 0 ? { other: otherIncome } : {}),
  }

  const claimedDeductionsPayload: Record<string, number> = {
    '80c': deduction80c || 0,
    ...(deduction80d > 0 ? { '80d': deduction80d } : {}),
    ...(deduction80ccd1b > 0 ? { '80ccd_1b': deduction80ccd1b } : {}),
  }

  async function loadProcessedDocuments() {
    setLoadingDocuments(true)
    setTaxError('')
    try {
      const allDocuments = await listDocuments(0, 100)
      const processedDocuments = allDocuments.filter((document) => document.status === 'PROCESSED')
      setDocuments(processedDocuments)
      if (!processedDocuments.some((document) => document.id === selectedDocId)) {
        setTaxResult(null)
      }
      setSelectedDocId((current) =>
        processedDocuments.some((document) => document.id === current)
          ? current
          : processedDocuments[0]?.id || '',
      )
    } catch (err: unknown) {
      setTaxError(err instanceof Error ? err.message : 'Unable to load processed documents.')
    } finally {
      setDocumentsLoaded(true)
      setLoadingDocuments(false)
    }
  }

  useEffect(() => {
    void loadProcessedDocuments()
  }, [])

  useEffect(() => {
    if (!selectedDocId) return
    setLoading(true)

    Promise.allSettled([
      getDocumentAnomalies(selectedDocId),
      validateDocumentTaxCompliance(
        selectedDocId,
        financialYear,
        declaredIncomePayload,
        claimedDeductionsPayload,
        isSeniorCitizen,
      ),
      getDocumentTransactions(selectedDocId),
      getDocumentFindings(selectedDocId),
      getDocumentMissingIncome(selectedDocId),
    ])
      .then(async ([anom, tax, txs, findings, missing]) => {
        if (anom.status === 'fulfilled') setAnomalyResult(anom.value)
        if (tax.status === 'fulfilled') {
          setTaxResult(tax.value)
          setTaxError('')
        } else {
          setTaxError(tax.reason instanceof Error ? tax.reason.message : 'Tax audit could not reach the backend.')
        }
        if (findings.status === 'fulfilled') setFindingsResult(findings.value)
        if (missing.status === 'fulfilled') setMissingIncomeResult(missing.value)

        if (txs.status === 'fulfilled' && txs.value.transactions.length >= 5) {
          try {
            const ml = await runMLAnomalyDetection(
              txs.value.transactions as unknown as Array<Record<string, unknown>>,
            )
            setMlResult(ml)
          } catch {
            setMlResult(null)
          }
        } else {
          setMlResult(null)
        }
      })
      .finally(() => setLoading(false))
  }, [selectedDocId, financialYear])

  async function handleRunTaxValidation(e: React.FormEvent) {
    e.preventDefault()
    if (!selectedDocId) return
    setValidatingTax(true)
    setTaxError('')
    try {
      const res = await validateDocumentTaxCompliance(
        selectedDocId,
        financialYear,
        declaredIncomePayload,
        claimedDeductionsPayload,
        isSeniorCitizen,
      )
      setTaxResult(res)
    } catch (err: unknown) {
      setTaxError(err instanceof Error ? err.message : 'Tax validation failed.')
    } finally {
      setValidatingTax(false)
    }
  }

  async function handleExplainAnomaly(tx: Record<string, unknown>, extraFlags?: Record<string, unknown>) {
    setExplainOpen(true)
    setExplainLoading(true)
    setExplainError('')
    setTxExplanation(null)
    setTxRisk(null)

    const enrichedTx = { ...tx, ...extraFlags }
    try {
      const [exp, risk] = await Promise.all([
        explainTransaction(enrichedTx),
        scoreTransactionRisk(enrichedTx),
      ])
      setTxExplanation(exp)
      setTxRisk(risk)
    } catch (err: unknown) {
      setExplainError(err instanceof Error ? err.message : 'Unable to generate explanation.')
    } finally {
      setExplainLoading(false)
    }
  }

  const cash269stCount = (taxResult?.findings || []).filter((f) =>
    String(f.section || '').includes('269ST') || String(f.rule_id || '').includes('269ST'),
  ).length

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <div className="ledger-header">
        <div className="ledger-header-text">
          <h1>Statutory Tax & Anomaly Audit</h1>
          <p>
            IQR outlier detection, Isolation Forest ML anomalies, missing income surveillance, and Indian Income Tax compliance.
          </p>
        </div>
      </div>

      {/* Control Selector */}
      <div className="paper-panel" style={{ padding: '16px 20px' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <label className="form-label" style={{ marginBottom: 0 }}>
              Select Document:
            </label>
            <select
              className="form-select"
              value={selectedDocId}
              onChange={(e) => {
                setSelectedDocId(e.target.value)
                setTaxResult(null)
                setTaxError('')
              }}
              style={{ minWidth: '240px' }}
            >
              {documents.length === 0 && <option value="">No processed documents available</option>}
              {documents.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.filename}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={loadProcessedDocuments}
            disabled={loadingDocuments}
          >
            {loadingDocuments ? 'Refreshing…' : 'Refresh Documents'}
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <label className="form-label" style={{ marginBottom: 0 }}>
              Assessment FY:
            </label>
            <select
              className="form-select"
              value={financialYear}
              onChange={(e) => setFinancialYear(e.target.value)}
            >
              <option value="2025-26">FY 2025-26 (AY 2026-27)</option>
              <option value="2024-25">FY 2024-25 (AY 2025-26)</option>
              <option value="2023-24">FY 2023-24 (AY 2024-25)</option>
            </select>
          </div>
        </div>
      </div>

      {documentsLoaded && documents.length === 0 && !taxError && (
        <div
          role="status"
          className="paper-panel"
          style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center' }}
        >
          <span>
            No processed documents are available for the audit. Upload and process a document first; failed documents can be retried from Documents.
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => onNavigate('documents')}
          >
            Open Documents
          </button>
        </div>
      )}

      {taxError && (
        <div
          role="alert"
          style={{
            padding: '10px 14px',
            backgroundColor: 'var(--semantic-error-bg)',
            border: '1px solid var(--semantic-error-border)',
            color: 'var(--semantic-error)',
            borderRadius: 'var(--radius-sm)',
            fontSize: '12px',
          }}
        >
          Tax audit error: {taxError}
        </div>
      )}

      {/* Declared Income & Chapter VI-A Deductions Inputs */}
      <form className="paper-panel" onSubmit={handleRunTaxValidation}>
        <div className="panel-header">
          <div className="panel-title-group">
            <h2 className="panel-title">Declared Income &amp; Chapter VI-A Deductions</h2>
            <span className="panel-subtitle">
              Customize ITR declared figures to validate against bank inflows, Section 80C/80D caps &amp; 80CCD(1B)
            </span>
          </div>
          <button type="submit" className="btn btn-primary btn-sm" disabled={validatingTax || !selectedDocId}>
            {validatingTax
              ? 'Validating…'
              : selectedDocId
                ? 'Run Tax Compliance Audit'
                : 'Process a document first'}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px' }}>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Salary Income (₹)</label>
            <input
              type="number"
              className="form-input"
              min={0}
              value={salaryIncome}
              onChange={(e) => setSalaryIncome(Number(e.target.value))}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Business Income (₹)</label>
            <input
              type="number"
              className="form-input"
              min={0}
              value={businessIncome}
              onChange={(e) => setBusinessIncome(Number(e.target.value))}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Other Income (₹)</label>
            <input
              type="number"
              className="form-input"
              min={0}
              value={otherIncome}
              onChange={(e) => setOtherIncome(Number(e.target.value))}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Section 80C Claim (₹)</label>
            <input
              type="number"
              className="form-input"
              min={0}
              value={deduction80c}
              onChange={(e) => setDeduction80c(Number(e.target.value))}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Section 80D Claim (₹)</label>
            <input
              type="number"
              className="form-input"
              min={0}
              value={deduction80d}
              onChange={(e) => setDeduction80d(Number(e.target.value))}
            />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Section 80CCD(1B) (₹)</label>
            <input
              type="number"
              className="form-input"
              min={0}
              value={deduction80ccd1b}
              onChange={(e) => setDeduction80ccd1b(Number(e.target.value))}
            />
          </div>
        </div>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginTop: '12px', fontSize: '12.5px', cursor: 'pointer' }}>
          <input
            type="checkbox"
            checked={isSeniorCitizen}
            onChange={(e) => setIsSeniorCitizen(e.target.checked)}
          />
          Senior Citizen (applies ₹50,000 cap under Sec 80D &amp; 80TTB)
        </label>
      </form>

      {/* Compliance & Anomaly Overview Grid */}
      <div className="kpi-grid">
        <div className="kpi-item">
          <span className="kpi-label">Tax Readiness Score</span>
          <span className="kpi-value" style={{ color: 'var(--brand-green)' }}>
            {taxResult?.summary?.tax_readiness_score !== undefined
              ? `${taxResult.summary.tax_readiness_score}%`
              : '—'}
          </span>
          <span className="kpi-sub">
            {taxResult?.summary?.is_filing_ready ? 'Pre-filing audit cleared' : 'Advisory flags pending'}
          </span>
        </div>

        <div className="kpi-item">
          <span className="kpi-label">Statistical Outliers (IQR)</span>
          <span
            className="kpi-value"
            style={{ color: anomalyResult?.anomalous_transactions_count ? 'var(--semantic-warning)' : 'inherit' }}
          >
            {anomalyResult?.anomalous_transactions_count ?? 0}
          </span>
          <span className="kpi-sub">Rule-based outliers & bursts</span>
        </div>

        <div className="kpi-item">
          <span className="kpi-label">ML Isolation Forest</span>
          <span
            className="kpi-value"
            style={{ color: mlResult?.anomalous_count ? 'var(--semantic-error)' : 'inherit' }}
          >
            {mlResult?.anomalous_count ?? 0}
          </span>
          <span className="kpi-sub">
            {mlResult?.status === 'SUCCESS'
              ? `${mlResult.anomaly_rate}% multivariate outliers`
              : mlResult?.notes?.[0] || 'Needs >= 5 rows'}
          </span>
        </div>

        <div className="kpi-item">
          <span className="kpi-label">Section 269ST & Findings</span>
          <span className="kpi-value" style={{ color: 'var(--accent-brass)' }}>
            {findingsResult?.summary?.total_findings ?? taxResult?.summary?.total_findings ?? 0}
          </span>
          <span className="kpi-sub">{cash269stCount} Section 269ST cash alert(s)</span>
        </div>
      </div>

      {/* Unified Findings & Recommendations */}
      {findingsResult && findingsResult.findings.length > 0 && (
        <div className="paper-panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2 className="panel-title">Unified Findings Portfolio & Risk Assessment</h2>
              <span className="panel-subtitle">
                Audit Status: {findingsResult.summary.overall_audit_status} · Avg Risk Score:{' '}
                {findingsResult.summary.average_risk_score}/100
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {findingsResult.findings.map((f) => (
              <div
                key={f.finding_id}
                style={{
                  padding: '12px 16px',
                  backgroundColor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span className="format-pill">{f.finding_id}</span>
                    {f.statutory_reference && <span className="format-pill">{f.statutory_reference}</span>}
                    <strong style={{ fontSize: '13px' }}>{f.title}</strong>
                  </div>
                  <span
                    className={`status-badge ${
                      f.severity === 'CRITICAL' || f.severity === 'HIGH'
                        ? 'failed'
                        : f.severity === 'MEDIUM'
                        ? 'pending'
                        : 'processed'
                    }`}
                  >
                    {f.severity} · Risk {f.risk_score}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '6px' }}>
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

      {/* Statutory Tax Findings */}
      <div className="paper-panel">
        <div className="panel-header">
          <div className="panel-title-group">
            <h2 className="panel-title">Statutory Compliance Findings (Indian IT Act)</h2>
            <span className="panel-subtitle">Audited provisions for FY {financialYear}</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          {taxResult?.findings?.length ? (
            taxResult.findings.map((f, i) => (
              <div
                key={f.rule_id || i}
                style={{
                  padding: '14px 18px',
                  backgroundColor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span className="format-pill">{f.section || f.category}</span>
                    <strong style={{ fontSize: '13px' }}>{f.title}</strong>
                  </div>
                  <span className={`status-badge ${f.severity === 'ERROR' ? 'failed' : 'pending'}`}>
                    {f.severity}
                  </span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '6px' }}>
                  {f.description}
                </div>
                <div style={{ fontSize: '11.5px', color: 'var(--brand-green)', marginTop: '4px' }}>
                  Recommendation: {f.remediation}
                </div>
              </div>
            ))
          ) : (
            <div
              style={{
                padding: '16px',
                backgroundColor: 'var(--semantic-success-bg)',
                border: '1px solid var(--semantic-success-border)',
                color: 'var(--semantic-success)',
                borderRadius: 'var(--radius-sm)',
              }}
            >
              All Chapter VI-A deductions and statutory cash compliance checks are within legal thresholds.
            </div>
          )}
        </div>
      </div>

      {/* ML Isolation Forest Log */}
      {mlResult && mlResult.anomalies && mlResult.anomalies.length > 0 && (
        <div className="paper-panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2 className="panel-title">ML Isolation Forest Anomalies</h2>
              <span className="panel-subtitle">
                Unsupervised multivariate outlier scoring across amount, date timing & frequency
              </span>
            </div>
          </div>
          <div className="table-container">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Narration</th>
                  <th className="num-col">Amount</th>
                  <th>ML Score</th>
                  <th>Explanation</th>
                  <th style={{ textAlign: 'right' }}>Audit</th>
                </tr>
              </thead>
              <tbody>
                {mlResult.anomalies.map((tx: Record<string, unknown>, i: number) => (
                  <tr key={i}>
                    <td className="mono-cell">{String(tx.transaction_date || '').slice(0, 10)}</td>
                    <td>{String(tx.description || '—')}</td>
                    <td className="num-col">
                      ₹{Math.abs(Number(tx.amount ?? tx.credit ?? tx.debit ?? 0)).toLocaleString('en-IN')}
                    </td>
                    <td>
                      <span className="status-badge failed">
                        {Number(tx.ml_anomaly_score || 0).toFixed(2)} ({String(tx.ml_severity || 'HIGH')})
                      </span>
                    </td>
                    <td className="mono-cell" style={{ fontSize: '11px' }}>
                      {String(tx.ml_reason || 'Multivariate outlier')}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => handleExplainAnomaly(tx)}
                      >
                        Explain
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Missing Income Streams */}
      {missingIncomeResult && missingIncomeResult.findings?.length > 0 && (
        <div className="paper-panel">
          <div className="panel-header">
            <div className="panel-title-group">
              <h2 className="panel-title">Missing Recurring Income Alerts</h2>
              <span className="panel-subtitle">Expected periodic inflows or underpayment drops detected</span>
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {missingIncomeResult.findings.map((mf, i) => (
              <div
                key={i}
                style={{
                  padding: '12px 16px',
                  backgroundColor: 'var(--bg-subtle)',
                  border: '1px solid var(--border-hairline)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong style={{ fontSize: '13px' }}>{String(mf.title || mf.finding_type || 'Income Gap')}</strong>
                  <span className="status-badge pending">{String(mf.severity || 'WARNING')}</span>
                </div>
                <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                  {String(mf.description || '')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Flagged Statistical Anomalies Table */}
      <div className="paper-panel">
        <div className="panel-header">
          <div className="panel-title-group">
            <h2 className="panel-title">Statistical Anomaly Log (IQR)</h2>
            <span className="panel-subtitle">Transactions evaluated via Interquartile Range distribution</span>
          </div>
        </div>

        <div className="table-container">
          <table className="ledger-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Narration</th>
                <th className="num-col">Monetary Amount</th>
                <th>Flags</th>
                <th>Statistical Reason</th>
                <th style={{ textAlign: 'right' }}>Audit</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '32px' }}>
                    Running anomaly inspection algorithms…
                  </td>
                </tr>
              ) : !anomalyResult?.anomalies?.length ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '32px' }}>
                    <div className="empty-state">
                      <div className="empty-state-title">No statistical anomalies detected</div>
                      <div className="empty-state-text">
                        All transaction frequencies, round figures, and distribution values are within standard bounds.
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                anomalyResult.anomalies.map((an: any, i: number) => (
                  <tr key={i}>
                    <td className="mono-cell">{an.transaction?.transaction_date?.slice(0, 10)}</td>
                    <td>{an.transaction?.description}</td>
                    <td className="num-col">
                      ₹
                      {Math.abs(
                        an.transaction?.amount ?? an.transaction?.credit ?? an.transaction?.debit ?? 0,
                      ).toLocaleString('en-IN')}
                    </td>
                    <td>
                      {an.flags?.map((fl: string) => (
                        <span key={fl} className="status-badge warning" style={{ marginRight: '4px' }}>
                          {fl}
                        </span>
                      ))}
                    </td>
                    <td className="mono-cell" style={{ fontSize: '11px' }}>
                      {an.reasons?.join('; ')}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          handleExplainAnomaly(an.transaction as StoredTransaction & Record<string, unknown>, {
                            is_anomaly: true,
                            anomaly_flags: an.flags,
                            anomaly_reasons: an.reasons,
                          })
                        }
                      >
                        Explain
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Form 26AS & 6-Pass TDS Discrepancy Analysis */}
      <TdsDiscrepancyPanel
        financialYear={financialYear}
        declaredIncome={declaredIncomePayload}
      />

      <ExplainModal
        isOpen={explainOpen}
        loading={explainLoading}
        error={explainError}
        transactionExplanation={txExplanation}
        transactionRisk={txRisk}
        onClose={() => setExplainOpen(false)}
      />
    </div>
  )
}
