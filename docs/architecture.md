# AI Smart 3D Navigation System — Architecture

## 1. System Overview

The system separates public map rendering in the browser from private API orchestration, route validation, AI tool execution, and persistent storage on the FastAPI backend.

```text
Browser (React + Vite + Zustand)
 ├── MapLibre GL JS (OpenFreeMap vector tiles with OpenStreetMap data)
 ├── CesiumJS (3D Globe + Terrain + Cesium OSM Buildings)
 ├── Browser Geolocation API (watchPosition + jump filter)
 ├── Web Speech API (English / Tamil STT & TTS)
 └── REST + WebSocket Client ──────────────────────► FastAPI Backend (:8000)
                                                      ├── /api/geocoding/*  ──► Geoapify Geocoding API
                                                      ├── /api/places/*     ──► Geoapify Places API
                                                      ├── /api/navigation/* ──► OSRM Routing Engine
                                                      ├── /api/imagery/*    ──► Mapillary Graph API v4
                                                      ├── /api/ai/*         ──► Groq Tool-Calling LLM
                                                      ├── /ws               ──► Real-time Nav Events
                                                      └── SQLAlchemy        ──► PostgreSQL/PostGIS (or SQLite local)
```

## 2. Security & Key Separation
- **Browser-exposed keys** (`VITE_CESIUM_ION_TOKEN`) are used for Cesium 3D asset streaming. The OpenFreeMap 2D vector map requires no account or API key.
- The MapLibre provider is selected with `VITE_MAP_PROVIDER` (defaults to `openfreemap`); provider definitions supply their compatible style URLs and attribution.
- **Private server keys** (`GROQ_API_KEY`, `GEOAPIFY_API_KEY`, `MAPILLARY_ACCESS_TOKEN`) live only in `backend/.env` and are never returned to the frontend.
- Backend enforces sliding-window rate limiting, strict Pydantic v2 validation, HTTP timeouts, and explicit CORS rules.

## 3. AI Tool-Calling Safety Contract
1. The user sends natural-language text (English or Tamil) plus current safe client context (mode, optional GPS fix, active destination/route summary).
2. Groq selects from 12 strictly typed tools (`get_current_location`, `search_destination`, `calculate_route`, `find_nearby_places`, `get_route_information`, `get_alternative_routes`, `detect_route_deviation`, `check_3d_coverage`, `find_streetview_imagery`, `change_visualization_mode`, `start_navigation`, `stop_navigation`).
3. FastAPI validates all arguments with Pydantic and executes the real service calls independently.
4. `start_navigation` requires explicit user confirmation unless the user explicitly requested immediate start for an already resolved destination.
5. The LLM never invents coordinates, distances, ETAs, ratings, or street imagery.

## 4. GPS & Navigation State Machine
- Client `useGeolocation` tracks `watchPosition` updates, discards fixes with invalid coordinates, extreme accuracy (>150m warning), or physically impossible jumps (>120 m/s), and emits updates on a throttled cadence.
- `useNavigation` computes distance-to-route polyline (point-to-segment Haversine) and automatically triggers `POST /api/navigation/update` and rerouting when deviation exceeds 55 meters.
- GPS history persistence in the database is strictly opt-in (`consent_save_history=True`).
