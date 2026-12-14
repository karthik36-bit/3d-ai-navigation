import { apiFetch } from "@/services/apiClient";
import type {
  Coordinate,
  NavigationStatus,
  RouteOption,
  RouteProfile,
  RouteStep,
} from "@/types/navigation";

export interface RouteApiResponse {
  route: RouteOption;
  alternatives: RouteOption[];
  traffic_notice: string;
}

export interface NavigationStateApiResponse {
  session_id: string;
  status: NavigationStatus;
  profile: RouteProfile;
  route: RouteOption | null;
  current_step_index: number;
  next_instruction: RouteStep | null;
  remaining_distance_m: number | null;
  remaining_duration_s: number | null;
  deviation_detected: boolean;
  distance_from_route_m: number | null;
  gps_filtered: boolean;
  message?: string | null;
}

export async function calculateRoute(
  origin: Coordinate,
  destination: Coordinate,
  profile: RouteProfile,
  alternatives = true
): Promise<RouteApiResponse> {
  return apiFetch<RouteApiResponse>("/api/navigation/route", {
    method: "POST",
    body: JSON.stringify({ origin, destination, profile, alternatives }),
  });
}

export async function startNavigationSession(params: {
  origin: Coordinate;
  destination: Coordinate;
  profile: RouteProfile;
  originLabel?: string;
  destinationLabel?: string;
  confirmed?: boolean;
  consentSaveHistory?: boolean;
}): Promise<NavigationStateApiResponse> {
  return apiFetch<NavigationStateApiResponse>("/api/navigation/start", {
    method: "POST",
    body: JSON.stringify({
      origin: params.origin,
      destination: params.destination,
      profile: params.profile,
      origin_label: params.originLabel,
      destination_label: params.destinationLabel,
      confirmed: params.confirmed ?? false,
      consent_save_history: params.consentSaveHistory ?? false,
    }),
  });
}

export async function updateNavigationTelemetry(params: {
  sessionId: string;
  location: Coordinate;
  accuracyM?: number | null;
  speedMps?: number | null;
  headingDeg?: number | null;
}): Promise<NavigationStateApiResponse> {
  return apiFetch<NavigationStateApiResponse>("/api/navigation/update", {
    method: "POST",
    body: JSON.stringify({
      session_id: params.sessionId,
      current_location: params.location,
      accuracy_m: params.accuracyM ?? null,
      speed_mps: params.speedMps ?? null,
      heading_deg: params.headingDeg ?? null,
      auto_reroute: true,
    }),
  });
}

export async function stopNavigationSession(
  sessionId: string
): Promise<NavigationStateApiResponse> {
  return apiFetch<NavigationStateApiResponse>("/api/navigation/stop", {
    method: "POST",
    body: JSON.stringify({ session_id: sessionId }),
  });
}
