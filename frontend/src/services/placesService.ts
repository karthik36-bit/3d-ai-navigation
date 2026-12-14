import { apiFetch } from "@/services/apiClient";
import type { PlaceCategory, PlaceItem } from "@/types/navigation";

export interface NearbyPlacesResponse {
  category: PlaceCategory;
  places: PlaceItem[];
  configured: boolean;
  message?: string | null;
}

export async function fetchNearbyPlaces(
  lat: number,
  lon: number,
  category: PlaceCategory,
  radiusM = 3500
): Promise<NearbyPlacesResponse> {
  return apiFetch<NearbyPlacesResponse>("/api/places/nearby", {
    method: "POST",
    body: JSON.stringify({ lat, lon, category, radius_m: radiusM, limit: 15 }),
  });
}
