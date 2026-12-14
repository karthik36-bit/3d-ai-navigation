from fastapi import APIRouter, HTTPException, status

from app.schemas.imagery import (
    ImageryMetadataRequest,
    ImageryMetadataResponse,
    ImagerySearchRequest,
    ImagerySearchResponse,
)
from app.services.imagery_service import get_image_metadata, search_street_imagery

router = APIRouter(prefix="/api/imagery", tags=["Street-Level Imagery"])


@router.post("/search", response_model=ImagerySearchResponse)
async def imagery_search(payload: ImagerySearchRequest) -> ImagerySearchResponse:
    """Search captured Mapillary street-level photographs near coordinates."""
    try:
        return await search_street_imagery(
            lat=payload.lat,
            lon=payload.lon,
            radius_m=payload.radius_m,
            limit=payload.limit,
        )
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.post("/metadata", response_model=ImageryMetadataResponse)
async def imagery_metadata(payload: ImageryMetadataRequest) -> ImageryMetadataResponse:
    """Retrieve metadata and sequence IDs for a specific Mapillary photograph."""
    try:
        return await get_image_metadata(image_id=payload.image_id)
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
