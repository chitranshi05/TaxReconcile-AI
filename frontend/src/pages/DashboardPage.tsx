import { useEffect, useState } from 'react'
import type { DocumentMetadata } from '../types/api'
import { listDocuments } from '../services/documents'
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
  const [reconciliations, setReconciliations] = useState<ReconciliationRun[]>([])
  const [pipelineTarget, setPipelineTarget] = useState<{ id: string; filename: string } | null>(null)
  const [loading, setLoading] = useState(true)

  function load() {
    setLoading(true)
    Promise.allSettled([listDocuments(), listReconciliations()])
      .then(([docsRes, recRes]) => {
        if (docsRes.status === 'fulfilled') {
          setDocuments(docsRes.value)
          setPipelineTarget((current) => current || (() => {
            const active = docsRes.value.find((doc) => doc.pipeline_state)
            return active ? { id: active.id, filename: active.filename } : null
          })())
        }
        if (recRes.status === 'fulfilled') setReconciliations(recRes.value.reconciliations || [])
      })
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
  }, [])

  const latestRecon = reconciliations[0]?.summary
  const totalTxFromRecon = latestRecon
    ? (latestRecon.total_bank_transactions || 0) + (latestRecon.total_ledger_transactions || 0)
    : documents.filter((d) => d.status === 'PROCESSED').length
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
          <button className="btn btn-secondary btn-sm" onClick={load}>
            Refresh Ledger Data
          </button>
        </div>
      </div>

      {/* Row 1 – KPI cards driven by real backend records */}
      <StatCards
        totalDocuments={documents.length}
        totalTransactions={totalTxFromRecon}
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
