import logging
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, ValidationError, model_validator

from app.core.config import get_settings
from app.schemas.assistant import ClientContext, ToolExecutionResult
from app.schemas.common import Coordinate
from app.schemas.navigation import RouteProfile
from app.schemas.places import PlaceCategory
from app.services.geocoding_service import search_places_or_addresses
from app.services.gps_service import distance_to_polyline_m, haversine_distance_m
from app.services.imagery_service import search_street_imagery
from app.services.places_service import find_nearby_places
from app.services.routing_service import calculate_routes

logger = logging.getLogger(__name__)


# --- Pydantic argument schemas for navigation tools ---

class GetCurrentLocationArgs(BaseModel):
    pass


class SearchLocationArgs(BaseModel):
    query: str = Field(..., min_length=1, max_length=256)
    limit: int = Field(default=5, ge=1, le=10)


class SetOriginArgs(BaseModel):
    use_current_location: bool = False
    lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    label: Optional[str] = None

    @model_validator(mode="after")
    def validate_origin_input(self):
        if not self.use_current_location:
            if (self.lat is None) != (self.lon is None):
                raise ValueError("Both lat and lon must be provided together.")
            if self.lat is None or self.lon is None:
                raise ValueError("Provide lat and lon or set use_current_location=true.")
        return self


class SetDestinationArgs(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lon: float = Field(..., ge=-180.0, le=180.0)
    label: Optional[str] = None


class SwapOriginDestinationArgs(BaseModel):
    pass


class CalculateRouteArgs(BaseModel):
    destination_lat: float = Field(..., ge=-90.0, le=90.0)
    destination_lon: float = Field(..., ge=-180.0, le=180.0)
    destination_label: Optional[str] = None
    origin_lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    origin_lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    origin_label: Optional[str] = None
    profile: Optional[RouteProfile] = None

    @model_validator(mode="after")
    def validate_origin_pair(self):
        if (self.origin_lat is None) != (self.origin_lon is None):
            raise ValueError("Both origin_lat and origin_lon must be provided together.")
        return self


class FindNearbyPlacesArgs(BaseModel):
    category: PlaceCategory
    lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    radius_m: int = Field(default=3000, ge=100, le=25000)
    limit: int = Field(default=8, ge=1, le=25)

    @model_validator(mode="after")
    def validate_location_pair(self):
        if (self.lat is None) != (self.lon is None):
            raise ValueError("Both lat and lon must be provided together.")
        return self


class GetRouteInformationArgs(BaseModel):
    pass


class GetAlternativeRoutesArgs(BaseModel):
    origin_lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    origin_lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    destination_lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    destination_lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    profile: Optional[RouteProfile] = None

    @model_validator(mode="after")
    def validate_pairs(self):
        if (self.origin_lat is None) != (self.origin_lon is None):
            raise ValueError("Both origin_lat and origin_lon must be provided together.")
        if (self.destination_lat is None) != (self.destination_lon is None):
            raise ValueError("Both destination_lat and destination_lon must be provided together.")
        return self


class DetectRouteDeviationArgs(BaseModel):
    route_coordinates: List[List[float]] = Field(default_factory=list)
    threshold_m: float = Field(default=55.0, ge=10.0, le=500.0)


class Check3DCoverageArgs(BaseModel):
    lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)

    @model_validator(mode="after")
    def validate_coordinate_pair(self):
        if (self.lat is None) != (self.lon is None):
            raise ValueError("Both lat and lon must be provided together.")
        return self


class FindStreetviewImageryArgs(BaseModel):
    lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    radius_m: int = Field(default=250, ge=25, le=2000)

    @model_validator(mode="after")
    def validate_coordinate_pair(self):
        if (self.lat is None) != (self.lon is None):
            raise ValueError("Both lat and lon must be provided together.")
        return self


class ChangeTravelModeArgs(BaseModel):
    profile: RouteProfile


class ChangeVisualizationModeArgs(BaseModel):
    mode: Literal["2d", "3d_globe", "3d_city"]


class StartNavigationArgs(BaseModel):
    destination_lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    destination_lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    destination_label: Optional[str] = None
    profile: Optional[RouteProfile] = None

    @model_validator(mode="after")
    def validate_destination_pair(self):
        if (self.destination_lat is None) != (self.destination_lon is None):
            raise ValueError("Both destination_lat and destination_lon must be provided together.")
        return self


class StopNavigationArgs(BaseModel):
    pass


GROQ_TOOL_DEFINITIONS: List[Dict[str, Any]] = [
    {
        "type": "function",
        "function": {
            "name": "get_current_location",
            "description": "Return the user's current GPS coordinates and accuracy if live GPS tracking is active and permitted.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "search_location",
            "description": "Search for a real place, city, landmark, or address using Geoapify. Always search before using any coordinates.",
            "parameters": {
                "type": "object",
                "properties": {
                    "query": {"type": "string", "description": "Address, city, or place name to search"},
                    "limit": {"type": "integer", "minimum": 1, "maximum": 10},
                },
                "required": ["query"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "set_origin",
            "description": "Set the route starting position either to the user's current GPS location (use_current_location=true) or to coordinates returned by search_location.",
            "parameters": {
                "type": "object",
                "properties": {
                    "use_current_location": {"type": "boolean"},
                    "lat": {"type": "number"},
                    "lon": {"type": "number"},
                    "label": {"type": "string"},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "set_destination",
            "description": "Set the route destination to coordinates returned by search_location.",
            "parameters": {
                "type": "object",
                "properties": {
                    "lat": {"type": "number"},
                    "lon": {"type": "number"},
                    "label": {"type": "string"},
                },
                "required": ["lat", "lon"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "swap_origin_destination",
            "description": "Swap the current starting position (origin) and destination and recalculate the route if both are valid.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "find_nearby_places",
            "description": "Find real nearby places by category around current GPS or specified Geoapify-searched coordinates. Never guess coordinates.",
            "parameters": {
                "type": "object",
                "properties": {
                    "category": {
                        "type": "string",
                        "enum": [
                            "hospitals",
                            "restaurants",
                            "hotels",
                            "petrol_stations",
                            "atms",
                            "parking",
                            "shopping_centres",
                            "pharmacies",
                            "tourist_attractions",
                        ],
                    },
                    "lat": {"type": "number"},
                    "lon": {"type": "number"},
                    "radius_m": {"type": "integer", "minimum": 100, "maximum": 25000},
                    "limit": {"type": "integer", "minimum": 1, "maximum": 25},
                },
                "required": ["category"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "calculate_route",
            "description": "Calculate a route from explicit origin (or active origin / current GPS) to a destination via OSRM.",
            "parameters": {
                "type": "object",
                "properties": {
                    "destination_lat": {"type": "number"},
                    "destination_lon": {"type": "number"},
                    "destination_label": {"type": "string"},
                    "origin_lat": {"type": "number"},
                    "origin_lon": {"type": "number"},
                    "origin_label": {"type": "string"},
                    "profile": {"type": "string", "enum": ["driving", "walking", "cycling"]},
                },
                "required": ["destination_lat", "destination_lon"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_route_information",
            "description": "Get active origin, destination, distance, estimated duration, travel mode, and navigation status.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
    {
        "type": "function",
        "function": {
            "name": "get_alternative_routes",
            "description": "Calculate alternative routes between the active origin (or current GPS) and active/specified destination.",
            "parameters": {
                "type": "object",
                "properties": {
                    "origin_lat": {"type": "number"},
                    "origin_lon": {"type": "number"},
                    "destination_lat": {"type": "number"},
                    "destination_lon": {"type": "number"},
                    "profile": {"type": "string", "enum": ["driving", "walking", "cycling"]},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "change_travel_mode",
            "description": "Change the active travel mode between driving, walking, and cycling, recalculating the route if origin and destination are set.",
            "parameters": {
                "type": "object",
                "properties": {
                    "profile": {"type": "string", "enum": ["driving", "walking", "cycling"]},
                },
                "required": ["profile"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "change_visualization_mode",
            "description": "Switch the map view between 2D MapLibre, 3D Globe, or 3D City.",
            "parameters": {
                "type": "object",
                "properties": {
                    "mode": {"type": "string", "enum": ["2d", "3d_globe", "3d_city"]},
                },
                "required": ["mode"],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "start_navigation",
            "description": "Preview route and ask user to confirm starting navigation.",
            "parameters": {
                "type": "object",
                "properties": {
                    "destination_lat": {"type": "number"},
                    "destination_lon": {"type": "number"},
                    "destination_label": {"type": "string"},
                    "profile": {"type": "string", "enum": ["driving", "walking", "cycling"]},
                },
                "required": [],
            },
        },
    },
    {
        "type": "function",
        "function": {
            "name": "stop_navigation",
            "description": "Stop active turn-by-turn navigation.",
            "parameters": {"type": "object", "properties": {}, "required": []},
        },
    },
]

TOOL_SCHEMA_MAP = {
    "get_current_location": GetCurrentLocationArgs,
    "search_location": SearchLocationArgs,
    "search_destination": SearchLocationArgs,  # Backward-compatible alias
    "set_origin": SetOriginArgs,
    "set_destination": SetDestinationArgs,
    "swap_origin_destination": SwapOriginDestinationArgs,
    "calculate_route": CalculateRouteArgs,
    "find_nearby_places": FindNearbyPlacesArgs,
    "get_route_information": GetRouteInformationArgs,
    "get_alternative_routes": GetAlternativeRoutesArgs,
    "detect_route_deviation": DetectRouteDeviationArgs,
    "check_3d_coverage": Check3DCoverageArgs,
    "find_streetview_imagery": FindStreetviewImageryArgs,
    "change_travel_mode": ChangeTravelModeArgs,
    "change_visualization_mode": ChangeVisualizationModeArgs,
    "start_navigation": StartNavigationArgs,
    "stop_navigation": StopNavigationArgs,
}


def _coords_match(a: Optional[Coordinate], b: Coordinate) -> bool:
    return (
        a is not None
        and abs(a.lat - b.lat) <= 0.00001
        and abs(a.lon - b.lon) <= 0.00001
    )


def _resolve_effective_origin(context: ClientContext) -> tuple[Optional[Coordinate], Optional[str]]:
    if context.origin_mode == "my_location":
        if context.current_location is not None:
            return context.current_location, context.active_origin_label or "My Current Location"
        return None, None
    if context.active_origin is not None:
        return context.active_origin, context.active_origin_label or "Starting Position"
    return None, None


async def execute_validated_tool(
    tool_name: str,
    raw_arguments: Dict[str, Any],
    context: ClientContext,
    trusted_destinations: List[Coordinate] | None = None,
) -> ToolExecutionResult:
    """Validate arguments via Pydantic and execute the requested navigation tool safely."""
    schema_cls = TOOL_SCHEMA_MAP.get(tool_name)
    if schema_cls is None:
        return ToolExecutionResult(
            tool_name=tool_name,
            success=False,
            error=f"Unknown or unsupported tool '{tool_name}'.",
        )

    try:
        args = schema_cls.model_validate(raw_arguments or {})
    except ValidationError as exc:
        return ToolExecutionResult(
            tool_name=tool_name,
            success=False,
            error=f"Invalid tool arguments: {exc.errors()}",
        )

    try:
        trusted: List[Optional[Coordinate]] = [
            context.current_location,
            context.active_origin,
            context.active_destination,
            context.pending_destination,
        ]
        trusted.extend(trusted_destinations or [])

        def is_trusted_coordinate(coordinate: Coordinate) -> bool:
            return any(_coords_match(candidate, coordinate) for candidate in trusted)

        if tool_name == "get_current_location":
            if context.current_location is None:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Live GPS location is unavailable or permission was not granted. Ask the user to enable GPS or provide a starting address.",
                    ui_actions=[{"type": "request_location"}],
                )
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={
                    "lat": context.current_location.lat,
                    "lon": context.current_location.lon,
                    "accuracy_m": context.gps_accuracy_m,
                    "label": "My Current Location",
                },
            )

        if tool_name in ("search_location", "search_destination"):
            assert isinstance(args, SearchLocationArgs)
            res = await search_places_or_addresses(
                query=args.query,
                limit=args.limit,
                bias_lat=context.current_location.lat if context.current_location else None,
                bias_lon=context.current_location.lon if context.current_location else None,
                lang=context.language,
            )
            if not res.configured:
                return ToolExecutionResult(tool_name=tool_name, success=False, error=res.message)
            items = [item.model_dump() for item in res.results]
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={"query": args.query, "results": items, "count": len(items), "message": res.message},
                ui_actions=[
                    {"type": "set_search_results", "query": args.query, "results": items}
                ],
            )

        if tool_name == "set_origin":
            assert isinstance(args, SetOriginArgs)
            if args.use_current_location:
                if context.current_location is None:
                    return ToolExecutionResult(
                        tool_name=tool_name,
                        success=False,
                        error="Live GPS location is unavailable. Ask the user for GPS permission or a manual starting address.",
                        ui_actions=[{"type": "request_location"}],
                    )
                origin_coord = context.current_location
                origin_label = "My Current Location"
                origin_mode = "my_location"
            else:
                assert args.lat is not None and args.lon is not None
                origin_coord = Coordinate(lat=args.lat, lon=args.lon)
                if not is_trusted_coordinate(origin_coord):
                    return ToolExecutionResult(
                        tool_name=tool_name,
                        success=False,
                        error="Origin coordinates must come from a Geoapify search result or current GPS.",
                    )
                origin_label = args.label or f"{origin_coord.lat:.5f}, {origin_coord.lon:.5f}"
                origin_mode = "search"

            ui_actions: List[Dict[str, Any]] = [
                {
                    "type": "set_origin",
                    "origin": origin_coord.model_dump(),
                    "origin_label": origin_label,
                    "origin_mode": origin_mode,
                }
            ]
            data: Dict[str, Any] = {
                "origin": origin_coord.model_dump(),
                "origin_label": origin_label,
                "origin_mode": origin_mode,
            }

            existing_dest = context.active_destination or context.pending_destination
            if existing_dest is not None:
                routes = await calculate_routes(
                    origin=origin_coord,
                    destination=existing_dest,
                    profile=context.active_profile,
                    alternatives=True,
                )
                primary = routes[0]
                dest_label = context.active_destination_label or context.pending_destination_label or primary.summary
                data.update(
                    {
                        "route_recalculated": True,
                        "distance_m": primary.distance_m,
                        "duration_s": primary.duration_s,
                        "profile": primary.profile,
                        "destination_label": dest_label,
                    }
                )
                ui_actions.append(
                    {
                        "type": "preview_route",
                        "route": primary.model_dump(),
                        "alternatives": [r.model_dump() for r in routes[1:]],
                        "origin": origin_coord.model_dump(),
                        "origin_label": origin_label,
                        "origin_mode": origin_mode,
                        "destination": existing_dest.model_dump(),
                        "destination_label": dest_label,
                    }
                )

            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data=data,
                ui_actions=ui_actions,
            )

        if tool_name == "set_destination":
            assert isinstance(args, SetDestinationArgs)
            dest_coord = Coordinate(lat=args.lat, lon=args.lon)
            if not is_trusted_coordinate(dest_coord):
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Destination coordinates must come from a Geoapify search result or a selected destination.",
                )
            dest_label = args.label or f"{dest_coord.lat:.5f}, {dest_coord.lon:.5f}"
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={
                    "destination": dest_coord.model_dump(),
                    "destination_label": dest_label,
                },
                ui_actions=[
                    {
                        "type": "set_destination",
                        "destination": dest_coord.model_dump(),
                        "destination_label": dest_label,
                    }
                ],
            )

        if tool_name == "swap_origin_destination":
            old_origin, old_origin_label = _resolve_effective_origin(context)
            old_dest = context.active_destination or context.pending_destination
            old_dest_label = context.active_destination_label or context.pending_destination_label
            if old_origin is None or old_dest is None:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Both a valid starting position and destination are required to swap.",
                )

            new_origin = old_dest
            new_origin_label = old_dest_label or "Starting Position"
            new_dest = old_origin
            new_dest_label = old_origin_label or "Destination"

            routes = await calculate_routes(
                origin=new_origin,
                destination=new_dest,
                profile=context.active_profile,
                alternatives=True,
            )
            primary = routes[0]
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={
                    "origin": new_origin.model_dump(),
                    "origin_label": new_origin_label,
                    "destination": new_dest.model_dump(),
                    "destination_label": new_dest_label,
                    "distance_m": primary.distance_m,
                    "duration_s": primary.duration_s,
                    "profile": primary.profile,
                },
                ui_actions=[
                    {
                        "type": "swap_origin_destination",
                        "origin": new_origin.model_dump(),
                        "origin_label": new_origin_label,
                        "origin_mode": "search",
                        "destination": new_dest.model_dump(),
                        "destination_label": new_dest_label,
                        "route": primary.model_dump(),
                        "alternatives": [r.model_dump() for r in routes[1:]],
                    }
                ],
            )

        if tool_name == "calculate_route":
            assert isinstance(args, CalculateRouteArgs)
            if args.origin_lat is not None and args.origin_lon is not None:
                origin = Coordinate(lat=args.origin_lat, lon=args.origin_lon)
                if not is_trusted_coordinate(origin):
                    return ToolExecutionResult(
                        tool_name=tool_name,
                        success=False,
                        error="Origin coordinates must come from a Geoapify search result or the latest GPS location.",
                    )
                origin_label = args.origin_label or (
                    "My Current Location"
                    if _coords_match(context.current_location, origin)
                    else f"{origin.lat:.5f}, {origin.lon:.5f}"
                )
                origin_mode = "my_location" if _coords_match(context.current_location, origin) and context.origin_mode == "my_location" else "search"
            else:
                origin, origin_label = _resolve_effective_origin(context)
                origin_mode = context.origin_mode

            if origin is None:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Origin coordinates are missing and live GPS is unavailable.",
                )

            dest = Coordinate(lat=args.destination_lat, lon=args.destination_lon)
            if not is_trusted_coordinate(dest):
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Destination coordinates must come from a Geoapify search result or a selected destination.",
                )

            profile = args.profile or context.active_profile
            routes = await calculate_routes(origin=origin, destination=dest, profile=profile, alternatives=True)
            primary = routes[0]
            route_dict = primary.model_dump()
            dest_label = args.destination_label or primary.summary

            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={
                    "route_summary": primary.summary,
                    "distance_m": primary.distance_m,
                    "duration_s": primary.duration_s,
                    "profile": primary.profile,
                    "origin_label": origin_label,
                    "origin": origin.model_dump(),
                    "destination_label": dest_label,
                    "destination": dest.model_dump(),
                    "steps_count": len(primary.steps),
                    "alternatives_count": len(routes) - 1,
                    "traffic_aware": False,
                },
                ui_actions=[
                    {
                        "type": "preview_route",
                        "route": route_dict,
                        "alternatives": [r.model_dump() for r in routes[1:]],
                        "origin": origin.model_dump(),
                        "origin_label": origin_label,
                        "origin_mode": origin_mode,
                        "destination": dest.model_dump(),
                        "destination_label": dest_label,
                    }
                ],
            )

        if tool_name == "find_nearby_places":
            assert isinstance(args, FindNearbyPlacesArgs)
            lat = args.lat if args.lat is not None else (context.current_location.lat if context.current_location else None)
            lon = args.lon if args.lon is not None else (context.current_location.lon if context.current_location else None)
            if lat is None or lon is None:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Location is unavailable for nearby search. Enable GPS or provide coordinates.",
                )
            requested_center = Coordinate(lat=lat, lon=lon)
            if not is_trusted_coordinate(requested_center):
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Nearby search coordinates must come from current GPS or a Geoapify search result.",
                )
            res = await find_nearby_places(
                lat=lat,
                lon=lon,
                category=args.category,
                radius_m=args.radius_m,
                limit=args.limit,
            )
            if not res.configured:
                return ToolExecutionResult(tool_name=tool_name, success=False, error=res.message)
            places = [p.model_dump() for p in res.places]
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={"category": args.category, "places": places, "count": len(places)},
                ui_actions=[{"type": "set_nearby_places", "category": args.category, "places": places}],
            )

        if tool_name == "get_route_information":
            if context.active_destination is None and context.pending_destination is None:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="There is no active or planned route.",
                )
            straight_line_m = None
            origin, origin_label = _resolve_effective_origin(context)
            dest = context.active_destination or context.pending_destination
            if origin and dest:
                straight_line_m = round(
                    haversine_distance_m(origin.lat, origin.lon, dest.lat, dest.lon),
                    1,
                )
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={
                    "navigation_status": context.navigation_status,
                    "origin_mode": context.origin_mode,
                    "origin_label": origin_label,
                    "destination_label": context.active_destination_label or context.pending_destination_label,
                    "remaining_distance_m": context.remaining_distance_m,
                    "remaining_duration_s": context.remaining_duration_s,
                    "straight_line_distance_m": straight_line_m,
                    "profile": context.active_profile,
                },
            )

        if tool_name == "get_alternative_routes":
            assert isinstance(args, GetAlternativeRoutesArgs)
            if args.origin_lat is not None and args.origin_lon is not None:
                origin = Coordinate(lat=args.origin_lat, lon=args.origin_lon)
                if not is_trusted_coordinate(origin):
                    return ToolExecutionResult(
                        tool_name=tool_name,
                        success=False,
                        error="Origin coordinates must come from a Geoapify search result or current GPS.",
                    )
            else:
                origin, _ = _resolve_effective_origin(context)

            dest = (
                Coordinate(lat=args.destination_lat, lon=args.destination_lon)
                if args.destination_lat is not None and args.destination_lon is not None
                else (context.active_destination or context.pending_destination)
            )
            if origin is None or dest is None:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Need both a valid starting location and a destination to calculate alternative routes.",
                )
            if not is_trusted_coordinate(dest):
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Destination coordinates must come from a Geoapify search result or a selected destination.",
                )
            profile = args.profile or context.active_profile
            routes = await calculate_routes(origin=origin, destination=dest, profile=profile, alternatives=True)
            serialized = [r.model_dump() for r in routes]
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={
                    "count": len(routes),
                    "routes": [
                        {
                            "route_id": r.route_id,
                            "summary": r.summary,
                            "distance_m": r.distance_m,
                            "duration_s": r.duration_s,
                        }
                        for r in routes
                    ],
                },
                ui_actions=[{"type": "set_alternative_routes", "routes": serialized}],
            )

        if tool_name == "change_travel_mode":
            assert isinstance(args, ChangeTravelModeArgs)
            ui_actions: List[Dict[str, Any]] = [
                {"type": "change_travel_mode", "profile": args.profile}
            ]
            data: Dict[str, Any] = {"profile": args.profile}

            origin, origin_label = _resolve_effective_origin(context)
            dest = context.active_destination or context.pending_destination
            if origin is not None and dest is not None:
                routes = await calculate_routes(
                    origin=origin,
                    destination=dest,
                    profile=args.profile,
                    alternatives=True,
                )
                primary = routes[0]
                dest_label = context.active_destination_label or context.pending_destination_label or primary.summary
                data.update(
                    {
                        "route_recalculated": True,
                        "distance_m": primary.distance_m,
                        "duration_s": primary.duration_s,
                        "summary": primary.summary,
                    }
                )
                ui_actions.append(
                    {
                        "type": "preview_route",
                        "route": primary.model_dump(),
                        "alternatives": [r.model_dump() for r in routes[1:]],
                        "origin": origin.model_dump(),
                        "origin_label": origin_label,
                        "origin_mode": context.origin_mode,
                        "destination": dest.model_dump(),
                        "destination_label": dest_label,
                    }
                )

            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data=data,
                ui_actions=ui_actions,
            )

        if tool_name == "detect_route_deviation":
            assert isinstance(args, DetectRouteDeviationArgs)
            if context.current_location is None:
                return ToolExecutionResult(tool_name=tool_name, success=False, error="GPS location unavailable.")
            if not args.route_coordinates:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=True,
                    data={
                        "deviation_checked": False,
                        "note": "Route deviation is monitored continuously via /api/navigation/update during active navigation.",
                    },
                )
            dist_m, _ = distance_to_polyline_m(
                context.current_location.lat,
                context.current_location.lon,
                args.route_coordinates,
            )
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={
                    "deviation_detected": dist_m > args.threshold_m,
                    "distance_from_route_m": round(dist_m, 1),
                    "threshold_m": args.threshold_m,
                },
            )

        if tool_name == "check_3d_coverage":
            assert isinstance(args, Check3DCoverageArgs)
            settings = get_settings()
            selected_destination = context.active_destination or context.pending_destination
            lat = args.lat if args.lat is not None else (
                context.current_location.lat
                if context.current_location
                else (selected_destination.lat if selected_destination else None)
            )
            lon = args.lon if args.lon is not None else (
                context.current_location.lon
                if context.current_location
                else (selected_destination.lon if selected_destination else None)
            )
            if lat is None or lon is None:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="A current GPS position or selected destination is required to check 3D coverage.",
                )
            if args.lat is not None and not is_trusted_coordinate(Coordinate(lat=lat, lon=lon)):
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Coordinates must come from current GPS or a Geoapify search result.",
                )
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={
                    "lat": lat,
                    "lon": lon,
                    "cesium_3d_terrain_configured": settings.PUBLIC_CESIUM_CONFIGURED,
                    "cesium_osm_buildings_configured": settings.PUBLIC_CESIUM_CONFIGURED,
                    "mapillary_configured": settings.is_mapillary_configured,
                },
            )

        if tool_name == "find_streetview_imagery":
            assert isinstance(args, FindStreetviewImageryArgs)
            selected_destination = context.active_destination or context.pending_destination
            lat = args.lat if args.lat is not None else (
                context.current_location.lat
                if context.current_location
                else (selected_destination.lat if selected_destination else None)
            )
            lon = args.lon if args.lon is not None else (
                context.current_location.lon
                if context.current_location
                else (selected_destination.lon if selected_destination else None)
            )
            if lat is None or lon is None:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Coordinates are required to search street-level imagery.",
                )
            if args.lat is not None and not is_trusted_coordinate(Coordinate(lat=lat, lon=lon)):
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Coordinates must come from current GPS or a Geoapify search result.",
                )
            res = await search_street_imagery(lat=lat, lon=lon, radius_m=args.radius_m)
            return ToolExecutionResult(
                tool_name=tool_name,
                success=res.configured,
                data={
                    "configured": res.configured,
                    "count": len(res.images),
                    "images": [img.model_dump() for img in res.images[:5]],
                    "message": res.message,
                },
                ui_actions=[
                    {
                        "type": "open_street_view",
                        "lat": lat,
                        "lon": lon,
                        "imagery": res.model_dump(),
                    }
                ],
                error=None if res.configured else res.message,
            )

        if tool_name == "change_visualization_mode":
            assert isinstance(args, ChangeVisualizationModeArgs)
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={"mode": args.mode},
                ui_actions=[{"type": "change_mode", "mode": args.mode}],
            )

        if tool_name == "start_navigation":
            assert isinstance(args, StartNavigationArgs)
            origin, origin_label = _resolve_effective_origin(context)
            origin_mode = context.origin_mode

            dest = (
                Coordinate(lat=args.destination_lat, lon=args.destination_lon)
                if args.destination_lat is not None and args.destination_lon is not None
                else (context.pending_destination or context.active_destination)
            )
            dest_label = args.destination_label or context.pending_destination_label or context.active_destination_label
            if dest is None:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="No destination selected. Search or choose a destination before starting navigation.",
                )
            if origin is None:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Live GPS location or a selected starting position is required to start navigation.",
                )
            if not is_trusted_coordinate(dest):
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="Destination coordinates must come from a Geoapify search result or a selected destination.",
                )

            profile = args.profile or context.active_profile
            routes = await calculate_routes(
                origin=origin,
                destination=dest,
                profile=profile,
                alternatives=False,
            )
            route_dict = routes[0].model_dump()

            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={
                    "requires_confirmation": True,
                    "origin_label": origin_label,
                    "origin": origin.model_dump(),
                    "destination_label": dest_label or routes[0].summary,
                    "destination": dest.model_dump(),
                    "distance_m": routes[0].distance_m,
                    "duration_s": routes[0].duration_s,
                    "profile": profile,
                },
                ui_actions=[
                    {
                        "type": "preview_route",
                        "route": route_dict,
                        "origin": origin.model_dump(),
                        "origin_label": origin_label,
                        "origin_mode": origin_mode,
                        "destination": dest.model_dump(),
                        "destination_label": dest_label or routes[0].summary,
                        "requires_confirmation": True,
                    }
                ],
            )

        if tool_name == "stop_navigation":
            if not context.active_session_id:
                return ToolExecutionResult(
                    tool_name=tool_name,
                    success=False,
                    error="There is no active navigation session to stop.",
                )
            return ToolExecutionResult(
                tool_name=tool_name,
                success=True,
                data={"stopped": True},
                ui_actions=[{"type": "stop_navigation"}],
            )

    except Exception as exc:
        logger.exception("Tool execution error in %s", tool_name)
        return ToolExecutionResult(tool_name=tool_name, success=False, error=str(exc))

    return ToolExecutionResult(tool_name=tool_name, success=False, error="Unhandled tool execution path.")
