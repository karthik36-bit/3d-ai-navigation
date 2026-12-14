import { create } from "zustand";
import type {
  ChatMessageItem,
  GeocodingResult,
  GpsFix,
  GpsTrackingStatus,
  ImagerySearchResponse,
  LocationSelection,
  MapConfig,
  MapPickTarget,
  MapStyleName,
  NavigationStatus,
  OriginMode,
  PendingConfirmationAction,
  PlaceCategory,
  PlaceItem,
  RightPanelTab,
  RouteOption,
  RouteProfile,
  RouteStep,
  SelectedBuildingFeature,
  SidebarSection,
  StreetImageItem,
  VisualizationMode,
} from "@/types/navigation";

interface NavState {
  // Layout & Visualization
  sidebarSection: SidebarSection;
  rightPanelTab: RightPanelTab;
  rightPanelOpen: boolean;
  visualizationMode: VisualizationMode;
  mapStyle: MapStyleName;
  mapConfig: MapConfig | null;
  flyToTarget: { lat: number; lon: number; zoom?: number; ts: number } | null;
  selectedBuilding: SelectedBuildingFeature | null;

  // GPS
  gpsStatus: GpsTrackingStatus;
  gpsError: string | null;
  currentFix: GpsFix | null;
  followUser: boolean;
  consentSaveHistory: boolean;
  deviceHeadingDeg: number | null;

  // Search, Origin & Destinations
  originMode: OriginMode;
  mapPickTarget: MapPickTarget;
  searchQuery: string;
  searchResults: GeocodingResult[];
  selectedOrigin: LocationSelection | null;
  selectedDestination: LocationSelection | null;

  // Routing & Navigation
  travelProfile: RouteProfile;
  primaryRoute: RouteOption | null;
  alternativeRoutes: RouteOption[];
  selectedRouteId: string | null;
  navigationSessionId: string | null;
  navigationStatus: NavigationStatus;
  currentStepIndex: number;
  nextInstruction: RouteStep | null;
  remainingDistanceM: number | null;
  remainingDurationS: number | null;
  deviationDetected: boolean;
  distanceFromRouteM: number | null;
  navigationError: string | null;

  // Nearby Places
  nearbyCategory: PlaceCategory;
  nearbyPlaces: PlaceItem[];
  nearbyLoading: boolean;
  nearbyMessage: string | null;

  // Street-Level Imagery (Mapillary)
  imageryResponse: ImagerySearchResponse | null;
  selectedImage: StreetImageItem | null;
  imageryLoading: boolean;

  // AI Assistant & Voice
  language: "en" | "ta";
  voiceMuted: boolean;
  isListening: boolean;
  chatMessages: ChatMessageItem[];
  aiLoading: boolean;
  pendingConfirmation: PendingConfirmationAction | null;

  // Actions
  setSidebarSection: (section: SidebarSection) => void;
  setRightPanelTab: (tab: RightPanelTab) => void;
  setRightPanelOpen: (open: boolean) => void;
  setVisualizationMode: (mode: VisualizationMode) => void;
  setMapStyle: (style: MapStyleName) => void;
  setMapConfig: (cfg: MapConfig) => void;
  flyTo: (lat: number, lon: number, zoom?: number) => void;
  setSelectedBuilding: (feat: SelectedBuildingFeature | null) => void;

  setGpsStatus: (status: GpsTrackingStatus, error?: string | null) => void;
  setCurrentFix: (fix: GpsFix) => void;
  setFollowUser: (follow: boolean) => void;
  setConsentSaveHistory: (consent: boolean) => void;
  setDeviceHeadingDeg: (heading: number | null) => void;

  setOriginMode: (mode: OriginMode) => void;
  setMapPickTarget: (target: MapPickTarget) => void;
  setSearchQuery: (q: string) => void;
  setSearchResults: (results: GeocodingResult[]) => void;
  setSelectedOrigin: (origin: LocationSelection | null) => void;
  setSelectedDestination: (dest: LocationSelection | null) => void;
  swapOriginAndDestination: () => void;

  setTravelProfile: (profile: RouteProfile) => void;
  setRoutes: (primary: RouteOption | null, alternatives?: RouteOption[]) => void;
  selectAlternativeRoute: (routeId: string) => void;
  setNavigationState: (patch: Partial<NavState>) => void;
  resetNavigation: () => void;

  setNearbyState: (patch: {
    category?: PlaceCategory;
    places?: PlaceItem[];
    loading?: boolean;
    message?: string | null;
  }) => void;

  setImageryState: (patch: {
    response?: ImagerySearchResponse | null;
    selectedImage?: StreetImageItem | null;
    loading?: boolean;
  }) => void;

  setLanguage: (lang: "en" | "ta") => void;
  setVoiceMuted: (muted: boolean) => void;
  setIsListening: (listening: boolean) => void;
  addChatMessage: (msg: ChatMessageItem) => void;
  clearChat: () => void;
  setAiLoading: (loading: boolean) => void;
  setPendingConfirmation: (pending: PendingConfirmationAction | null) => void;
}

export const useNavStore = create<NavState>((set) => ({
  sidebarSection: "explore",
  rightPanelTab: "assistant",
  rightPanelOpen: true,
  visualizationMode: "2d",
  mapStyle: "default",
  mapConfig: null,
  flyToTarget: null,
  selectedBuilding: null,

  gpsStatus: "idle",
  gpsError: null,
  currentFix: null,
  followUser: true,
  consentSaveHistory: false,
  deviceHeadingDeg: null,

  originMode: "my_location",
  mapPickTarget: null,
  searchQuery: "",
  searchResults: [],
  selectedOrigin: null,
  selectedDestination: null,

  travelProfile: "driving",
  primaryRoute: null,
  alternativeRoutes: [],
  selectedRouteId: null,
  navigationSessionId: null,
  navigationStatus: "idle",
  currentStepIndex: 0,
  nextInstruction: null,
  remainingDistanceM: null,
  remainingDurationS: null,
  deviationDetected: false,
  distanceFromRouteM: null,
  navigationError: null,

  nearbyCategory: "hospitals",
  nearbyPlaces: [],
  nearbyLoading: false,
  nearbyMessage: null,

  imageryResponse: null,
  selectedImage: null,
  imageryLoading: false,

  language: "en",
  voiceMuted: false,
  isListening: false,
  chatMessages: [
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hello! I am your AI Smart 3D Navigation Assistant. Ask me to find nearby hospitals or petrol stations, calculate routes, switch between 2D and 3D City mode, or inspect street-level imagery. (தமிழ் & English supported)",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ],
  aiLoading: false,
  pendingConfirmation: null,

  setSidebarSection: (section) =>
    set(() => {
      if (section === "world_3d") {
        return { sidebarSection: section, visualizationMode: "3d_city" };
      }
      if (section === "street_view") {
        return { sidebarSection: section, rightPanelTab: "streetview", rightPanelOpen: true };
      }
      if (section === "navigation") {
        return { sidebarSection: section, rightPanelTab: "navigation", rightPanelOpen: true };
      }
      if (section === "nearby") {
        return { sidebarSection: section, rightPanelTab: "nearby", rightPanelOpen: true };
      }
      if (section === "assistant") {
        return { sidebarSection: section, rightPanelTab: "assistant", rightPanelOpen: true };
      }
      return { sidebarSection: section };
    }),
  setRightPanelTab: (tab) => set({ rightPanelTab: tab, rightPanelOpen: true }),
  setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
  setVisualizationMode: (mode) => set({ visualizationMode: mode }),
  setMapStyle: (style) => set({ mapStyle: style }),
  setMapConfig: (cfg) => set({ mapConfig: cfg }),
  flyTo: (lat, lon, zoom) => set({ flyToTarget: { lat, lon, zoom, ts: Date.now() } }),
  setSelectedBuilding: (feat) => set({ selectedBuilding: feat }),

  setGpsStatus: (status, error = null) => set({ gpsStatus: status, gpsError: error }),
  setCurrentFix: (fix) => set({ currentFix: fix }),
  setFollowUser: (follow) => set({ followUser: follow }),
  setConsentSaveHistory: (consent) => set({ consentSaveHistory: consent }),
  setDeviceHeadingDeg: (heading) => set({ deviceHeadingDeg: heading }),

  setOriginMode: (mode) => set({ originMode: mode }),
  setMapPickTarget: (target) => set({ mapPickTarget: target }),
  setSearchQuery: (q) => set({ searchQuery: q }),
  setSearchResults: (results) => set({ searchResults: results }),
  setSelectedOrigin: (origin) => set({ selectedOrigin: origin }),
  setSelectedDestination: (dest) => set({ selectedDestination: dest }),
  swapOriginAndDestination: () =>
    set((state) => {
      const effectiveOrigin: LocationSelection | null =
        state.originMode === "my_location"
          ? state.currentFix
            ? { label: "My Current Location", coord: { lat: state.currentFix.lat, lon: state.currentFix.lon } }
            : state.selectedOrigin
          : state.selectedOrigin;
      const prevDest = state.selectedDestination;
      return {
        originMode: "search",
        selectedOrigin: prevDest,
        selectedDestination: effectiveOrigin,
        mapPickTarget: null,
      };
    }),

  setTravelProfile: (profile) => set({ travelProfile: profile }),
  setRoutes: (primary, alternatives = []) =>
    set({
      primaryRoute: primary,
      alternativeRoutes: alternatives,
      selectedRouteId: primary?.route_id ?? null,
      remainingDistanceM: primary?.distance_m ?? null,
      remainingDurationS: primary?.duration_s ?? null,
      nextInstruction: primary?.steps?.[0] ?? null,
      currentStepIndex: 0,
    }),
  selectAlternativeRoute: (routeId) =>
    set((state) => {
      const all = [state.primaryRoute, ...state.alternativeRoutes].filter(Boolean) as RouteOption[];
      const picked = all.find((r) => r.route_id === routeId);
      if (!picked) return {};
      const others = all.filter((r) => r.route_id !== routeId);
      return {
        primaryRoute: picked,
        alternativeRoutes: others,
        selectedRouteId: picked.route_id,
        remainingDistanceM: picked.distance_m,
        remainingDurationS: picked.duration_s,
        nextInstruction: picked.steps[0] ?? null,
        currentStepIndex: 0,
      };
    }),
  setNavigationState: (patch) => set((state) => ({ ...state, ...patch })),
  resetNavigation: () =>
    set({
      navigationSessionId: null,
      navigationStatus: "idle",
      currentStepIndex: 0,
      nextInstruction: null,
      deviationDetected: false,
      distanceFromRouteM: null,
      navigationError: null,
    }),

  setNearbyState: ({ category, places, loading, message }) =>
    set((state) => ({
      nearbyCategory: category ?? state.nearbyCategory,
      nearbyPlaces: places ?? state.nearbyPlaces,
      nearbyLoading: loading ?? state.nearbyLoading,
      nearbyMessage: message !== undefined ? message : state.nearbyMessage,
    })),

  setImageryState: ({ response, selectedImage, loading }) =>
    set((state) => ({
      imageryResponse: response !== undefined ? response : state.imageryResponse,
      selectedImage: selectedImage !== undefined ? selectedImage : state.selectedImage,
      imageryLoading: loading !== undefined ? loading : state.imageryLoading,
    })),

  setLanguage: (lang) => set({ language: lang }),
  setVoiceMuted: (muted) => set({ voiceMuted: muted }),
  setIsListening: (listening) => set({ isListening: listening }),
  addChatMessage: (msg) => set((state) => ({ chatMessages: [...state.chatMessages, msg] })),
  clearChat: () =>
    set({
      chatMessages: [],
      pendingConfirmation: null,
    }),
  setAiLoading: (loading) => set({ aiLoading: loading }),
  setPendingConfirmation: (pending) => set({ pendingConfirmation: pending }),
}));
