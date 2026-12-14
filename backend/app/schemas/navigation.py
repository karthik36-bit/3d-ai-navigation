from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, Field

from app.schemas.common import Coordinate

RouteProfile = Literal["driving", "walking", "cycling"]


class RouteRequest(BaseModel):
    origin: Coordinate
    destination: Coordinate
    profile: RouteProfile = "driving"
    alternatives: bool = False
    origin_label: Optional[str] = None
    destination_label: Optional[str] = None


class RouteStep(BaseModel):
    index: int
    instruction: str
    road_name: Optional[str] = None
    distance_m: float
    duration_s: float
    maneuver_type: str
    maneuver_modifier: Optional[str] = None
    location: Coordinate


class RouteOption(BaseModel):
    route_id: str
    profile: RouteProfile
    distance_m: float
    duration_s: float
    geometry: Dict[str, Any]  # GeoJSON LineString
    steps: List[RouteStep]
    summary: str
    traffic_aware: bool = False
    provider: str = "osrm"


class RouteResponse(BaseModel):
    route: RouteOption
    alternatives: List[RouteOption] = Field(default_factory=list)
    traffic_notice: str = "Estimated duration uses road-network speeds without live traffic."


class AlternativesResponse(BaseModel):
    routes: List[RouteOption]
    traffic_notice: str = "Estimated duration uses road-network speeds without live traffic."


class NavigationStartRequest(BaseModel):
    session_id: Optional[str] = None
    origin: Coordinate
    destination: Coordinate
    profile: RouteProfile = "driving"
    origin_label: Optional[str] = None
    destination_label: Optional[str] = None
    confirmed: bool = False
    consent_save_history: bool = False


class NavigationUpdateRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=64)
    current_location: Coordinate
    accuracy_m: Optional[float] = Field(default=None, ge=0.0)
    speed_mps: Optional[float] = Field(default=None, ge=0.0)
    heading_deg: Optional[float] = Field(default=None, ge=0.0, le=360.0)
    auto_reroute: bool = True


class NavigationStopRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=64)


class NavigationStateResponse(BaseModel):
    session_id: str
    status: Literal["idle", "preview", "navigating", "rerouted", "arrived", "stopped"]
    profile: RouteProfile
    route: Optional[RouteOption] = None
    current_step_index: int = 0
    next_instruction: Optional[RouteStep] = None
    remaining_distance_m: Optional[float] = None
    remaining_duration_s: Optional[float] = None
    deviation_detected: bool = False
    distance_from_route_m: Optional[float] = None
    gps_filtered: bool = False
    message: Optional[str] = None
