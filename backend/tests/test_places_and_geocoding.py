from unittest.mock import AsyncMock, patch

from app.schemas.geocoding import GeocodeSearchResponse, GeocodingResult
from app.schemas.places import NearbyPlacesResponse, PlaceItem


def test_geocoding_search_success(client):
    mocked = GeocodeSearchResponse(
        query="Chennai Central",
        configured=True,
        results=[
            GeocodingResult(
                place_id="p1",
                name="Puratchi Thalaivar Dr. M.G. Ramachandran Central Railway Station",
                formatted_address="Chennai Central, Tamil Nadu, India",
                lat=13.0827,
                lon=80.2755,
            )
        ],
    )
    with patch("app.api.geocoding.search_places_or_addresses", new=AsyncMock(return_value=mocked)):
        resp = client.post("/api/geocoding/search", json={"query": "Chennai Central"})
        assert resp.status_code == 200
        data = resp.json()
        assert data["success"] is True
        assert len(data["results"]) == 1
        assert data["results"][0]["lat"] == 13.0827


def test_geocoding_search_get_supports_query_parameter(client):
    mocked = GeocodeSearchResponse(
        query="Chennai",
        results=[
            GeocodingResult(
                place_id="p2",
                name="Chennai",
                formatted_address="Chennai, Tamil Nadu, India",
                lat=13.0827,
                lon=80.2707,
            )
        ],
    )
    with patch("app.api.geocoding.search_places_or_addresses", new=AsyncMock(return_value=mocked)):
        resp = client.get("/api/geocoding/search", params={"q": "Chennai"})
        assert resp.status_code == 200
        assert resp.json()["success"] is True
        assert resp.json()["results"][0]["name"] == "Chennai"


def test_nearby_places_missing_key_handled_gracefully(client, monkeypatch):
    monkeypatch.setenv("GEOAPIFY_API_KEY", "")
    resp = client.post(
        "/api/places/nearby",
        json={"lat": 13.0827, "lon": 80.2707, "category": "hospitals"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["configured"] is False
    assert data["places"] == []
    assert "GEOAPIFY_API_KEY" in data["message"]


def test_nearby_places_success(client):
    mocked = NearbyPlacesResponse(
        category="petrol_stations",
        configured=True,
        places=[
            PlaceItem(
                place_id="fuel_1",
                name="IndianOil Fuel Station",
                category="petrol_stations",
                address="Anna Salai, Chennai",
                lat=13.0700,
                lon=80.2600,
                distance_m=420.0,
            )
        ],
    )
    with patch("app.api.places.find_nearby_places", new=AsyncMock(return_value=mocked)):
        resp = client.post(
            "/api/places/nearby",
            json={"lat": 13.0827, "lon": 80.2707, "category": "petrol_stations"},
        )
        assert resp.status_code == 200
        assert resp.json()["places"][0]["name"] == "IndianOil Fuel Station"


def test_geocoding_missing_key_handled_gracefully(client, monkeypatch):
    monkeypatch.setenv("GEOAPIFY_API_KEY", "")
    resp = client.get("/api/geocoding/search", params={"q": "Chennai"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["configured"] is False
    assert data["success"] is False
    assert data["results"] == []
    assert "GEOAPIFY_API_KEY" in data["message"]

