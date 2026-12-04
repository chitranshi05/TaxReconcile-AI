import { requestJson } from './apiClient'

export interface TaxValidationFinding {
  rule_id: string
  category: string
  severity: string
  section?: string | null
  title: string
  description: string
  details?: Record<string, unknown>
  remediation: string
}

export interface TaxComplianceResult {
  document_id: string
  filename: string
  transaction_count: number
  summary: {
    financial_year: string
    assessment_year: string
    total_findings: number
    errors_count: number
    warnings_count: number
    info_count: number
    is_filing_ready: boolean
    tax_readiness_score: number
    findings_by_category_counts: Record<string, number>
  }
  findings: TaxValidationFinding[]
  findings_by_category?: Record<string, TaxValidationFinding[]>
  disclaimer?: string
}

export interface TDSEntry26ASInput {
  deductor_name?: string
  deductor_tan?: string
  deductee_pan?: string
  section?: string
  gross_amount?: number
  tds_amount?: number
  transaction_date?: string
  payment_date?: string
  deposit_date?: string
  is_individual?: boolean
  is_technical?: boolean
}

export interface TDSDiscrepancyRequest {
  tds_entries_26as: TDSEntry26ASInput[]
  tds_entries_books?: Array<Record<string, unknown>>
  exemption_certificates?: Array<Record<string, unknown>>
  itr_tds_schedule?: Array<Record<string, unknown>>
  declared_income?: Record<string, number>
  tax_liability?: number
  financial_year?: string
  tolerance?: number
}

export interface TDSDiscrepancyResponse {
  summary: {
    financial_year: string
    tds_entries_analysed: number
    total_26as_tds_amount: number
    total_findings: number
    errors_count: number
    warnings_count: number
    info_count: number
    passes_run: string[]
    findings_by_pass_counts: Record<string, number>
  }
  findings: TaxValidationFinding[]
  findings_by_pass: Record<string, TaxValidationFinding[]>
  disclaimer: string
}

export function getTaxRules(): Promise<{
  supported_financial_years: string[]
  rules_by_fy: Record<string, Record<string, unknown>>
}> {
  return requestJson('/api/tax-validation/rules')
}

export function validateDocumentTaxCompliance(
  documentId: string,
  financialYear: string = '2025-26',
  declaredIncome?: Record<string, number>,
  claimedDeductions?: Record<string, number>,
  isSeniorCitizen: boolean = false,
): Promise<TaxComplianceResult> {
  return requestJson(`/api/tax-validation/documents/${documentId}/validate`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      financial_year: financialYear,
      declared_income: declaredIncome || { salary: 0 },
      claimed_deductions: claimedDeductions || {},
      is_senior_citizen: isSeniorCitizen,
    }),
  })
}

export function runTdsDiscrepancyAnalysis(
  payload: TDSDiscrepancyRequest,
): Promise<TDSDiscrepancyResponse> {
  return requestJson('/api/tax-validation/tds-discrepancy', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  })
}
