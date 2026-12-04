
from app.database.mongodb import get_database
from app.models.transaction import ENRICHED_TRANSACTION_FIELDS, create_transaction


def _extract_enriched_fields(transaction: dict) -> dict:
    """Extract optional normalization and classification metadata from a transaction dict."""
    enriched = {
        key: transaction[key]
        for key in ENRICHED_TRANSACTION_FIELDS
        if key in transaction and transaction[key] is not None
    }
    if "classification_confidence" not in enriched and transaction.get("confidence_score") is not None:
        enriched["classification_confidence"] = transaction["confidence_score"]
    return enriched


def save_valid_transactions(
    document_id: str,
    owner_id: str,
    transactions: list[dict],
) -> int:
    """Save validated transactions for a document to MongoDB."""

    database = get_database()
    collection = database["transactions"]

    documents = [
        create_transaction(
            document_id=document_id,
            owner_id=owner_id,
            transaction_date=transaction["transaction_date"],
            description=transaction.get("description", ""),
            amount=transaction.get("amount"),
            debit=transaction.get("debit"),
            credit=transaction.get("credit"),
            balance=transaction.get("balance"),
            source_row=transaction.get("source_row"),
            enriched_fields=_extract_enriched_fields(transaction),
        )
        for transaction in transactions
    ]

    if not documents:
        return 0

    result = collection.insert_many(documents, ordered=True)
    return len(result.inserted_ids)
