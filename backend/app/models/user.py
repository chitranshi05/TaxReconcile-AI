"""
app/models/user.py

Factory function that builds the dict inserted into MongoDB's 'users' collection.
Keeping this as a plain function (not a class) keeps it simple and avoids
ObjectId / Pydantic round-trip issues when working with pymongo directly.
"""

from datetime import datetime, timezone


def create_user(
    name: str,
    email: str,
    hashed_password: str,
    role: str = "USER",
) -> dict:
    """
    Return a new user document ready to be inserted into MongoDB.

    Fields
    ------
    name            : Display name (2–100 chars, validated at API layer).
    email           : Lower-cased, stripped email address (unique).
    hashed_password : Argon2 hash produced by auth_service.hash_password().
    role            : "USER" (default) or "ADMIN".
    is_active       : True — account is active immediately on registration.
    created_at      : UTC timestamp of account creation.
    """
    return {
        "name": name,
        "email": email,
        "hashed_password": hashed_password,
        "role": role,
        "is_active": True,
        "created_at": datetime.now(timezone.utc),
    }
