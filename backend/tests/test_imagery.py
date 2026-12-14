def test_imagery_missing_token_returns_clear_message(client, monkeypatch):
    monkeypatch.setenv("MAPILLARY_ACCESS_TOKEN", "")
    resp = client.post(
        "/api/imagery/search",
        json={"lat": 13.0827, "lon": 80.2707, "radius_m": 250},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["configured"] is False
    assert data["images"] == []
    assert "MAPILLARY_ACCESS_TOKEN" in data["message"]


def test_imagery_metadata_missing_token(client, monkeypatch):
    monkeypatch.setenv("MAPILLARY_ACCESS_TOKEN", "")
    resp = client.post("/api/imagery/metadata", json={"image_id": "123456"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["configured"] is False
    assert data["image"] is None
