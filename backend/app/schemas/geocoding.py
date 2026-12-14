from typing import List, Optional
from pydantic import BaseModel, Field


class GeocodeSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=256)
    limit: int = Field(default=6, ge=1, le=20)
    bias_lat: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    bias_lon: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    lang: str = Field(default="en", pattern="^(en|ta)$")


class GeocodeReverseRequest(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lon: float = Field(..., ge=-180.0, le=180.0)
    lang: str = Field(default="en", pattern="^(en|ta)$")


class GeocodingResult(BaseModel):
    place_id: str
    name: str
    formatted_address: str
    lat: float
    lon: float
    country: Optional[str] = None
    city: Optional[str] = None
    category: Optional[str] = None
    attribution: str = "OpenStreetMap contributors via Geoapify"


class GeocodeSearchResponse(BaseModel):
    query: Optional[str] = None
    success: bool = True
    results: List[GeocodingResult]
    provider: str = "geoapify"
    configured: bool = True
    message: Optional[str] = None
