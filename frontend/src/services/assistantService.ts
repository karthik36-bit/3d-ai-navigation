import { apiFetch } from "@/services/apiClient";
import type {
  Coordinate,
  NavigationStatus,
  OriginMode,
  RouteProfile,
  VisualizationMode,
} from "@/types/navigation";

export interface AssistantChatPayload {
  message: string;
  history: { role: "user" | "assistant"; content: string }[];
  context: {
    current_location: Coordinate | null;
    gps_accuracy_m: number | null;
    origin_mode: OriginMode;
    active_origin_label: string | null;
    active_origin: Coordinate | null;
    visualization_mode: VisualizationMode;
    active_session_id: string | null;
    navigation_status: NavigationStatus;
    active_profile: RouteProfile;
    active_destination_label: string | null;
    active_destination: Coordinate | null;
    pending_destination_label: string | null;
    pending_destination: Coordinate | null;
    remaining_distance_m: number | null;
    remaining_duration_s: number | null;
    language: "en" | "ta";
  };
}

export interface AssistantChatApiResponse {
  reply: string;
  language: "en" | "ta";
  tool_calls: {
    tool_name: string;
    success: boolean;
    data: Record<string, unknown>;
    error?: string | null;
  }[];
  ui_actions: Record<string, unknown>[];
  requires_confirmation: boolean;
  pending_action: Record<string, unknown> | null;
  configured: boolean;
}

export async function sendAssistantChat(
  payload: AssistantChatPayload
): Promise<AssistantChatApiResponse> {
  return apiFetch<AssistantChatApiResponse>("/api/ai/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
