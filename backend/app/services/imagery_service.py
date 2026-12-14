import logging
from datetime import datetime, timezone
from typing import List, Optional

import httpx

from app.core.config import get_settings
from app.schemas.imagery import ImageryMetadataResponse, ImagerySearchResponse, StreetImageItem
from app.services.http_client import create_async_client

logger = logging.getLogger(__name__)

MAPILLARY_GRAPH_URL = "https://graph.mapillary.com"
IMAGE_FIELDS = "id,captured_at,compass_angle,geometry,is_pano,sequence,thumb_1024_url,thumb_2048_url"


def _format_captured_at(raw_ts: Optional[int | str]) -> Optional[str]:
    if raw_ts is None:
        return None
    if isinstance(raw_ts, (int, float)):
        try:
            dt = datetime.fromtimestamp(float(raw_ts) / 1000.0, tz=timezone.utc)
            return dt.strftime("%Y-%m-%d %H:%M UTC")
        except Exception:
            return str(raw_ts)
    return str(raw_ts)


def _parse_mapillary_item(raw: dict) -> Optional[StreetImageItem]:
    geom = raw.get("geometry") or {}
    coords = geom.get("coordinates") or []
    if len(coords) < 2:
        return None
    return StreetImageItem(
        image_id=str(raw.get("id")),
        lon=float(coords[0]),
        lat=float(coords[1]),
        captured_at=_format_captured_at(raw.get("captured_at")),
        compass_angle=float(raw["compass_angle"]) if raw.get("compass_angle") is not None else None,
        is_pano=bool(raw.get("is_pano", False)),
        sequence_id=str(raw["sequence"]) if raw.get("sequence") else None,
        thumb_1024_url=raw.get("thumb_1024_url"),
        thumb_2048_url=raw.get("thumb_2048_url"),
    )


async def search_street_imagery(
    lat: float,
    lon: float,
    radius_m: int = 250,
    limit: int = 12,
) -> ImagerySearchResponse:
    """Search captured street-level photographs near coordinates using Mapillary Graph API v4."""
    settings = get_settings()
    if not settings.is_mapillary_configured:
        return ImagerySearchResponse(
            configured=False,
            images=[],
            message=(
                "Mapillary access token is not configured (MAPILLARY_ACCESS_TOKEN). "
                "Add a Mapillary developer client token in backend/.env to enable street-level imagery."
            ),
        )

    # Convert radius in meters to approximate bbox degrees
    delta_lat = radius_m / 111_320.0
    delta_lon = radius_m / max(15_000.0, 111_320.0 * abs(__import__("math").cos(__import__("math").radians(lat))))
    bbox = f"{lon - delta_lon:.6f},{lat - delta_lat:.6f},{lon + delta_lon:.6f},{lat + delta_lat:.6f}"

    params = {
        "access_token": settings.MAPILLARY_ACCESS_TOKEN,
        "fields": IMAGE_FIELDS,
        "bbox": bbox,
        "limit": limit,
    }

    try:
        async with create_async_client() as client:
            resp = await client.get(f"{MAPILLARY_GRAPH_URL}/images", params=params)
            if resp.status_code in (401, 403):
                return ImagerySearchResponse(
                    configured=False,
                    images=[],
                    message="Mapillary rejected MAPILLARY_ACCESS_TOKEN. Verify your developer token.",
                )
            resp.raise_for_status()
            payload = resp.json()
    except httpx.HTTPError as exc:
        logger.error("Mapillary search failed: %s", exc)
        raise RuntimeError(f"Mapillary imagery service error: {exc}") from exc

    images: List[StreetImageItem] = []
    for raw in payload.get("data", []):
        item = _parse_mapillary_item(raw)
        if item:
            images.append(item)

    sequence_ids: List[str] = []
    if images and images[0].sequence_id:
        sequence_ids = await fetch_sequence_image_ids(images[0].sequence_id)

    return ImagerySearchResponse(
        configured=True,
        images=images,
        sequence_image_ids=sequence_ids,
        message=None if images else "No Mapillary street-level imagery available near this location.",
    )


async def fetch_sequence_image_ids(sequence_id: str) -> List[str]:
    settings = get_settings()
    if not settings.is_mapillary_configured:
        return []
    try:
        async with create_async_client() as client:
            resp = await client.get(
                f"{MAPILLARY_GRAPH_URL}/image_ids",
                params={"sequence_id": sequence_id, "access_token": settings.MAPILLARY_ACCESS_TOKEN},
            )
            if resp.status_code != 200:
                return []
            data = resp.json().get("data", [])
            return [str(entry["id"]) for entry in data if "id" in entry][:50]
    except Exception:
        return []


async def get_image_metadata(image_id: str) -> ImageryMetadataResponse:
    """Fetch metadata and image thumbnail URLs for a specific Mapillary image ID."""
    settings = get_settings()
    if not settings.is_mapillary_configured:
        return ImageryMetadataResponse(
            configured=False,
            image=None,
            message="Mapillary access token is not configured (MAPILLARY_ACCESS_TOKEN).",
        )

    try:
        async with create_async_client() as client:
            resp = await client.get(
                f"{MAPILLARY_GRAPH_URL}/{image_id}",
                params={"fields": IMAGE_FIELDS, "access_token": settings.MAPILLARY_ACCESS_TOKEN},
            )
            if resp.status_code in (401, 403):
                return ImageryMetadataResponse(
                    configured=False,
                    image=None,
                    message="Mapillary rejected MAPILLARY_ACCESS_TOKEN.",
                )
            if resp.status_code == 404:
                return ImageryMetadataResponse(
                    configured=True,
                    image=None,
                    message=f"Mapillary image {image_id} was not found.",
                )
            resp.raise_for_status()
            raw = resp.json()
    except httpx.HTTPError as exc:
        logger.error("Mapillary metadata fetch failed: %s", exc)
        raise RuntimeError(f"Mapillary metadata service error: {exc}") from exc

    item = _parse_mapillary_item(raw)
    sequence_ids = await fetch_sequence_image_ids(item.sequence_id) if item and item.sequence_id else []
    return ImageryMetadataResponse(
        configured=True,
        image=item,
        sequence_image_ids=sequence_ids,
        message=None if item else "Image metadata unavailable.",
    )
