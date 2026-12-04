"""
backend/app/api/findings.py

API router for Unified Finding Generation and Financial/Tax Risk Scoring.
"""

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException

from app.api.documents import _get_owned_document
from app.database.mongodb import get_database
from app.services.auth_dependencies import get_current_user
from app.schemas.findings import (
    GenerateFindingsRequest,
    GenerateFindingsResponse,
    ReconciliationRiskScoreRequest,
    ReconciliationRiskScoreResponse,
    TransactionRiskScoreRequest,
    TransactionRiskScoreResponse,
)
from app.services.analysis.finding_generator import FindingGenerator
from app.services.analysis.risk_scorer import RiskScorer

router = APIRouter(
    prefix="/api/findings",
    tags=["Findings & Risk Scoring"],
)


@router.post("/generate", status_code=200, response_model=GenerateFindingsResponse)
def generate_unified_findings(
    request: GenerateFindingsRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Compile discrepancies, anomaly flags, and statutory tax non-compliance
    into a structured, prioritized portfolio of findings with risk scores.
    """
    return FindingGenerator.generate_unified_portfolio(
        reconciliation_result=request.reconciliation_result,
        anomaly_result=request.anomaly_result,
        tax_validation_findings=request.tax_validation_findings,
    )


@router.post("/score-transaction", status_code=200, response_model=TransactionRiskScoreResponse)
def calculate_transaction_risk(
    request: TransactionRiskScoreRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Calculate an explainable financial and statutory tax risk score (0-100)
    for a single transaction across statutory triggers, reconciliation status,
    and anomaly detection signals.
    """
    return RiskScorer.score_transaction(request.transaction)


@router.post("/score-reconciliation", status_code=200, response_model=ReconciliationRiskScoreResponse)
def calculate_reconciliation_run_risk(
    request: ReconciliationRiskScoreRequest,
    current_user: dict = Depends(get_current_user),
):
    """
    Calculate an aggregate financial risk score (0-100) and audit health grade (A-F)
    for an entire reconciliation run.
    """
    return RiskScorer.score_reconciliation_run(
        summary=request.summary,
        matches=request.matches,
        bank_only=request.bank_only,
        ledger_only=request.ledger_only,
    )


@router.get("/document/{document_id}", status_code=200, response_model=GenerateFindingsResponse)
def get_document_findings(
    document_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Return stored pipeline findings for a document, or compute them on demand."""
    document = _get_owned_document(document_id, current_user)
    pipeline_findings = (document.get("pipeline_results") or {}).get("findings")
    if pipeline_findings and "findings" in pipeline_findings and "error" not in pipeline_findings:
        findings_list = pipeline_findings.get("findings", [])
        return {
            "summary": {
                "total_findings": pipeline_findings.get("total_findings", len(findings_list)),
                "total_financial_impact": pipeline_findings.get("total_financial_impact", 0.0),
                "critical_findings_count": pipeline_findings.get("critical_count", 0),
                "high_findings_count": pipeline_findings.get("high_count", 0),
                "medium_findings_count": pipeline_findings.get("medium_count", 0),
                "low_findings_count": pipeline_findings.get("low_count", 0),
                "average_risk_score": pipeline_findings.get("portfolio_risk_score", 0.0),
                "overall_audit_status": pipeline_findings.get("overall_audit_status", "CLEAN"),
            },
            "findings": findings_list,
        }

    from app.services.ingestion.anomaly_detector import detect_anomalies
    from app.services.tax_validation.tax_rule_engine import validate_tax_records

    db = get_database()
    transactions = list(
        db.transactions.find(
            {"document_id": document_id, "owner_id": document.get("owner_id")},
            {"_id": 0},
        ).sort("transaction_date", 1)
    )
    anomaly_result = detect_anomalies(transactions=transactions) if transactions else None
    tax_result = validate_tax_records(transactions=transactions) if transactions else {"findings": []}
    return FindingGenerator.generate_unified_portfolio(
        anomaly_result=anomaly_result,
        tax_validation_findings=tax_result.get("findings", []),
    )


@router.get("/reconciliation/{reconciliation_id}", status_code=200, response_model=GenerateFindingsResponse)
def get_reconciliation_findings(
    reconciliation_id: str,
    current_user: dict = Depends(get_current_user),
):
    """Generate a structured findings portfolio for a saved reconciliation run."""
    if not ObjectId.is_valid(reconciliation_id):
        raise HTTPException(status_code=400, detail="Invalid reconciliation_id.")

    query: dict = {"_id": ObjectId(reconciliation_id)}
    if current_user.get("role") != "ADMIN":
        query["owner_id"] = str(current_user["_id"])

    record = get_database().reconciliations.find_one(query)
    if not record:
        raise HTTPException(status_code=404, detail="Reconciliation record not found.")

    return FindingGenerator.generate_unified_portfolio(reconciliation_result=record)

