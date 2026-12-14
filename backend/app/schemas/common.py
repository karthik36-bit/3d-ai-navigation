from typing import Dict, Optional
from pydantic import BaseModel, Field


class Coordinate(BaseModel):
    """WGS84 geographic coordinate pair."""

    lat: float = Field(..., ge=-90.0, le=90.0, description="Latitude in decimal degrees")
    lon: float = Field(..., ge=-180.0, le=180.0, description="Longitude in decimal degrees")


class ServiceStatus(BaseModel):
    configured: bool
    status: str
    note: Optional[str] = None


class HealthResponse(BaseModel):
    status: str
    app_name: str
    version: str
    database: str
    services: Dict[str, ServiceStatus]


class MapConfigResponse(BaseModel):
    """Public map configuration hints without exposing private backend keys."""

    default_center: Coordinate
    default_zoom: int
    routing_provider: str
    supported_profiles: list[str]
    traffic_data_available: bool = False
    traffic_notice: str = "Durations are road-network estimates without live traffic feeds."
    attribution: Dict[str, str]
    services: Dict[str, bool]


class CoverageCheckResponse(BaseModel):
    lat: float
    lon: float
    map_2d_available: bool = True
    cesium_3d_terrain_configured: bool
    cesium_osm_buildings_configured: bool
    mapillary_configured: bool
    coverage_notes: list[str]
