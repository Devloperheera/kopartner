"""
KoPartner FastAPI application entry point.
"""
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware
from slowapi.util import get_remote_address

from app.core.config import settings
from app.core.exceptions import AppException
from app.core.logger import configure_logging, get_logger
from app.core.responses import error, AppJSONResponse

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    configure_logging(debug=settings.DEBUG)
    logger.info("startup", app=settings.APP_NAME, version=settings.APP_VERSION, debug=settings.DEBUG)
    yield
    logger.info("shutdown")


# ── App ───────────────────────────────────────────────────────────────────────

app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    docs_url="/api/docs" if settings.DEBUG else None,
    redoc_url="/api/redoc" if settings.DEBUG else None,
    lifespan=lifespan,
)

# ── Rate limiter ──────────────────────────────────────────────────────────────

limiter = Limiter(key_func=get_remote_address, enabled=False)
app.state.limiter = limiter
app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)
app.add_middleware(SlowAPIMiddleware)

# ── CORS ──────────────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Exception handlers ────────────────────────────────────────────────────────

@app.exception_handler(AppException)
async def app_exception_handler(request: Request, exc: AppException):
    logger.warning(
        "app_exception",
        path=request.url.path,
        status_code=exc.status_code,
        error_code=exc.error_code,
        detail=exc.detail,
    )
    return error(
        message=exc.detail,
        error_code=exc.error_code,
        status_code=exc.status_code,
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.error(
        "unhandled_exception",
        path=request.url.path,
        exc_info=True,
    )
    return AppJSONResponse(
        content={
            "success": False,
            "message": "Internal server error",
            "error_code": "INTERNAL_ERROR",
        },
        status_code=500,
    )


# ── Request logging middleware ────────────────────────────────────────────────

@app.middleware("http")
async def log_requests(request: Request, call_next):
    import time
    start = time.time()
    # Log request
    logger.info(
        "request_in",
        method=request.method,
        path=request.url.path,
        query=str(request.query_params) if request.query_params else None,
        client_ip=request.client.host if request.client else None,
    )
    response = await call_next(request)
    duration_ms = round((time.time() - start) * 1000, 2)

    # Log response — warn on 4xx/5xx
    log_data = {
        "method": request.method,
        "path": request.url.path,
        "status": response.status_code,
        "duration_ms": duration_ms,
    }
    if response.status_code >= 500:
        logger.error("response_error", **log_data)
    elif response.status_code >= 400:
        logger.warning("response_client_error", **log_data)
    else:
        logger.info("response_out", **log_data)

    return response


# ── Routers ───────────────────────────────────────────────────────────────────

from app.modules.auth.router import router as auth_router
from app.modules.user.router import router as user_router
from app.modules.notification.router import router as notification_router
from app.modules.services.router import router as services_router
from app.modules.payment.router import router as payment_router
from app.modules.search.router import router as search_router
from app.modules.admin.router import router as admin_router

app.include_router(auth_router, prefix="/api/v1")
app.include_router(user_router, prefix="/api/v1")
app.include_router(notification_router, prefix="/api/v1")
app.include_router(services_router, prefix="/api/v1")
app.include_router(payment_router, prefix="/api/v1")
app.include_router(search_router, prefix="/api/v1")
app.include_router(admin_router, prefix="/api/v1")


# ── WebSocket ─────────────────────────────────────────────────────────────────

from fastapi import WebSocket, WebSocketDisconnect
from app.core.websocket import ws_manager
from app.core.security import decode_access_token_safe


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    """
    WebSocket endpoint for real-time notifications.
    Client must send auth token as first message after connecting.
    Protocol:
      1. Client connects to ws://host/ws
      2. Client sends: {"token": "<access_token>"}
      3. Server validates token and starts pushing events
      4. Server sends: {"event": "...", "data": {...}, "timestamp": "..."}
    """
    await websocket.accept()

    # Wait for auth message
    try:
        auth_msg = await asyncio.wait_for(websocket.receive_json(), timeout=10.0)
    except Exception:
        await websocket.close(code=4001, reason="Auth timeout")
        return

    token = auth_msg.get("token")
    if not token:
        await websocket.close(code=4002, reason="Missing token")
        return

    # Validate token
    user_id = decode_access_token_safe(token)
    if not user_id:
        await websocket.close(code=4003, reason="Invalid token")
        return

    # Register connection (re-accept not needed since we already accepted)
    # We need to register without calling accept again
    async with ws_manager._lock:
        if user_id not in ws_manager._connections:
            ws_manager._connections[user_id] = set()
        ws_manager._connections[user_id].add(websocket)

    logger.info("ws_authenticated", user_id=user_id)

    # Send initial connected confirmation
    await websocket.send_json({
        "event": "connected",
        "data": {"user_id": user_id},
    })

    # Keep connection alive — listen for pings or disconnect
    try:
        while True:
            msg = await websocket.receive_text()
            # Handle client ping
            if msg == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
    finally:
        await ws_manager.disconnect(user_id, websocket)


import asyncio


@app.get("/health", tags=["health"])
async def health():
    return {"status": "ok", "version": settings.APP_VERSION}
