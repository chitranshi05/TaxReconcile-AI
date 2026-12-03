import { requestJson } from './apiClient'

export interface PipelineScores {
  confidence_score: number
  reconciliation_rate: number
  tax_readiness_score: number
  anomaly_risk_score: number
}

export interface PipelineMetrics {
  total_rows: number
  valid_transactions: number
  saved_transactions: number
  duplicate_count: number
  anomalous_count: number
  tax_findings_count: number
}

export interface PipelineFinding {
  source: string
  severity: string
  category: string
  rule_name: string
  description: string
  recommendation: string
}

export interface PipelineResults {
  job_id: string
  document_id: string
  paired_document_id?: string | null
  financial_year: string
  status: string
  scores: PipelineScores
  metrics: PipelineMetrics
  reconciliation?: Record<string, unknown> | null
  reconciliation_id?: string | null
  findings: PipelineFinding[]
  completed_at: string
}

export interface PipelineStatus {
  job_id: string
  document_id: string
  stage: string
  progress: number
  message: string
  error?: string | null
  updated_at?: string | null
}

export async function triggerPipeline(
  documentId: string,
  pairedDocumentId?: string | null,
  _runInBackground: boolean = false,
  financialYear: string = '2024-25',
  onProgress?: (stage: string, progress: number) => void,
): Promise<{
  message: string
  job_id: string
  stage: string
  progress: number
  results?: PipelineResults
}> {
  onProgress?.('EXTRACTING', 15)
  const processRes = await requestJson<{
    message: string
    document_id: string
    total_rows: number
    valid_rows: number
    invalid_rows: number
    saved_transactions: number
  }>(`/api/documents/${documentId}/process`, { method: 'POST' })

  onProgress?.('NORMALIZING', 35)

  onProgress?.('DEDUPLICATING', 55)
  const dupRes = await requestJson<{
    duplicate_count: number
  }>(`/api/documents/${documentId}/duplicates`).catch(() => ({ duplicate_count: 0 }))

  onProgress?.('RECONCILING', 70)
  let reconciliationRate = 100
  let reconciliationId: string | null = null
  if (pairedDocumentId) {
    const recRes = await requestJson<{
      reconciliation_id?: string
      summary?: { match_percentage?: number }
    }>('/api/reconciliation', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bank_document_id: documentId,
        ledger_document_id: pairedDocumentId,
      }),
    }).catch(() => null)
    if (recRes) {
      reconciliationId = recRes.reconciliation_id ?? null
      reconciliationRate = recRes.summary?.match_percentage ?? 100
    }
  }

  onProgress?.('ANALYZING', 85)
  const [anomRes, taxRes] = await Promise.all([
    requestJson<{
      anomalous_transactions_count: number
      anomaly_rate: number
    }>(`/api/documents/${documentId}/anomalies`).catch(() => ({
      anomalous_transactions_count: 0,
      anomaly_rate: 0,
    })),
    requestJson<{
      summary?: {
        total_findings?: number
        breaches_count?: number
        warnings_count?: number
      }
      findings?: Array<{
        rule_id?: string
        section?: string
        severity?: string
        title?: string
        description?: string
      }>
    }>(`/api/tax-validation/documents/${documentId}/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ financial_year: financialYear }),
    }).catch(() => ({
      summary: { total_findings: 0, breaches_count: 0, warnings_count: 0 },
      findings: [],
    })),
  ])

  onProgress?.('GENERATING_REPORT', 95)

  const taxFindings = (taxRes.findings ?? []).map((f) => ({
    source: 'TAX_VALIDATION',
    severity: f.severity ?? 'INFO',
    category: f.section ?? 'Income Tax',
    rule_name: f.title ?? f.rule_id ?? 'Tax Rule',
    description: f.description ?? '',
    recommendation: 'Review finding in Statutory Tax & Anomaly Surveillance.',
  }))

  const breaches = taxRes.summary?.breaches_count ?? 0
  const warnings = taxRes.summary?.warnings_count ?? 0
  const taxReadiness = Math.max(0, 100 - breaches * 20 - warnings * 5)
  const anomalyRisk = Math.min(100, Math.round((anomRes.anomaly_rate ?? 0) * 100))
  const validRatio =
    processRes.total_rows > 0
      ? Math.round((processRes.valid_rows / processRes.total_rows) * 100)
      : 100
  const confidenceScore = Math.max(0, Math.round((validRatio + taxReadiness) / 2))

  const results: PipelineResults = {
    job_id: `job_${documentId}`,
    document_id: documentId,
    paired_document_id: pairedDocumentId ?? null,
    financial_year: financialYear,
    status: 'COMPLETED',
    scores: {
      confidence_score: confidenceScore,
      reconciliation_rate: reconciliationRate,
      tax_readiness_score: taxReadiness,
      anomaly_risk_score: anomalyRisk,
    },
    metrics: {
      total_rows: processRes.total_rows,
      valid_transactions: processRes.valid_rows,
      saved_transactions: processRes.saved_transactions,
      duplicate_count: dupRes.duplicate_count ?? 0,
      anomalous_count: anomRes.anomalous_transactions_count ?? 0,
      tax_findings_count: taxFindings.length,
    },
    reconciliation: null,
    reconciliation_id: reconciliationId,
    findings: taxFindings,
    completed_at: new Date().toISOString(),
  }

  return {
    message: 'Pipeline completed successfully.',
    job_id: results.job_id,
    stage: 'COMPLETED',
    progress: 100,
    results,
  }
}

export function getPipelineStatus(jobId: string): Promise<PipelineStatus> {
  return requestJson(`/api/pipeline/${jobId}/status`)
}

export function getPipelineResults(jobId: string): Promise<{
  job_id: string
  document_id: string
  stage: string
  progress: number
  results: PipelineResults
}> {
  return requestJson(`/api/pipeline/${jobId}/results`)
}

export function getDocumentPipeline(documentId: string): Promise<{
  job_id: string
  document_id: string
  stage: string
  progress: number
  results?: PipelineResults
}> {
  return requestJson(`/api/pipeline/document/${documentId}`)
}
