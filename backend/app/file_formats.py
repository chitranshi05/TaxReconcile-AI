SUPPORTED_FILE_TYPES = {
    "csv": "CSV",
    "xlsx": "XLSX",
    "json": "JSON",
}

SUPPORTED_PIPELINE_FILE_TYPES = frozenset(SUPPORTED_FILE_TYPES.values())
SUPPORTED_FILE_TYPE_LABELS = ", ".join(SUPPORTED_FILE_TYPES.values())
