def _upload_and_process_csv(client, auth_headers, filename, content):
    upload = client.post(
        "/api/documents/upload",
        files={"file": (filename, content, "text/csv")},
        headers=auth_headers,
    )
    assert upload.status_code == 201, upload.json()
    document_id = upload.json()["document_id"]

    processed = client.post(
        f"/api/documents/{document_id}/process",
        headers=auth_headers,
    )
    assert processed.status_code == 200, processed.json()
    return document_id


def test_tax_compliance_audit_uses_processed_document(client, auth_headers):
    content = b"Date,Description,Amount\n2026-04-01,Salary credited,100000\n"
    document_id = _upload_and_process_csv(
        client, auth_headers, "salary.csv", content
    )

    response = client.post(
        f"/api/tax-validation/documents/{document_id}/validate",
        json={
            "financial_year": "2025-26",
            "declared_income": {"salary": 100000},
            "claimed_deductions": {"80c": 50000},
        },
        headers=auth_headers,
    )

    assert response.status_code == 200, response.json()
    assert response.json()["document_id"] == document_id
    assert response.json()["transaction_count"] == 1
    assert "summary" in response.json()


def test_inspect_reconciliation_history_returns_saved_run(client, auth_headers):
    content = b"Date,Description,Amount\n2026-04-01,Office supplies,2500\n"
    bank_id = _upload_and_process_csv(
        client, auth_headers, "bank.csv", content
    )
    ledger_id = _upload_and_process_csv(
        client, auth_headers, "ledger.csv", content
    )

    created = client.post(
        "/api/reconciliation",
        json={
            "bank_document_id": bank_id,
            "ledger_document_id": ledger_id,
        },
        headers=auth_headers,
    )
    assert created.status_code == 200, created.json()

    inspected = client.get(
        f"/api/reconciliation/{created.json()['reconciliation_id']}",
        headers=auth_headers,
    )

    assert inspected.status_code == 200, inspected.json()
    assert inspected.json()["reconciliation_id"] == created.json()["reconciliation_id"]
    assert len(inspected.json()["matches"]) == 1


def test_six_pass_tds_analysis_api_runs_all_passes(client, auth_headers):
    entry = {
        "deductor_name": "ACME TECH PVT LTD",
        "deductor_tan": "MUMT12345A",
        "deductee_pan": "ABCDE1234F",
        "section": "194J",
        "gross_amount": 200000,
        "tds_amount": 15000,
        "transaction_date": "2025-05-10",
        "payment_date": "2025-05-10",
        "deposit_date": "2025-06-25",
    }
    response = client.post(
        "/api/tax-validation/tds-discrepancy",
        json={
            "tds_entries_26as": [entry],
            "tds_entries_books": [
                {
                    "deductor_tan": "MUMT12345A",
                    "tds_amount": 15000,
                    "transaction_date": "2025-05-10",
                }
            ],
            "exemption_certificates": [
                {
                    "deductee_pan": "ABCDE1234F",
                    "section": "ALL",
                    "certificate_type": "15G",
                    "approved_rate_pct": 0,
                }
            ],
            "itr_tds_schedule": [
                {
                    "deductor_tan": "MUMT12345A",
                    "tds_amount_claimed": 15000,
                    "transaction_date": "2025-05-10",
                }
            ],
            "declared_income": {"salary": 500000},
            "tax_liability": 18000,
            "financial_year": "2025-26",
        },
        headers=auth_headers,
    )

    assert response.status_code == 200, response.json()
    expected_passes = {
        "pass_1_rate_validation",
        "pass_2_quarter_reconciliation",
        "pass_3_late_tds",
        "pass_4_exemption_conflict",
        "pass_5_pan_aggregation",
        "pass_6_unclaimed_credit",
    }
    assert set(response.json()["summary"]["passes_run"]) == expected_passes


def test_document_list_includes_backend_transaction_counts(client, auth_headers):
    content = (
        b"Date,Description,Amount\n"
        b"2026-04-01,Transaction one,100\n"
        b"2026-04-02,Transaction two,200\n"
    )
    _upload_and_process_csv(client, auth_headers, "ledger.csv", content)

    response = client.get("/api/documents/", headers=auth_headers)

    assert response.status_code == 200
    assert response.json()[0]["transaction_count"] == 2


def test_ledger_summary_refresh_counts_stored_transactions(client, auth_headers):
    content = (
        b"Date,Description,Amount\n"
        b"2026-04-01,Transaction one,100\n"
        b"2026-04-02,Transaction two,200\n"
    )
    _upload_and_process_csv(client, auth_headers, "ledger.csv", content)

    response = client.get("/api/documents/summary", headers=auth_headers)

    assert response.status_code == 200
    assert response.json() == {
        "total_documents": 1,
        "processed_documents": 1,
        "total_transactions": 2,
    }
