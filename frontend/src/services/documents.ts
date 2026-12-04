import type { DocumentMetadata, DocumentUploadResponse, SupportedDocumentType } from '../types/api'
import { AUTH_UNAUTHORIZED_EVENT, ApiError, clearStoredToken, getStoredToken, requestJson } from './apiClient'

export function uploadDocument(
  file: File,
  onProgress?: (percent: number) => void,
  autoProcess: boolean = false,
  stageForReview: boolean = false,
  documentType: SupportedDocumentType = 'OTHER',
): Promise<DocumentUploadResponse> {
  const formData = new FormData()
  formData.append('file', file)

  const queryParams = new URLSearchParams()
  if (documentType && documentType !== 'OTHER') queryParams.set('document_type', documentType)
  if (autoProcess) queryParams.set('auto_process', 'true')
  if (stageForReview) queryParams.set('stage_for_review', 'true')
  const queryString = queryParams.toString()
  const query = queryString ? `?${queryString}` : ''
  const baseUrl = (import.meta.env.VITE_API_BASE_URL?.trim() || 'http://127.0.0.1:8000').replace(/\/+$/, '')
  const requestUrl = import.meta.env.DEV ? `/api/documents/upload${query}` : `${baseUrl}/api/documents/upload${query}`
  const token = getStoredToken()

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', requestUrl, true)
    xhr.setRequestHeader('Accept', 'application/json')
    if (token) {
      xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    }

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const percent = Math.min(100, Math.round((event.loaded / event.total) * 100))
        onProgress(percent)
      }
    }

    xhr.onload = () => {
      let body: unknown
      try {
        body = xhr.responseText ? JSON.parse(xhr.responseText) : undefined
      } catch {
        body = undefined
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress?.(100)
        resolve(body as DocumentUploadResponse)
      } else {
        if (xhr.status === 401 && typeof window !== 'undefined') {
          clearStoredToken()
          window.dispatchEvent(new CustomEvent(AUTH_UNAUTHORIZED_EVENT))
        }
        const detail =
          typeof body === 'object' && body !== null && 'detail' in body && typeof (body as { detail: unknown }).detail === 'string'
            ? (body as { detail: string }).detail
            : `The backend request failed with status ${xhr.status}.`
        reject(new ApiError(detail, xhr.status, body))
      }
    }

    xhr.onerror = () => {
      reject(new ApiError('Unable to reach the backend. Check VITE_API_BASE_URL and the server status.', null))
    }

    xhr.send(formData)
  })
}

export function listDocuments(skip = 0, limit = 50): Promise<DocumentMetadata[]> {
  return requestJson<DocumentMetadata[]>(`/api/documents/?skip=${skip}&limit=${limit}`)
}

export interface LedgerSummary {
  total_documents: number
  processed_documents: number
  total_transactions: number
}

export function getLedgerSummary(): Promise<LedgerSummary> {
  return requestJson<LedgerSummary>('/api/documents/summary')
}

export function getDocument(documentId: string): Promise<DocumentMetadata> {
  return requestJson<DocumentMetadata>(`/api/documents/${documentId}`)
}

export function deleteDocument(documentId: string): Promise<{ message: string; document_id: string }> {
  return requestJson<{ message: string; document_id: string }>(`/api/documents/${documentId}`, {
    method: 'DELETE',
  })
}

export function inspectDocument(documentId: string): Promise<{
  document_id: string
  filename: string
  file_type: string
  sheets: Array<{
    sheet_name: string
    rows: number
    columns: string[]
    sample: Array<Record<string, unknown>>
    column_mapping: Record<string, string>
    validation: {
      valid: boolean
      total_rows: number
      valid_rows: number
      invalid_rows: number
      errors: Array<{ row: number | null; field: string | null; message: string }>
      warnings: Array<{ row: number | null; field: string | null; message: string }>
    }
  }>
}> {
  return requestJson(`/api/documents/${documentId}/inspect`)
}

export function processDocument(documentId: string): Promise<{
  message: string
  document_id: string
  total_rows: number
  valid_rows: number
  invalid_rows: number
  saved_transactions: number
  errors: Array<{ row: number; field: string; message: string }>
}> {
  return requestJson(`/api/documents/${documentId}/process`, {
    method: 'POST',
  })
}

export interface StoredTransaction {
  transaction_id: string
  document_id: string
  owner_id: string
  transaction_date: string
  description: string
  amount: number | null
  debit: number | null
  credit: number | null
  balance: number | null
  source_row: number | null
  created_at: string
  normalized_entity?: string
  clean_description?: string
  channel?: string
  counterparty_type?: string
  category?: string
  sub_category?: string
  tax_head?: string
  is_tax_deductible?: boolean | null
  classification_confidence?: number
  classification_reason?: string
}

export function getDocumentStatus(documentId: string): Promise<{
  document_id: string
  job_id: string
  status: string
  pipeline_state?: string | null
  pipeline_failed_stage?: string | null
  pipeline_status: string
  progress: number
  message: string
  reconciliation_id?: string | null
  has_results: boolean
  error?: string | null
  updated_at?: string | null
}> {
  return requestJson(`/api/documents/${documentId}/status`)
}

export function getDocumentTransactions(documentId: string): Promise<{
  document_id: string
  filename: string
  transaction_count: number
  transactions: StoredTransaction[]
}> {
  return requestJson(`/api/documents/${documentId}/transactions`)
}

export function getDocumentDuplicates(documentId: string): Promise<{
  document_id: string
  filename: string
  total_transactions: number
  duplicate_count: number
  duplicate_groups_count: number
  duplicate_groups: Array<{
    hash: string
    count: number
    sample_transaction: StoredTransaction
    transactions: StoredTransaction[]
  }>
}> {
  return requestJson(`/api/documents/${documentId}/duplicates`)
}

export function getDocumentAnomalies(documentId: string): Promise<{
  document_id: string
  filename: string
  total_transactions: number
  anomalous_transactions_count: number
  normal_transactions_count: number
  anomaly_rate: number
  flag_counts: Record<string, number>
  statistics: {
    count: number
    mean: number
    median: number
    std: number
    q1: number
    q3: number
    iqr: number
    upper_bound: number
  }
  anomalies: Array<{
    transaction: StoredTransaction
    flags: string[]
    reasons: string[]
  }>
}> {
  return requestJson(`/api/documents/${documentId}/anomalies`)
}
