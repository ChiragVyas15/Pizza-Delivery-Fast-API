import inspect
import os
import re

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi
from fastapi.routing import APIRoute
from fastapi_jwt_auth import AuthJWT

from auth_routes import auth_router
from database import Base, engine
from order_routes import order_router
from schemas import Settings

app = FastAPI()

allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "*")
allowed_origins = (
    ["*"]
    if allowed_origins_env.strip() == "*"
    else [origin.strip() for origin in allowed_origins_env.split(",") if origin.strip()]
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def on_startup():
    """Ensure database tables exist when the application starts."""
    Base.metadata.create_all(bind=engine)


@AuthJWT.load_config
def get_config():
    return Settings()


@app.get("/", tags=["health"])
def health_check():
    """Health check endpoint confirming the Pizza Delivery API is running."""
    return {"status": "ok", "service": "Pizza Delivery API"}

app.include_router(order_router) #this includes the order_router from order_routes.py into the main FastAPI application
app.include_router(auth_router) #this includes the auth_router from auth_routes.py into the main FastAPI application


def custom_openapi():
    """Build and cache a custom OpenAPI schema with Bearer JWT security for protected routes."""
    if app.openapi_schema:
        return app.openapi_schema

    openapi_schema = get_openapi(
        title="Pizza Delivery API",
        version="1.0.0",
        description="Pizza Delivery API with JWT Authentication",
        routes=app.routes,
    )

    # Define Bearer JWT Authentication using an Authorization header apiKey scheme
    openapi_schema.setdefault("components", {})["securitySchemes"] = {
        "BearerAuth": {
            "type": "apiKey",
            "in": "header",
            "name": "Authorization",
            "description": "Enter: **'Bearer &lt;JWT&gt;'**, where JWT is the access token",
        }
    }

    # Scan routes and attach BearerAuth security to endpoints protected by JWT checks
    api_routes = [route for route in app.routes if isinstance(route, APIRoute)]
    jwt_pattern = re.compile(r"\b(jwt_required|fresh_jwt_required|jwt_optional|jwt_refresh_token_required)\b")

    for route in api_routes:
        path = getattr(route, "path", "")
        endpoint = getattr(route, "endpoint", None)
        methods = [method.lower() for method in getattr(route, "methods", set())]

        if not endpoint or path not in openapi_schema["paths"]:
            continue

        source = inspect.getsource(endpoint)
        if not jwt_pattern.search(source):
            continue

        for method in methods:
            if method in openapi_schema["paths"][path]:
                openapi_schema["paths"][path][method]["security"] = [
                    {"BearerAuth": []}
                ]

    app.openapi_schema = openapi_schema

    return app.openapi_schema


app.openapi = custom_openapi


