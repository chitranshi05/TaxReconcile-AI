import React, { useRef, useState, type DragEvent } from 'react'
import { deleteDocument, inspectDocument, uploadDocument } from '../services/documents'
import { triggerPipeline, type PipelineResults } from '../services/pipeline'
import { MAX_UPLOAD_SIZE_BYTES, SUPPORTED_UPLOAD_ACCEPT, SUPPORTED_UPLOAD_FORMATS, SUPPORTED_UPLOAD_LABELS } from '../constants/fileFormats'
import { CheckIcon, ReconcileIcon, UploadIcon } from './Icons'

interface UploadPanelProps {
  onUploaded?: (documentId: string, filename: string) => void
  onPipelineStarted?: (documentId: string, filename: string) => void
  onNavigate?: (page: string) => void
}

type UploadState = 'idle' | 'dragging' | 'uploading' | 'preview' | 'processing' | 'discarding' | 'failed' | 'complete' | 'error'
type DocumentInspection = Awaited<ReturnType<typeof inspectDocument>>

interface StagedUpload {
  documentId: string
  filename: string
  fileType: string
  size: number
  uploadedAt: string
  inspection: DocumentInspection
}

function formatFileSize(size: number): string {
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function displayCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  return typeof value === 'object' ? JSON.stringify(value) : String(value)
}

export function UploadPanel({ onUploaded, onPipelineStarted, onNavigate }: UploadPanelProps) {
  const [uploadState, setUploadState] = useState<UploadState>('idle')
  const [progress, setProgress] = useState(0)
  const [uploadingFileName, setUploadingFileName] = useState('')
  const [message, setMessage] = useState('')
  const [activeStage, setActiveStage] = useState('')
  const [stagedUpload, setStagedUpload] = useState<StagedUpload | null>(null)
  const [results, setResults] = useState<PipelineResults | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    if (uploadState === 'idle' || uploadState === 'dragging') setUploadState('dragging')
  }

  function handleDragLeave() {
    if (uploadState === 'dragging') setUploadState('idle')
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    const file = event.dataTransfer.files?.[0]
    if (file) await submitFile(file)
  }

  async function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    if (file) await submitFile(file)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  async function submitFile(file: File) {
    const supported = SUPPORTED_UPLOAD_FORMATS.some(({ extension }) =>
      file.name.toLowerCase().endsWith(extension),
    )
    if (!supported) {
      setUploadState(stagedUpload ? 'preview' : 'error')
      setMessage(`Unsupported file format. Use ${SUPPORTED_UPLOAD_LABELS}.`)
      return
    }
    if (file.size > MAX_UPLOAD_SIZE_BYTES) {
      setUploadState(stagedUpload ? 'preview' : 'error')
      setMessage('File exceeds the 20 MB upload limit.')
      return
    }
    if (file.size === 0) {
      setUploadState(stagedUpload ? 'preview' : 'error')
      setMessage('The selected file is empty.')
      return
    }

    if (stagedUpload && !(await discardStagedUpload())) return

    setUploadState('uploading')
    setProgress(0)
    setUploadingFileName(file.name)
    setMessage('')
    let documentId: string | null = null

    try {
      const upload = await uploadDocument(
        file,
        (percent) => setProgress(percent),
        false,
        true,
      )
      documentId = upload.document_id
      const inspection = await inspectDocument(documentId)
      const staged: StagedUpload = {
        documentId,
        filename: upload.filename,
        fileType: upload.file_type,
        size: file.size,
        uploadedAt: new Date().toISOString(),
        inspection,
      }
      setStagedUpload(staged)
      setUploadState('preview')
      onUploaded?.(staged.documentId, staged.filename)
    } catch (error: unknown) {
      let detail = error instanceof Error ? error.message : 'Unable to prepare this document for review.'
      if (documentId) {
        try {
          await deleteDocument(documentId)
        } catch {
          detail = `${detail} The staged upload could not be removed; delete it from the document repository.`
          onUploaded?.(documentId, file.name)
        }
      }
      setUploadState('error')
      setProgress(0)
      setMessage(detail)
    }
  }

  async function discardStagedUpload(): Promise<boolean> {
    if (!stagedUpload) return false
    setUploadState('discarding')
    try {
      await deleteDocument(stagedUpload.documentId)
      onUploaded?.(stagedUpload.documentId, stagedUpload.filename)
      setStagedUpload(null)
      setResults(null)
      setProgress(0)
      setMessage('')
      setUploadState('idle')
      return true
    } catch (error: unknown) {
      setMessage(error instanceof Error ? error.message : 'Unable to remove the staged upload.')
      setUploadState('preview')
      return false
    }
  }

  async function processStagedUpload() {
    if (!stagedUpload || uploadState === 'processing') return
    setUploadState('processing')
    setProgress(5)
    setMessage('')
    setActiveStage('QUEUED')
    let notifiedParent = false

    try {
      const response = await triggerPipeline(
        stagedUpload.documentId,
        null,
        true,
        '2025-26',
        (stage, percent, statusMessage, failedStage) => {
          setActiveStage(failedStage || stage)
          setProgress(Math.min(percent, 99))
          if (statusMessage) setMessage(statusMessage)
          if (!notifiedParent && stage === 'QUEUED') {
            notifiedParent = true
            onPipelineStarted?.(stagedUpload.documentId, stagedUpload.filename)
          }
        },
      )
      if (!response.results || response.stage !== 'PIPELINE_COMPLETE') {
        throw new Error('The backend did not confirm successful pipeline completion.')
      }
      setResults(response.results)
      setProgress(100)
      setMessage('')
      setUploadState('complete')
      onUploaded?.(stagedUpload.documentId, stagedUpload.filename)
    } catch (error: unknown) {
      setUploadState('failed')
      setMessage(error instanceof Error ? error.message : 'Document processing failed. Please retry.')
    }
  }

  function openFilePicker() {
    if (fileInputRef.current) fileInputRef.current.value = ''
    fileInputRef.current?.click()
  }

  const isBusy = uploadState === 'uploading' || uploadState === 'processing' || uploadState === 'discarding'
  const previewSheet = stagedUpload?.inspection.sheets[0]

  return (
    <div className="paper-panel">
      <div className="panel-header">
        <div className="panel-title-group">
          <h2 className="panel-title">Statement Intake</h2>
          <span className="panel-subtitle">Review your statement before processing</span>
        </div>
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept={SUPPORTED_UPLOAD_ACCEPT}
        style={{ display: 'none' }}
        onChange={handleFileChange}
      />

      {!stagedUpload ? (
        <div
          className={`dropzone-container${uploadState === 'dragging' ? ' drag-over' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !isBusy && openFilePicker()}
          role="button"
          tabIndex={0}
          onKeyDown={(event) => {
            if ((event.key === 'Enter' || event.key === ' ') && !isBusy) openFilePicker()
          }}
        >
          <div className="dropzone-icon"><UploadIcon size={32} /></div>
          {uploadState === 'uploading' ? (
            <>
              <div className="dropzone-title">Preparing {uploadingFileName}… {progress}%</div>
              <div className="dropzone-sub">Uploading to staged storage and preparing a data preview</div>
            </>
          ) : uploadState === 'error' ? (
            <>
              <div className="dropzone-title" style={{ color: 'var(--semantic-error)' }}>Upload Needs Attention</div>
              <div className="dropzone-sub" style={{ color: 'var(--semantic-error)' }}>{message}</div>
              <button type="button" className="btn btn-secondary btn-sm" onClick={(event) => {
                event.stopPropagation()
                openFilePicker()
              }}>Choose another file</button>
            </>
          ) : (
            <>
              <div className="dropzone-title">Select Financial Statement</div>
              <div className="dropzone-sub">Drop a file here or browse local disk</div>
              <div className="dropzone-formats">
                {SUPPORTED_UPLOAD_FORMATS.map(({ label }) => (
                  <span key={label} className="format-pill">{label}</span>
                ))}
              </div>
              <div style={{ marginTop: '16px' }}>
                <button type="button" className="btn btn-primary btn-sm" onClick={(event) => {
                  event.stopPropagation()
                  openFilePicker()
                }}>Browse Files</button>
              </div>
            </>
          )}
        </div>
      ) : (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 20px', padding: '12px 0', fontSize: '12px' }}>
            <span><strong>File:</strong> {stagedUpload.filename}</span>
            <span><strong>Format:</strong> {stagedUpload.fileType}</span>
            <span><strong>Size:</strong> {formatFileSize(stagedUpload.size)}</span>
            <span><strong>Uploaded:</strong> {new Date(stagedUpload.uploadedAt).toLocaleString()}</span>
            <span><strong>Status:</strong> {uploadState === 'complete' ? 'COMPLETED' : uploadState === 'failed' ? 'FAILED' : 'STAGED'}</span>
          </div>

          {previewSheet && (
            <section aria-label="Document contents preview">
              <div style={{ fontSize: '12px', margin: '4px 0 8px', color: 'var(--text-secondary)' }}>
                {previewSheet.sheet_name} · {previewSheet.rows} rows · {previewSheet.columns.length} columns
              </div>
              <div className="table-container" style={{ maxHeight: '280px', overflow: 'auto' }}>
                <table className="ledger-table">
                  <thead>
                    <tr>{previewSheet.columns.map((column) => <th key={column}>{column}</th>)}</tr>
                  </thead>
                  <tbody>
                    {previewSheet.sample.slice(0, 20).map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {previewSheet.columns.map((column) => (
                          <td key={column} className="mono-cell">{displayCell(row[column])}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {previewSheet.validation && !previewSheet.validation.valid && (
                <div style={{ color: 'var(--semantic-error)', fontSize: '12px', marginTop: '10px' }}>
                  Preview validation found issues. Processing will return the exact failed stage if the full file cannot be extracted.
                </div>
              )}
            </section>
          )}

          {uploadState === 'processing' && (
            <div style={{ marginTop: '14px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '6px' }}>
                <span>{message || activeStage}</span><strong>{progress}%</strong>
              </div>
              <div style={{ height: '5px', background: 'var(--bg-subtle)', borderRadius: '3px', overflow: 'hidden' }}>
                <div style={{ width: `${progress}%`, height: '100%', background: 'var(--brand-green)', transition: 'width 250ms ease-out' }} />
              </div>
            </div>
          )}

          {uploadState === 'failed' && (
            <div role="alert" style={{ marginTop: '14px', color: 'var(--semantic-error)', fontSize: '12px' }}>
              <strong>Processing failed at {activeStage || 'an unknown stage'}.</strong> {message}
            </div>
          )}

          {uploadState === 'complete' && results && (
            <div style={{ marginTop: '14px', padding: '12px', background: 'var(--semantic-success-bg)', border: '1px solid var(--semantic-success-border)', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ color: 'var(--semantic-success)', fontWeight: 600, fontSize: '13px' }}>
                <CheckIcon size={14} /> Document processing completed
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 18px', marginTop: '8px', fontSize: '12px' }}>
                <span>Extracted: <strong>{results.extraction?.valid_rows ?? results.saved_transactions}</strong></span>
                <span>Normalized: <strong>{results.normalized_transactions ?? results.saved_transactions}</strong></span>
                <span>Saved: <strong>{results.saved_transactions}</strong></span>
                <span>Anomalies: <strong>{results.anomalies?.anomalous_transactions_count ?? 0}</strong></span>
                <span>Findings: <strong>{results.findings?.total_findings ?? 0}</strong></span>
                {results.reconciliation?.summary?.reconciliation_rate !== undefined && (
                  <span>Reconciled: <strong>{results.reconciliation.summary.reconciliation_rate}%</strong></span>
                )}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '16px' }}>
            {uploadState === 'preview' && (
              <>
                {message && (
                  <div role="alert" style={{ width: '100%', color: 'var(--semantic-error)', fontSize: '12px' }}>
                    {message}
                  </div>
                )}
                <button type="button" className="btn btn-primary btn-sm" onClick={processStagedUpload}>
                  <ReconcileIcon size={13} /> Process Document
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={openFilePicker}>Replace File</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={discardStagedUpload}>Cancel</button>
              </>
            )}
            {uploadState === 'processing' && <span className="dropzone-sub">Processing is in progress. Please keep this page open.</span>}
            {uploadState === 'failed' && (
              <button type="button" className="btn btn-primary btn-sm" onClick={processStagedUpload}>Retry Processing</button>
            )}
            {uploadState === 'complete' && (
              <>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate?.('transactions')}>View Ledger</button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate?.('anomalies')}>View Anomalies</button>
                {results?.reconciliation && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => onNavigate?.('reconciliation')}>View Reconciliation</button>
                )}
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => {
                  setStagedUpload(null)
                  setResults(null)
                  setUploadState('idle')
                  setProgress(0)
                }}>Done</button>
              </>
            )}
            {uploadState === 'discarding' && <span className="dropzone-sub">Removing staged document…</span>}
          </div>
        </div>
      )}
    </div>
  )
}
