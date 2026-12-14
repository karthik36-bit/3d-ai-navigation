from fastapi import APIRouter, HTTPException, Query, status

from app.schemas.geocoding import (
    GeocodeReverseRequest,
    GeocodeSearchRequest,
    GeocodeSearchResponse,
)
from app.services.geocoding_service import reverse_geocode, search_places_or_addresses

router = APIRouter(prefix="/api/geocoding", tags=["Geocoding"])


async def _search(query: str, limit: int, bias_lat: float | None, bias_lon: float | None, lang: str):
    try:
        return await search_places_or_addresses(
            query=query,
            limit=limit,
            bias_lat=bias_lat,
            bias_lon=bias_lon,
            lang=lang,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.get("/search", response_model=GeocodeSearchResponse)
async def geocode_search_get(
    q: str = Query(..., min_length=1, max_length=256),
    limit: int = Query(default=6, ge=1, le=20),
    bias_lat: float | None = Query(default=None, ge=-90.0, le=90.0),
    bias_lon: float | None = Query(default=None, ge=-180.0, le=180.0),
    lang: str = Query(default="en", pattern="^(en|ta)$"),
) -> GeocodeSearchResponse:
    """Search addresses, landmarks, and destinations via Geoapify."""
    return await _search(q, limit, bias_lat, bias_lon, lang)


@router.post("/search", response_model=GeocodeSearchResponse)
async def geocode_search(payload: GeocodeSearchRequest) -> GeocodeSearchResponse:
    """Search addresses, landmarks, and destinations via Geoapify."""
    return await _search(
        payload.query,
        payload.limit,
        payload.bias_lat,
        payload.bias_lon,
        payload.lang,
    )


@router.post("/reverse", response_model=GeocodeSearchResponse)
async def geocode_reverse(payload: GeocodeReverseRequest) -> GeocodeSearchResponse:
    """Reverse geocode WGS84 coordinates to a readable street address."""
    try:
        return await reverse_geocode(lat=payload.lat, lon=payload.lon, lang=payload.lang)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
