from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.database.session import get_db
from app.schemas.common import (
    Coordinate,
    CoverageCheckResponse,
    HealthResponse,
    MapConfigResponse,
    ServiceStatus,
)

router = APIRouter(tags=["System & Configuration"])


@router.get("/api/health", response_model=HealthResponse)
def health_check(db: Session = Depends(get_db)) -> HealthResponse:
    """Return application health and provider configuration status."""
    settings = get_settings()
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception as exc:
        db_status = f"error: {exc}"

    return HealthResponse(
        status="ok" if db_status == "ok" else "degraded",
        app_name=settings.APP_NAME,
        version=settings.APP_VERSION,
        database=db_status,
        services={
            "groq": ServiceStatus(
                configured=settings.is_groq_configured,
                status="ready" if settings.is_groq_configured else "missing_key",
                note=None if settings.is_groq_configured else "Set GROQ_API_KEY in backend/.env",
            ),
            "geoapify": ServiceStatus(
                configured=settings.is_geoapify_configured,
                status="ready" if settings.is_geoapify_configured else "missing_key",
                note=None if settings.is_geoapify_configured else "Set GEOAPIFY_API_KEY in backend/.env",
            ),
            "mapillary": ServiceStatus(
                configured=settings.is_mapillary_configured,
                status="ready" if settings.is_mapillary_configured else "missing_key",
                note=None
                if settings.is_mapillary_configured
                else "Set MAPILLARY_ACCESS_TOKEN in backend/.env for street-level imagery",
            ),
            "osrm": ServiceStatus(
                configured=True,
                status="ready",
                note=f"Routing server: {settings.OSRM_BASE_URL}",
            ),
        },
    )


@router.get("/api/config/map", response_model=MapConfigResponse)
def get_map_config() -> MapConfigResponse:
    """Return non-secret map configuration, attribution, and routing notices."""
    settings = get_settings()
    return MapConfigResponse(
        default_center=Coordinate(lat=13.0827, lon=80.2707),  # Chennai default view before GPS lock
        default_zoom=12,
        routing_provider="OSRM (OpenStreetMap road network)",
        supported_profiles=["driving", "walking", "cycling"],
        traffic_data_available=False,
        traffic_notice="Estimated travel durations are based on OSRM road-network speeds and do not include live traffic.",
        attribution={
            "osm": "© OpenStreetMap contributors",
            "openfreemap": "© OpenFreeMap",
            "cesium": "© Cesium ion © OpenStreetMap contributors",
            "geoapify": "Powered by Geoapify & OpenStreetMap",
            "mapillary": "Street imagery © Mapillary contributors (CC BY-SA 4.0)",
        },
        services={
            "openfreemap": True,
            "cesium": settings.PUBLIC_CESIUM_CONFIGURED,
            "geoapify": settings.is_geoapify_configured,
            "mapillary": settings.is_mapillary_configured,
            "groq": settings.is_groq_configured,
        },
    )


@router.get("/api/coverage/check", response_model=CoverageCheckResponse)
def check_coverage(
    lat: float = Query(..., ge=-90.0, le=90.0),
    lon: float = Query(..., ge=-180.0, le=180.0),
) -> CoverageCheckResponse:
    """Report available 2D, 3D Cesium, and Mapillary data layer configuration for coordinates."""
    settings = get_settings()
    notes = [
        "2D OpenFreeMap vector tiles with OpenStreetMap data are available globally.",
    ]
    if settings.PUBLIC_CESIUM_CONFIGURED:
        notes.append(
            "Cesium ion 3D terrain and OSM Buildings are enabled; building detail depends on OpenStreetMap footprint & height coverage in this area."
        )
    else:
        notes.append(
            "Cesium ion token is not configured; 3D globe falls back to ellipsoid surface without terrain or OSM 3D buildings."
        )

    if settings.is_mapillary_configured:
        notes.append("Mapillary street-level search is enabled; availability varies by contributor coverage.")
    else:
        notes.append("Mapillary token is not configured; street-level imagery search is currently disabled.")

    return CoverageCheckResponse(
        lat=lat,
        lon=lon,
        map_2d_available=True,
        cesium_3d_terrain_configured=settings.PUBLIC_CESIUM_CONFIGURED,
        cesium_osm_buildings_configured=settings.PUBLIC_CESIUM_CONFIGURED,
        mapillary_configured=settings.is_mapillary_configured,
        coverage_notes=notes,
    )
