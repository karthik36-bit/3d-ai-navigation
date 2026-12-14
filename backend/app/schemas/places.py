from typing import List, Literal, Optional
from pydantic import BaseModel, Field

PlaceCategory = Literal[
    "hospitals",
    "restaurants",
    "hotels",
    "petrol_stations",
    "atms",
    "parking",
    "shopping_centres",
    "pharmacies",
    "tourist_attractions",
]


class NearbyPlacesRequest(BaseModel):
    lat: float = Field(..., ge=-90.0, le=90.0)
    lon: float = Field(..., ge=-180.0, le=180.0)
    category: PlaceCategory
    radius_m: int = Field(default=3000, ge=100, le=25000)
    limit: int = Field(default=15, ge=1, le=50)


class PlaceItem(BaseModel):
    place_id: str
    name: str
    category: PlaceCategory
    address: Optional[str] = None
    lat: float
    lon: float
    distance_m: Optional[float] = None
    attribution: str = "OpenStreetMap contributors via Geoapify"


class NearbyPlacesResponse(BaseModel):
    category: PlaceCategory
    places: List[PlaceItem]
    configured: bool = True
    message: Optional[str] = None
