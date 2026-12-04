import { useEffect, useState } from 'react'
import {
  getDocumentPipeline,
  pollPipelineUntilDone,
  triggerPipeline,
  type PipelineResults,
} from '../services/pipeline'
import { CheckIcon, ReconcileIcon } from './Icons'
import { SUPPORTED_UPLOAD_LABELS } from '../constants/fileFormats'

interface ProcessingPipelineProps {
  documentId?: string
  documentName?: string
  onPipelineCompleted?: (results: PipelineResults) => void
}

const STAGES = [
  { key: 'EXTRACTING', step: '01', title: 'Extraction & Validation', desc: `${SUPPORTED_UPLOAD_LABELS} transaction parsing` },
  { key: 'NORMALIZING', step: '02', title: 'Normalization & Classification', desc: 'Entity cleanup and financial categorization' },
  { key: 'DETECTING_DUPLICATES', step: '03', title: 'Deduplication', desc: 'Transaction signature detection' },
  { key: 'DETECTING_ANOMALIES', step: '04', title: 'IQR & Isolation Forest', desc: 'Statistical and multivariate anomaly checks' },
  { key: 'TAX_VALIDATION', step: '05', title: 'Indian Tax Validation', desc: 'Tax rule validation and TDS analysis' },
  { key: 'RECONCILING', step: '06', title: 'Reconciliation', desc: 'Bank-to-ledger matching when a partner exists' },
  { key: 'GENERATING_FINDINGS', step: '07', title: 'Findings & Risk Analysis', desc: 'Portfolio findings and risk scores' },
  { key: 'PERSISTING_RESULTS', step: '08', title: 'Final Persistence & Report Preparation', desc: 'Persist results before marking completion' },
]

const ACTIVE_BACKEND_STAGES = new Set([
  'QUEUED',
  'EXTRACTING',
  'NORMALIZING',
  'CLASSIFYING',
  'SAVING_TRANSACTIONS',
  'DETECTING_DUPLICATES',
  'DETECTING_ANOMALIES',
  'ML_ANOMALY_DETECTION',
  'TAX_VALIDATION',
  'RECONCILING',
  'TDS_ANALYSIS',
  'GENERATING_FINDINGS',
  'SCORING_RISK',
  'PERSISTING_RESULTS',
])

function mapBackendStageToGroup(stage: string): string {
  switch (stage) {
    case 'QUEUED':
    case 'EXTRACTING':
      return 'EXTRACTING'
    case 'NORMALIZING':
    case 'CLASSIFYING':
    case 'SAVING_TRANSACTIONS':
      return 'NORMALIZING'
    case 'DETECTING_DUPLICATES':
      return 'DETECTING_DUPLICATES'
    case 'DETECTING_ANOMALIES':
    case 'ML_ANOMALY_DETECTION':
      return 'DETECTING_ANOMALIES'
    case 'TAX_VALIDATION':
      return 'TAX_VALIDATION'
    case 'RECONCILING':
    case 'TDS_ANALYSIS':
      return 'RECONCILING'
    case 'GENERATING_FINDINGS':
    case 'SCORING_RISK':
      return 'GENERATING_FINDINGS'
    case 'PERSISTING_RESULTS':
    case 'PIPELINE_COMPLETE':
      return 'PERSISTING_RESULTS'
    default:
      return stage
  }
}

export function ProcessingPipeline({
  documentId,
  documentName,
  onPipelineCompleted,
}: ProcessingPipelineProps) {
  const [isRunning, setIsRunning] = useState(false)
  const [activeStage, setActiveStage] = useState<string>('IDLE')
  const [statusText, setStatusText] = useState<string>('')
  const [progress, setProgress] = useState<number>(0)
  const [lastResults, setLastResults] = useState<PipelineResults | null>(null)
  const [errorMsg, setErrorMsg] = useState<string>('')
  const [failedStage, setFailedStage] = useState<string>('')

  useEffect(() => {
    if (!documentId) {
      setActiveStage('IDLE')
      setProgress(0)
      setLastResults(null)
      setErrorMsg('')
      setFailedStage('')
      setIsRunning(false)
      return
    }

    let cancelled = false
    setLastResults(null)
    setErrorMsg('')
    setFailedStage('')
    setIsRunning(false)

    async function syncDocumentPipeline() {
      if (!documentId) return
      try {
        const state = await getDocumentPipeline(documentId)
        if (cancelled) return

        setActiveStage(state.stage)
        setFailedStage(state.failed_stage || '')
        setProgress(state.progress)
        setStatusText(state.message || '')
        setErrorMsg(state.error || '')

        if (state.stage === 'PIPELINE_COMPLETE' && state.results) {
          setLastResults(state.results)
          setIsRunning(false)
        } else if (ACTIVE_BACKEND_STAGES.has(state.stage)) {
          setIsRunning(true)
          const results = await pollPipelineUntilDone(state.job_id, (stage, pct, msg, failed) => {
            if (cancelled) return
            setActiveStage(stage)
            setProgress(Math.min(pct, 99))
            setFailedStage(failed || '')
            if (msg) setStatusText(msg)
          })
          if (!cancelled) {
            setLastResults(results)
            setActiveStage('PIPELINE_COMPLETE')
            setProgress(100)
            setIsRunning(false)
            onPipelineCompleted?.(results)
          }
        } else {
          setLastResults(state.results || null)
          setIsRunning(false)
        }
      } catch (error: unknown) {
        if (!cancelled) {
          setIsRunning(false)
          setErrorMsg(error instanceof Error ? error.message : 'Unable to load pipeline status.')
        }
      }
    }

    syncDocumentPipeline()
    return () => {
      cancelled = true
    }
  }, [documentId])

  async function handleRunPipeline() {
    if (!documentId) return
    setIsRunning(true)
    setErrorMsg('')
    setActiveStage('QUEUED')
    setProgress(5)

    try {
      const res = await triggerPipeline(documentId, null, true, '2025-26', (stage, pct, msg, failed) => {
        setActiveStage(stage)
        setProgress(pct)
        setFailedStage(failed || '')
        if (msg) setStatusText(msg)
      })
      if (res.results) {
        setLastResults(res.results)
        setActiveStage('PIPELINE_COMPLETE')
        setProgress(100)
        onPipelineCompleted?.(res.results)
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Pipeline orchestration failed.')
      setActiveStage('PIPELINE_FAILED')
    } finally {
      setIsRunning(false)
    }
  }

  function getStageStatus(stageKey: string) {
    if (activeStage === 'PIPELINE_COMPLETE' || activeStage === 'COMPLETED') return 'COMPLETED'
    if (activeStage === 'PIPELINE_FAILED' || activeStage === 'FAILED') {
      const failedGroup = mapBackendStageToGroup(failedStage)
      const stageOrder = STAGES.map((stage) => stage.key)
      const failedIndex = stageOrder.indexOf(failedGroup)
      const thisIndex = stageOrder.indexOf(stageKey)
      if (thisIndex === failedIndex) return 'ERROR'
      return failedIndex >= 0 && thisIndex < failedIndex ? 'COMPLETED' : 'READY'
    }

    const mapped = mapBackendStageToGroup(activeStage)
    if (mapped === stageKey) return 'ACTIVE'

    const order = STAGES.map((s) => s.key)
    const currentIndex = order.indexOf(mapped)
    const thisIndex = order.indexOf(stageKey)

    if (currentIndex >= 0 && thisIndex < currentIndex) return 'COMPLETED'
    return 'READY'
  }

  const findingsList = lastResults?.findings?.findings || []
  const scores = lastResults?.scores
  const healthGrade = scores?.health_grade ?? lastResults?.risk_scoring?.run_health_grade ?? null
  const confidenceScore =
    scores?.confidence_score ?? lastResults?.reconciliation?.average_match_confidence_pct ?? 100
  const taxReadinessScore =
    scores?.tax_readiness_score ?? lastResults?.tax_validation?.tax_readiness_score ?? 100
  const riskScore =
    scores?.overall_risk_score ??
    lastResults?.risk_scoring?.run_risk_score ??
    lastResults?.risk_scoring?.average_transaction_risk_score ??
    0

  return (
    <div className="paper-panel">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">Automated Pipeline Orchestrator</h2>
          <span className="panel-subtitle">Background FastAPI execution across ingestion, ML, tax & risk</span>
        </div>

        {documentId && (
          <button
            className="btn btn-primary btn-sm"
            onClick={handleRunPipeline}
            disabled={isRunning}
          >
            <ReconcileIcon size={13} className={isRunning ? 'spin' : ''} />
            {isRunning ? 'Running Pipeline…' : activeStage === 'PIPELINE_FAILED' ? 'Retry Failed Pipeline' : lastResults ? 'Re-run Pipeline' : 'Run Full Pipeline'}
          </button>
        )}
      </div>

      {documentName && (
        <div style={{ marginBottom: '12px', fontSize: '12px', color: 'var(--text-secondary)' }}>
          Target Statement: <strong>{documentName}</strong>
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            padding: '10px 14px',
            backgroundColor: 'var(--semantic-error-bg)',
            border: '1px solid var(--semantic-error-border)',
            color: 'var(--semantic-error)',
            borderRadius: 'var(--radius-sm)',
            fontSize: '12px',
            marginBottom: '14px',
          }}
        >
          {failedStage && <strong>Failed stage: {failedStage}. </strong>}
          {errorMsg}
        </div>
      )}

      {isRunning && (
        <div style={{ marginBottom: '16px' }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontFamily: 'var(--font-mono)',
              fontSize: '11px',
              marginBottom: '4px',
            }}
          >
            <span>{statusText || `Stage: ${activeStage}`}</span>
            <span>{progress}%</span>
          </div>
          <div
            style={{
              height: '4px',
              width: '100%',
              backgroundColor: 'var(--bg-subtle)',
              borderRadius: '2px',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                height: '100%',
                width: `${progress}%`,
                backgroundColor: 'var(--brand-green)',
                transition: 'width 250ms ease-out',
              }}
            />
          </div>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
        {STAGES.map((s) => {
          const status = getStageStatus(s.key)
          const isCurrent = status === 'ACTIVE'
          const isDone = status === 'COMPLETED'

          return (
            <div
              key={s.step}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '14px',
                padding: '8px 12px',
                backgroundColor: isCurrent ? 'var(--brand-green-subtle)' : 'var(--bg-subtle)',
                border: `1px solid ${isCurrent ? 'var(--brand-green-border)' : 'var(--border-hairline)'}`,
                borderRadius: 'var(--radius-sm)',
              }}
            >
              <span
                style={{
                  fontFamily: 'var(--font-mono)',
                  fontSize: '10.5px',
                  fontWeight: 600,
                  color: isCurrent ? 'var(--brand-green)' : 'var(--text-muted)',
                }}
              >
                {s.step}
              </span>
              <div style={{ flex: 1 }}>
                <div
                  style={{
                    fontSize: '12.5px',
                    fontWeight: 500,
                    color: isCurrent ? 'var(--brand-green)' : 'var(--text-primary)',
                  }}
                >
                  {s.title}
                </div>
                <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{s.desc}</div>
              </div>
              <span
                className={`status-badge ${isDone ? 'processed' : isCurrent ? 'pending' : status === 'ERROR' ? 'failed' : 'uploaded'}`}
              >
                {status}
              </span>
            </div>
          )
        })}
      </div>

      {lastResults && (
        <div
          style={{
            marginTop: '16px',
            padding: '14px',
            backgroundColor: 'var(--semantic-success-bg)',
            border: '1px solid var(--semantic-success-border)',
            borderRadius: 'var(--radius-sm)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--semantic-success)', fontWeight: 600, fontSize: '13px' }}>
            <CheckIcon size={14} />
            Pipeline Completed
            {healthGrade ? ` — Audit Grade ${healthGrade}` : ''}
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', marginTop: '8px', fontSize: '12px' }}>
            <div>
              Confidence: <strong>{confidenceScore}%</strong>
            </div>
            <div>
              Tax Readiness: <strong>{taxReadinessScore}%</strong>
            </div>
            <div>
              Risk Score: <strong>{riskScore}/100</strong>
            </div>
            <div>
              Transactions: <strong>{lastResults.saved_transactions ?? 0}</strong>
            </div>
            <div>
              ML Outliers: <strong>{lastResults.ml_anomalies?.anomaly_count ?? 0}</strong>
            </div>
            <div>
              Findings: <strong>{lastResults.findings?.total_findings ?? findingsList.length}</strong>
            </div>
          </div>
          {findingsList.length > 0 && (
            <div style={{ marginTop: '10px', paddingTop: '8px', borderTop: '1px solid var(--semantic-success-border)', fontSize: '11.5px' }}>
              <strong>Top Recommendation:</strong>{' '}
              {findingsList[0]?.remediation || findingsList[0]?.recommendation || findingsList[0]?.description}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
