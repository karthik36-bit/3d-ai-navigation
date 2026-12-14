import logging
from typing import Dict

import httpx

from app.core.config import get_settings
from app.schemas.places import NearbyPlacesResponse, PlaceCategory, PlaceItem
from app.services.gps_service import haversine_distance_m
from app.services.http_client import create_async_client

logger = logging.getLogger(__name__)

GEOAPIFY_PLACES_URL = "https://api.geoapify.com/v2/places"

CATEGORY_MAP: Dict[PlaceCategory, str] = {
    "hospitals": "healthcare.hospital",
    "restaurants": "catering.restaurant",
    "hotels": "accommodation.hotel",
    "petrol_stations": "service.vehicle.fuel",
    "atms": "service.financial.atm",
    "parking": "parking",
    "shopping_centres": "commercial.shopping_mall",
    "pharmacies": "healthcare.pharmacy",
    "tourist_attractions": "tourism.attraction",
}


async def find_nearby_places(
    lat: float,
    lon: float,
    category: PlaceCategory,
    radius_m: int = 3000,
    limit: int = 15,
) -> NearbyPlacesResponse:
    """Query real nearby places via Geoapify Places v2 API."""
    settings = get_settings()
    if not settings.is_geoapify_configured:
        return NearbyPlacesResponse(
            category=category,
            places=[],
            configured=False,
            message="Geoapify API key is not configured on the backend (GEOAPIFY_API_KEY).",
        )

    geo_category = CATEGORY_MAP[category]
    params = {
        "categories": geo_category,
        "filter": f"circle:{lon},{lat},{radius_m}",
        "bias": f"proximity:{lon},{lat}",
        "limit": limit,
        "apiKey": settings.GEOAPIFY_API_KEY,
    }

    try:
        async with create_async_client() as client:
            resp = await client.get(GEOAPIFY_PLACES_URL, params=params)
            if resp.status_code in (401, 403):
                return NearbyPlacesResponse(
                    category=category,
                    places=[],
                    configured=False,
                    message="Geoapify API rejected the configured key.",
                )
            resp.raise_for_status()
            payload = resp.json()
    except httpx.HTTPError as exc:
        logger.error(
            "Geoapify Places query failed (status=%s, error=%s)",
            getattr(getattr(exc, "response", None), "status_code", "network"),
            type(exc).__name__,
        )
        raise RuntimeError("Nearby places are temporarily unavailable. Please try again.") from exc
    except ValueError as exc:
        logger.error("Geoapify Places query returned invalid JSON.")
        raise RuntimeError("Nearby places returned an invalid response. Please try again.") from exc

    if not isinstance(payload, dict) or not isinstance(payload.get("features", []), list):
        logger.error("Geoapify Places query returned an invalid response shape.")
        raise RuntimeError("Nearby places returned an invalid response. Please try again.")

    places: list[PlaceItem] = []
    for idx, feat in enumerate(payload.get("features", [])):
        props = feat.get("properties") or {}
        geom = feat.get("geometry") or {}
        coords = geom.get("coordinates") or []
        p_lon = props.get("lon", coords[0] if len(coords) >= 2 else None)
        p_lat = props.get("lat", coords[1] if len(coords) >= 2 else None)
        if p_lat is None or p_lon is None:
            continue

        name = props.get("name") or props.get("address_line1") or category.replace("_", " ").title()
        address = props.get("formatted") or props.get("address_line2")
        distance = props.get("distance")
        if distance is None:
            distance = haversine_distance_m(lat, lon, float(p_lat), float(p_lon))

        places.append(
            PlaceItem(
                place_id=str(props.get("place_id") or f"place_{category}_{idx}"),
                name=str(name),
                category=category,
                address=str(address) if address else None,
                lat=float(p_lat),
                lon=float(p_lon),
                distance_m=round(float(distance), 1),
            )
        )

    places.sort(key=lambda item: item.distance_m if item.distance_m is not None else float("inf"))
    return NearbyPlacesResponse(
        category=category,
        places=places,
        configured=True,
        message=None if places else f"No {category.replace('_', ' ')} found within {radius_m} m.",
    )
