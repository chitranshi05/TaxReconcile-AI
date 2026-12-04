"""
app/models/document.py

Factory function that builds the dict inserted into MongoDB's 'documents' collection.

Why keep the stored filename separate from the original filename?
  Two users can upload files with the same name. We prefix the stored filename
  with a UUID4 hex string so there are no filesystem collisions. The original
  name is preserved so it can be shown in the UI.
"""

from datetime import datetime, timezone
from typing import Optional


def create_document(
    filename: str,
    file_type: str,
    document_type: str,
    source: str,
    owner_id: str,
    original_filename: Optional[str] = None,
) -> dict:
    """
    Return a new document metadata dict ready to be inserted into MongoDB.

    Parameters
    ----------
    filename          : UUID-prefixed name used on disk (e.g. "a1b2c3_report.csv").
    original_filename : The name the user gave the file when uploading.
    file_type         : One of CSV | XLSX | XLS | PDF | JSON.
    document_type     : Broad category e.g. "OTHER", "BANK_STATEMENT", "INVOICE".
    source            : Who provided the file, e.g. "USER".
    owner_id          : String representation of the owning user's MongoDB _id.

    Status lifecycle
    ----------------
    UPLOADED  → file saved, metadata stored, no extraction yet
    PENDING   → extraction queued / in progress
    PROCESSED → extraction complete, transactions available
    FAILED    → extraction or validation error
    """
    return {
        "filename": filename,
        "original_filename": original_filename or filename,
        "file_type": file_type,
        "document_type": document_type,
        "source": source,
        "owner_id": owner_id,
        "status": "UPLOADED",
        "uploaded_at": datetime.now(timezone.utc),
    }
