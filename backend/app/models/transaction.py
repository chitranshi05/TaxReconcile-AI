from datetime import datetime, timezone
from typing import Any
from uuid import uuid4


ENRICHED_TRANSACTION_FIELDS = (
    "normalized_entity",
    "clean_description",
    "channel",
    "counterparty_type",
    "category",
    "sub_category",
    "tax_head",
    "is_tax_deductible",
    "classification_confidence",
    "classification_reason",
)


def create_transaction(
    document_id: str,
    owner_id: str,
    transaction_date: datetime,
    description: str = "",
    amount: float | None = None,
    debit: float | None = None,
    credit: float | None = None,
    balance: float | None = None,
    source_row: int | None = None,
    enriched_fields: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Create a normalized transaction document for MongoDB."""

    doc: dict[str, Any] = {
        "transaction_id": str(uuid4()),
        "document_id": document_id,
        "owner_id": owner_id,
        "transaction_date": transaction_date,
        "description": description,
        "amount": amount,
        "debit": debit,
        "credit": credit,
        "balance": balance,
        "source_row": source_row,
        "created_at": datetime.now(timezone.utc),
    }

    if enriched_fields:
        for key in ENRICHED_TRANSACTION_FIELDS:
            if key in enriched_fields and enriched_fields[key] is not None:
                doc[key] = enriched_fields[key]

    return doc
