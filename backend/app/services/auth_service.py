
import hashlib
import os
import uuid
from pathlib import Path
from datetime import datetime, timedelta, timezone

import jwt
from dotenv import load_dotenv
from pwdlib import PasswordHash


# Load backend/.env explicitly
ENV_FILE = Path(__file__).resolve().parents[2] / ".env"
load_dotenv(ENV_FILE)

# Initialize password hashing
password_hash = PasswordHash.recommended()

# Load JWT configuration
SECRET_KEY = os.getenv("JWT_SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("JWT_SECRET_KEY is missing from backend/.env")
if SECRET_KEY == "your-secret-key-here" or len(SECRET_KEY) < 32:
    raise RuntimeError(
        "JWT_SECRET_KEY must be replaced with a secret of at least 32 characters."
    )

ALGORITHM = "HS256"
ACCESS_TOKEN_MINUTES = 30


def hash_password(password: str) -> str:
    return password_hash.hash(password)


def verify_password(password: str, hashed_password: str) -> bool:
    return password_hash.verify(password, hashed_password)


def create_access_token(user_id: str) -> str:
    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=ACCESS_TOKEN_MINUTES)

    payload = {
        "sub": str(user_id),
        "jti": uuid.uuid4().hex,
        "exp": expires_at,
        "iat": now,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def get_token_identifier(token: str, payload: dict) -> str:
    """Return a stable unique key for a JWT (preferring its jti claim)."""
    jti = payload.get("jti")
    if isinstance(jti, str) and jti:
        return jti
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def decode_access_token(token: str) -> dict:
    return jwt.decode(
        token,
        SECRET_KEY,
        algorithms=[ALGORITHM],
    )
