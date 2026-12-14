import logging
import uuid
from typing import List, Tuple

import httpx

from app.core.config import get_settings
from app.schemas.common import Coordinate
from app.schemas.navigation import RouteOption, RouteProfile, RouteStep
from app.services.http_client import create_async_client

logger = logging.getLogger(__name__)


def _format_maneuver_instruction(step: dict) -> str:
    maneuver = step.get("maneuver") or {}
    m_type = str(maneuver.get("type") or "continue")
    modifier = maneuver.get("modifier")
    road_name = (step.get("name") or "").strip()

    if m_type == "depart":
        base = "Head"
        if modifier:
            base = f"Head {modifier}"
    elif m_type == "arrive":
        return f"Arrive at {road_name}" if road_name else "Arrive at your destination"
    elif m_type == "roundabout":
        exit_num = maneuver.get("exit")
        base = f"Enter roundabout and take exit {exit_num}" if exit_num else "Enter roundabout"
    elif m_type in ("turn", "end of road", "fork", "merge", "on ramp", "off ramp"):
        mod_text = modifier.replace("_", " ") if modifier else "ahead"
        base = f"Turn {mod_text}" if m_type == "turn" else f"{m_type.title()} {mod_text}"
    else:
        mod_text = f" {modifier.replace('_', ' ')}" if modifier else ""
        base = f"Continue{mod_text}"

    return f"{base} onto {road_name}" if road_name else base


def _is_public_project_osrm_demo(base_url: str) -> bool:
    return "router.project-osrm.org" in base_url.lower()


def _profile_endpoint_candidates(profile: RouteProfile) -> List[Tuple[str, str]]:
    """Return ordered (base_url, osrm_profile_name) candidates for the requested travel mode."""
    settings = get_settings()
    if profile == "driving":
        candidates: List[Tuple[str, str]] = [
            (settings.OSRM_BASE_URL.rstrip("/"), "driving"),
            (settings.OSRM_DRIVING_URL.rstrip("/"), "driving"),
        ]
        return [(url, p) for url, p in candidates if url]
    if profile == "walking":
        candidates = []
        if settings.OSRM_WALKING_URL.strip():
            candidates.append((settings.OSRM_WALKING_URL.rstrip("/"), "foot"))
        # Only fall back to OSRM_BASE_URL if it is a custom/self-hosted server, never the car-only public demo
        if settings.OSRM_BASE_URL.strip() and not _is_public_project_osrm_demo(settings.OSRM_BASE_URL):
            candidates.append((settings.OSRM_BASE_URL.rstrip("/"), "foot"))
        return candidates
    candidates = []
    if settings.OSRM_CYCLING_URL.strip():
        candidates.append((settings.OSRM_CYCLING_URL.rstrip("/"), "bike"))
    if settings.OSRM_BASE_URL.strip() and not _is_public_project_osrm_demo(settings.OSRM_BASE_URL):
        candidates.append((settings.OSRM_BASE_URL.rstrip("/"), "bike"))
    return candidates


def _parse_osrm_route(raw_route: dict, profile: RouteProfile, index: int) -> RouteOption:
    steps: List[RouteStep] = []
    step_counter = 0
    for leg in raw_route.get("legs", []):
        for raw_step in leg.get("steps", []):
            maneuver = raw_step.get("maneuver") or {}
            loc = maneuver.get("location") or [0.0, 0.0]
            steps.append(
                RouteStep(
                    index=step_counter,
                    instruction=_format_maneuver_instruction(raw_step),
                    road_name=(raw_step.get("name") or None),
                    distance_m=round(float(raw_step.get("distance", 0.0)), 1),
                    duration_s=round(float(raw_step.get("duration", 0.0)), 1),
                    maneuver_type=str(maneuver.get("type") or "continue"),
                    maneuver_modifier=maneuver.get("modifier"),
                    location=Coordinate(lat=float(loc[1]), lon=float(loc[0])),
                )
            )
            step_counter += 1

    legs = raw_route.get("legs", [])
    summary = (legs[0].get("summary") if legs else None) or f"{profile.title()} route #{index + 1}"

    return RouteOption(
        route_id=f"osrm_{profile}_{uuid.uuid4().hex[:8]}",
        profile=profile,
        distance_m=round(float(raw_route.get("distance", 0.0)), 1),
        duration_s=round(float(raw_route.get("duration", 0.0)), 1),
        geometry=raw_route.get("geometry") or {"type": "LineString", "coordinates": []},
        steps=steps,
        summary=summary,
        traffic_aware=False,
        provider="osrm",
    )


async def calculate_routes(
    origin: Coordinate,
    destination: Coordinate,
    profile: RouteProfile = "driving",
    alternatives: bool = True,
) -> List[RouteOption]:
    """Calculate real routes using OSRM (never fabricates geometry or durations)."""
    coords_str = f"{origin.lon},{origin.lat};{destination.lon},{destination.lat}"
    params = {
        "overview": "full",
        "geometries": "geojson",
        "steps": "true",
        "alternatives": "true" if alternatives else "false",
    }

    last_error: str | None = None
    for base_url, osrm_profile in _profile_endpoint_candidates(profile):
        url = f"{base_url}/route/v1/{osrm_profile}/{coords_str}"
        try:
            async with create_async_client() as client:
                resp = await client.get(url, params=params)
                if resp.status_code >= 400:
                    last_error = f"HTTP {resp.status_code} from {base_url}"
                    continue
                payload = resp.json()
        except httpx.HTTPError as exc:
            last_error = str(exc)
            logger.warning("OSRM endpoint %s failed: %s", url, exc)
            continue

        if payload.get("code") != "Ok" or not payload.get("routes"):
            last_error = payload.get("message") or payload.get("code") or "No route returned"
            continue

        parsed = [
            _parse_osrm_route(raw_route, profile, idx)
            for idx, raw_route in enumerate(payload.get("routes", []))
        ]
        valid_routes = [
            route
            for route in parsed
            if isinstance(route.geometry, dict)
            and route.geometry.get("type") == "LineString"
            and isinstance(route.geometry.get("coordinates"), list)
            and len(route.geometry["coordinates"]) >= 2
        ]
        if not valid_routes:
            last_error = "Routing provider returned empty or invalid route geometry"
            continue
        return valid_routes

    raise RuntimeError(
        f"Unable to calculate {profile} route between origin and destination ({last_error or 'routing unavailable'})."
    )
