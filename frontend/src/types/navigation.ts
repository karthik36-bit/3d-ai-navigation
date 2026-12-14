export interface Coordinate {
  lat: number;
  lon: number;
}

export type VisualizationMode = "2d" | "3d_globe" | "3d_city";

export type MapStyleName = "default" | "dark";

export type RouteProfile = "driving" | "walking" | "cycling";

export type OriginMode = "my_location" | "search" | "map_pick";

export type MapPickTarget = "origin" | "destination" | null;

export interface LocationSelection {
  label: string;
  coord: Coordinate;
}

export type SidebarSection =
  | "explore"
  | "world_3d"
  | "street_view"
  | "navigation"
  | "nearby"
  | "assistant"
  | "settings";

export type RightPanelTab = "assistant" | "navigation" | "nearby" | "streetview";

export type PlaceCategory =
  | "hospitals"
  | "restaurants"
  | "hotels"
  | "petrol_stations"
  | "atms"
  | "parking"
  | "shopping_centres"
  | "pharmacies"
  | "tourist_attractions";

export interface GeocodingResult {
  place_id: string;
  name: string;
  formatted_address: string;
  lat: number;
  lon: number;
  country?: string | null;
  city?: string | null;
  category?: string | null;
  attribution: string;
}

export interface RouteStep {
  index: number;
  instruction: string;
  road_name?: string | null;
  distance_m: number;
  duration_s: number;
  maneuver_type: string;
  maneuver_modifier?: string | null;
  location: Coordinate;
}

export interface RouteOption {
  route_id: string;
  profile: RouteProfile;
  distance_m: number;
  duration_s: number;
  geometry: {
    type: "LineString";
    coordinates: [number, number][];
  };
  steps: RouteStep[];
  summary: string;
  traffic_aware: boolean;
  provider: string;
}

export interface PlaceItem {
  place_id: string;
  name: string;
  category: PlaceCategory;
  address?: string | null;
  lat: number;
  lon: number;
  distance_m?: number | null;
  attribution: string;
}

export interface StreetImageItem {
  image_id: string;
  lat: number;
  lon: number;
  captured_at?: string | null;
  compass_angle?: number | null;
  is_pano: boolean;
  sequence_id?: string | null;
  thumb_1024_url?: string | null;
  thumb_2048_url?: string | null;
  attribution: string;
}

export interface ImagerySearchResponse {
  configured: boolean;
  images: StreetImageItem[];
  sequence_image_ids: string[];
  message?: string | null;
}

export interface GpsFix {
  lat: number;
  lon: number;
  accuracy: number;
  speed: number | null;
  heading: number | null;
  timestamp: number;
}

export type GpsTrackingStatus =
  | "idle"
  | "requesting"
  | "active"
  | "denied"
  | "signal_lost"
  | "unsupported";

export type NavigationStatus =
  | "idle"
  | "preview"
  | "navigating"
  | "rerouted"
  | "arrived"
  | "stopped";

export interface ChatMessageItem {
  id: string;
  role: "user" | "assistant";
  content: string;
  timestamp: string;
  toolsUsed?: string[];
  toolResults?: { tool_name: string; success: boolean; error?: string | null }[];
}

export interface PendingConfirmationAction {
  type: "confirm_navigation";
  destination_label: string;
  destination: Coordinate;
  distance_m: number;
  duration_s: number;
  profile: RouteProfile;
}

export interface MapConfig {
  default_center: Coordinate;
  default_zoom: number;
  routing_provider: string;
  supported_profiles: RouteProfile[];
  traffic_data_available: boolean;
  traffic_notice: string;
  attribution: Record<string, string>;
  services: Record<string, boolean>;
}

export interface SelectedBuildingFeature {
  name: string;
  properties: Record<string, string | number | boolean>;
  lat?: number;
  lon?: number;
}
