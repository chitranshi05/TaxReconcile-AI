"""
app/api/documents.py

Document management endpoints:

  POST   /api/documents/upload          — upload a file, persist metadata
  GET    /api/documents/                — list caller's documents
  GET    /api/documents/{id}            — get one document's metadata
  GET    /api/documents/{id}/inspect    — preview columns + validate sample rows
  DELETE /api/documents/{id}            — delete metadata and the stored file

Security notes
--------------
- Every route requires a valid JWT (get_current_user dependency).
- Ownership is checked on every per-document operation: a USER can only
  touch their own documents; an ADMIN can touch any document.
- Files are stored with a UUID prefix so two uploads of "report.csv" from
  different users (or the same user at different times) never collide.
- File size is rejected before the file is written to disk.
- Path traversal is prevented by using Path(file.filename).name (basename only).
"""

import uuid
import logging
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pandas as pd
from bson import ObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile
from app.services.audit_service import log_audit_event

from app.config import settings
from app.database.mongodb import get_database
from app.file_formats import (
    SUPPORTED_FILE_TYPES,
    SUPPORTED_FILE_TYPE_LABELS,
    SUPPORTED_PIPELINE_FILE_TYPES,
)
from app.models.document import create_document
from app.schemas.document import DocumentMetadataResponse
from app.services.auth_dependencies import get_current_user
from app.services.processing_pipeline import (
    PIPELINE_MESSAGES,
    PIPELINE_PROGRESS,
    run_document_pipeline,
)
from app.services.ingestion.column_mapper import detect_columns
from app.services.ingestion.data_validator import validate_transactions
from app.services.ingestion.inspector import inspect_file
from app.services.ingestion.csv_processor import process_csv_file
from app.services.ingestion.excel_processor import process_excel_file
from app.services.ingestion.json_processor import process_json_file
from app.services.ingestion.transaction_saver import save_valid_transactions
from app.services.ingestion.duplicate_detector import detect_duplicates
from app.services.ingestion.anomaly_detector import detect_anomalies
from app.services.ingestion.entity_normalizer import normalize_transaction_entity
from app.services.ingestion.transaction_classifier import (
    classify_transaction,
    classify_transactions,
    summarize_classification,
)
from app.schemas.classification import (
    ClassifyTransactionRequest,
    TransactionClassificationResponse,
    ClassifyBatchRequest,
    DocumentClassificationResponse,
)
from app.schemas.entity_normalization import (
    NormalizeDescriptionRequest,
    NormalizedEntityResponse,
    DocumentEntitiesResponse,
)


from app.services.reconciliation.semantic_matcher import (
    SemanticMatcher,
    compute_semantic_similarity,
    get_shared_concepts,
)
from app.schemas.semantic_matching import (
    SemanticSimilarityRequest,
    SemanticSimilarityResponse,
    SemanticBatchCompareRequest,
    SemanticBatchCompareResponse,
    SemanticCompareCandidate,
)


from app.services.analysis.missing_income_detector import detect_missing_income
from app.schemas.missing_income import (
    MissingIncomeRequest,
    MissingIncomeResponse,
    DocumentMissingIncomeResponse,
)


router = APIRouter(prefix="/api/documents", tags=["Documents"])
logger = logging.getLogger(__name__)

UPLOAD_DIR = Path(__file__).resolve().parents[2] / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
STAGED_UPLOAD_TTL = timedelta(hours=24)

ALLOWED_FILE_TYPES = SUPPORTED_FILE_TYPES
ALLOWED_DOCUMENT_TYPES = {"BANK_STATEMENT", "LEDGER", "FORM_26AS", "OTHER"}


def _get_owned_document(document_id: str, current_user: dict) -> dict:
    """
    Fetch a document by ID, enforcing ownership.

    - ADMIN users can access any document.
    - Regular users can only access their own documents.

    Raises 400 if the ID is not a valid ObjectId.
    Raises 404 if the document does not exist or does not belong to this user.
    """
    if not ObjectId.is_valid(document_id):
        raise HTTPException(status_code=400, detail="Invalid document ID.")

    db = get_database()
    query: dict = {"_id": ObjectId(document_id)}

    if current_user.get("role") != "ADMIN":
        query["owner_id"] = str(current_user["_id"])

    document = db.documents.find_one(query)

    if not document:
        raise HTTPException(status_code=404, detail="Document not found.")

    return document


def cleanup_expired_staged_documents(now: datetime | None = None) -> int:
    """Remove expired, unprocessed staged uploads and their stored files."""
    db = get_database()
    expired = db.documents.find(
        {"staged_expires_at": {"$lte": now or datetime.now(timezone.utc)}}
    )
    removed = 0
    for document in expired:
        claim_filter = {
            "_id": document["_id"],
            "staged_expires_at": {"$lte": now or datetime.now(timezone.utc)},
            "staged_cleanup_claim": {"$exists": False},
            "pipeline_state": {"$nin": ["QUEUED", "PROCESSING"]},
        }
        claimed = db.documents.update_one(
            claim_filter,
            {"$set": {"staged_cleanup_claim": True}},
        )
        if claimed.matched_count != 1:
            continue

        filename = document.get("filename")
        if filename:
            path = UPLOAD_DIR / Path(filename).name
            try:
                path.unlink(missing_ok=True)
            except OSError:
                logger.exception("Unable to remove expired staged upload %s", document.get("_id"))
                db.documents.update_one(
                    {"_id": document["_id"], "staged_cleanup_claim": True},
                    {"$unset": {"staged_cleanup_claim": ""}},
                )
                continue
        deleted = db.documents.delete_one(
            {"_id": document["_id"], "staged_cleanup_claim": True}
        )
        removed += deleted.deleted_count
    return removed


# ── Upload ────────────────────────────────────────────────────────────────────


@router.post("/upload", status_code=201)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    document_type: str = Query(
        default="OTHER",
        description="Document category: BANK_STATEMENT, LEDGER, FORM_26AS, or OTHER.",
    ),
    stage_for_review: bool = Query(
        default=False,
        description="Keep the upload staged for preview before processing.",
    ),
    auto_process: bool = Query(
        default=False,
        description="Automatically run the full analysis pipeline in the background after upload.",
    ),
    current_user: dict = Depends(get_current_user),
):
    """Upload a financial document and optionally queue automated pipeline processing."""
    normalized_doc_type = document_type.strip().upper() or "OTHER"
    if normalized_doc_type not in ALLOWED_DOCUMENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported document_type: {document_type}. Allowed: {', '.join(sorted(ALLOWED_DOCUMENT_TYPES))}",
        )
    if stage_for_review and auto_process:
        raise HTTPException(
            status_code=400,
            detail="A staged document cannot be processed automatically.",
        )
    if not file.filename:
        raise HTTPException(status_code=400, detail="No file selected.")

    safe_name = Path(file.filename).name
    extension = Path(safe_name).suffix.lower().lstrip(".")

    if extension not in ALLOWED_FILE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file type: .{extension}. "
            f"Allowed: {SUPPORTED_FILE_TYPE_LABELS}",
        )

    file_type = ALLOWED_FILE_TYPES[extension]
    stored_filename = f"{uuid.uuid4().hex}_{safe_name}"
    file_path = UPLOAD_DIR / stored_filename
    total_size = 0
    chunk_size = 1024 * 1024  # 1 MB per read

    try:
        # Stream the file to disk and enforce the size limit while reading.
        with file_path.open("wb") as destination:
            while True:
                chunk = await file.read(chunk_size)
                if not chunk:
                    break

                total_size += len(chunk)
                if total_size > settings.MAX_UPLOAD_BYTES:
                    max_mb = settings.MAX_UPLOAD_BYTES // (1024 * 1024)
                    raise HTTPException(
                        status_code=413,
                        detail=f"File exceeds the {max_mb} MB size limit.",
                    )

                destination.write(chunk)

        if total_size == 0:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is empty.",
            )

        document = create_document(
            filename=stored_filename,
            original_filename=safe_name,
            file_type=file_type,
            document_type=normalized_doc_type,
            source="USER",
            owner_id=str(current_user["_id"]),
        )
        if stage_for_review:
            document["staged_at"] = datetime.now(timezone.utc)
            document["staged_expires_at"] = datetime.now(timezone.utc) + STAGED_UPLOAD_TTL

        result = get_database().documents.insert_one(document)
        log_audit_event(
            action="DOCUMENT_UPLOADED",
            user_id=str(current_user["_id"]),
            resource_type="document",
            resource_id=str(result.inserted_id),
            details={
                "filename": safe_name,
                "file_type": file_type,
                "document_type": normalized_doc_type,
            },
        )

    except HTTPException:
        file_path.unlink(missing_ok=True)
        raise
    except Exception as exc:
        file_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=500,
            detail="Failed to save the uploaded document. Please try again.",
        ) from exc
    finally:
        await file.close()

    document_id = str(result.inserted_id)
    owner_id = str(current_user["_id"])

    pipeline_supported = file_type in SUPPORTED_PIPELINE_FILE_TYPES
    if auto_process and pipeline_supported:
        get_database().documents.update_one(
            {"_id": result.inserted_id},
            {
                "$set": {
                    "pipeline_status": "QUEUED",
                    "pipeline_state": "QUEUED",
                    "pipeline_stage": "QUEUED",
                    "pipeline_progress": PIPELINE_PROGRESS["QUEUED"],
                    "pipeline_message": PIPELINE_MESSAGES["QUEUED"],
                    "pipeline_job_id": f"job_{document_id}",
                    "pipeline_failed_stage": None,
                    "pipeline_status_updated_at": datetime.now(timezone.utc),
                }
            },
        )
        background_tasks.add_task(
            run_document_pipeline,
            document_id,
            owner_id,
            None,
            "2025-26",
            str(file_path),
        )
        return {
            "message": "Document uploaded. Processing started in the background.",
            "document_id": document_id,
            "job_id": f"job_{document_id}",
            "filename": safe_name,
            "file_type": file_type,
            "document_type": normalized_doc_type,
            "status": document["status"],
            "pipeline_status": "QUEUED",
        }

    return {
        "message": "Document uploaded successfully.",
        "document_id": document_id,
        "filename": safe_name,
        "file_type": file_type,
        "document_type": normalized_doc_type,
        "status": document["status"],
        "pipeline_status": "UPLOADED" if pipeline_supported else "N/A",
    }



# ── List ──────────────────────────────────────────────────────────────────────

@router.get("/", response_model=list[DocumentMetadataResponse])
def list_documents(
    current_user: dict = Depends(get_current_user),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
):
    """
    Return the calling user's documents, newest first.

    ADMIN users see all documents across all users.
    Supports basic pagination via skip / limit query parameters.
    """
    db = get_database()

    query: dict = {}
    if current_user.get("role") != "ADMIN":
        query["owner_id"] = str(current_user["_id"])

    cursor = (
        db.documents.find(query)
        .sort("uploaded_at", -1)
        .skip(skip)
        .limit(limit)
    )

    return [_serialize_document(doc) for doc in cursor]


@router.get("/summary")
def get_ledger_summary(
    current_user: dict = Depends(get_current_user),
):
    """Return authoritative document and stored-transaction counts for the caller."""
    db = get_database()
    document_query: dict = {}
    transaction_query: dict = {}
    if current_user.get("role") != "ADMIN":
        owner_id = str(current_user["_id"])
        document_query["owner_id"] = owner_id
        transaction_query["owner_id"] = owner_id

    processed_query = {**document_query, "status": "PROCESSED"}
    return {
        "total_documents": db.documents.count_documents(document_query),
        "processed_documents": db.documents.count_documents(processed_query),
        "total_transactions": db.transactions.count_documents(transaction_query),
    }


# ── Get one ───────────────────────────────────────────────────────────────────

@router.get("/{document_id}", response_model=DocumentMetadataResponse)
def get_document(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Return metadata for a single document (ownership enforced)."""
    document = _get_owned_document(document_id, current_user)
    return _serialize_document(document)


@router.get("/{document_id}/status")
def get_document_status(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Return detailed processing and pipeline progress status for a document."""
    document = _get_owned_document(document_id, current_user)
    pipeline_status = document.get("pipeline_status") or document.get("status", "UPLOADED")
    progress = document.get("pipeline_progress")
    if progress is None:
        progress = 100 if pipeline_status in {"PROCESSED", "PIPELINE_COMPLETE"} else PIPELINE_PROGRESS.get(pipeline_status, 0)

    updated_at = document.get("pipeline_status_updated_at") or document.get("status_updated_at") or document.get("updated_at")
    return {
        "document_id": document_id,
        "job_id": document.get("pipeline_job_id") or f"job_{document_id}",
        "status": document.get("status", "UPLOADED"),
        "pipeline_status": pipeline_status,
        "pipeline_state": document.get("pipeline_state"),
        "pipeline_failed_stage": document.get("pipeline_failed_stage"),
        "progress": progress,
        "message": document.get("pipeline_message") or PIPELINE_MESSAGES.get(pipeline_status, pipeline_status),
        "reconciliation_id": document.get("reconciliation_id"),
        "has_results": bool(document.get("pipeline_results")),
        "error": document.get("pipeline_error"),
        "updated_at": updated_at.isoformat() if updated_at and hasattr(updated_at, "isoformat") else updated_at,
    }


# ── Inspect ───────────────────────────────────────────────────────────────────

@router.get("/{document_id}/inspect")
def inspect_document(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Preview the column structure and validate sample rows of a document.

    Returns sheet names, column list, detected column mapping (e.g. which
    column is the "date", "amount", etc.), and validation results for up to
    the first 20 rows.

    CSV, XLSX, and JSON files can be previewed before processing.
    """
    document = _get_owned_document(document_id, current_user)

    file_path = UPLOAD_DIR / document["filename"]

    try:
        sheets = inspect_file(str(file_path))

        for sheet in sheets:
            sheet["column_mapping"] = detect_columns(sheet["columns"])
            dataframe = pd.DataFrame(sheet["sample"])

            sheet["validation_note"] = (
                "Validation uses the sample rows only. "
                "Full-file validation runs during extraction."
            )

            if not dataframe.empty:
                sheet["validation"] = validate_transactions(
                    dataframe, sheet["column_mapping"]
                )
            else:
                sheet["validation"] = {
                    "valid": False,
                    "total_rows": 0,
                    "valid_rows": 0,
                    "invalid_rows": 0,
                    "errors": [
                        {"row": None, "field": None, "message": "No sample rows available."}
                    ],
                    "warnings": [],
                }
        log_audit_event(
            action="DOCUMENT_INSPECTED",
            user_id=str(current_user["_id"]),
            resource_type="document",
            resource_id=document_id,
            details={
                "filename": document["original_filename"],
                "file_type": document["file_type"],
            },
        )

        return {
            "document_id": document_id,
            "filename": document["original_filename"],
            "file_type": document["file_type"],
            "sheets": sheets,
        }


    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="Document file not found on server. It may have been deleted.",
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Unable to inspect document: {exc}",
        )


# ── Delete ────────────────────────────────────────────────────────────────────


@router.delete("/{document_id}", status_code=200)
def delete_document(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Delete a document and record the action in the audit log."""
    document = _get_owned_document(document_id, current_user)

    file_path = UPLOAD_DIR / document["filename"]
    if file_path.exists():
        file_path.unlink()

    db = get_database()
    db.documents.delete_one({"_id": ObjectId(document_id)})

    log_audit_event(
        action="DOCUMENT_DELETED",
        user_id=str(current_user["_id"]),
        resource_type="document",
        resource_id=document_id,
        details={
            "filename": document.get("original_filename", document["filename"]),
        },
    )

    return {
        "message": "Document deleted successfully.",
        "document_id": document_id,
    }


@router.post("/{document_id}/process")
def process_document(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    database = get_database()

    if not ObjectId.is_valid(document_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid document ID.",
        )

    query = {"_id": ObjectId(document_id)}

    if current_user.get("role") != "ADMIN":
        query["owner_id"] = str(current_user["_id"])

    document = database.documents.find_one(query)

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    if document.get("file_type") not in SUPPORTED_PIPELINE_FILE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Processing currently supports {SUPPORTED_FILE_TYPE_LABELS} files only.",
        )

    owner_id = document.get("owner_id")

    if not owner_id:
        raise HTTPException(
            status_code=500,
            detail="Document has no owner_id.",
        )

    current_status = document.get("status", "UPLOADED")
    if (
        not isinstance(current_status, str)
        or current_status.strip().upper() not in {"UPLOADED", "FAILED"}
    ):
        raise HTTPException(
            status_code=409,
            detail="Document is already being processed or has already been processed.",
        )

    failed_retry = current_status.strip().upper() == "FAILED"
    transaction_query = {"document_id": document_id, "owner_id": owner_id}
    if not failed_retry and database.transactions.find_one(transaction_query):
        raise HTTPException(
            status_code=409,
            detail="Transactions have already been saved for this document.",
        )

    status_query = {"_id": ObjectId(document_id)}
    status_query["pipeline_state"] = {"$nin": ["QUEUED", "PROCESSING"]}
    status_query["staged_cleanup_claim"] = {"$exists": False}
    if "status" in document:
        status_query["status"] = document["status"]
    else:
        status_query["status"] = {"$exists": False}

    claim_result = database.documents.update_one(
        status_query,
        {
            "$set": {
                "status": "PENDING",
                "status_updated_at": datetime.now(timezone.utc),
            },
            "$unset": {"staged_at": "", "staged_expires_at": ""},
        },
    )
    if claim_result.matched_count != 1:
        raise HTTPException(
            status_code=409,
            detail="Document is already being processed or has already been processed.",
        )

    def mark_processing_failed() -> None:
        failed_result = database.documents.update_one(
            {"_id": ObjectId(document_id), "status": "PENDING"},
            {
                "$set": {
                    "status": "FAILED",
                    "status_updated_at": datetime.now(timezone.utc),
                }
            },
        )
        if failed_result.matched_count != 1:
            raise RuntimeError("Document status could not be marked as FAILED.")

    if failed_retry:
        try:
            database.transactions.delete_many(transaction_query)
        except Exception as error:
            try:
                mark_processing_failed()
            except Exception as status_error:
                raise HTTPException(
                    status_code=500,
                    detail=(
                        "Failed to clean up transactions from the previous "
                        f"processing attempt: {error}. "
                        f"Failed to mark document as FAILED: {status_error}"
                    ),
                ) from status_error
            raise HTTPException(
                status_code=500,
                detail=(
                    "Failed to clean up transactions from the previous "
                    f"processing attempt: {error}"
                ),
            ) from error
        log_audit_event(
            action="DOCUMENT_PROCESSING_RETRIED",
            user_id=str(current_user["_id"]),
            resource_type="document",
            resource_id=document_id,
        )

    file_path = UPLOAD_DIR / document["filename"]
    try:
        processor = {
            "CSV": process_csv_file,
            "XLSX": process_excel_file,
            "JSON": process_json_file,
        }[document["file_type"]]
        result = processor(str(file_path))
    except ValueError as error:
        try:
            mark_processing_failed()
        except Exception as status_error:
            raise HTTPException(
                status_code=500,
                detail=(
                    f"Failed to process document: {error}. "
                    f"Failed to mark document as FAILED: {status_error}"
                ),
            ) from status_error
        log_audit_event(
            action="DOCUMENT_PROCESSING_FAILED",
            user_id=str(current_user["_id"]),
            resource_type="document",
            resource_id=document_id,
            details={"error": str(error)},
        )
        raise HTTPException(
            status_code=400,
            detail=str(error),
        ) from error
    except Exception as error:
        try:
            mark_processing_failed()
        except Exception as status_error:
            raise HTTPException(
                status_code=500,
                detail=(
                    f"Failed to process document: {error}. "
                    f"Failed to mark document as FAILED: {status_error}"
                ),
            ) from status_error
        log_audit_event(
            action="DOCUMENT_PROCESSING_FAILED",
            user_id=str(current_user["_id"]),
            resource_type="document",
            resource_id=document_id,
            details={"error": str(error)},
        )
        raise HTTPException(
            status_code=500,
            detail=f"Failed to process document: {error}",
        ) from error

    try:
        saved_count = save_valid_transactions(
            document_id=document_id,
            owner_id=owner_id,
            transactions=result["transactions"],
        )

        status_result = database.documents.update_one(
            {"_id": ObjectId(document_id), "status": "PENDING"},
            {
                "$set": {
                    "status": "PROCESSED",
                    "transaction_count": saved_count,
                    "invalid_row_count": result["invalid_rows"],
                    "processing_errors": result["errors"],
                    "processed_at": datetime.now(timezone.utc),
                    "status_updated_at": datetime.now(timezone.utc),
                }
            },
        )
        if status_result.matched_count != 1:
            raise RuntimeError("Document status could not be updated to PROCESSED.")
    except Exception as error:
        rollback_error = None
        try:
            database.transactions.delete_many(
                {
                    "document_id": document_id,
                    "owner_id": owner_id,
                }
            )
        except Exception as delete_error:
            rollback_error = delete_error

        status_error = None
        try:
            mark_processing_failed()
        except Exception as update_error:
            status_error = update_error

        detail = f"Failed to save processed transactions: {error}"
        if rollback_error is not None:
            detail += f". Rollback of saved transactions also failed: {rollback_error}"
        if status_error is not None:
            detail += f". Failed to mark document as FAILED: {status_error}"
        log_audit_event(
            action="DOCUMENT_PROCESSING_FAILED",
            user_id=str(current_user["_id"]),
            resource_type="document",
            resource_id=document_id,
            details={"error": detail},
        )
        raise HTTPException(
            status_code=500,
            detail=detail,
        ) from error

    log_audit_event(
        action="DOCUMENT_PROCESSED",
        user_id=str(current_user["_id"]),
        resource_type="document",
        resource_id=document_id,
        details={"saved_transactions": saved_count},
    )

    return {
        "message": "CSV processing completed.",
        "document_id": document_id,
        "total_rows": result["total_rows"],
        "valid_rows": result["valid_rows"],
        "invalid_rows": result["invalid_rows"],
        "saved_transactions": saved_count,
        "column_mapping": result["column_mapping"],
        "errors": result["errors"],
    }


@router.get("/{document_id}/transactions")
def get_document_transactions(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    database = get_database()

    if not ObjectId.is_valid(document_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid document ID.",
        )

    query = {"_id": ObjectId(document_id)}

    # Users can only access their own documents.
    # Admins can access documents across users.
    if current_user.get("role") != "ADMIN":
        query["owner_id"] = str(current_user["_id"])

    document = database.documents.find_one(query)

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    transactions = list(
        database.transactions.find(
            {
                "document_id": document_id,
                "owner_id": document.get("owner_id"),
            },
            {"_id": 0},
        ).sort("transaction_date", 1)
    )

    # Convert MongoDB datetimes to JSON-friendly strings.
    for transaction in transactions:
        transaction_date = transaction.get("transaction_date")
        if transaction_date is not None:
            transaction["transaction_date"] = (
                transaction_date.isoformat()
            )

        created_at = transaction.get("created_at")
        if created_at is not None:
            transaction["created_at"] = created_at.isoformat()

    return {
        "document_id": document_id,
        "filename": document["filename"],
        "transaction_count": len(transactions),
        "transactions": transactions,
        "invalid_row_count": document.get("invalid_row_count", 0),
        "processing_errors": document.get("processing_errors", []),
    }


@router.get("/{document_id}/duplicates")
def get_document_duplicates(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Retrieve stored transactions for a document and identify duplicate candidates.
    Flags matching date, normalized description, and amount/debit/credit for review.
    """
    database = get_database()

    if not ObjectId.is_valid(document_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid document ID.",
        )

    query = {"_id": ObjectId(document_id)}

    if current_user.get("role") != "ADMIN":
        query["owner_id"] = str(current_user["_id"])

    document = database.documents.find_one(query)

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    transactions = list(
        database.transactions.find(
            {
                "document_id": document_id,
                "owner_id": document.get("owner_id"),
            },
            {"_id": 0},
        ).sort("transaction_date", 1)
    )

    duplicate_result = detect_duplicates(transactions)

    # Convert datetimes to ISO strings for JSON response
    for transaction in duplicate_result["flagged_transactions"]:
        transaction_date = transaction.get("transaction_date")
        if transaction_date is not None and hasattr(transaction_date, "isoformat"):
            transaction["transaction_date"] = transaction_date.isoformat()

        created_at = transaction.get("created_at")
        if created_at is not None and hasattr(created_at, "isoformat"):
            transaction["created_at"] = created_at.isoformat()

    return {
        "document_id": document_id,
        "filename": document["filename"],
        "total_transactions": duplicate_result["total_transactions"],
        "unique_count": duplicate_result["unique_count"],
        "original_count": duplicate_result["original_count"],
        "duplicate_count": duplicate_result["duplicate_count"],
        "duplicate_groups_count": duplicate_result["duplicate_groups_count"],
        "duplicates": duplicate_result["duplicates"],
        "duplicate_groups": duplicate_result["duplicate_groups"],
        "flagged_transactions": duplicate_result["flagged_transactions"],
    }




# ── Helpers ───────────────────────────────────────────────────────────────────

def _serialize_document(doc: dict) -> dict:
    """
    Convert a raw MongoDB document dict into the shape expected by
    DocumentMetadataResponse (string IDs, ISO datetime strings).
    """
    return {
        "id": str(doc["_id"]),
        "filename": doc.get("original_filename", doc["filename"]),
        "file_type": doc["file_type"],
        "document_type": doc.get("document_type", "OTHER"),
        "status": doc.get("status", "UPLOADED"),
        "owner_id": doc.get("owner_id", ""),
        "uploaded_at": doc.get("uploaded_at", "").isoformat()
        if doc.get("uploaded_at")
        else None,
        "transaction_count": doc.get("transaction_count", 0),
        "pipeline_status": doc.get("pipeline_status"),
        "pipeline_progress": doc.get("pipeline_progress"),
        "reconciliation_id": doc.get("reconciliation_id"),
    }
@router.get("/{document_id}/anomalies")
def get_document_anomalies(
    document_id: str,
    iqr_multiplier: float = 1.5,
    min_samples_for_iqr: int = 4,
    frequency_threshold: int = 10,
    round_amount_min: float = 5000.0,
    round_amount_min_occurrences: int = 2,
    separate_debit_credit: bool = True,
    current_user: dict = Depends(get_current_user),
):
    """
    Retrieve stored transactions for a document and run anomaly detection.
    Identifies statistical outliers (IQR), unusual debits/credits, repeated
    round sums, and high-frequency transaction bursts for tax review.
    """
    database = get_database()

    if not ObjectId.is_valid(document_id):
        raise HTTPException(
            status_code=400,
            detail="Invalid document ID.",
        )

    query = {"_id": ObjectId(document_id)}

    if current_user.get("role") != "ADMIN":
        query["owner_id"] = str(current_user["_id"])

    document = database.documents.find_one(query)

    if not document:
        raise HTTPException(
            status_code=404,
            detail="Document not found.",
        )

    transactions = list(
        database.transactions.find(
            {
                "document_id": document_id,
                "owner_id": document.get("owner_id"),
            },
            {"_id": 0},
        ).sort("transaction_date", 1)
    )

    result = detect_anomalies(
        transactions=transactions,
        iqr_multiplier=iqr_multiplier,
        min_samples_for_iqr=min_samples_for_iqr,
        frequency_threshold=frequency_threshold,
        round_amount_min=round_amount_min,
        round_amount_min_occurrences=round_amount_min_occurrences,
        separate_debit_credit=separate_debit_credit,
    )

    # Convert datetimes to ISO strings for JSON output
    for tx in result["flagged_transactions"]:
        tx_date = tx.get("transaction_date")
        if tx_date is not None and hasattr(tx_date, "isoformat"):
            tx["transaction_date"] = tx_date.isoformat()

        created_at = tx.get("created_at")
        if created_at is not None and hasattr(created_at, "isoformat"):
            tx["created_at"] = created_at.isoformat()

    return {
        "document_id": document_id,
        "filename": document["filename"],
        "total_transactions": result["total_transactions"],
        "anomalous_transactions_count": result["anomalous_transactions_count"],
        "normal_transactions_count": result["normal_transactions_count"],
        "anomaly_rate": result["anomaly_rate"],
        "flag_counts": result["flag_counts"],
        "statistics": result["statistics"],
        "anomalies": result["anomalies"],
        "flagged_transactions": result["flagged_transactions"],
        "notes": result["notes"],
        "disclaimer": result["disclaimer"],
    }


@router.post("/normalize-description", response_model=NormalizedEntityResponse)
def normalize_description_endpoint(
    request: NormalizeDescriptionRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Normalize an ad-hoc transaction description.
    Strips banking gateway prefixes, reference numbers, card masks, and VPA handles,
    detects payment channel, and maps to canonical counterparty/merchant entities.
    """
    return normalize_transaction_entity(request.description)


@router.get("/{document_id}/entities", response_model=DocumentEntitiesResponse)
def get_document_entities(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Extract and normalize counterparty entities for all transactions in an uploaded document.
    """
    document = _get_owned_document(document_id, current_user)
    db = get_database()

    transactions = list(
        db.transactions.find(
            {
                "document_id": document_id,
                "owner_id": document.get("owner_id"),
            },
            {"description": 1, "_id": 0},
        ).sort("transaction_date", 1)
    )

    normalized_entities = [
        normalize_transaction_entity(tx.get("description", ""))
        for tx in transactions
    ]

    return {
        "document_id": document_id,
        "transaction_count": len(normalized_entities),
        "entities": normalized_entities,
    }


@router.post("/classify-transaction", response_model=TransactionClassificationResponse)
def classify_single_transaction_endpoint(
    request: ClassifyTransactionRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Categorize a transaction into financial categories, sub-categories, and statutory tax heads.
    """
    return classify_transaction(request.model_dump())


@router.post("/classify-batch")
def classify_batch_endpoint(
    request: ClassifyBatchRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Classify a batch of transactions and return enriched items alongside summary P&L and tax head metrics.
    """
    items = [t.model_dump() for t in request.transactions]
    classified = classify_transactions(items)
    summary = summarize_classification(classified)
    return {
        "summary": summary,
        "classified_transactions": classified,
    }


@router.get("/{document_id}/classification", response_model=DocumentClassificationResponse)
def get_document_classification(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """
    Classify all transactions in an uploaded document and generate financial category and tax head summaries.
    """
    document = _get_owned_document(document_id, current_user)
    db = get_database()

    transactions = list(
        db.transactions.find(
            {
                "document_id": document_id,
                "owner_id": document.get("owner_id"),
            },
            {"_id": 0},
        ).sort("transaction_date", 1)
    )

    for tx in transactions:
        tx_date = tx.get("transaction_date")
        if tx_date is not None and hasattr(tx_date, "isoformat"):
            tx["transaction_date"] = tx_date.isoformat()
        created_at = tx.get("created_at")
        if created_at is not None and hasattr(created_at, "isoformat"):
            tx["created_at"] = created_at.isoformat()

    classified = classify_transactions(transactions)
    summary = summarize_classification(classified)

    return {
        "document_id": document_id,
        "summary": summary,
        "classified_transactions": classified,
    }

@router.post("/semantic-similarity", response_model=SemanticSimilarityResponse)
def compute_semantic_similarity_endpoint(
    request: SemanticSimilarityRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Compute domain-aware semantic similarity score between two transaction descriptions.
    """
    matcher = SemanticMatcher(semantic_threshold=request.semantic_threshold)
    score = matcher.compute_similarity(request.text1, request.text2)
    concepts = matcher.extract_matched_concepts(request.text1, request.text2)
    return SemanticSimilarityResponse(
        text1=request.text1,
        text2=request.text2,
        similarity_score=score,
        is_match=score >= request.semantic_threshold,
        matched_concepts=concepts,
        method="TF-IDF + Domain Synonyms",
    )


@router.post("/semantic-compare", response_model=SemanticBatchCompareResponse)
def compare_semantic_batch_endpoint(
    request: SemanticBatchCompareRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Compare a reference transaction narration against a list of candidate narrations
    and rank by semantic similarity.
    """
    matcher = SemanticMatcher(semantic_threshold=request.semantic_threshold)
    raw_results = matcher.compare_pairwise(request.reference_text, request.candidates)
    matches_count = sum(1 for r in raw_results if r["is_match"])

    candidates_list = [
        SemanticCompareCandidate(
            candidate=r["candidate"],
            similarity_score=r["similarity_score"],
            is_match=r["is_match"],
            matched_concepts=r["matched_concepts"],
        )
        for r in raw_results
    ]

    return SemanticBatchCompareResponse(
        reference_text=request.reference_text,
        candidates_count=len(request.candidates),
        matches_count=matches_count,
        results=candidates_list,
    )

@router.post("/detect-missing-income", response_model=MissingIncomeResponse)
def detect_missing_income_endpoint(
    request: MissingIncomeRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Analyze a batch of transactions to identify missing periodic income,
    underpayment drops, and uncollected accrued income.
    """
    result = detect_missing_income(
        bank_transactions=request.transactions,
        ledger_transactions=request.ledger_transactions,
        as_of_date=request.as_of_date,
        underpayment_ratio_threshold=request.underpayment_ratio_threshold,
        uncollected_tolerance_days=request.uncollected_tolerance_days,
    )
    return result


@router.get("/{document_id}/missing-income", response_model=DocumentMissingIncomeResponse)
def get_document_missing_income_endpoint(
    document_id: str,
    as_of_date: str | None = None,
    underpayment_ratio_threshold: float = 0.70,
    current_user: dict = Depends(get_current_user),
):
    """
    Detect recurring income streams and missing income gaps in an uploaded bank document.
    """
    document = _get_owned_document(document_id, current_user)
    db = get_database()

    transactions = list(
        db.transactions.find(
            {
                "document_id": document_id,
                "owner_id": document.get("owner_id"),
            },
            {"_id": 0},
        ).sort("transaction_date", 1)
    )

    for tx in transactions:
        tx_date = tx.get("transaction_date")
        if tx_date is not None and hasattr(tx_date, "isoformat"):
            tx["transaction_date"] = tx_date.isoformat()

    result = detect_missing_income(
        bank_transactions=transactions,
        as_of_date=as_of_date,
        underpayment_ratio_threshold=underpayment_ratio_threshold,
    )

    return {
        "document_id": document_id,
        "summary": result["summary"],
        "recurring_streams": result["recurring_streams"],
        "findings": result["findings"],
    }

