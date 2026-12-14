import { Suspense, lazy, useEffect, useRef } from "react";
import { Bot, Camera, Loader2, MapPin, Navigation, X } from "lucide-react";
import { AIChatPanel } from "@/components/assistant/AIChatPanel";
import { BottomStatusBar } from "@/components/common/BottomStatusBar";
import { SettingsPanel } from "@/components/common/SettingsPanel";
import { Sidebar } from "@/components/common/Sidebar";
import { MapControls } from "@/components/map/MapControls";
import { MapLibreMap } from "@/components/map/MapLibreMap";
import { NavigationPanel } from "@/components/navigation/NavigationPanel";
import { NavigationSearchPanel } from "@/components/navigation/NavigationSearchPanel";
import { NearbyPlacesPanel } from "@/components/navigation/NearbyPlacesPanel";
import { StreetViewPanel } from "@/components/streetview/StreetViewPanel";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useHeading } from "@/hooks/useHeading";
import { useNavigation } from "@/hooks/useNavigation";
import { reverseGeocode } from "@/services/geocodingService";
import { searchStreetImagery } from "@/services/imageryService";
import { fetchMapConfig } from "@/services/mapService";
import { useNavStore } from "@/stores/useNavStore";
import type { GeocodingResult, PlaceItem, RightPanelTab } from "@/types/navigation";
import { cn } from "@/utils/format";

const LazyCesiumViewer = lazy(() =>
  import("@/components/map/CesiumViewer").then((mod) => ({
    default: mod.CesiumViewer,
  }))
);

const RIGHT_TABS: { id: RightPanelTab; label: string; icon: typeof Bot }[] = [
  { id: "assistant", label: "AI Chat", icon: Bot },
  { id: "navigation", label: "Route", icon: Navigation },
  { id: "nearby", label: "Nearby", icon: MapPin },
  { id: "streetview", label: "Street", icon: Camera },
];

export function NavigationDashboard() {
  const destinationInputRef = useRef<HTMLInputElement | null>(null);
  const { startTracking, stopTracking, requestCurrentLocation } = useGeolocation();
  useHeading();
  const { planRoute, swapLocations, confirmAndStartNavigation, stopNavigation } = useNavigation();

  const visualizationMode = useNavStore((s) => s.visualizationMode);
  const sidebarSection = useNavStore((s) => s.sidebarSection);
  const setSidebarSection = useNavStore((s) => s.setSidebarSection);
  const rightPanelTab = useNavStore((s) => s.rightPanelTab);
  const setRightPanelTab = useNavStore((s) => s.setRightPanelTab);
  const rightPanelOpen = useNavStore((s) => s.rightPanelOpen);
  const setRightPanelOpen = useNavStore((s) => s.setRightPanelOpen);
  const setMapConfig = useNavStore((s) => s.setMapConfig);
  const setOriginMode = useNavStore((s) => s.setOriginMode);
  const setMapPickTarget = useNavStore((s) => s.setMapPickTarget);
  const setSelectedOrigin = useNavStore((s) => s.setSelectedOrigin);
  const setSelectedDestination = useNavStore((s) => s.setSelectedDestination);
  const setRoutes = useNavStore((s) => s.setRoutes);
  const setNavigationState = useNavStore((s) => s.setNavigationState);
  const flyTo = useNavStore((s) => s.flyTo);
  const setImageryState = useNavStore((s) => s.setImageryState);

  useEffect(() => {
    fetchMapConfig()
      .then((cfg) => setMapConfig(cfg))
      .catch(() => {
        // MapLibre/Cesium continue with default centers even if backend is starting
      });
  }, [setMapConfig]);

  // Attempt to obtain the user's current GPS location on application startup
  useEffect(() => {
    startTracking();
  }, [startTracking]);

  const handleSelectOrigin = async (item: GeocodingResult) => {
    const origin = { label: item.name, coord: { lat: item.lat, lon: item.lon } };
    setOriginMode("search");
    setMapPickTarget(null);
    setSelectedOrigin(origin);
    const dest = useNavStore.getState().selectedDestination;
    if (dest) {
      setRightPanelTab("navigation");
      await planRoute(dest, undefined, origin);
    } else {
      flyTo(item.lat, item.lon, 14);
    }
  };

  const handleUseCurrentLocation = async () => {
    setOriginMode("my_location");
    setMapPickTarget(null);
    try {
      const fix = await requestCurrentLocation();
      const origin = {
        label: "My Current Location",
        coord: { lat: fix.lat, lon: fix.lon },
      };
      setSelectedOrigin(origin);
      flyTo(fix.lat, fix.lon, 15);
      const dest = useNavStore.getState().selectedDestination;
      if (dest) {
        await planRoute(dest, undefined, origin);
      }
    } catch {
      // Clear GPS permission/availability error is stored in gpsError and displayed in OriginSelector
      setSelectedOrigin(null);
    }
  };

  const handleToggleMapPickOrigin = () => {
    const current = useNavStore.getState().mapPickTarget;
    setMapPickTarget(current === "origin" ? null : "origin");
  };

  const handleClearOrigin = () => {
    setSelectedOrigin(null);
    setRoutes(null, []);
    setNavigationState({ navigationStatus: "idle", navigationError: null });
  };

  const handleClearDestination = () => {
    setSelectedDestination(null);
    setRoutes(null, []);
    setNavigationState({ navigationStatus: "idle", navigationError: null });
  };

  const handleSelectGeocodedDestination = async (item: GeocodingResult) => {
    const dest = { label: item.name, coord: { lat: item.lat, lon: item.lon } };
    setSelectedDestination(dest);
    flyTo(item.lat, item.lon, 15);
    setRightPanelTab("navigation");
    await planRoute(dest);
  };

  const handleSelectNearbyPlace = async (place: PlaceItem) => {
    const dest = { label: place.name, coord: { lat: place.lat, lon: place.lon } };
    setSelectedDestination(dest);
    setRightPanelTab("navigation");
    await planRoute(dest);
  };

  const handleInspectImagery = async (lat: number, lon: number) => {
    setRightPanelTab("streetview");
    setImageryState({ loading: true });
    try {
      const res = await searchStreetImagery(lat, lon, 300);
      setImageryState({
        response: res,
        selectedImage: res.images[0] ?? null,
        loading: false,
      });
    } catch {
      setImageryState({ loading: false });
    }
  };

  const handleMapClick = async (lat: number, lon: number) => {
    const state = useNavStore.getState();
    if (state.mapPickTarget === "origin") {
      let label = `${lat.toFixed(5)}, ${lon.toFixed(5)}`;
      try {
        const rev = await reverseGeocode(lat, lon, state.language);
        if (rev.results[0]) {
          label = rev.results[0].name || rev.results[0].formatted_address || label;
        }
      } catch {
        // Fallback to exact clicked coordinates when reverse geocoding is unavailable
      }
      const origin = { label, coord: { lat, lon } };
      setOriginMode("map_pick");
      setMapPickTarget(null);
      setSelectedOrigin(origin);
      if (state.selectedDestination) {
        setRightPanelTab("navigation");
        await planRoute(state.selectedDestination, undefined, origin);
      }
      return;
    }

    if (state.rightPanelTab === "streetview") {
      void handleInspectImagery(lat, lon);
    }
  };

  const handleRouteFromBuilding = async (lat: number, lon: number, label: string) => {
    const dest = { label, coord: { lat, lon } };
    setSelectedDestination(dest);
    setRightPanelTab("navigation");
    await planRoute(dest);
  };

  return (
    <div className="flex h-screen w-screen flex-col bg-[#090d16] text-slate-100 overflow-hidden">
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <Sidebar onFocusSearch={() => destinationInputRef.current?.focus()} />

        {/* Main interactive map area */}
        <main className="relative min-w-0 flex-1 bg-slate-950">
          {/* Top Navigation Search Overlay (Starting Position + Swap + Destination) */}
          <div className="pointer-events-none absolute left-3 right-3 top-3 z-30 flex justify-center sm:justify-start sm:left-4 sm:top-16">
            <div className="pointer-events-auto w-full max-w-md">
              <NavigationSearchPanel
                destinationInputRef={destinationInputRef}
                onSelectOrigin={handleSelectOrigin}
                onSelectDestination={handleSelectGeocodedDestination}
                onUseCurrentLocation={handleUseCurrentLocation}
                onToggleMapPickOrigin={handleToggleMapPickOrigin}
                onClearOrigin={handleClearOrigin}
                onClearDestination={handleClearDestination}
                onSwapLocations={() => void swapLocations()}
              />
            </div>
          </div>

          <MapControls onStartGps={startTracking} onStopGps={stopTracking} />

          {visualizationMode === "2d" ? (
            <MapLibreMap onMapClick={(lat, lon) => void handleMapClick(lat, lon)} />
          ) : (
            <Suspense
              fallback={
                <div className="flex h-full w-full items-center justify-center bg-slate-950 text-sm text-slate-300 gap-2">
                  <Loader2 className="h-5 w-5 animate-spin text-sky-400" />
                  Loading CesiumJS 3D engine...
                </div>
              }
            >
              <LazyCesiumViewer
                mode={visualizationMode}
                onRouteTo={handleRouteFromBuilding}
                onInspectImagery={handleInspectImagery}
              />
            </Suspense>
          )}
        </main>

        {/* Right contextual panel (responsive drawer on mobile, side pane on desktop) */}
        {rightPanelOpen && (
          <aside className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[380px] flex-col border-l border-slate-800/90 bg-[#0d1424]/98 shadow-2xl backdrop-blur md:static md:w-[360px] lg:w-[390px]">
            <div className="flex items-center justify-between border-b border-slate-800 px-2 py-2">
              <div className="flex flex-1 gap-1">
                {RIGHT_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = rightPanelTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setRightPanelTab(tab.id)}
                      className={cn(
                        "flex flex-1 items-center justify-center gap-1 rounded-lg py-1.5 text-[11px] font-medium transition-colors",
                        active
                          ? "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                          : "text-slate-400 hover:bg-slate-800/70 hover:text-slate-200"
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => setRightPanelOpen(false)}
                className="ml-1.5 rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
                aria-label="Collapse right panel"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-hidden">
              {rightPanelTab === "assistant" && (
                <AIChatPanel
                  onConfirmStartNavigation={confirmAndStartNavigation}
                  onStopNavigation={stopNavigation}
                  onSelectDestination={handleSelectGeocodedDestination}
                  onRequestLocation={async () => {
                    await requestCurrentLocation();
                  }}
                />
              )}
              {rightPanelTab === "navigation" && (
                <NavigationPanel
                  onPlanRoute={(profile) => void planRoute(undefined, profile)}
                  onStartNavigation={() => void confirmAndStartNavigation()}
                  onStopNavigation={stopNavigation}
                />
              )}
              {rightPanelTab === "nearby" && (
                <NearbyPlacesPanel
                  onSelectPlaceForRoute={(place) => void handleSelectNearbyPlace(place)}
                />
              )}
              {rightPanelTab === "streetview" && <StreetViewPanel />}
            </div>
          </aside>
        )}
      </div>

      <BottomStatusBar />

      {sidebarSection === "settings" && (
        <SettingsPanel onClose={() => setSidebarSection("explore")} />
      )}
    </div>
  );
}
