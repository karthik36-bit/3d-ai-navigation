def test_health_endpoint(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["database"] == "ok"
    assert set(["groq", "geoapify", "mapillary", "osrm"]).issubset(data["services"].keys())


def test_map_config_does_not_leak_private_keys(client):
    resp = client.get("/api/config/map")
    assert resp.status_code == 200
    data = resp.json()
    assert data["traffic_data_available"] is False
    assert "driving" in data["supported_profiles"]
    assert "walking" in data["supported_profiles"]
    assert "cycling" in data["supported_profiles"]
    raw_text = resp.text
    assert "gsk_" not in raw_text


def test_coverage_check(client):
    resp = client.get("/api/coverage/check", params={"lat": 13.0827, "lon": 80.2707})
    assert resp.status_code == 200
    data = resp.json()
    assert data["map_2d_available"] is True
    assert len(data["coverage_notes"]) >= 2


def test_coverage_check_rejects_invalid_coords(client):
    resp = client.get("/api/coverage/check", params={"lat": 120.0, "lon": 80.0})
    assert resp.status_code == 422
