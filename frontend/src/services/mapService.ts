import { apiFetch } from "@/services/apiClient";
import type { MapConfig } from "@/types/navigation";

export async function fetchMapConfig(): Promise<MapConfig> {
  return apiFetch<MapConfig>("/api/config/map");
}

export async function checkCoverage(lat: number, lon: number) {
  return apiFetch<{
    lat: number;
    lon: number;
    map_2d_available: boolean;
    cesium_3d_terrain_configured: boolean;
    cesium_osm_buildings_configured: boolean;
    mapillary_configured: boolean;
    coverage_notes: string[];
  }>(`/api/coverage/check?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`);
}
