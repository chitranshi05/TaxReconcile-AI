import { useEffect, useState } from 'react'
import type { DocumentMetadata } from '../types/api'
import { getLedgerSummary, listDocuments, type LedgerSummary } from '../services/documents'
import { listReconciliations, type ReconciliationRun } from '../services/reconciliation'
import { StatCards } from '../components/StatCards'
import { UploadPanel } from '../components/UploadPanel'
import { DocumentsTable } from '../components/DocumentsTable'
import { ProcessingPipeline } from '../components/ProcessingPipeline'
import { ActivityFeed } from '../components/ActivityFeed'
import { QuickActions } from '../components/QuickActions'

interface DashboardPageProps {
  onNavigate: (page: string) => void
  onUpload?: () => void
  onSelectDocumentForTransactions?: (docId: string) => void
}

export function DashboardPage({ onNavigate, onUpload, onSelectDocumentForTransactions }: DashboardPageProps) {
  const [documents, setDocuments] = useState<DocumentMetadata[]>([])
  const [ledgerSummary, setLedgerSummary] = useState<LedgerSummary | null>(null)
  const [reconciliations, setReconciliations] = useState<ReconciliationRun[]>([])
  const [pipelineTarget, setPipelineTarget] = useState<{ id: string; filename: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshError, setRefreshError] = useState('')
  const [lastRefreshedAt, setLastRefreshedAt] = useState<string | null>(null)

  async function load() {
    setLoading(true)
    setRefreshError('')
    const [docsRes, recRes, summaryRes] = await Promise.allSettled([
      listDocuments(),
      listReconciliations(),
      getLedgerSummary(),
    ])
    const errors: string[] = []
    if (docsRes.status === 'fulfilled') {
      setDocuments(docsRes.value)
      setPipelineTarget((current) => current || (() => {
        const active = docsRes.value.find((doc) => doc.pipeline_state)
        return active ? { id: active.id, filename: active.filename } : null
      })())
    } else {
      errors.push(docsRes.reason instanceof Error ? docsRes.reason.message : 'Unable to load documents.')
    }
    if (recRes.status === 'fulfilled') {
      setReconciliations(recRes.value.reconciliations || [])
    } else {
      errors.push(recRes.reason instanceof Error ? recRes.reason.message : 'Unable to load reconciliations.')
    }
    if (summaryRes.status === 'fulfilled') {
      setLedgerSummary(summaryRes.value)
    } else {
      errors.push(summaryRes.reason instanceof Error ? summaryRes.reason.message : 'Unable to load ledger summary.')
    }
    if (errors.length > 0) {
      setRefreshError(errors.join(' '))
    } else {
      setLastRefreshedAt(new Date().toLocaleTimeString())
    }
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  const latestRecon = reconciliations[0]?.summary
  const totalTransactionsFromDocuments = documents
    .filter((document) => document.status === 'PROCESSED')
    .reduce((total, document) => total + (document.transaction_count || 0), 0)
  const matchedCount = latestRecon?.matched_count ?? 0
  const discrepancyCount = latestRecon
    ? (latestRecon.bank_only_count || 0) +
      (latestRecon.ledger_only_count || 0) +
      (latestRecon.amount_mismatch_count || 0)
    : 0
  const reconRate = latestRecon?.reconciliation_rate ?? 0

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      {/* Editorial Header */}
      <div className="ledger-header">
        <div className="ledger-header-text">
          <h1>Institutional Overview</h1>
          <p>Continuous transaction reconciliation, anomaly surveillance, and statutory tax governance.</p>
        </div>
        <div className="ledger-header-actions">
          {lastRefreshedAt && (
            <span className="mono-cell">Updated {lastRefreshedAt}</span>
          )}
          <button className="btn btn-secondary btn-sm" onClick={load} disabled={loading}>
            {loading ? 'Refreshing…' : 'Refresh Ledger Data'}
          </button>
        </div>
      </div>

      {refreshError && (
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
          Ledger data could not be fully refreshed: {refreshError}
        </div>
      )}

      {/* Row 1 – KPI cards driven by real backend records */}
      <StatCards
        totalDocuments={ledgerSummary?.total_documents ?? documents.length}
        totalTransactions={ledgerSummary?.total_transactions ?? totalTransactionsFromDocuments}
        matchedCount={matchedCount}
        discrepancyCount={discrepancyCount}
        reconciliationRate={reconRate}
      />

      {/* Row 2 – Upload Intake + Pipeline */}
      <div className="two-col-grid">
        <UploadPanel
          onUploaded={() => load()}
          onPipelineStarted={(id, filename) => setPipelineTarget({ id, filename })}
          onNavigate={onNavigate}
        />
        <ProcessingPipeline
          documentId={pipelineTarget?.id}
          documentName={pipelineTarget?.filename}
          onPipelineCompleted={() => load()}
        />
      </div>

      {/* Row 3 – Documents table */}
      <DocumentsTable
        documents={documents.slice(0, 5)}
        isLoading={loading}
        onViewTransactions={(docId) => {
          onSelectDocumentForTransactions?.(docId)
          onNavigate('transactions')
        }}
      />

      {/* Row 4 – Quick Actions + Activity Feed */}
      <div className="two-col-grid">
        <QuickActions onNavigate={onNavigate} onUpload={onUpload} />
        <ActivityFeed />
      </div>
    </div>
  )
}
