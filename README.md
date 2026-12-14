# AI Smart 3D Navigation System

Production-oriented AI-powered 3D Smart Navigation Web Application using open and non-Google geospatial services: **MapLibre GL JS with OpenFreeMap vector tiles**, **CesiumJS + Cesium ion**, **OSRM**, **Geoapify**, **Mapillary**, **Groq LLM**, **Web Speech API**, and **FastAPI + PostgreSQL/PostGIS**.

## Project Structure

```text
navigation/
├── frontend/                  # React 18 + TypeScript + Vite + Tailwind + Zustand
│   ├── src/
│   │   ├── components/
│   │   │   ├── map/           # MapLibreMap, CesiumViewer, MapControls, BuildingLayer, RouteLayer
│   │   │   ├── streetview/    # StreetViewPanel, ImageViewer (Mapillary)
│   │   │   ├── navigation/    # NavigationPanel, RouteSummary, TurnInstruction
│   │   │   ├── assistant/     # AIChatPanel, VoiceAssistant, MessageList
│   │   │   └── common/        # Sidebar, TopBar, SettingsModal, StatusBadge
│   │   ├── hooks/             # useGeolocation, useNavigation, useHeading
│   │   ├── services/          # Typed API & GPS clients
│   │   ├── stores/            # Zustand state store
│   │   ├── types/             # Shared TypeScript interfaces
│   │   └── utils/             # Geospatial math, formatting, validation
│   └── .env.example
├── backend/                   # Python FastAPI + Pydantic + SQLAlchemy + WebSockets
│   ├── app/
│   │   ├── api/               # REST & WebSocket routers
│   │   ├── services/          # OSRM, Geoapify, Mapillary, GPS filtering
│   │   ├── ai/                # Groq tool-calling engine, 12 validated tools, prompts
│   │   ├── database/          # SQLAlchemy engine & PostGIS/SQLite compatibility
│   │   ├── models/            # ORM models (sessions, navigation logs, saved places)
│   │   ├── schemas/           # Strict Pydantic v2 request/response contracts
│   │   └── core/              # Settings, logging, rate limiting, security headers
│   ├── tests/                 # Automated pytest suite
│   └── .env.example
└── docs/
    ├── architecture.md
    └── api-accounts-setup.md
```

## Required API Accounts & Keys

| Provider | Purpose | Required Env Var | Notes |
| --- | --- | --- | --- |
| **OpenFreeMap** | Vector 2D map tiles | None | Uses the Liberty style by default; no account or API key required |
| **Cesium ion** | Global terrain & OSM 3D Buildings | `VITE_CESIUM_ION_TOKEN` | Required for terrain & 3D city buildings; globe falls back cleanly |
| **Geoapify** | Geocoding, reverse geocoding, nearby places | `GEOAPIFY_API_KEY` | Kept private on backend |
| **Groq** | LLM natural-language understanding & tool calling | `GROQ_API_KEY` | Kept private on backend |
| **Mapillary** | Street-level captured imagery & sequences | `MAPILLARY_ACCESS_TOKEN` | Optional; UI shows config instructions when omitted |
| **OSRM** | Driving, walking, cycling routes | `OSRM_BASE_URL` | Defaults to `https://router.project-osrm.org`; set to self-hosted OSRM for production |

## Quick Start (Windows PowerShell)

### 1. Backend Setup
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env  # Fill in your API keys if not already present
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

### 2. Frontend Setup
```powershell
cd frontend
npm install
Copy-Item .env.example .env  # Set VITE_CESIUM_ION_TOKEN if using Cesium terrain/buildings
npm run dev
```

### 3. Run Tests
```powershell
# Backend tests
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# Frontend tests
cd frontend
npm test
```

## Data Integrity & Licensing Notice
- Uses **OpenFreeMap** (OpenStreetMap data), **Cesium ion**, **OSRM**, **Geoapify**, and **Mapillary** — zero Google Maps APIs.
- Street-level photos from Mapillary are captured photographs with dates and attribution, never live camera feeds.
- Route durations come from OSRM road-network speeds and are not presented as live traffic telemetry.
- GPS history is never stored without explicit user consent.
