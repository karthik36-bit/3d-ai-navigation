import { apiFetch } from "@/services/apiClient";
import type { GeocodingResult } from "@/types/navigation";

export interface GeocodeSearchResponse {
  query?: string;
  success: boolean;
  results: GeocodingResult[];
  provider?: string;
  configured: boolean;
  message?: string | null;
}

export async function searchLocations(
  query: string,
  biasLat?: number,
  biasLon?: number,
  lang: "en" | "ta" = "en",
  signal?: AbortSignal,
  limit = 6
): Promise<GeocodeSearchResponse> {
  const trimmed = query.trim();
  if (trimmed.length < 2) {
    return {
      query: trimmed,
      success: true,
      results: [],
      configured: true,
      message: "Enter at least 2 characters to search.",
    };
  }

  const params = new URLSearchParams({
    q: trimmed,
    limit: String(limit),
    lang,
  });
  if (biasLat != null && Number.isFinite(biasLat)) {
    params.set("bias_lat", String(biasLat));
  }
  if (biasLon != null && Number.isFinite(biasLon)) {
    params.set("bias_lon", String(biasLon));
  }

  return apiFetch<GeocodeSearchResponse>(`/api/geocoding/search?${params.toString()}`, {
    signal,
  });
}

export async function reverseGeocode(
  lat: number,
  lon: number,
  lang: "en" | "ta" = "en",
  signal?: AbortSignal
): Promise<GeocodeSearchResponse> {
  return apiFetch<GeocodeSearchResponse>("/api/geocoding/reverse", {
    method: "POST",
    body: JSON.stringify({ lat, lon, lang }),
    signal,
  });
}
