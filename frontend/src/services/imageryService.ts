import { apiFetch } from "@/services/apiClient";
import type { ImagerySearchResponse, StreetImageItem } from "@/types/navigation";

export async function searchStreetImagery(
  lat: number,
  lon: number,
  radiusM = 300
): Promise<ImagerySearchResponse> {
  return apiFetch<ImagerySearchResponse>("/api/imagery/search", {
    method: "POST",
    body: JSON.stringify({ lat, lon, radius_m: radiusM, limit: 12 }),
  });
}

export async function fetchImageMetadata(imageId: string): Promise<{
  configured: boolean;
  image: StreetImageItem | null;
  sequence_image_ids: string[];
  message?: string | null;
}> {
  return apiFetch("/api/imagery/metadata", {
    method: "POST",
    body: JSON.stringify({ image_id: imageId }),
  });
}
