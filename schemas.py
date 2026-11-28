
import logging
import os
from pathlib import Path
from typing import Optional

from dotenv import load_dotenv
from pydantic import BaseModel, EmailStr

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env")

logger = logging.getLogger(__name__)


def _get_jwt_secret() -> str:
    """Return a non-empty JWT secret key from env vars, falling back safely for local dev."""
    for var_name in ("AUTHJWT_SECRET_KEY", "JWT_SECRET_KEY", "SECRET_KEY"):
        val = os.getenv(var_name, "").strip()
        if val:
            return val
    logger.warning(
        "AUTHJWT_SECRET_KEY is not set; using temporary development fallback key. "
        "Set AUTHJWT_SECRET_KEY in .env or your host environment variables for production."
    )
    return "dev-fallback-secret-change-in-production"


class SingUpModel(BaseModel):
    username: str
    email: EmailStr
    password: str
    is_active: Optional[bool] = True
    is_staff: Optional[bool] = False

    class Config:
        schema_extra = {
            "example": {
                "username": "chirag",
                "email": "chirag@example.com",
                "password": "securepassword",
                "is_active": True,
                "is_staff": False
            }
        }


class SignupResponse(BaseModel):
    message: str
    user_id: int


class Settings(BaseModel):
    authjwt_secret_key: str = _get_jwt_secret()


class LoginModel(BaseModel):
    username: str
    password: str

    class Config:
        schema_extra = {
            "example": {
                "username": "chirag",
                "password": "securepassword"
            }
        }



class OrderModel(BaseModel):
       id: Optional[int] = None
       quantity: int
       status: Optional[str] = "pending"
       pizza_size: Optional[str] = "SMALL"
       user_id: Optional[int] = None

       class Config:
           orm_mode = True #this allows Pydantic to work with SQLAlchemy models and return them as JSON responses
           schema_extra = {
               "example": {
                     "quantity": 2,
                     "status": "pending",
                     "pizza_size": "MEDIUM",
                     "user_id": 1
               }
           }


class OrderStatusModel(BaseModel):
    status: Optional[str] = "pending"

    class Config:
        orm_mode = True
        schema_extra = {
            "example": {
                "status": "completed"
            }
        }
