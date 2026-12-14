from typing import List, Optional
from pydantic import BaseModel, Field


class ImagerySearchRequest(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lon: float = Field(..., ge=-180.0, le=180.0)
    radius_m: int = Field(default=250, ge=25, le=2000)
    limit: int = Field(default=12, ge=1, le=30)


class ImageryMetadataRequest(BaseModel):
    image_id: str = Field(..., min_length=1, max_length=64)


class StreetImageItem(BaseModel):
    image_id: str
    lat: float
    lon: float
    captured_at: Optional[str] = None
    compass_angle: Optional[float] = None
    is_pano: bool = False
    sequence_id: Optional[str] = None
    thumb_1024_url: Optional[str] = None
    thumb_2048_url: Optional[str] = None
    attribution: str = "Mapillary contributors (CC BY-SA 4.0) — Captured street photograph, not a live feed"


class ImagerySearchResponse(BaseModel):
    configured: bool = True
    images: List[StreetImageItem] = Field(default_factory=list)
    sequence_image_ids: List[str] = Field(default_factory=list)
    message: Optional[str] = None


class ImageryMetadataResponse(BaseModel):
    configured: bool = True
    image: Optional[StreetImageItem] = None
    sequence_image_ids: List[str] = Field(default_factory=list)
    message: Optional[str] = None
