import { requestJson } from './apiClient'
import type { StoredTransaction } from './documents'

export interface IsolationForestResponse {
  ml_available: boolean
  status: string
  model_params: Record<string, unknown>
  total_transactions: number
  anomalous_count: number
  normal_count: number
  anomaly_rate: number
  anomalies: Array<Record<string, unknown>>
  all_scored: Array<Record<string, unknown>>
  notes: string[]
  disclaimer: string
}

export interface UnifiedFinding {
  finding_id: string
  category: string
  severity: string
  title: string
  description: string
  financial_impact: number
  statutory_reference?: string | null
  source: string
  affected_records: unknown[]
  remediation: string
  risk_score: number
}

export interface GenerateFindingsResponse {
  summary: {
    total_findings: number
    total_financial_impact: number
    critical_findings_count: number
    high_findings_count: number
    medium_findings_count: number
    low_findings_count: number
    average_risk_score: number
    overall_audit_status: string
  }
  findings: UnifiedFinding[]
}

export interface TransactionRiskScore {
  risk_score: number
  risk_tier: string
  components: Record<string, number>
  risk_factors: string[]
  audit_scrutiny_priority: string
}

export interface ReconciliationRiskScore {
  overall_risk_score: number
  health_grade: string
  risk_level: string
  unreconciled_transactions_count: number
  unreconciled_ratio_pct: number
  net_financial_discrepancy: number
  risk_breakdown: Record<string, number>
}

export interface TransactionExplanation {
  transaction_id: string
  transaction_date: string
  description: string
  amount: number
  primary_status: string
  headline: string
  reconciliation: {
    reconciliation_status: string
    match_type?: string | null
    summary: string
    evidence: Array<{ factor: string; impact: string; details: string }>
    why_not_exact_match?: string | null
  }
  anomaly: {
    is_anomalous: boolean
    severity: string
    summary: string
    triggers: Array<{ detector: string; flag: string; explanation: string }>
    detailed_reasons: string[]
  }
  classification: {
    category: string
    sub_category: string
    tax_head: string
    confidence: number
    is_tax_deductible?: boolean | null
    classification_reason: string
    deductibility_rationale: string
  }
  risk_assessment: {
    risk_level: string
    risk_factors: string[]
    relevant_statutory_sections: string[]
    audit_scrutiny_likelihood: string
  }
  audit_trail: Array<{ step: string; status: string; observation: string }>
}

export interface MatchExplanation {
  status: string
  match_type: string
  confidence_score: number
  confidence_level: string
  decision_recommendation: string
  reconciliation_summary: string
  key_matching_factors: string[]
  bank_summary: Record<string, unknown>
  ledger_summary: Record<string, unknown>
}

export function runMLAnomalyDetection(
  transactions: Array<Record<string, unknown>>,
  contamination = 0.05,
  minSamples = 5,
): Promise<IsolationForestResponse> {
  return requestJson('/api/anomalies/ml-detect', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transactions,
      contamination,
      min_samples: minSamples,
    }),
  })
}

export function getDocumentFindings(documentId: string): Promise<GenerateFindingsResponse> {
  return requestJson(`/api/findings/document/${documentId}`)
}

export function getReconciliationFindings(reconciliationId: string): Promise<GenerateFindingsResponse> {
  return requestJson(`/api/findings/reconciliation/${reconciliationId}`)
}

export function generateFindingsPortfolio(payload: {
  reconciliation_result?: Record<string, unknown> | null
  anomaly_result?: Record<string, unknown> | null
  tax_validation_findings?: Array<Record<string, unknown>> | null
}): Promise<GenerateFindingsResponse> {
  return requestJson('/api/findings/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function scoreTransactionRisk(transaction: Record<string, unknown>): Promise<TransactionRiskScore> {
  return requestJson('/api/findings/score-transaction', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ transaction }),
  })
}

export function scoreReconciliationRun(payload: {
  summary: Record<string, unknown>
  matches?: Array<Record<string, unknown>>
  bank_only?: Array<Record<string, unknown>>
  ledger_only?: Array<Record<string, unknown>>
}): Promise<ReconciliationRiskScore> {
  return requestJson('/api/findings/score-reconciliation', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
}

export function explainTransaction(
  transaction: Record<string, unknown>,
  matchInfo?: Record<string, unknown> | null,
): Promise<TransactionExplanation> {
  return requestJson('/api/explainability/transaction', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      transaction,
      match_info: matchInfo ?? null,
    }),
  })
}

export function explainReconciliationMatch(match: Record<string, unknown>): Promise<MatchExplanation> {
  return requestJson('/api/explainability/match', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ match }),
  })
}

export function getDocumentClassification(documentId: string): Promise<{
  document_id: string
  summary: Record<string, unknown>
  classified_transactions: StoredTransaction[]
}> {
  return requestJson(`/api/documents/${documentId}/classification`)
}

export function getDocumentMissingIncome(documentId: string): Promise<{
  document_id: string
  summary: Record<string, unknown>
  recurring_streams: Array<Record<string, unknown>>
  findings: Array<Record<string, unknown>>
}> {
  return requestJson(`/api/documents/${documentId}/missing-income`)
}
