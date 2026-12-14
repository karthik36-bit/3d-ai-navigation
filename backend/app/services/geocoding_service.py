import logging
from typing import Optional

import httpx

from app.core.config import get_settings
from app.schemas.geocoding import GeocodeSearchResponse, GeocodingResult
from app.services.http_client import create_async_client

logger = logging.getLogger(__name__)

GEOAPIFY_SEARCH_URL = "https://api.geoapify.com/v1/geocode/search"
GEOAPIFY_REVERSE_URL = "https://api.geoapify.com/v1/geocode/reverse"


async def search_places_or_addresses(
    query: str,
    limit: int = 6,
    bias_lat: Optional[float] = None,
    bias_lon: Optional[float] = None,
    lang: str = "en",
) -> GeocodeSearchResponse:
    """Search addresses and locations using Geoapify Geocoding API."""
    query = query.strip()
    if not query:
        return GeocodeSearchResponse(
            query=query,
            success=False,
            results=[],
            message="Enter a destination to search.",
        )

    settings = get_settings()
    if not settings.is_geoapify_configured:
        return GeocodeSearchResponse(
            query=query,
            success=False,
            results=[],
            configured=False,
            message="Geoapify API key is not configured on the backend (GEOAPIFY_API_KEY).",
        )

    params = {
        "text": query,
        "limit": limit,
        "lang": lang,
        "format": "json",
        "apiKey": settings.GEOAPIFY_API_KEY,
    }
    if bias_lat is not None and bias_lon is not None:
        params["bias"] = f"proximity:{bias_lon},{bias_lat}"

    try:
        async with create_async_client() as client:
            resp = await client.get(GEOAPIFY_SEARCH_URL, params=params)
            if resp.status_code in (401, 403):
                return GeocodeSearchResponse(
                    query=query,
                    success=False,
                    results=[],
                    configured=False,
                    message="Geoapify API rejected the configured key.",
                )
            resp.raise_for_status()
            payload = resp.json()
    except httpx.HTTPError as exc:
        logger.error(
            "Geoapify geocoding search failed (status=%s, error=%s)",
            getattr(getattr(exc, "response", None), "status_code", "network"),
            type(exc).__name__,
        )
        raise RuntimeError("Destination search is temporarily unavailable. Please try again.") from exc
    except ValueError as exc:
        logger.error("Geoapify geocoding search returned invalid JSON.")
        raise RuntimeError("Destination search returned an invalid response. Please try again.") from exc

    if not isinstance(payload, dict) or not isinstance(payload.get("results", []), list):
        logger.error("Geoapify geocoding returned an invalid response shape.")
        raise RuntimeError("Destination search returned an invalid response. Please try again.")

    results: list[GeocodingResult] = []
    for idx, item in enumerate(payload.get("results", [])):
        if not isinstance(item, dict):
            continue
        try:
            lat = float(item["lat"])
            lon = float(item["lon"])
        except (KeyError, TypeError, ValueError):
            continue
        if not (-90 <= lat <= 90 and -180 <= lon <= 180):
            continue
        name = item.get("name") or item.get("address_line1") or item.get("formatted") or query
        formatted = item.get("formatted") or name
        results.append(
            GeocodingResult(
                place_id=str(item.get("place_id") or f"geo_{idx}_{lat}_{lon}"),
                name=str(name),
                formatted_address=str(formatted),
                lat=float(lat),
                lon=float(lon),
                country=item.get("country"),
                city=item.get("city") or item.get("county"),
                category=item.get("result_type"),
            )
        )

    return GeocodeSearchResponse(
        query=query,
        success=True,
        results=results,
        configured=True,
        message=None if results else "No matching locations found.",
    )


async def reverse_geocode(lat: float, lon: float, lang: str = "en") -> GeocodeSearchResponse:
    """Reverse geocode coordinates using Geoapify Reverse Geocoding API."""
    settings = get_settings()
    if not settings.is_geoapify_configured:
        return GeocodeSearchResponse(
            success=False,
            results=[],
            configured=False,
            message="Geoapify API key is not configured on the backend (GEOAPIFY_API_KEY).",
        )

    params = {
        "lat": lat,
        "lon": lon,
        "lang": lang,
        "format": "json",
        "apiKey": settings.GEOAPIFY_API_KEY,
    }

    try:
        async with create_async_client() as client:
            resp = await client.get(GEOAPIFY_REVERSE_URL, params=params)
            if resp.status_code in (401, 403):
                return GeocodeSearchResponse(
                    success=False,
                    results=[],
                    configured=False,
                    message="Geoapify API rejected the configured key.",
                )
            resp.raise_for_status()
            payload = resp.json()
    except httpx.HTTPError as exc:
        logger.error(
            "Geoapify reverse geocoding failed (status=%s, error=%s)",
            getattr(getattr(exc, "response", None), "status_code", "network"),
            type(exc).__name__,
        )
        raise RuntimeError("Reverse geocoding is temporarily unavailable. Please try again.") from exc
    except ValueError as exc:
        logger.error("Geoapify reverse geocoding returned invalid JSON.")
        raise RuntimeError("Reverse geocoding returned an invalid response. Please try again.") from exc

    results: list[GeocodingResult] = []
    for idx, item in enumerate(payload.get("results", [])):
        r_lat = item.get("lat", lat)
        r_lon = item.get("lon", lon)
        name = item.get("name") or item.get("address_line1") or item.get("formatted") or f"{lat:.5f}, {lon:.5f}"
        formatted = item.get("formatted") or name
        results.append(
            GeocodingResult(
                place_id=str(item.get("place_id") or f"rev_{idx}"),
                name=str(name),
                formatted_address=str(formatted),
                lat=float(r_lat),
                lon=float(r_lon),
                country=item.get("country"),
                city=item.get("city") or item.get("county"),
                category=item.get("result_type"),
            )
        )

    return GeocodeSearchResponse(
        results=results,
        configured=True,
        message=None if results else "No address found for these coordinates.",
    )
