import { apiFetch } from "@/services/apiClient";
import type { GeocodingResult } from "@/types/navigation";

export interface GeocodeSearchResponse {
  query?: string;
  success: boolean;
  results: GeocodingResult[];
  configured: boolean;
  message?: string | null;
}

export async function searchLocations(
  query: string,
  biasLat?: number,
  biasLon?: number,
  lang: "en" | "ta" = "en",
  signal?: AbortSignal
): Promise<GeocodeSearchResponse> {
  const params = new URLSearchParams({
    q: query,
    limit: "6",
    lang,
  });
  if (biasLat != null) params.set("bias_lat", String(biasLat));
  if (biasLon != null) params.set("bias_lon", String(biasLon));
  return apiFetch<GeocodeSearchResponse>(`/api/geocoding/search?${params.toString()}`, {
    signal,
  });
}

export async function reverseGeocode(
  lat: number,
  lon: number,
  lang: "en" | "ta" = "en"
): Promise<GeocodeSearchResponse> {
  return apiFetch<GeocodeSearchResponse>("/api/geocoding/reverse", {
    method: "POST",
    body: JSON.stringify({ lat, lon, lang }),
  });
}
