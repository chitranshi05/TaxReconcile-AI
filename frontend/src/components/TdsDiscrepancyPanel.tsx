import { useState } from 'react'
import {
  runTdsDiscrepancyAnalysis,
  type TDSDiscrepancyResponse,
  type TDSEntry26ASInput,
} from '../services/taxValidation'

interface TdsDiscrepancyPanelProps {
  financialYear: string
  declaredIncome: Record<string, number>
}

const DEFAULT_26AS_ROW: TDSEntry26ASInput = {
  deductor_name: '',
  deductor_tan: '',
  deductee_pan: '',
  section: '194J',
  gross_amount: 100000,
  tds_amount: 10000,
  transaction_date: '2025-05-15',
  deposit_date: '2025-06-07',
}

export function TdsDiscrepancyPanel({ financialYear, declaredIncome }: TdsDiscrepancyPanelProps) {
  const [entries26AS, setEntries26AS] = useState<TDSEntry26ASInput[]>([{ ...DEFAULT_26AS_ROW }])
  const [bookTdsAmount, setBookTdsAmount] = useState<string>('')
  const [itrClaimedAmount, setItrClaimedAmount] = useState<string>('')
  const [taxLiability, setTaxLiability] = useState<string>('')
  const [certType, setCertType] = useState<string>('')
  const [certPan, setCertPan] = useState<string>('')

  const [running, setRunning] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<TDSDiscrepancyResponse | null>(null)

  function updateRow(index: number, patch: Partial<TDSEntry26ASInput>) {
    setEntries26AS((prev) => prev.map((row, idx) => (idx === index ? { ...row, ...patch } : row)))
  }

  function addRow() {
    setEntries26AS((prev) => [...prev, { ...DEFAULT_26AS_ROW }])
  }

  function removeRow(index: number) {
    setEntries26AS((prev) => (prev.length > 1 ? prev.filter((_, idx) => idx !== index) : prev))
  }

  function loadSampleDataset() {
    setEntries26AS([
      {
        deductor_name: 'ACME TECH PVT LTD',
        deductor_tan: 'MUMT12345A',
        deductee_pan: 'ABCDE1234F',
        section: '194J',
        gross_amount: 200000,
        tds_amount: 15000, // short deduction (10% = 20,000)
        transaction_date: '2025-05-10',
        payment_date: '2025-05-10',
        deposit_date: '2025-06-25', // late deposit past June 7
      },
      {
        deductor_name: 'HDFC BANK INTEREST',
        deductor_tan: 'MUMH98765B',
        deductee_pan: 'ABCDE1234F',
        section: '194A',
        gross_amount: 60000,
        tds_amount: 6000,
        transaction_date: '2025-08-20',
        deposit_date: '2025-09-05',
      },
    ])
    setBookTdsAmount('12000')
    setItrClaimedAmount('15000')
    setTaxLiability('18000')
    setCertType('15G')
    setCertPan('ABCDE1234F')
    setError('')
  }

  async function handleRunAnalysis() {
    if (entries26AS.length === 0) {
      setError('Add at least one Form 26AS / AIS entry.')
      return
    }
    setRunning(true)
    setError('')

    const booksList =
      bookTdsAmount.trim() !== '' && entries26AS[0]
        ? [
            {
              deductor_tan: entries26AS[0].deductor_tan || 'MUMT12345A',
              tds_amount: Number(bookTdsAmount) || 0,
              transaction_date: entries26AS[0].transaction_date || '2025-05-10',
            },
          ]
        : undefined

    const itrSchedule =
      itrClaimedAmount.trim() !== '' && entries26AS[0]
        ? [
            {
              deductor_tan: entries26AS[0].deductor_tan || 'MUMT12345A',
              tds_amount_claimed: Number(itrClaimedAmount) || 0,
              transaction_date: entries26AS[0].transaction_date || '2025-05-10',
            },
          ]
        : undefined

    const certs =
      certType && certPan.trim()
        ? [
            {
              deductee_pan: certPan.trim().toUpperCase(),
              section: 'ALL',
              certificate_type: certType,
              approved_rate_pct: 0,
            },
          ]
        : undefined

    try {
      const res = await runTdsDiscrepancyAnalysis({
        tds_entries_26as: entries26AS,
        tds_entries_books: booksList,
        itr_tds_schedule: itrSchedule,
        exemption_certificates: certs,
        declared_income: declaredIncome,
        tax_liability: taxLiability.trim() !== '' ? Number(taxLiability) : undefined,
        financial_year: financialYear,
      })
      setResult(res)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'TDS discrepancy analysis failed.')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="paper-panel">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">Form 26AS / AIS — 6-Pass TDS Discrepancy Analyzer</h2>
          <span className="panel-subtitle">
            Rate checks, quarter-wise 26AS vs books matching, late deposit (Sec 201(1A)), 15G/15H &amp; unclaimed TDS
          </span>
          <span className="panel-subtitle">
            Passes 2 and 4 need books TDS and exemption-certificate inputs; load the sample data to exercise all six passes.
          </span>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadSampleDataset}>
            Load Sample 26AS Data
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={handleRunAnalysis} disabled={running}>
            {running ? 'Analyzing TDS…' : 'Run 6-Pass TDS Analysis'}
          </button>
        </div>
      </div>

      {/* Form 26AS Rows */}
      <div className="table-container" style={{ marginBottom: '14px' }}>
        <table className="ledger-table">
          <thead>
            <tr>
              <th>Deductor</th>
              <th>TAN</th>
              <th>PAN</th>
              <th>Section</th>
              <th>Gross (₹)</th>
              <th>26AS TDS (₹)</th>
              <th>Tx Date</th>
              <th>Deposit Date</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {entries26AS.map((row, idx) => (
              <tr key={idx}>
                <td>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Deductor name"
                    value={row.deductor_name || ''}
                    onChange={(e) => updateRow(idx, { deductor_name: e.target.value })}
                    style={{ minWidth: '130px' }}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="MUMT12345A"
                    value={row.deductor_tan || ''}
                    onChange={(e) => updateRow(idx, { deductor_tan: e.target.value.toUpperCase() })}
                    style={{ minWidth: '105px' }}
                  />
                </td>
                <td>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="ABCDE1234F"
                    value={row.deductee_pan || ''}
                    onChange={(e) => updateRow(idx, { deductee_pan: e.target.value.toUpperCase() })}
                    style={{ minWidth: '105px' }}
                  />
                </td>
                <td>
                  <select
                    className="form-select"
                    value={row.section || '194J'}
                    onChange={(e) => updateRow(idx, { section: e.target.value })}
                  >
                    <option value="194J">194J (Prof/Tech)</option>
                    <option value="194C">194C (Contractor)</option>
                    <option value="194A">194A (Interest)</option>
                    <option value="194H">194H (Commission)</option>
                    <option value="194I">194I (Rent)</option>
                    <option value="192">192 (Salary)</option>
                  </select>
                </td>
                <td>
                  <input
                    type="number"
                    className="form-input"
                    value={row.gross_amount ?? 0}
                    onChange={(e) => updateRow(idx, { gross_amount: Number(e.target.value) })}
                    style={{ width: '100px' }}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    className="form-input"
                    value={row.tds_amount ?? 0}
                    onChange={(e) => updateRow(idx, { tds_amount: Number(e.target.value) })}
                    style={{ width: '95px' }}
                  />
                </td>
                <td>
                  <input
                    type="date"
                    className="form-input"
                    value={row.transaction_date || ''}
                    onChange={(e) => updateRow(idx, { transaction_date: e.target.value })}
                  />
                </td>
                <td>
                  <input
                    type="date"
                    className="form-input"
                    value={row.deposit_date || ''}
                    onChange={(e) => updateRow(idx, { deposit_date: e.target.value })}
                  />
                </td>
                <td>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => removeRow(idx)}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'flex-end', marginBottom: '14px' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={addRow}>
          + Add 26AS Row
        </button>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Books TDS Entry (₹)</label>
          <input
            type="number"
            className="form-input"
            placeholder="Optional"
            value={bookTdsAmount}
            onChange={(e) => setBookTdsAmount(e.target.value)}
            style={{ width: '130px' }}
          />
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">ITR Claimed TDS (₹)</label>
          <input
            type="number"
            className="form-input"
            placeholder="Optional"
            value={itrClaimedAmount}
            onChange={(e) => setItrClaimedAmount(e.target.value)}
            style={{ width: '130px' }}
          />
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Total Tax Liability (₹)</label>
          <input
            type="number"
            className="form-input"
            placeholder="Optional"
            value={taxLiability}
            onChange={(e) => setTaxLiability(e.target.value)}
            style={{ width: '130px' }}
          />
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Exemption Cert</label>
          <select className="form-select" value={certType} onChange={(e) => setCertType(e.target.value)}>
            <option value="">None</option>
            <option value="15G">Form 15G</option>
            <option value="15H">Form 15H</option>
            <option value="197">Sec 197</option>
          </select>
        </div>

        {certType && (
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label">Cert PAN</label>
            <input
              type="text"
              className="form-input"
              placeholder="ABCDE1234F"
              value={certPan}
              onChange={(e) => setCertPan(e.target.value.toUpperCase())}
              style={{ width: '120px' }}
            />
          </div>
        )}
      </div>

      {error && (
        <div
          style={{
            padding: '10px 12px',
            backgroundColor: 'var(--semantic-error-bg)',
            border: '1px solid var(--semantic-error-border)',
            color: 'var(--semantic-error)',
            borderRadius: 'var(--radius-sm)',
            fontSize: '12px',
            marginBottom: '12px',
          }}
        >
          {error}
        </div>
      )}

      {result && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div className="kpi-grid">
            <div className="kpi-item">
              <span className="kpi-label">26AS Entries Analysed</span>
              <span className="kpi-value">{result.summary.tds_entries_analysed}</span>
              <span className="kpi-sub">Total TDS: ₹{result.summary.total_26as_tds_amount.toLocaleString('en-IN')}</span>
            </div>
            <div className="kpi-item">
              <span className="kpi-label">TDS Discrepancies Found</span>
              <span
                className="kpi-value"
                style={{ color: result.summary.total_findings > 0 ? 'var(--semantic-warning)' : 'var(--semantic-success)' }}
              >
                {result.summary.total_findings}
              </span>
              <span className="kpi-sub">
                {result.summary.errors_count} errors · {result.summary.warnings_count} warnings
              </span>
            </div>
            <div className="kpi-item">
              <span className="kpi-label">Validation Passes Executed</span>
              <span className="kpi-value">{result.summary.passes_run.length}</span>
              <span className="kpi-sub">{result.summary.passes_run.join(', ')}</span>
            </div>
          </div>

          {result.findings.length === 0 ? (
            <div
              style={{
                padding: '12px',
                backgroundColor: 'var(--semantic-success-bg)',
                border: '1px solid var(--semantic-success-border)',
                color: 'var(--semantic-success)',
                borderRadius: 'var(--radius-sm)',
                fontSize: '12.5px',
              }}
            >
              No TDS rate, quarter, deposit timing, or exemption discrepancies found.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {result.findings.map((f, idx) => (
                <div
                  key={`${f.rule_id}-${idx}`}
                  style={{
                    padding: '12px 16px',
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
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)', marginTop: '4px' }}>
                    {f.description}
                  </div>
                  <div style={{ fontSize: '11.5px', color: 'var(--brand-green)', marginTop: '4px' }}>
                    Recommendation: {f.remediation}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
