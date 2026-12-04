"""
app/api/pipeline.py

API endpoints for triggering and polling the automated document processing pipeline:

  POST /api/pipeline/trigger                 — trigger pipeline for an uploaded document
  GET  /api/pipeline/{job_id}/status         — poll current stage & progress
  GET  /api/pipeline/{job_id}/results        — fetch consolidated pipeline results
  GET  /api/pipeline/document/{document_id}  — fetch pipeline state & results for a document
"""

from __future__ import annotations

from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field

from app.api.documents import _get_owned_document
from app.database.mongodb import get_database
from app.file_formats import SUPPORTED_FILE_TYPE_LABELS, SUPPORTED_PIPELINE_FILE_TYPES
from app.services.auth_dependencies import get_current_user
from app.services.processing_pipeline import (
    PIPELINE_MESSAGES,
    PIPELINE_PROGRESS,
    run_document_pipeline,
)

router = APIRouter(prefix="/api/pipeline", tags=["Processing Pipeline"])


class PipelineTriggerRequest(BaseModel):
    document_id: str = Field(..., description="Target document ID")
    paired_document_id: str | None = Field(
        default=None,
        description="Optional ledger/bank partner document ID for cross-document reconciliation",
    )
    financial_year: str = Field(default="2025-26", description="Indian Financial Year (e.g. 2024-25, 2025-26)")
    run_in_background: bool = Field(
        default=True,
        description="Run asynchronously via FastAPI BackgroundTasks (True) or block until finished (False)",
    )


def _extract_document_id(job_id_or_doc_id: str) -> str:
    if job_id_or_doc_id.startswith("job_"):
        return job_id_or_doc_id[4:]
    return job_id_or_doc_id


def _build_status_payload(document: dict) -> dict:
    document_id = str(document["_id"])
    stage = document.get("pipeline_status") or document.get("status", "UPLOADED")
    progress = document.get("pipeline_progress")
    if progress is None:
        progress = 100 if stage in {"PROCESSED", "PIPELINE_COMPLETE"} else PIPELINE_PROGRESS.get(stage, 0)

    updated_at = (
        document.get("pipeline_status_updated_at")
        or document.get("status_updated_at")
        or document.get("updated_at")
    )

    return {
        "job_id": document.get("pipeline_job_id") or f"job_{document_id}",
        "document_id": document_id,
        "stage": stage,
        "state": document.get("pipeline_state"),
        "failed_stage": document.get("pipeline_failed_stage"),
        "progress": progress,
        "message": document.get("pipeline_message") or PIPELINE_MESSAGES.get(stage, stage),
        "error": document.get("pipeline_error"),
        "updated_at": updated_at.isoformat() if updated_at and hasattr(updated_at, "isoformat") else updated_at,
    }


@router.post("/trigger", status_code=200)
def trigger_processing_pipeline(
    request: PipelineTriggerRequest,
    background_tasks: BackgroundTasks,
    current_user: dict = Depends(get_current_user),
):
    """
    Trigger the automated multi-stage processing pipeline for an owned document.
    Supports background execution (returns QUEUED immediately) or synchronous execution.
    """
    document = _get_owned_document(request.document_id, current_user)
    if document.get("file_type") not in SUPPORTED_PIPELINE_FILE_TYPES:
        raise HTTPException(
            status_code=400,
            detail=f"Pipeline processing currently supports {SUPPORTED_FILE_TYPE_LABELS} files only.",
        )

    if request.paired_document_id:
        if request.paired_document_id == request.document_id:
            raise HTTPException(status_code=400, detail="paired_document_id cannot equal document_id.")
        _get_owned_document(request.paired_document_id, current_user)

    owner_id = document.get("owner_id") or str(current_user["_id"])
    job_id = f"job_{request.document_id}"

    claim_result = get_database().documents.update_one(
        {
            "_id": ObjectId(request.document_id),
            "pipeline_state": {"$nin": ["QUEUED", "PROCESSING"]},
            "status": {"$ne": "PENDING"},
            "staged_cleanup_claim": {"$exists": False},
        },
        {
            "$set": {
                "pipeline_status": "QUEUED",
                "pipeline_state": "QUEUED",
                "pipeline_stage": "QUEUED",
                "pipeline_progress": PIPELINE_PROGRESS["QUEUED"],
                "pipeline_message": PIPELINE_MESSAGES["QUEUED"],
                "pipeline_job_id": job_id,
                "pipeline_error": None,
                "pipeline_failed_stage": None,
                "pipeline_status_updated_at": datetime.now(timezone.utc),
            },
            "$unset": {
                "staged_at": "",
                "staged_expires_at": "",
                "pipeline_results": "",
                "pipeline_completed_at": "",
            },
        },
    )
    if claim_result.matched_count != 1:
        raise HTTPException(
            status_code=409,
            detail="This document already has a queued or running pipeline job.",
        )

    if request.run_in_background:
        background_tasks.add_task(
            run_document_pipeline,
            request.document_id,
            owner_id,
            request.paired_document_id,
            request.financial_year,
        )
        return {
            "message": "Processing pipeline queued in background.",
            "job_id": job_id,
            "document_id": request.document_id,
            "stage": "QUEUED",
            "progress": PIPELINE_PROGRESS["QUEUED"],
            "results": None,
        }

    outcome = run_document_pipeline(
        document_id=request.document_id,
        owner_id=owner_id,
        paired_document_id=request.paired_document_id,
        financial_year=request.financial_year,
    )
    if outcome.get("status") == "PIPELINE_FAILED":
        raise HTTPException(status_code=400, detail=outcome.get("error", "Pipeline failed."))

    return {
        "message": "Pipeline completed successfully.",
        "job_id": job_id,
        "document_id": request.document_id,
        "stage": "PIPELINE_COMPLETE",
        "progress": 100,
        "results": outcome.get("results"),
    }


@router.get("/{job_id}/status", status_code=200)
def get_pipeline_status(
    job_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Poll the live stage and progress percentage of a pipeline job."""
    document_id = _extract_document_id(job_id)
    document = _get_owned_document(document_id, current_user)
    return _build_status_payload(document)


def _normalize_pipeline_results(results: dict | None, document_id: str) -> dict | None:
    """Ensure legacy stored pipeline_results always include a safe `scores` block."""
    if not results:
        return None
    normalized = dict(results)
    if "scores" not in normalized or not isinstance(normalized.get("scores"), dict):
        tax_val = normalized.get("tax_validation") or {}
        recon = normalized.get("reconciliation") or {}
        recon_summary = recon.get("summary") or {}
        anom = normalized.get("anomalies") or {}
        risk = normalized.get("risk_scoring") or {}
        normalized["scores"] = {
            "confidence_score": recon.get("average_match_confidence_pct", 100.0),
            "reconciliation_rate": recon_summary.get("reconciliation_rate", 0.0),
            "tax_readiness_score": tax_val.get("tax_readiness_score", 100.0),
            "anomaly_risk_score": min(100.0, round(float(anom.get("anomaly_rate", 0.0)) * 100.0, 1)),
            "overall_risk_score": risk.get("run_risk_score") or risk.get("average_transaction_risk_score") or 0.0,
            "health_grade": risk.get("run_health_grade"),
        }
    normalized.setdefault("document_id", document_id)
    normalized.setdefault("job_id", f"job_{document_id}")
    return normalized


@router.get("/{job_id}/results", status_code=200)
def get_pipeline_results(
    job_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Retrieve the consolidated pipeline outputs once processing completes."""
    document_id = _extract_document_id(job_id)
    document = _get_owned_document(document_id, current_user)
    payload = _build_status_payload(document)

    results = _normalize_pipeline_results(document.get("pipeline_results"), document_id)
    if not results:
        raise HTTPException(
            status_code=409,
            detail=f"Pipeline results are not available yet (current stage: {payload['stage']}).",
        )

    return {
        "job_id": payload["job_id"],
        "document_id": document_id,
        "stage": payload["stage"],
        "state": payload["state"],
        "failed_stage": payload["failed_stage"],
        "progress": payload["progress"],
        "results": results,
    }


@router.get("/document/{document_id}", status_code=200)
def get_document_pipeline(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Retrieve the latest pipeline status and results (if ready) for a document."""
    document = _get_owned_document(document_id, current_user)
    payload = _build_status_payload(document)
    return {
        "job_id": payload["job_id"],
        "document_id": document_id,
        "stage": payload["stage"],
        "state": payload["state"],
        "failed_stage": payload["failed_stage"],
        "progress": payload["progress"],
        "message": payload["message"],
        "error": payload["error"],
        "updated_at": payload["updated_at"],
        "results": _normalize_pipeline_results(document.get("pipeline_results"), document_id),
    }
