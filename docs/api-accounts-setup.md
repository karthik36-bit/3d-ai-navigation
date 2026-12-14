# API Accounts & Keys Guide

1. **Cesium ion (`VITE_CESIUM_ION_TOKEN`)**:
   - Create an account at https://ion.cesium.com/
   - Generate a token with `assets:read` scope for Cesium World Terrain (asset `1`) and Cesium OSM Buildings (asset `96188`).
   - Fallback: If omitted or unauthorized, Cesium renders the 3D ellipsoid globe with OpenStreetMap imagery without terrain/buildings and displays a clear configuration notice.

2. **Geoapify (`GEOAPIFY_API_KEY`)**:
   - Create a key at https://myprojects.geoapify.com/
   - Powers `/api/geocoding/search`, `/api/geocoding/reverse`, and `/api/places/nearby`.

3. **Groq (`GROQ_API_KEY`)**:
   - Create an API key at https://console.groq.com/keys
   - Powers `/api/ai/chat` with Llama 3.3 70B / tool calling.

4. **Mapillary (`MAPILLARY_ACCESS_TOKEN`)**:
   - Register an application at https://www.mapillary.com/dashboard/developers to obtain a Client Token (`MLY|...`).
   - Powers `/api/imagery/search` and `/api/imagery/metadata`.
   - If omitted, the Street View panel shows a clear setup notice instead of fake imagery.

5. **OSRM (`OSRM_BASE_URL`)**:
   - Defaults to `https://router.project-osrm.org` (public demo server, suitable for development/testing).
   - For production, deploy a self-hosted OSRM instance (`car.lua`, `foot.lua`, `bicycle.lua`) or compatible routing server and set `OSRM_BASE_URL` and profile URLs accordingly.

The 2D MapLibre map uses OpenFreeMap's Liberty vector style by default and requires no account or API key. The light/dark style switch is available in the map controls.
