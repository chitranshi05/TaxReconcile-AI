import { requestJson } from './apiClient'

export interface PipelineScores {
  confidence_score: number
  reconciliation_rate: number
  tax_readiness_score: number
  anomaly_risk_score: number
  overall_risk_score?: number | null
  health_grade?: string | null
}

export interface PipelineExtractionMetrics {
  total_rows: number
  valid_rows: number
  invalid_rows: number
}

export interface PipelineFinding {
  finding_id?: string
  source: string
  severity: string
  category: string
  title?: string
  rule_name?: string
  description: string
  statutory_reference?: string | null
  remediation?: string
  recommendation?: string
  risk_score?: number
}

export interface PipelineResults {
  job_id: string
  document_id: string
  paired_document_id?: string | null
  financial_year: string
  saved_transactions: number
  extraction?: PipelineExtractionMetrics
  normalized_transactions?: number
  duplicates?: {
    duplicate_count?: number
    duplicate_groups_count?: number
    unique_count?: number
    excluded_from_reconciliation?: number
  }
  anomalies?: {
    anomalous_transactions_count?: number
    anomaly_rate?: number
  }
  ml_anomalies?: {
    ml_available?: boolean
    status?: string
    anomaly_count?: number
    anomaly_rate?: number
  }
  tax_validation?: {
    total_findings?: number
    errors_count?: number
    warnings_count?: number
    tax_readiness_score?: number
    is_filing_ready?: boolean
  }
  reconciliation?: {
    reconciliation_id?: string
    partner_document_id?: string
    average_match_confidence_pct?: number
    summary?: {
      reconciliation_rate?: number
      matched_count?: number
      bank_only_count?: number
      ledger_only_count?: number
    }
  }
  tds_discrepancies?: {
    source_mode?: string
    total_findings?: number
    total_tds_exposure?: number
    note?: string
  }
  findings?: {
    total_findings?: number
    critical_count?: number
    high_count?: number
    medium_count?: number
    low_count?: number
    portfolio_risk_score?: number
    overall_audit_status?: string
    findings?: PipelineFinding[]
  }
  risk_scoring?: {
    average_transaction_risk_score?: number
    high_risk_transaction_count?: number
    run_risk_score?: number | null
    run_health_grade?: string | null
    run_risk_level?: string | null
  }
  scores: PipelineScores
  completed_at: string
}

export interface PipelineStatus {
  job_id: string
  document_id: string
  stage: string
  state?: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | null
  failed_stage?: string | null
  progress: number
  message: string
  error?: string | null
  updated_at?: string | null
}

export async function triggerPipeline(
  documentId: string,
  pairedDocumentId?: string | null,
  runInBackground: boolean = true,
  financialYear: string = '2025-26',
  onProgress?: (stage: string, progress: number, message?: string, failedStage?: string | null) => void,
): Promise<{
  message: string
  job_id: string
  document_id: string
  stage: string
  state?: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | null
  failed_stage?: string | null
  progress: number
  results?: PipelineResults | null
}> {
  const start = await requestJson<{
    message: string
    job_id: string
    document_id: string
    stage: string
    progress: number
    results?: PipelineResults | null
  }>('/api/pipeline/trigger', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      document_id: documentId,
      paired_document_id: pairedDocumentId ?? null,
      financial_year: financialYear,
      run_in_background: runInBackground,
    }),
  })

  onProgress?.(start.stage, start.progress, start.message)

  if (!runInBackground || start.stage === 'PIPELINE_COMPLETE') {
    return start
  }

  // Poll live backend status until background task finishes
  const results = await pollPipelineUntilDone(start.job_id, onProgress)
  return {
    message: 'Pipeline completed successfully.',
    job_id: start.job_id,
    document_id: documentId,
    stage: 'PIPELINE_COMPLETE',
    progress: 100,
    results,
  }
}

export async function pollPipelineUntilDone(
  jobId: string,
  onProgress?: (stage: string, progress: number, message?: string, failedStage?: string | null) => void,
  maxAttempts: number = 120,
  intervalMs: number = 700,
): Promise<PipelineResults> {
  for (let i = 0; i < maxAttempts; i++) {
    const status = await getPipelineStatus(jobId)
    onProgress?.(status.stage, status.progress, status.message, status.failed_stage)

    if (status.stage === 'PIPELINE_COMPLETE') {
      const res = await getPipelineResults(jobId)
      return res.results
    }
    if (status.stage === 'PIPELINE_FAILED') {
      const failedStage = status.failed_stage ? `Failed during ${status.failed_stage}. ` : ''
      throw new Error(status.error || `${failedStage}${status.message || 'Pipeline processing failed.'}`)
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs))
  }
  throw new Error('Pipeline status polling timed out.')
}

export function getPipelineStatus(jobId: string): Promise<PipelineStatus> {
  return requestJson(`/api/pipeline/${jobId}/status`)
}

export function getPipelineResults(jobId: string): Promise<{
  job_id: string
  document_id: string
  stage: string
  state?: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | null
  failed_stage?: string | null
  progress: number
  results: PipelineResults
}> {
  return requestJson(`/api/pipeline/${jobId}/results`)
}

export function getDocumentPipeline(documentId: string): Promise<{
  job_id: string
  document_id: string
  stage: string
  state?: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | null
  failed_stage?: string | null
  progress: number
  message?: string
  error?: string | null
  updated_at?: string | null
  results?: PipelineResults | null
}> {
  return requestJson(`/api/pipeline/document/${documentId}`)
}
