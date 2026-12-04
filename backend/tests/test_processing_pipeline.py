"""
tests/test_processing_pipeline.py

Integration tests for the automated processing pipeline, enriched transaction
persistence, duplicate filtering before reconciliation, pipeline status/results
endpoints, and GET /api/findings/* endpoints.
"""

import io
from pathlib import Path

import app.services.processing_pipeline as pipeline_service
from bson import ObjectId

def _make_bank_csv() -> bytes:
    lines = [
        "Date,Description,Amount",
        "2025-04-01,NEFT/HDFC/ACME CONSULTING SERVICES,50000",
        "2025-04-02,UPI/SWIGGY/ORDER123,-450",
        "2025-04-02,UPI/SWIGGY/ORDER123,-450",  # intentional duplicate
        "2025-04-03,Cash CDM Deposit,250000",    # Section 269ST trigger
        "2025-04-04,RENT OFFICE LEASE,-25000",
        "2025-04-05,SALARY CREDIT APRIL,120000",
        "2025-04-06,ELECTRICITY BILL BESCOM,-3200",
        "2025-04-07,RAZORPAY VENDOR PAYOUT,-12000",
        "2025-04-08,AMAZON AWS CLOUD,-8500",
        "2025-04-09,CLIENT RETAINER FEE,40000",
        "2025-04-10,BANK INTEREST CREDIT,1500",
    ]
    return "\n".join(lines).encode()


def _make_ledger_csv() -> bytes:
    lines = [
        "Date,Description,Amount",
        "2025-04-01,NEFT/HDFC/ACME CONSULTING SERVICES,50000",
        "2025-04-02,UPI/SWIGGY/ORDER123,-450",
        "2025-04-04,RENT OFFICE LEASE,-25000",
        "2025-04-05,SALARY CREDIT APRIL,120000",
        "2025-04-11,UNRECORDED LEDGER CHEQUE,-9000",
    ]
    return "\n".join(lines).encode()


def test_auto_process_upload_runs_full_pipeline_and_persists_enrichment(client, auth_headers):
    # 1. Upload first document with auto_process=true
    r1 = client.post(
        "/api/documents/upload?auto_process=true",
        files={"file": ("ledger.csv", io.BytesIO(_make_ledger_csv()), "text/csv")},
        headers=auth_headers,
    )
    assert r1.status_code == 201, r1.json()
    doc1_id = r1.json()["document_id"]
    assert r1.json()["pipeline_status"] == "QUEUED"

    # TestClient executes BackgroundTasks before returning, so status is complete
    status1 = client.get(f"/api/documents/{doc1_id}/status", headers=auth_headers)
    assert status1.status_code == 200
    assert status1.json()["pipeline_status"] == "PIPELINE_COMPLETE"
    assert status1.json()["pipeline_state"] == "COMPLETED"
    assert status1.json()["progress"] == 100
    assert status1.json()["has_results"] is True

    # Verify normalized & classified fields were persisted to MongoDB transactions
    txs1 = client.get(f"/api/documents/{doc1_id}/transactions", headers=auth_headers).json()["transactions"]
    assert len(txs1) == 5
    assert any(tx.get("category") and tx.get("category") != "UNCATEGORIZED" for tx in txs1)
    assert all("normalized_entity" in tx for tx in txs1)

    # 2. Upload second document (bank) -> auto-reconciles against first processed doc
    r2 = client.post(
        "/api/documents/upload?auto_process=true",
        files={"file": ("bank.csv", io.BytesIO(_make_bank_csv()), "text/csv")},
        headers=auth_headers,
    )
    assert r2.status_code == 201
    doc2_id = r2.json()["document_id"]
    job2_id = r2.json()["job_id"]

    # Check /api/pipeline/{job_id}/status and /results
    p_status = client.get(f"/api/pipeline/{job2_id}/status", headers=auth_headers)
    assert p_status.status_code == 200
    assert p_status.json()["stage"] == "PIPELINE_COMPLETE"
    assert p_status.json()["progress"] == 100

    p_results = client.get(f"/api/pipeline/{job2_id}/results", headers=auth_headers)
    assert p_results.status_code == 200
    res = p_results.json()["results"]

    # Duplicate excluded before reconciliation
    assert res["duplicates"]["duplicate_count"] == 1
    assert res["duplicates"]["excluded_from_reconciliation"] == 1

    # Reconciliation succeeded automatically against partner doc1
    assert "error" not in res["reconciliation"]
    assert res["reconciliation"]["partner_document_id"] == doc1_id
    recon_id = res["reconciliation"]["reconciliation_id"]
    assert recon_id

    # Risk scoring succeeded without errors & populated run grade
    assert "error" not in res["risk_scoring"]
    assert res["risk_scoring"]["run_risk_score"] is not None
    assert res["risk_scoring"]["run_health_grade"] in {"A", "B", "C", "D", "F"}
    assert res["scores"]["tax_readiness_score"] < 100.0  # Section 269ST cash deposit present

    # Findings generated and retrievable via GET /api/findings/*
    assert res["findings"]["total_findings"] >= 1
    doc_findings = client.get(f"/api/findings/document/{doc2_id}", headers=auth_headers)
    assert doc_findings.status_code == 200
    assert doc_findings.json()["summary"]["total_findings"] >= 1

    rec_findings = client.get(f"/api/findings/reconciliation/{recon_id}", headers=auth_headers)
    assert rec_findings.status_code == 200
    assert rec_findings.json()["summary"]["total_findings"] >= 1

    # TDS stage clearly notes no 26AS data rather than falsely claiming 26AS reconciliation
    assert res["tds_discrepancies"]["source_mode"] == "SKIPPED_NO_26AS_DATA"


def test_manual_pipeline_trigger_sync_and_document_endpoint(client, auth_headers):
    up = client.post(
        "/api/documents/upload",
        files={"file": ("bank.csv", io.BytesIO(_make_bank_csv()), "text/csv")},
        headers=auth_headers,
    )
    assert up.status_code == 201
    doc_id = up.json()["document_id"]
    assert up.json()["status"] == "UPLOADED"

    trig = client.post(
        "/api/pipeline/trigger",
        json={"document_id": doc_id, "financial_year": "2024-25", "run_in_background": False},
        headers=auth_headers,
    )
    assert trig.status_code == 200, trig.json()
    body = trig.json()
    assert body["stage"] == "PIPELINE_COMPLETE"
    assert body["progress"] == 100
    assert body["results"]["financial_year"] == "2024-25"

    doc_pipe = client.get(f"/api/pipeline/document/{doc_id}", headers=auth_headers)
    assert doc_pipe.status_code == 200
    assert doc_pipe.json()["stage"] == "PIPELINE_COMPLETE"
    assert doc_pipe.json()["results"]["saved_transactions"] == 11


def test_pipeline_failure_keeps_progress_below_100_and_reports_failed_stage(
    client, auth_headers, monkeypatch
):
    upload = client.post(
        "/api/documents/upload",
        files={"file": ("bank.csv", io.BytesIO(_make_bank_csv()), "text/csv")},
        headers=auth_headers,
    )
    document_id = upload.json()["document_id"]

    def fail_anomaly_detection(**kwargs):
        raise RuntimeError("internal implementation detail")

    monkeypatch.setattr(pipeline_service, "detect_anomalies", fail_anomaly_detection)
    response = client.post(
        "/api/pipeline/trigger",
        json={"document_id": document_id, "run_in_background": False},
        headers=auth_headers,
    )
    assert response.status_code == 400

    status = client.get(f"/api/pipeline/document/{document_id}", headers=auth_headers).json()
    assert status["stage"] == "PIPELINE_FAILED"
    assert status["state"] == "FAILED"
    assert status["failed_stage"] == "DETECTING_ANOMALIES"
    assert 0 < status["progress"] < 100
    assert "internal implementation detail" not in status["error"]
    assert "anomaly detection" in status["error"]


def test_pipeline_trigger_rejects_a_second_active_job(client, auth_headers, test_database):
    upload = client.post(
        "/api/documents/upload",
        files={"file": ("bank.csv", io.BytesIO(_make_bank_csv()), "text/csv")},
        headers=auth_headers,
    )
    document_id = upload.json()["document_id"]
    test_database.documents.update_one(
        {"_id": ObjectId(document_id)},
        {"$set": {"pipeline_state": "PROCESSING"}},
    )

    response = client.post(
        "/api/pipeline/trigger",
        json={"document_id": document_id},
        headers=auth_headers,
    )
    assert response.status_code == 409


def test_sample_statement_preview_then_explicit_pipeline_processing(client, auth_headers):
    sample_path = Path(__file__).resolve().parents[1] / "sample_statement.csv"
    upload = client.post(
        "/api/documents/upload?stage_for_review=true",
        files={"file": ("sample_statement.csv", sample_path.read_bytes(), "text/csv")},
        headers=auth_headers,
    )
    assert upload.status_code == 201
    document_id = upload.json()["document_id"]
    assert upload.json()["pipeline_status"] == "UPLOADED"

    preview = client.get(f"/api/documents/{document_id}/inspect", headers=auth_headers)
    assert preview.status_code == 200
    assert preview.json()["sheets"][0]["rows"] == 3
    assert preview.json()["sheets"][0]["sample"][0]["Narration"] == "Salary"

    processed = client.post(
        "/api/pipeline/trigger",
        json={"document_id": document_id, "run_in_background": False},
        headers=auth_headers,
    )
    assert processed.status_code == 200, processed.json()
    assert processed.json()["stage"] == "PIPELINE_COMPLETE"
    assert processed.json()["results"]["extraction"]["valid_rows"] == 2
    assert processed.json()["results"]["normalized_transactions"] == 2


def test_upload_document_type_tagging_orients_reconciliation_roles(client, auth_headers):
    bank_up = client.post(
        "/api/documents/upload?document_type=BANK_STATEMENT&auto_process=true",
        files={"file": ("hdfc_bank.csv", io.BytesIO(_make_bank_csv()), "text/csv")},
        headers=auth_headers,
    )
    assert bank_up.status_code == 201, bank_up.json()
    assert bank_up.json()["document_type"] == "BANK_STATEMENT"
    bank_id = bank_up.json()["document_id"]

    ledger_up = client.post(
        "/api/documents/upload?document_type=LEDGER&auto_process=true",
        files={"file": ("sales_ledger.csv", io.BytesIO(_make_ledger_csv()), "text/csv")},
        headers=auth_headers,
    )
    assert ledger_up.status_code == 201, ledger_up.json()
    assert ledger_up.json()["document_type"] == "LEDGER"
    ledger_id = ledger_up.json()["document_id"]

    recon_id = client.get(f"/api/documents/{ledger_id}/status", headers=auth_headers).json()["reconciliation_id"]
    assert recon_id

    recon_detail = client.get(f"/api/reconciliation/{recon_id}", headers=auth_headers)
    assert recon_detail.status_code == 200
    assert recon_detail.json()["bank_document_id"] == bank_id
    assert recon_detail.json()["ledger_document_id"] == ledger_id

