export const SUPPORTED_UPLOAD_FORMATS = [
  { extension: '.csv', label: 'CSV' },
  { extension: '.xlsx', label: 'XLSX' },
  { extension: '.json', label: 'JSON' },
] as const

export const SUPPORTED_UPLOAD_ACCEPT = SUPPORTED_UPLOAD_FORMATS
  .map(({ extension }) => extension)
  .join(',')

export const MAX_UPLOAD_SIZE_BYTES = 20 * 1024 * 1024
export const SUPPORTED_UPLOAD_LABELS = SUPPORTED_UPLOAD_FORMATS
  .map(({ label }) => label)
  .join(', ')
