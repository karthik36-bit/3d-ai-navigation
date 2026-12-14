from fastapi import APIRouter, HTTPException, status

from app.schemas.places import NearbyPlacesRequest, NearbyPlacesResponse
from app.services.places_service import find_nearby_places

router = APIRouter(prefix="/api/places", tags=["Nearby Places"])


@router.post("/nearby", response_model=NearbyPlacesResponse)
async def nearby_places(payload: NearbyPlacesRequest) -> NearbyPlacesResponse:
    """Discover real nearby places by category using Geoapify Places API."""
    try:
        return await find_nearby_places(
            lat=payload.lat,
            lon=payload.lon,
            category=payload.category,
            radius_m=payload.radius_m,
            limit=payload.limit,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
