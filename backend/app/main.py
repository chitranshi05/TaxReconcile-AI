"""
app/main.py

FastAPI application entry point.

Startup tasks (run once when the server starts):
  - Create MongoDB indexes so email uniqueness is enforced at the database
    level, not just the application level.

CORS:
  - Configured via CORS_ORIGINS in backend/.env so the React dev server
    (localhost:5173) can reach the API.
"""

import asyncio
import logging
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pymongo import ASCENDING
from pymongo.collection import Collection

from app.api.auth import router as auth_router
from app.api.documents import cleanup_expired_staged_documents, router as documents_router
from app.config import settings
from app.database.mongodb import client, get_database
from app.api.reconciliation import router as reconciliation_router
from app.api.anomalies import router as anomalies_router
from app.api.tax_validation import router as tax_validation_router
from app.api.explainability import router as explainability_router
from app.api.findings import router as findings_router
from app.api.pipeline import router as pipeline_router

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(application: FastAPI):
    """
    Code inside the 'with' block runs once at startup before the server
    begins accepting requests. Yield hands control back to FastAPI.
    Code after yield would run at shutdown.
    """
    _create_indexes()
    cleanup_expired_staged_documents()
    cleanup_task = asyncio.create_task(_cleanup_staged_uploads_periodically())
    try:
        yield
    finally:
        cleanup_task.cancel()
        try:
            await cleanup_task
        except asyncio.CancelledError:
            pass


async def _cleanup_staged_uploads_periodically() -> None:
    while True:
        await asyncio.sleep(900)
        try:
            await asyncio.to_thread(cleanup_expired_staged_documents)
        except Exception:
            logger.exception("Periodic cleanup of staged uploads failed.")


def _create_indexes() -> None:
    """Create indexes required for users, documents, and audit logs."""
    db = get_database()

    _ensure_index(
        db["users"],
        [("email", ASCENDING)],
        name="email_1",
        unique=True,
    )

    _ensure_index(
        db["documents"],
        [("owner_id", ASCENDING)],
        name="documents_owner_id",
    )

    _ensure_index(
        db["documents"],
        [("status", ASCENDING)],
        name="documents_status",
    )

    _ensure_index(
        db["audit_logs"],
        [("user_id", ASCENDING), ("created_at", ASCENDING)],
        name="audit_logs_user_created",
    )

    _ensure_index(
        db["revoked_tokens"],
        [("jti", ASCENDING)],
        unique=True,
        name="revoked_tokens_jti_unique",
    )
    _ensure_index(
        db["revoked_tokens"],
        [("expires_at", ASCENDING)],
        expire_after_seconds=0,
        name="revoked_tokens_expires_ttl",
    )


def _ensure_index(
    collection: Collection,
    keys: list[tuple[str, int]],
    *,
    name: str,
    unique: bool = False,
    expire_after_seconds: int | None = None,
) -> None:
    """Create an index unless an equivalent key/options index already exists."""
    expected_keys = list(keys)
    for existing in collection.list_indexes():
        if list(existing["key"].items()) != expected_keys:
            continue

        same_options = (
            bool(existing.get("unique", False)) == unique
            and existing.get("expireAfterSeconds") == expire_after_seconds
        )
        if same_options:
            return

        if existing.get("name") != name:
            raise RuntimeError(
                f"Index {existing.get('name')!r} on {collection.name!r} "
                f"has incompatible options for required index {name!r}."
            )
        break

    options: dict[str, Any] = {"name": name}
    if unique:
        options["unique"] = True
    if expire_after_seconds is not None:
        options["expireAfterSeconds"] = expire_after_seconds
    collection.create_index(expected_keys, **options)


app = FastAPI(
    title=settings.APP_NAME,
    description="AI-powered tax reconciliation and anomaly detection platform for India",
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

# ── CORS ───────────────────────────────────────────────────────────────────
# Allows the React frontend dev server to make cross-origin requests.
# In production, replace CORS_ORIGINS with the deployed frontend domain.
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ────────────────────────────────────────────────────────────────

app.include_router(auth_router)
app.include_router(documents_router)
app.include_router(reconciliation_router)
app.include_router(anomalies_router)
app.include_router(tax_validation_router)
app.include_router(explainability_router)
app.include_router(findings_router)
app.include_router(pipeline_router)


# ── Root endpoints ─────────────────────────────────────────────────────────
@app.get("/", tags=["System"])
def root():
    return {
        "message": "Tax Reconcile-AI API is running",
        "status": "success",
    }


@app.get("/health", tags=["System"])
def health_check():
    """
    Returns DB connectivity status.  The frontend uses this to show a
    'server unavailable' banner when the backend is unreachable.
    """
    try:
        client.admin.command("ping")
        return {"status": "healthy", "database": "connected"}
    except Exception:
        return {"status": "unhealthy", "database": "disconnected"}
