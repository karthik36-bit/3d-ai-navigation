import json
import time
import uuid
from typing import Dict

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.models.navigation import GpsBreadcrumb, NavigationSession
from app.schemas.common import Coordinate
from app.schemas.navigation import (
    AlternativesResponse,
    NavigationStartRequest,
    NavigationStateResponse,
    NavigationStopRequest,
    NavigationUpdateRequest,
    RouteOption,
    RouteRequest,
    RouteResponse,
)
from app.services.gps_service import (
    GpsFix,
    distance_to_polyline_m,
    haversine_distance_m,
    is_valid_gps_jump,
)
from app.services.routing_service import calculate_routes
from app.services.ws_manager import ws_manager

router = APIRouter(prefix="/api/navigation", tags=["Navigation & Routing"])

DEVIATION_THRESHOLD_METERS = 55.0
ARRIVAL_THRESHOLD_METERS = 35.0

# In-memory cache of last accepted GPS fix and parsed route per session for fast telemetry checks
_LAST_FIX_CACHE: Dict[str, GpsFix] = {}
_SESSION_ROUTE_CACHE: Dict[str, RouteOption] = {}


@router.post("/route", response_model=RouteResponse)
async def compute_route(payload: RouteRequest) -> RouteResponse:
    """Calculate a real route (and optional alternatives) via OSRM."""
    try:
        routes = await calculate_routes(
            origin=payload.origin,
            destination=payload.destination,
            profile=payload.profile,
            alternatives=payload.alternatives,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return RouteResponse(route=routes[0], alternatives=routes[1:])


@router.post("/alternatives", response_model=AlternativesResponse)
async def compute_alternatives(payload: RouteRequest) -> AlternativesResponse:
    """Fetch alternative routes between origin and destination via OSRM."""
    try:
        routes = await calculate_routes(
            origin=payload.origin,
            destination=payload.destination,
            profile=payload.profile,
            alternatives=True,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    return AlternativesResponse(routes=routes)


@router.post("/start", response_model=NavigationStateResponse)
async def start_navigation(
    payload: NavigationStartRequest,
    db: Session = Depends(get_db),
) -> NavigationStateResponse:
    """Initialize or start a turn-by-turn navigation session."""
    try:
        routes = await calculate_routes(
            origin=payload.origin,
            destination=payload.destination,
            profile=payload.profile,
            alternatives=False,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc

    primary_route = routes[0]
    session_id = payload.session_id or f"nav_{uuid.uuid4().hex[:12]}"
    nav_status = "navigating" if payload.confirmed else "preview"

    db_session = db.query(NavigationSession).filter(NavigationSession.session_id == session_id).first()
    if db_session is None:
        db_session = NavigationSession(session_id=session_id)
        db.add(db_session)

    db_session.status = nav_status
    db_session.profile = payload.profile
    db_session.origin_lat = payload.origin.lat
    db_session.origin_lon = payload.origin.lon
    db_session.origin_label = payload.origin_label
    db_session.dest_lat = payload.destination.lat
    db_session.dest_lon = payload.destination.lon
    db_session.dest_label = payload.destination_label
    db_session.route_distance_m = primary_route.distance_m
    db_session.route_duration_s = primary_route.duration_s
    db_session.route_geometry_json = primary_route.model_dump_json()
    db_session.current_step_index = 0
    db_session.consent_save_history = payload.consent_save_history
    db.commit()

    _SESSION_ROUTE_CACHE[session_id] = primary_route
    _LAST_FIX_CACHE[session_id] = GpsFix(
        lat=payload.origin.lat,
        lon=payload.origin.lon,
        timestamp_s=time.time(),
    )

    state = NavigationStateResponse(
        session_id=session_id,
        status=nav_status,
        profile=payload.profile,
        route=primary_route,
        current_step_index=0,
        next_instruction=primary_route.steps[0] if primary_route.steps else None,
        remaining_distance_m=primary_route.distance_m,
        remaining_duration_s=primary_route.duration_s,
        deviation_detected=False,
        distance_from_route_m=0.0,
        message="Navigation started." if payload.confirmed else "Route ready for confirmation.",
    )
    await ws_manager.broadcast("navigation_state", state.model_dump())
    return state


@router.post("/update", response_model=NavigationStateResponse)
async def update_navigation(
    payload: NavigationUpdateRequest,
    db: Session = Depends(get_db),
) -> NavigationStateResponse:
    """Process a live GPS update, track route progress, and trigger rerouting on deviation."""
    db_session = (
        db.query(NavigationSession)
        .filter(NavigationSession.session_id == payload.session_id)
        .first()
    )
    if db_session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Navigation session not found.")

    active_route = _SESSION_ROUTE_CACHE.get(payload.session_id)
    if active_route is None and db_session.route_geometry_json:
        active_route = RouteOption.model_validate_json(db_session.route_geometry_json)
        _SESSION_ROUTE_CACHE[payload.session_id] = active_route

    if active_route is None or db_session.dest_lat is None or db_session.dest_lon is None:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No active route on session.")

    new_fix = GpsFix(
        lat=payload.current_location.lat,
        lon=payload.current_location.lon,
        timestamp_s=time.time(),
        accuracy_m=payload.accuracy_m,
    )
    prev_fix = _LAST_FIX_CACHE.get(payload.session_id)
    if not is_valid_gps_jump(prev_fix, new_fix):
        return NavigationStateResponse(
            session_id=payload.session_id,
            status=db_session.status,  # type: ignore[arg-type]
            profile=db_session.profile,  # type: ignore[arg-type]
            route=active_route,
            current_step_index=db_session.current_step_index,
            next_instruction=(
                active_route.steps[db_session.current_step_index]
                if db_session.current_step_index < len(active_route.steps)
                else None
            ),
            remaining_distance_m=db_session.route_distance_m,
            remaining_duration_s=db_session.route_duration_s,
            gps_filtered=True,
            message="Discarded implausible GPS coordinate jump.",
        )

    _LAST_FIX_CACHE[payload.session_id] = new_fix
    if db_session.consent_save_history:
        db.add(
            GpsBreadcrumb(
                session_ref_id=db_session.id,
                lat=payload.current_location.lat,
                lon=payload.current_location.lon,
                accuracy_m=payload.accuracy_m,
                speed_mps=payload.speed_mps,
                heading_deg=payload.heading_deg,
            )
        )

    # Check arrival
    dist_to_dest = haversine_distance_m(
        payload.current_location.lat,
        payload.current_location.lon,
        db_session.dest_lat,
        db_session.dest_lon,
    )
    if dist_to_dest <= ARRIVAL_THRESHOLD_METERS:
        db_session.status = "arrived"
        db.commit()
        arrived_state = NavigationStateResponse(
            session_id=payload.session_id,
            status="arrived",
            profile=db_session.profile,  # type: ignore[arg-type]
            route=active_route,
            current_step_index=max(0, len(active_route.steps) - 1),
            next_instruction=active_route.steps[-1] if active_route.steps else None,
            remaining_distance_m=0.0,
            remaining_duration_s=0.0,
            deviation_detected=False,
            distance_from_route_m=0.0,
            message="You have arrived at your destination.",
        )
        await ws_manager.broadcast("navigation_state", arrived_state.model_dump())
        return arrived_state

    # Check deviation from route polyline
    coords = active_route.geometry.get("coordinates", [])
    dist_from_route, closest_vertex_idx = distance_to_polyline_m(
        payload.current_location.lat,
        payload.current_location.lon,
        coords,
    )

    deviation_detected = dist_from_route > DEVIATION_THRESHOLD_METERS
    if deviation_detected and payload.auto_reroute:
        try:
            rerouted = await calculate_routes(
                origin=payload.current_location,
                destination=Coordinate(lat=db_session.dest_lat, lon=db_session.dest_lon),
                profile=db_session.profile,  # type: ignore[arg-type]
                alternatives=False,
            )
            active_route = rerouted[0]
            _SESSION_ROUTE_CACHE[payload.session_id] = active_route
            db_session.route_geometry_json = active_route.model_dump_json()
            db_session.route_distance_m = active_route.distance_m
            db_session.route_duration_s = active_route.duration_s
            db_session.current_step_index = 0
            db_session.status = "rerouted"
            db.commit()

            rerouted_state = NavigationStateResponse(
                session_id=payload.session_id,
                status="rerouted",
                profile=db_session.profile,  # type: ignore[arg-type]
                route=active_route,
                current_step_index=0,
                next_instruction=active_route.steps[0] if active_route.steps else None,
                remaining_distance_m=active_route.distance_m,
                remaining_duration_s=active_route.duration_s,
                deviation_detected=True,
                distance_from_route_m=round(dist_from_route, 1),
                message=f"Off route by {round(dist_from_route)} m. Rerouted automatically.",
            )
            await ws_manager.broadcast("navigation_rerouted", rerouted_state.model_dump())
            return rerouted_state
        except RuntimeError as exc:
            db.commit()
            return NavigationStateResponse(
                session_id=payload.session_id,
                status="navigating",
                profile=db_session.profile,  # type: ignore[arg-type]
                route=active_route,
                current_step_index=db_session.current_step_index,
                next_instruction=(
                    active_route.steps[db_session.current_step_index]
                    if db_session.current_step_index < len(active_route.steps)
                    else None
                ),
                remaining_distance_m=round(dist_to_dest, 1),
                remaining_duration_s=db_session.route_duration_s,
                deviation_detected=True,
                distance_from_route_m=round(dist_from_route, 1),
                message=f"Off route by {round(dist_from_route)} m; reroute failed: {exc}",
            )

    # Advance step index based on nearest upcoming maneuver
    step_idx = db_session.current_step_index
    for idx in range(step_idx, len(active_route.steps)):
        step_coord = active_route.steps[idx].location
        d_step = haversine_distance_m(
            payload.current_location.lat,
            payload.current_location.lon,
            step_coord.lat,
            step_coord.lon,
        )
        if d_step < 28.0 and idx + 1 < len(active_route.steps):
            step_idx = idx + 1

    # Estimate remaining distance/duration proportionally from route vertices
    total_vertices = max(1, len(coords) - 1)
    progress_ratio = min(1.0, max(0.0, closest_vertex_idx / total_vertices))
    rem_dist = max(dist_to_dest, active_route.distance_m * (1.0 - progress_ratio))
    rem_dur = active_route.duration_s * (rem_dist / max(1.0, active_route.distance_m))

    db_session.current_step_index = step_idx
    db_session.status = "navigating"
    db.commit()

    state = NavigationStateResponse(
        session_id=payload.session_id,
        status="navigating",
        profile=db_session.profile,  # type: ignore[arg-type]
        route=active_route,
        current_step_index=step_idx,
        next_instruction=active_route.steps[step_idx] if step_idx < len(active_route.steps) else None,
        remaining_distance_m=round(rem_dist, 1),
        remaining_duration_s=round(rem_dur, 1),
        deviation_detected=deviation_detected,
        distance_from_route_m=round(dist_from_route, 1),
    )
    await ws_manager.broadcast("navigation_state", state.model_dump())
    return state


@router.post("/stop", response_model=NavigationStateResponse)
async def stop_navigation(
    payload: NavigationStopRequest,
    db: Session = Depends(get_db),
) -> NavigationStateResponse:
    """Stop an active navigation session."""
    db_session = (
        db.query(NavigationSession)
        .filter(NavigationSession.session_id == payload.session_id)
        .first()
    )
    if db_session is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Navigation session not found.")

    db_session.status = "stopped"
    db.commit()
    _SESSION_ROUTE_CACHE.pop(payload.session_id, None)
    _LAST_FIX_CACHE.pop(payload.session_id, None)

    state = NavigationStateResponse(
        session_id=payload.session_id,
        status="stopped",
        profile=db_session.profile,  # type: ignore[arg-type]
        message="Navigation stopped.",
    )
    await ws_manager.broadcast("navigation_stopped", state.model_dump())
    return state
