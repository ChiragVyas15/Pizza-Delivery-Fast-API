
from fastapi import APIRouter, Depends, HTTPException,Header
from sqlalchemy.orm import Session
from database import get_db
from schemas import SingUpModel, SignupResponse,LoginModel
from models import User
from werkzeug.security import check_password_hash, generate_password_hash
from fastapi_jwt_auth import AuthJWT
from fastapi.encoders import jsonable_encoder


auth_router = APIRouter(prefix="/auth", tags=["auth"])


@auth_router.post(
    "/signup",
    response_model=SignupResponse,
    status_code=201,
    summary="Create a new user"
)
def signup(user: SingUpModel, db: Session = Depends(get_db)):
    """
    ## Create a New User

    Registers a new user account with the provided details.

    **Access:** Public (no authentication required).

    **Request Body Fields:**
    - `username` (`str`, required): Unique username.
    - `email` (`str`, required): Valid, unique email address.
    - `password` (`str`, required): User password (stored hashed).
    - `is_active` (`bool`, optional): Whether the account is active (default `True`).
    - `is_staff` (`bool`, optional): Whether the user has superuser/staff privileges (default `False`).

    **Returns:**
    - Confirmation message and the newly created `user_id`.
    """

    existing_user = db.query(User).filter(
        (User.username == user.username) |
        (User.email == user.email)
    ).first()

    if existing_user:
        raise HTTPException(
            status_code=400,
            detail="Username or email already exists"
        )

    new_user = User(
        username=user.username,
        email=user.email,
        password=generate_password_hash(user.password),
        is_active=user.is_active,
        is_staff=user.is_staff
    )

    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    return {
        "message": "User created successfully",
        "user_id": new_user.id
    }


#login route will be implemented here in the future

@auth_router.post("/login")
async def login(login_data: LoginModel, Authorize: AuthJWT = Depends(), db: Session = Depends(get_db)):
    """
    ## Login User

    Authenticates a user with their credentials and issues JWT tokens.

    **Access:** Public (no authentication required).

    **Request Body Fields:**
    - `username` (`str`, required): Registered username.
    - `password` (`str`, required): Account password.

    **Returns:**
    - `access_token`: Short-lived JWT token for accessing protected endpoints.
    - `refresh_token`: JWT token used to obtain a new access token via `/auth/refresh`.
    """
    user = db.query(User).filter(User.username == login_data.username).first()

    if not user or not check_password_hash(user.password, login_data.password):
        raise HTTPException(status_code=400, detail="Invalid username or password")

    access_token = Authorize.create_access_token(subject=user.username)
    refresh_token = Authorize.create_refresh_token(subject=user.username)

    response = {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "user": {
            "id": user.id,
            "username": user.username,
            "email": user.email,
            "is_active": user.is_active,
            "is_staff": user.is_staff,
        },
    }

    return jsonable_encoder(response)


@auth_router.get("/me")
def get_current_user_profile(
    Authorize: AuthJWT = Depends(),
    db: Session = Depends(get_db),
):
    """
    ## Get Current User Profile

    Returns profile and role details for the currently authenticated user.

    **Access:** Logged-in user.

    **Authentication:** JWT access token required (`Authorization: Bearer <access_token>`).

    **Returns:**
    - User details (`id`, `username`, `email`, `is_active`, `is_staff`).
    """
    try:
        Authorize.jwt_required()
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    current_username = Authorize.get_jwt_subject()
    user = db.query(User).filter(User.username == current_username).first()

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    return {
        "id": user.id,
        "username": user.username,
        "email": user.email,
        "is_active": user.is_active,
        "is_staff": user.is_staff,
    }



#refresh token route will be implemented here in the future

@auth_router.post("/refresh")
def refresh(
    Authorize: AuthJWT = Depends(),
    authorization: str = Header(..., alias="Authorization")
):
    """
    ## Create a Fresh Access Token

    Generates a new JWT access token using a valid refresh token.

    **Access:** Authenticated user with a valid refresh token.

    **Authentication:** JWT refresh token required in the `Authorization` header (`Bearer <refresh_token>`).

    **Returns:**
    - `message`: Status message.
    - `access_token`: Newly generated JWT access token.
    - `token_type`: Token type (`bearer`).
    """
    try:
        # Validate the refresh token from Authorization header
        Authorize.jwt_refresh_token_required()

        # Get current user
        current_user = Authorize.get_jwt_subject()

        # Generate a new access token
        new_access_token = Authorize.create_access_token(
            subject=current_user
        )

        return {
            "message": "Access token generated successfully",
            "access_token": new_access_token,
            "token_type": "bearer"
        }

    except Exception as e:
        raise HTTPException(
            status_code=401,
            detail=str(e) or "Invalid or expired refresh token"
        )
