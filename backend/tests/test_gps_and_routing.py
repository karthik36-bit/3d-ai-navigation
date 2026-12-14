import time
from unittest.mock import AsyncMock, patch

from app.schemas.common import Coordinate
from app.schemas.navigation import RouteOption, RouteStep
from app.services.gps_service import (
    GpsFix,
    distance_to_polyline_m,
    haversine_distance_m,
    is_valid_gps_jump,
)


def _sample_route(route_id: str = "r1") -> RouteOption:
    return RouteOption(
        route_id=route_id,
        profile="driving",
        distance_m=1500.0,
        duration_s=180.0,
        geometry={
            "type": "LineString",
            "coordinates": [
                [80.2707, 13.0827],
                [80.2750, 13.0827],
                [80.2800, 13.0827],
            ],
        },
        steps=[
            RouteStep(
                index=0,
                instruction="Head east onto Poonamallee High Rd",
                road_name="Poonamallee High Rd",
                distance_m=1500.0,
                duration_s=180.0,
                maneuver_type="depart",
                maneuver_modifier="east",
                location=Coordinate(lat=13.0827, lon=80.2707),
            ),
            RouteStep(
                index=1,
                instruction="Arrive at your destination",
                road_name=None,
                distance_m=0.0,
                duration_s=0.0,
                maneuver_type="arrive",
                location=Coordinate(lat=13.0827, lon=80.2800),
            ),
        ],
        summary="Poonamallee High Rd",
    )


def test_gps_jump_filter():
    now = time.time()
    prev = GpsFix(lat=13.0827, lon=80.2707, timestamp_s=now, accuracy_m=10.0)
    normal = GpsFix(lat=13.0828, lon=80.2708, timestamp_s=now + 2.0, accuracy_m=10.0)
    impossible = GpsFix(lat=28.6139, lon=77.2090, timestamp_s=now + 2.0, accuracy_m=10.0)

    assert is_valid_gps_jump(None, prev) is True
    assert is_valid_gps_jump(prev, normal) is True
    assert is_valid_gps_jump(prev, impossible) is False


def test_polyline_distance():
    coords = [[80.2700, 13.0800], [80.2800, 13.0800]]
    on_line_dist, _ = distance_to_polyline_m(13.0800, 80.2750, coords)
    off_line_dist, _ = distance_to_polyline_m(13.0820, 80.2750, coords)
    assert on_line_dist < 2.0
    assert off_line_dist > 200.0
    assert haversine_distance_m(13.0800, 80.2700, 13.0800, 80.2800) > 1000.0


def test_navigation_lifecycle_and_deviation_reroute(client):
    primary = _sample_route("primary_1")
    rerouted = _sample_route("rerouted_1")

    with patch("app.api.navigation.calculate_routes", new=AsyncMock(return_value=[primary])):
        start_resp = client.post(
            "/api/navigation/start",
            json={
                "origin": {"lat": 13.0827, "lon": 80.2707},
                "destination": {"lat": 13.0827, "lon": 80.2800},
                "profile": "driving",
                "confirmed": True,
                "consent_save_history": False,
            },
        )
        assert start_resp.status_code == 200
        start_data = start_resp.json()
        session_id = start_data["session_id"]
        assert start_data["status"] == "navigating"

    # Simulate 15s elapsed and moving ~200m north off-route (~13 m/s, realistic off-route turn)
    with (
        patch("app.api.navigation.time.time", return_value=time.time() + 15.0),
        patch("app.api.navigation.calculate_routes", new=AsyncMock(return_value=[rerouted])),
    ):
        upd_resp = client.post(
            "/api/navigation/update",
            json={
                "session_id": session_id,
                "current_location": {"lat": 13.0845, "lon": 80.2750},
                "accuracy_m": 8.0,
                "auto_reroute": True,
            },
        )
        assert upd_resp.status_code == 200
        upd_data = upd_resp.json()
        assert upd_data["gps_filtered"] is False
        assert upd_data["deviation_detected"] is True
        assert upd_data["status"] == "rerouted"
        assert upd_data["route"]["route_id"] == "rerouted_1"

    # Impossible jump (500km in 1 second) must be filtered
    with patch("app.api.navigation.time.time", return_value=time.time() + 16.0):
        jump_resp = client.post(
            "/api/navigation/update",
            json={
                "session_id": session_id,
                "current_location": {"lat": 17.3850, "lon": 78.4867},
                "accuracy_m": 10.0,
            },
        )
        assert jump_resp.status_code == 200
        assert jump_resp.json()["gps_filtered"] is True

    stop_resp = client.post("/api/navigation/stop", json={"session_id": session_id})
    assert stop_resp.status_code == 200
    assert stop_resp.json()["status"] == "stopped"


def test_navigation_start_defaults_to_preview(client):
    route = _sample_route("preview_default")
    with patch("app.api.navigation.calculate_routes", new=AsyncMock(return_value=[route])):
        response = client.post(
            "/api/navigation/start",
            json={
                "origin": {"lat": 13.0827, "lon": 80.2707},
                "destination": {"lat": 13.09, "lon": 80.28},
            },
        )

    assert response.status_code == 200
    assert response.json()["status"] == "preview"


def test_walking_and_cycling_never_fallback_to_public_car_osrm():
    from app.services.routing_service import _profile_endpoint_candidates

    for mode in ("walking", "cycling"):
        candidates = _profile_endpoint_candidates(mode)
        assert len(candidates) >= 1
        assert all("router.project-osrm.org" not in url for url, _ in candidates)

