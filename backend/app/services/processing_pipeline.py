"""
app/services/processing_pipeline.py

Central Pipeline Orchestrator for Tax-Reconcile AI.

Automatically runs all processing services in the correct order after a
document is uploaded or when triggered via /api/pipeline/trigger.

Sequence
--------
1.  Retrieve document record from MongoDB.
2.  Extract transactions (CSV / XLSX / JSON).
3.  Normalize entity descriptions.
4.  Classify transactions (financial category + tax head).
5.  Save transactions (including normalized & classified metadata) to MongoDB.
6.  Run duplicate detection and exclude duplicate rows from reconciliation.
7.  Run statistical IQR anomaly detection.
8.  Run ML Isolation Forest anomaly detection.
9.  Run Indian tax rule validation.
10. If a reconciliation partner exists for the same owner, run reconciliation
    (with multi-factor match confidence scoring).
11. Run TDS discrepancy check when explicit TDS fields are present (never
    mislabeling plain bank/ledger rows as Form 26AS reconciliation).
12. Generate unified findings portfolio with remediation recommendations.
13. Calculate transaction-level and reconciliation run-level risk scores.
14. Persist all results and mark document PIPELINE_COMPLETE.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from bson import ObjectId

from app.config import settings
from app.database.mongodb import get_database
from app.file_formats import SUPPORTED_PIPELINE_FILE_TYPES
from app.services.audit_service import log_audit_event

# ── Ingestion ────────────────────────────────────────────────────────────────
from app.services.ingestion.csv_processor import process_csv_file
from app.services.ingestion.excel_processor import process_excel_file
from app.services.ingestion.json_processor import process_json_file
from app.services.ingestion.entity_normalizer import normalize_transaction_entity
from app.services.ingestion.transaction_classifier import (
    classify_transactions,
    summarize_classification,
)
from app.services.ingestion.transaction_saver import save_valid_transactions
from app.services.ingestion.duplicate_detector import detect_duplicates
from app.services.ingestion.anomaly_detector import detect_anomalies
from app.services.ingestion.isolation_forest_detector import run_isolation_forest

# ── Tax Validation ───────────────────────────────────────────────────────────
from app.services.tax_validation.tax_rule_engine import validate_tax_records
from app.services.tax_validation.tds_discrepancy_detector import run_advanced_tds_analysis

# ── Reconciliation ────────────────────────────────────────────────────────────
from app.services.reconciliation.reconciliation_engine import reconcile_transactions

# ── Analysis ──────────────────────────────────────────────────────────────────
from app.services.analysis.finding_generator import FindingGenerator
from app.services.analysis.risk_scorer import RiskScorer

logger = logging.getLogger(__name__)

DEFAULT_UPLOAD_DIR = settings.UPLOAD_DIR

PIPELINE_STATUSES = [
    "QUEUED",
    "EXTRACTING",
    "NORMALIZING",
    "CLASSIFYING",
    "SAVING_TRANSACTIONS",
    "DETECTING_DUPLICATES",
    "DETECTING_ANOMALIES",
    "ML_ANOMALY_DETECTION",
    "TAX_VALIDATION",
    "RECONCILING",
    "TDS_ANALYSIS",
    "GENERATING_FINDINGS",
    "SCORING_RISK",
    "PERSISTING_RESULTS",
    "PIPELINE_COMPLETE",
    "PIPELINE_FAILED",
]

PIPELINE_PROGRESS: dict[str, int] = {
    "UPLOADED": 0,
    "QUEUED": 5,
    "EXTRACTING": 15,
    "NORMALIZING": 25,
    "CLASSIFYING": 35,
    "SAVING_TRANSACTIONS": 45,
    "DETECTING_DUPLICATES": 55,
    "DETECTING_ANOMALIES": 62,
    "ML_ANOMALY_DETECTION": 70,
    "TAX_VALIDATION": 78,
    "RECONCILING": 85,
    "TDS_ANALYSIS": 90,
    "GENERATING_FINDINGS": 94,
    "SCORING_RISK": 98,
    "PERSISTING_RESULTS": 99,
    "PIPELINE_COMPLETE": 100,
    "PIPELINE_FAILED": 98,
}

PIPELINE_MESSAGES: dict[str, str] = {
    "UPLOADED": "Document uploaded; awaiting processing.",
    "QUEUED": "Queued — waiting for pipeline execution.",
    "EXTRACTING": "Extracting and validating rows from document.",
    "NORMALIZING": "Normalizing entity names and banking channels.",
    "CLASSIFYING": "Classifying transactions into financial categories and tax heads.",
    "SAVING_TRANSACTIONS": "Persisting normalized transactions to MongoDB.",
    "DETECTING_DUPLICATES": "Scanning for duplicate transaction signatures.",
    "DETECTING_ANOMALIES": "Running statistical IQR anomaly detection.",
    "ML_ANOMALY_DETECTION": "Running Isolation Forest ML anomaly detection.",
    "TAX_VALIDATION": "Validating Indian Income Tax rules.",
    "RECONCILING": "Running multi-pass bank-to-ledger reconciliation.",
    "TDS_ANALYSIS": "Checking TDS discrepancy indicators.",
    "GENERATING_FINDINGS": "Compiling findings and actionable recommendations.",
    "SCORING_RISK": "Calculating transaction and reconciliation risk scores.",
    "PERSISTING_RESULTS": "Saving completed results and preparing reports.",
    "PIPELINE_COMPLETE": "All pipeline stages completed successfully.",
    "PIPELINE_FAILED": "Pipeline encountered an error.",
}


def _resolve_file_path(document: dict, explicit_file_path: str | None = None) -> Path:
    """Resolve the stored file path, honoring monkeypatched documents.UPLOAD_DIR in tests."""
    if explicit_file_path:
        return Path(explicit_file_path)
    try:
        from app.api import documents as documents_api
        upload_dir = getattr(documents_api, "UPLOAD_DIR", DEFAULT_UPLOAD_DIR)
    except Exception:
        upload_dir = DEFAULT_UPLOAD_DIR
    return Path(upload_dir) / document["filename"]


def _set_status(db, document_id: str, status: str, extra: dict | None = None) -> None:
    """Write pipeline_status, progress, and optional extra fields to MongoDB."""
    pipeline_state = {
        "QUEUED": "QUEUED",
        "PIPELINE_COMPLETE": "COMPLETED",
        "PIPELINE_FAILED": "FAILED",
    }.get(status, "PROCESSING")
    update: dict[str, Any] = {
        "pipeline_status": status,
        "pipeline_state": pipeline_state,
        "pipeline_message": PIPELINE_MESSAGES.get(status, status),
        "pipeline_job_id": f"job_{document_id}",
        "pipeline_status_updated_at": datetime.now(timezone.utc),
    }
    if status == "PIPELINE_FAILED":
        current = db.documents.find_one(
            {"_id": ObjectId(document_id)},
            {"pipeline_progress": 1},
        )
        update["pipeline_progress"] = min(
            int((current or {}).get("pipeline_progress", 0)),
            98,
        )
    else:
        update["pipeline_progress"] = PIPELINE_PROGRESS.get(status, 0)
    if status not in {"PIPELINE_COMPLETE", "PIPELINE_FAILED"}:
        update["pipeline_stage"] = status
    if extra:
        update.update(extra)
    if status == "PIPELINE_FAILED" and extra and extra.get("pipeline_error"):
        update["pipeline_message"] = extra["pipeline_error"]
    db.documents.update_one(
        {"_id": ObjectId(document_id)},
        {"$set": update},
    )


def _failure_message(stage: str) -> str:
    stage_labels = {
        "EXTRACTING": "transaction extraction",
        "NORMALIZING": "transaction normalization",
        "CLASSIFYING": "transaction classification",
        "SAVING_TRANSACTIONS": "transaction persistence",
        "DETECTING_DUPLICATES": "duplicate detection",
        "DETECTING_ANOMALIES": "statistical anomaly detection",
        "ML_ANOMALY_DETECTION": "machine-learning anomaly detection",
        "TAX_VALIDATION": "tax validation",
        "RECONCILING": "reconciliation",
        "TDS_ANALYSIS": "TDS analysis",
        "GENERATING_FINDINGS": "findings generation",
        "SCORING_RISK": "risk scoring",
        "PERSISTING_RESULTS": "final result persistence",
    }
    stage_label = stage_labels.get(stage, "the processing pipeline")
    if stage == "EXTRACTING":
        return (
            "Document processing failed during transaction extraction. "
            "The uploaded file could not be converted into valid transaction records."
        )
    return f"Document processing failed during {stage_label}."


def _serialize_tx_dates(transactions: list[dict]) -> list[dict]:
    """Return a copy of transactions with datetime/ObjectId fields JSON-safe."""
    result = []
    for tx in transactions:
        t = dict(tx)
        for key in ("transaction_date", "created_at"):
            val = t.get(key)
            if val is not None and hasattr(val, "isoformat"):
                t[key] = val.isoformat()
        if "_id" in t and isinstance(t["_id"], ObjectId):
            t["_id"] = str(t["_id"])
        result.append(t)
    return result


def _serialize_reconciliation_items(items: list[dict]) -> list[dict]:
    """Serialize nested bank_transaction / ledger_transaction datetimes for storage."""
    serialized = []
    for item in items:
        row = dict(item)
        if isinstance(row.get("bank_transaction"), dict):
            row["bank_transaction"] = _serialize_tx_dates([row["bank_transaction"]])[0]
        if isinstance(row.get("ledger_transaction"), dict):
            row["ledger_transaction"] = _serialize_tx_dates([row["ledger_transaction"]])[0]
        for key in ("transaction_date", "created_at"):
            val = row.get(key)
            if val is not None and hasattr(val, "isoformat"):
                row[key] = val.isoformat()
        serialized.append(row)
    return serialized


def run_document_pipeline(
    document_id: str,
    owner_id: str,
    paired_document_id: str | None = None,
    financial_year: str = "2025-26",
    file_path: str | None = None,
) -> dict[str, Any]:
    """
    Full end-to-end processing pipeline for an uploaded document.

    Called either via FastAPI BackgroundTasks after upload or directly via
    POST /api/pipeline/trigger. Persists stage status and consolidated results
    back to MongoDB.
    """
    db = get_database()
    pipeline_results: dict[str, Any] = {
        "job_id": f"job_{document_id}",
        "document_id": document_id,
        "paired_document_id": paired_document_id,
        "financial_year": financial_year,
    }

    try:
        # ── 0. Fetch document ─────────────────────────────────────────────────
        document = db.documents.find_one({"_id": ObjectId(document_id)})
        if not document:
            logger.error("Pipeline: document %s not found", document_id)
            return {"status": "PIPELINE_FAILED", "error": "Document not found."}

        file_type = document.get("file_type", "")
        if file_type not in SUPPORTED_PIPELINE_FILE_TYPES:
            err = f"Unsupported file type for pipeline: {file_type}"
            _set_status(db, document_id, "PIPELINE_FAILED", {
                "pipeline_error": "This file format is not supported for transaction processing.",
                "pipeline_failed_stage": "EXTRACTING",
                "status": "FAILED",
                "status_updated_at": datetime.now(timezone.utc),
            })
            return {"status": "PIPELINE_FAILED", "error": err}

        resolved_path = str(_resolve_file_path(document, file_path))

        # ── 1. Extract ────────────────────────────────────────────────────────
        _set_status(db, document_id, "EXTRACTING")
        processor = {
            "CSV": process_csv_file,
            "XLSX": process_excel_file,
            "JSON": process_json_file,
        }[file_type]
        extraction = processor(resolved_path)

        raw_transactions: list[dict] = extraction.get("transactions", [])
        total_rows = extraction.get("total_rows", 0)
        valid_rows = extraction.get("valid_rows", 0)
        invalid_rows = extraction.get("invalid_rows", 0)

        pipeline_results["extraction"] = {
            "total_rows": total_rows,
            "valid_rows": valid_rows,
            "invalid_rows": invalid_rows,
            "errors": extraction.get("errors", []),
        }

        if not raw_transactions:
            err = "No valid transactions extracted from document."
            _set_status(db, document_id, "PIPELINE_FAILED", {
                "pipeline_error": err,
                "pipeline_failed_stage": "EXTRACTING",
                "status": "FAILED",
                "status_updated_at": datetime.now(timezone.utc),
            })
            return {"status": "PIPELINE_FAILED", "error": err}

        # ── 2. Normalize entity descriptions ─────────────────────────────────
        _set_status(db, document_id, "NORMALIZING")
        for tx in raw_transactions:
            try:
                normalized = normalize_transaction_entity(tx.get("description", ""))
                tx["normalized_entity"] = normalized.get("normalized_entity")
                tx["channel"] = normalized.get("channel")
                tx["counterparty_type"] = normalized.get("counterparty_type")
                tx["clean_description"] = normalized.get("clean_description")
            except Exception as exc:
                raise RuntimeError("Transaction normalization failed.") from exc

        # ── 3. Classify transactions ──────────────────────────────────────────
        _set_status(db, document_id, "CLASSIFYING")
        try:
            classified_transactions = classify_transactions(raw_transactions)
            classification_summary = summarize_classification(classified_transactions)
        except Exception as exc:
            raise RuntimeError("Transaction classification failed.") from exc

        pipeline_results["classification"] = classification_summary
        pipeline_results["normalized_transactions"] = len(classified_transactions)

        # ── 4. Save transactions ──────────────────────────────────────────────
        _set_status(db, document_id, "SAVING_TRANSACTIONS")
        db.transactions.delete_many({"document_id": document_id, "owner_id": owner_id})

        saved_count = save_valid_transactions(
            document_id=document_id,
            owner_id=owner_id,
            transactions=classified_transactions,
        )

        db.documents.update_one(
            {"_id": ObjectId(document_id)},
            {
                "$set": {
                    "status": "PROCESSED",
                    "transaction_count": saved_count,
                    "invalid_row_count": invalid_rows,
                    "processing_errors": extraction.get("errors", []),
                    "processed_at": datetime.now(timezone.utc),
                    "status_updated_at": datetime.now(timezone.utc),
                }
            },
        )
        pipeline_results["saved_transactions"] = saved_count

        stored_transactions = list(
            db.transactions.find(
                {"document_id": document_id, "owner_id": owner_id},
                {"_id": 0},
            ).sort("transaction_date", 1)
        )
        serialized_transactions = _serialize_tx_dates(stored_transactions)

        # ── 5. Duplicate detection ────────────────────────────────────────────
        _set_status(db, document_id, "DETECTING_DUPLICATES")
        deduplicated_transactions = serialized_transactions
        try:
            dup_result = detect_duplicates(serialized_transactions)
            flagged_for_dups = dup_result.get("flagged_transactions", [])
            if flagged_for_dups:
                deduplicated_transactions = [
                    tx for tx in flagged_for_dups if tx.get("duplicate_status") != "POTENTIAL_DUPLICATE"
                ]
            pipeline_results["duplicates"] = {
                "duplicate_count": dup_result.get("duplicate_count", 0),
                "duplicate_groups_count": dup_result.get("duplicate_groups_count", 0),
                "unique_count": dup_result.get("unique_count", 0),
                "excluded_from_reconciliation": len(serialized_transactions) - len(deduplicated_transactions),
            }
        except Exception as exc:
            raise RuntimeError("Duplicate detection failed.") from exc

        # ── 6. Statistical anomaly detection ──────────────────────────────────
        _set_status(db, document_id, "DETECTING_ANOMALIES")
        anomaly_result: dict[str, Any] = {}
        try:
            anomaly_result = detect_anomalies(transactions=serialized_transactions)
            pipeline_results["anomalies"] = {
                "anomalous_transactions_count": anomaly_result.get("anomalous_transactions_count", 0),
                "anomaly_rate": anomaly_result.get("anomaly_rate", 0.0),
                "flag_counts": anomaly_result.get("flag_counts", {}),
                "anomalies": anomaly_result.get("anomalies", []),
            }
        except Exception as exc:
            raise RuntimeError("Statistical anomaly detection failed.") from exc

        # ── 7. ML Isolation Forest anomaly detection ──────────────────────────
        _set_status(db, document_id, "ML_ANOMALY_DETECTION")
        ml_result: dict[str, Any] = {}
        try:
            ml_result = run_isolation_forest(transactions=serialized_transactions)
            pipeline_results["ml_anomalies"] = {
                "ml_available": ml_result.get("ml_available", False),
                "status": ml_result.get("status", "UNKNOWN"),
                "total": ml_result.get("total_transactions", 0),
                "anomaly_count": ml_result.get("anomalous_count", 0),
                "anomaly_rate": ml_result.get("anomaly_rate", 0.0),
                "anomalies": ml_result.get("anomalies", []),
            }
        except Exception as exc:
            raise RuntimeError("Machine-learning anomaly detection failed.") from exc

        # ── 8. Tax rule validation ────────────────────────────────────────────
        _set_status(db, document_id, "TAX_VALIDATION")
        tax_result: dict[str, Any] = {}
        try:
            tax_result = validate_tax_records(
                transactions=serialized_transactions,
                financial_year=financial_year,
            )
            tax_summary = tax_result.get("summary", {})
            pipeline_results["tax_validation"] = {
                "financial_year": tax_summary.get("financial_year", financial_year),
                "total_findings": tax_summary.get("total_findings", len(tax_result.get("findings", []))),
                "errors_count": tax_summary.get("errors_count", 0),
                "warnings_count": tax_summary.get("warnings_count", 0),
                "tax_readiness_score": tax_summary.get("tax_readiness_score", 100.0),
                "is_filing_ready": tax_summary.get("is_filing_ready", True),
                "findings": tax_result.get("findings", []),
            }
        except Exception as exc:
            raise RuntimeError("Tax validation failed.") from exc

        # ── 9. Reconciliation (if a partner document exists) ──────────────────
        _set_status(db, document_id, "RECONCILING")
        reconciliation_id: str | None = None
        recon_result: dict[str, Any] = {}
        try:
            partner_doc = None
            if paired_document_id and ObjectId.is_valid(paired_document_id) and paired_document_id != document_id:
                partner_doc = db.documents.find_one(
                    {
                        "_id": ObjectId(paired_document_id),
                        "owner_id": owner_id,
                        "status": "PROCESSED",
                    }
                )

            if not partner_doc:
                current_doc_type = str(document.get("document_type", "OTHER")).upper()
                preferred_partner_type = (
                    "LEDGER"
                    if current_doc_type == "BANK_STATEMENT"
                    else ("BANK_STATEMENT" if current_doc_type == "LEDGER" else None)
                )
                base_partner_query = {
                    "owner_id": owner_id,
                    "status": "PROCESSED",
                    "_id": {"$ne": ObjectId(document_id)},
                    "file_type": {"$in": list(SUPPORTED_PIPELINE_FILE_TYPES)},
                }
                if preferred_partner_type:
                    partner_doc = db.documents.find_one(
                        {**base_partner_query, "document_type": preferred_partner_type},
                        sort=[("processed_at", -1)],
                    )
                if not partner_doc:
                    partner_doc = db.documents.find_one(
                        base_partner_query,
                        sort=[("processed_at", -1)],
                    )

            if partner_doc:
                partner_id = str(partner_doc["_id"])
                partner_transactions = list(
                    db.transactions.find(
                        {"document_id": partner_id, "owner_id": owner_id},
                        {"_id": 0},
                    ).sort("transaction_date", 1)
                )
                partner_serialized = _serialize_tx_dates(partner_transactions)

                # Exclude duplicate rows on partner side as well
                try:
                    partner_dup = detect_duplicates(partner_serialized)
                    partner_flagged = partner_dup.get("flagged_transactions", [])
                    partner_deduped = (
                        [tx for tx in partner_flagged if tx.get("duplicate_status") != "POTENTIAL_DUPLICATE"]
                        if partner_flagged
                        else partner_serialized
                    )
                except Exception as exc:
                    raise RuntimeError("Partner duplicate detection failed.") from exc

                if partner_deduped:
                    # Orient bank vs ledger cleanly based on tagged document_type
                    doc_role = str(document.get("document_type", "OTHER")).upper()
                    partner_role = str(partner_doc.get("document_type", "OTHER")).upper()
                    swap_roles = doc_role == "LEDGER" and partner_role == "BANK_STATEMENT"

                    bank_side_id = partner_id if swap_roles else document_id
                    ledger_side_id = document_id if swap_roles else partner_id
                    bank_side_name = (
                        partner_doc.get("original_filename", partner_doc.get("filename"))
                        if swap_roles
                        else document.get("original_filename", document.get("filename"))
                    )
                    ledger_side_name = (
                        document.get("original_filename", document.get("filename"))
                        if swap_roles
                        else partner_doc.get("original_filename", partner_doc.get("filename"))
                    )
                    bank_side_txs = partner_deduped if swap_roles else deduplicated_transactions
                    ledger_side_txs = deduplicated_transactions if swap_roles else partner_deduped

                    recon_result = reconcile_transactions(
                        bank_transactions=bank_side_txs,
                        ledger_transactions=ledger_side_txs,
                    )
                    serialized_matches = _serialize_reconciliation_items(recon_result.get("matches", []))
                    serialized_bank_only = _serialize_tx_dates(recon_result.get("bank_only", []))
                    serialized_ledger_only = _serialize_tx_dates(recon_result.get("ledger_only", []))

                    recon_result["matches"] = serialized_matches
                    recon_result["bank_only"] = serialized_bank_only
                    recon_result["ledger_only"] = serialized_ledger_only

                    match_scores = [
                        float(m.get("confidence_score", 0.0))
                        for m in serialized_matches
                        if m.get("confidence_score") is not None
                    ]
                    avg_match_conf = (
                        round((sum(match_scores) / len(match_scores)) * 100.0, 1)
                        if match_scores
                        else 0.0
                    )

                    recon_record = {
                        "owner_id": owner_id,
                        "bank_document_id": bank_side_id,
                        "ledger_document_id": ledger_side_id,
                        "bank_filename": bank_side_name,
                        "ledger_filename": ledger_side_name,
                        "date_tolerance_days": 1,
                        "amount_tolerance": 0.0,
                        "fuzzy_threshold": 75,
                        "semantic_threshold": 70,
                        "summary": recon_result.get("summary", {}),
                        "matches": serialized_matches,
                        "bank_only": serialized_bank_only,
                        "ledger_only": serialized_ledger_only,
                        "triggered_by_pipeline": True,
                        "created_at": datetime.now(timezone.utc),
                    }
                    existing_reconciliation = db.reconciliations.find_one(
                        {
                            "owner_id": owner_id,
                            "bank_document_id": bank_side_id,
                            "ledger_document_id": ledger_side_id,
                            "triggered_by_pipeline": True,
                        },
                        {"_id": 1},
                    )
                    if existing_reconciliation:
                        reconciliation_id = str(existing_reconciliation["_id"])
                        db.reconciliations.update_one(
                            {"_id": existing_reconciliation["_id"]},
                            {"$set": recon_record},
                        )
                    else:
                        recon_insert = db.reconciliations.insert_one(recon_record)
                        reconciliation_id = str(recon_insert.inserted_id)
                    pipeline_results["paired_document_id"] = partner_id

                    pipeline_results["reconciliation"] = {
                        "reconciliation_id": reconciliation_id,
                        "partner_document_id": partner_id,
                        "average_match_confidence_pct": avg_match_conf,
                        "summary": recon_result.get("summary", {}),
                    }
        except Exception as exc:
            raise RuntimeError("Reconciliation failed.") from exc

        # ── 10. TDS discrepancy check ─────────────────────────────────────────
        _set_status(db, document_id, "TDS_ANALYSIS")
        try:
            tds_tagged_rows = [
                tx
                for tx in serialized_transactions
                if tx.get("tds_amount") is not None or tx.get("section_code") or tx.get("tds_deducted") is not None
            ]
            if tds_tagged_rows:
                tds_result = run_advanced_tds_analysis(
                    tds_entries_26as=tds_tagged_rows,
                    financial_year=financial_year,
                )
                tds_summary = tds_result.get("summary", {})
                pipeline_results["tds_discrepancies"] = {
                    "source_mode": "TRANSACTION_TDS_FIELDS",
                    "total_findings": len(tds_result.get("findings", [])),
                    "total_tds_exposure": tds_summary.get("total_tds_exposure", 0.0),
                    "findings": tds_result.get("findings", []),
                }
            else:
                pipeline_results["tds_discrepancies"] = {
                    "source_mode": "SKIPPED_NO_26AS_DATA",
                    "total_findings": 0,
                    "total_tds_exposure": 0.0,
                    "findings": [],
                    "note": (
                        "Uploaded statement does not contain Form 26AS / TDS section columns. "
                        "Use POST /api/tax-validation/tds-discrepancy with Form 26AS entries for 26AS-to-ledger reconciliation."
                    ),
                }
        except Exception as exc:
            raise RuntimeError("TDS analysis failed.") from exc

        # ── 11. Generate findings portfolio ───────────────────────────────────
        _set_status(db, document_id, "GENERATING_FINDINGS")
        findings_portfolio: dict[str, Any] = {}
        try:
            tax_findings_list = pipeline_results.get("tax_validation", {}).get("findings", [])
            findings_portfolio = FindingGenerator.generate_unified_portfolio(
                reconciliation_result=recon_result if recon_result else None,
                anomaly_result=anomaly_result if anomaly_result else None,
                tax_validation_findings=tax_findings_list,
            )
            f_summary = findings_portfolio.get("summary", {})
            pipeline_results["findings"] = {
                "total_findings": f_summary.get("total_findings", 0),
                "total_financial_impact": f_summary.get("total_financial_impact", 0.0),
                "critical_count": f_summary.get("critical_findings_count", 0),
                "high_count": f_summary.get("high_findings_count", 0),
                "medium_count": f_summary.get("medium_findings_count", 0),
                "low_count": f_summary.get("low_findings_count", 0),
                "portfolio_risk_score": f_summary.get("average_risk_score", 0.0),
                "overall_audit_status": f_summary.get("overall_audit_status", "CLEAN"),
                "action_required": f_summary.get("overall_audit_status") == "ACTION_REQUIRED",
                "findings": findings_portfolio.get("findings", []),
            }
        except Exception as exc:
            raise RuntimeError("Findings generation failed.") from exc

        # ── 12. Risk scoring ──────────────────────────────────────────────────
        _set_status(db, document_id, "SCORING_RISK")
        try:
            tx_risk_scores = []
            for tx in serialized_transactions[:200]:
                score_result = RiskScorer.score_transaction(tx)
                tx_risk_scores.append(
                    {
                        "transaction_id": tx.get("transaction_id"),
                        "description": tx.get("description", ""),
                        "amount": tx.get("amount") or tx.get("debit") or tx.get("credit"),
                        "risk_score": score_result.get("risk_score"),
                        "risk_tier": score_result.get("risk_tier"),
                        "risk_factors": score_result.get("risk_factors", []),
                    }
                )

            avg_tx_risk = (
                round(sum(t["risk_score"] for t in tx_risk_scores) / len(tx_risk_scores), 1)
                if tx_risk_scores
                else 0.0
            )
            high_risk_count = sum(
                1 for t in tx_risk_scores if t.get("risk_tier") in ("HIGH", "CRITICAL")
            )

            run_risk: dict[str, Any] = {}
            if recon_result:
                run_risk = RiskScorer.score_reconciliation_run(
                    summary=recon_result.get("summary", {}),
                    matches=recon_result.get("matches", []),
                    bank_only=recon_result.get("bank_only", []),
                    ledger_only=recon_result.get("ledger_only", []),
                )

            pipeline_results["risk_scoring"] = {
                "average_transaction_risk_score": avg_tx_risk,
                "high_risk_transaction_count": high_risk_count,
                "transaction_risk_scores": tx_risk_scores,
                "run_risk_score": run_risk.get("overall_risk_score"),
                "run_health_grade": run_risk.get("health_grade"),
                "run_risk_level": run_risk.get("risk_level"),
                "run_risk_breakdown": run_risk.get("risk_breakdown"),
            }
        except Exception as exc:
            raise RuntimeError("Risk scoring failed.") from exc

        # Aggregate headline scores matching frontend PipelineScores shape
        tax_readiness = float(
            pipeline_results.get("tax_validation", {}).get("tax_readiness_score", 100.0)
        )
        recon_rate = float(
            pipeline_results.get("reconciliation", {})
            .get("summary", {})
            .get("reconciliation_rate", 0.0)
        )
        avg_match_conf = float(
            pipeline_results.get("reconciliation", {}).get("average_match_confidence_pct", 0.0)
        )
        valid_ratio = round((valid_rows / total_rows) * 100.0, 1) if total_rows > 0 else 100.0
        overall_confidence = (
            round((valid_ratio + avg_match_conf) / 2.0, 1)
            if recon_result
            else round((valid_ratio + tax_readiness) / 2.0, 1)
        )
        anomaly_rate_pct = round(
            float(pipeline_results.get("anomalies", {}).get("anomaly_rate", 0.0)) * 100.0, 1
        )

        pipeline_results["scores"] = {
            "confidence_score": overall_confidence,
            "reconciliation_rate": recon_rate,
            "tax_readiness_score": tax_readiness,
            "anomaly_risk_score": min(100.0, anomaly_rate_pct),
            "overall_risk_score": pipeline_results.get("risk_scoring", {}).get(
                "run_risk_score",
                pipeline_results.get("risk_scoring", {}).get("average_transaction_risk_score", 0.0),
            ),
            "health_grade": pipeline_results.get("risk_scoring", {}).get("run_health_grade"),
        }
        pipeline_results["completed_at"] = datetime.now(timezone.utc).isoformat()

        _set_status(db, document_id, "PERSISTING_RESULTS")
        # Audit persistence is part of the run and must finish before reporting completion.
        log_audit_event(
            action="PIPELINE_COMPLETE",
            user_id=owner_id,
            resource_type="document",
            resource_id=document_id,
            details={
                "saved_transactions": saved_count,
                "findings_count": pipeline_results.get("findings", {}).get("total_findings", 0),
                "reconciliation_id": reconciliation_id,
            },
        )
        _set_status(
            db,
            document_id,
            "PIPELINE_COMPLETE",
            {
                "pipeline_results": pipeline_results,
                "pipeline_completed_at": datetime.now(timezone.utc),
                "reconciliation_id": reconciliation_id,
            },
        )
        logger.info("Pipeline complete for document %s", document_id)
        return {"status": "PIPELINE_COMPLETE", "results": pipeline_results}

    except Exception as exc:
        logger.exception("Pipeline fatal error for document %s: %s", document_id, exc)
        failed_stage = "PROCESSING"
        error_message = _failure_message(failed_stage)
        try:
            db = get_database()
            document = db.documents.find_one(
                {"_id": ObjectId(document_id)},
                {"pipeline_stage": 1},
            )
            failed_stage = (document or {}).get("pipeline_stage", failed_stage)
            error_message = _failure_message(failed_stage)
            _set_status(
                db,
                document_id,
                "PIPELINE_FAILED",
                {
                    "pipeline_error": error_message,
                    "pipeline_failed_stage": failed_stage,
                    "status": "FAILED",
                    "status_updated_at": datetime.now(timezone.utc),
                },
            )
        except Exception:
            logger.exception("Could not persist failed pipeline status for %s", document_id)
        return {
            "status": "PIPELINE_FAILED",
            "failed_stage": failed_stage,
            "error": error_message,
        }
