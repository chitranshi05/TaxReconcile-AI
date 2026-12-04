
from datetime import datetime

from pydantic import BaseModel, EmailStr, Field



class UserRegister(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class UserLogin(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserResponse(BaseModel):
    id: str
    name: str
    email: EmailStr
    role: str = "USER"


class RegisterResponse(UserResponse):
    access_token: str
    token_type: str = "bearer"


class ManagedUserResponse(UserResponse):
    is_active: bool
    created_at: datetime | None = None


class UserActivationUpdate(BaseModel):
    is_active: bool
