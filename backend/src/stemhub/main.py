from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
import asyncio
import contextlib
import os
import logging
from contextlib import asynccontextmanager
from .app_version import MinimumAppVersionMiddleware, minimum_app_version
from .app_sign_in import router as app_sign_in_router
from .auth import router as auth_router
from .password_reset import router as password_reset_router
from .routers.activity import router as activity_router
from .routers.admin import router as admin_router
from .routers.beta import router as beta_router
from .routers.blobs import router as blobs_router
from .routers.branches import router as branches_router
from .routers.collaborators import router as collaborators_router
from .routers.community import router as community_router
from .routers.explore import router as explore_router
from .routers.projects import router as projects_router
from .routers.project_models import router as project_models_router
from .routers.pull_requests import router as pull_requests_router
from .routers.stats import router as stats_router
from .routers.users import router as users_router
from .routers.versions import router as versions_router
from .auth_purge import purge_auth_records_forever
from .database import AsyncSessionLocal, engine
from .migrations import check_migrations_async
from .logging_config import RequestIdMiddleware, configure_logging
from .validation_errors import install_validation_error_handler

configure_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Check that database schema is up to date before starting the application
    # This prevents starting the app with pending migrations, avoiding schema drift
    try:
        await check_migrations_async()
    except Exception as e:
        logger.error(f"Startup failed due to pending migrations: {e}")
        raise RuntimeError("Pending migrations found. Please run 'alembic upgrade head' before starting the application.") from e

    purge = asyncio.create_task(purge_auth_records_forever(AsyncSessionLocal))
    yield
    purge.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await purge

app = FastAPI(title="StemHub API", lifespan=lifespan)
install_validation_error_handler(app)

# CORS should support both local host aliases commonly used during development.
frontend_origins: list[str] = []
for origin in (
    os.getenv("FRONTEND_URL", "http://localhost:3000"),
    "http://localhost:3000",
    "http://127.0.0.1:3000",
    # The StemHub desktop app (stemhub-org/stemhub-desktop): built (src/main/routes.ts),
    # and its dev server (electron.vite.config.ts).
    "app://stemhub",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
):
    if origin and origin not in frontend_origins:
        frontend_origins.append(origin)

extra_frontend_origins = os.getenv("FRONTEND_URLS", "")
if extra_frontend_origins:
    for origin in extra_frontend_origins.split(","):
        origin = origin.strip()
        if origin and origin not in frontend_origins:
            frontend_origins.append(origin)

# Before the CORS one, so that its refusals can be read by the app's windows.
app.add_middleware(MinimumAppVersionMiddleware, minimum=minimum_app_version())
app.add_middleware(
    CORSMiddleware,
    allow_origins=frontend_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    # The web app names downloaded previews from this header.
    expose_headers=["Content-Disposition"],
)
app.add_middleware(RequestIdMiddleware)

app.include_router(auth_router)
app.include_router(app_sign_in_router)
app.include_router(password_reset_router)
app.include_router(projects_router)
app.include_router(branches_router)
app.include_router(versions_router)
app.include_router(collaborators_router)
app.include_router(stats_router)
app.include_router(activity_router)
app.include_router(admin_router)
app.include_router(beta_router)
app.include_router(explore_router)
app.include_router(community_router)
app.include_router(blobs_router)
app.include_router(pull_requests_router)
app.include_router(project_models_router)
app.include_router(users_router)


@app.get("/")
async def root():
    return {"message": "Welcome to the StemHub API"}


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.get("/ready")
async def ready():
    try:
        async with engine.connect() as conn:
            await conn.execute(text("SELECT 1"))
        return {"status": "ready"}
    except Exception:
        # Log the real exception server-side; don't leak it to callers,
        # since it can contain DB connection strings or internal hostnames.
        logger.exception("readiness check failed")
        from fastapi.responses import JSONResponse
        return JSONResponse(status_code=503, content={"status": "not_ready", "detail": "database unavailable"})
