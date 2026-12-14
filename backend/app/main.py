from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware

from app.api import assistant, geocoding, imagery, navigation, places, routes
from app.core.config import get_settings
from app.core.logging_config import setup_logging
from app.core.security import SecurityAndRateLimitMiddleware, verify_optional_api_token
from app.database.session import init_db
from app.services.ws_manager import ws_manager

settings = get_settings()
setup_logging(settings.LOG_LEVEL)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Production-oriented AI Smart 3D Navigation API using MapLibre, Cesium, OSRM, Geoapify, Mapillary, and Groq.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.add_middleware(SecurityAndRateLimitMiddleware)

auth_deps = [Depends(verify_optional_api_token)]
app.include_router(routes.router)
app.include_router(geocoding.router, dependencies=auth_deps)
app.include_router(navigation.router, dependencies=auth_deps)
app.include_router(places.router, dependencies=auth_deps)
app.include_router(imagery.router, dependencies=auth_deps)
app.include_router(assistant.router, dependencies=auth_deps)


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket) -> None:
    """Real-time WebSocket stream for navigation state, rerouting, and telemetry events."""
    await ws_manager.connect(websocket)
    try:
        while True:
            _ = await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)
