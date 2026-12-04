import type { SUPPORTED_UPLOAD_FORMATS } from '../constants/fileFormats'

export interface ApiRootResponse {
  message: string
  status: 'success'
}

export interface HealthResponse {
  status: 'healthy' | 'unhealthy'
  database: 'connected' | 'disconnected'
}

export type SupportedUploadFileType = (typeof SUPPORTED_UPLOAD_FORMATS)[number]['label']
export type SupportedDocumentType = 'BANK_STATEMENT' | 'LEDGER' | 'FORM_26AS' | 'OTHER'

export interface DocumentUploadResponse {
  message: string
  document_id: string
  job_id?: string
  filename: string
  file_type: SupportedUploadFileType
  document_type?: string
  status: string
  pipeline_status?: string
}

export interface DocumentMetadata {
  id: string
  filename: string
  original_filename?: string
  file_type: SupportedUploadFileType
  document_type: string
  source: string
  status: string
  owner_id?: string
  uploaded_at?: string
  transaction_count?: number
  error_message?: string
  pipeline_status?: string | null
  pipeline_state?: 'QUEUED' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | null
  pipeline_failed_stage?: string | null
  pipeline_progress?: number | null
  reconciliation_id?: string | null
}

export interface ApiValidationIssue {
  loc: Array<string | number>
  msg: string
  type: string
}

export type ApiErrorResponse = {
  detail: string | ApiValidationIssue[]
}
