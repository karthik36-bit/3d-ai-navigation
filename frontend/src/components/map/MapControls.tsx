import {
  Compass,
  Globe2,
  Layers,
  LocateFixed,
  Map as MapIcon,
  Moon,
  Navigation,
  PanelRightOpen,
  Radio,
  Sun,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { mapProvider } from "@/services/mapProvider";
import { useNavStore } from "@/stores/useNavStore";
import type { VisualizationMode } from "@/types/navigation";
import { cn } from "@/utils/format";

export function MapControls({
  onStartGps,
  onStopGps,
}: {
  onStartGps: () => void;
  onStopGps: () => void;
}) {
  const visualizationMode = useNavStore((s) => s.visualizationMode);
  const setVisualizationMode = useNavStore((s) => s.setVisualizationMode);
  const mapStyle = useNavStore((s) => s.mapStyle);
  const setMapStyle = useNavStore((s) => s.setMapStyle);
  const gpsStatus = useNavStore((s) => s.gpsStatus);
  const currentFix = useNavStore((s) => s.currentFix);
  const followUser = useNavStore((s) => s.followUser);
  const setFollowUser = useNavStore((s) => s.setFollowUser);
  const flyTo = useNavStore((s) => s.flyTo);
  const rightPanelOpen = useNavStore((s) => s.rightPanelOpen);
  const setRightPanelOpen = useNavStore((s) => s.setRightPanelOpen);

  const modes: { id: VisualizationMode; label: string; icon: typeof MapIcon }[] = [
    { id: "2d", label: "2D Map", icon: MapIcon },
    { id: "3d_globe", label: "3D Globe", icon: Globe2 },
    { id: "3d_city", label: "3D City", icon: Layers },
  ];

  const isTracking = gpsStatus === "active" || gpsStatus === "requesting";

  return (
    <div className="pointer-events-none absolute inset-x-3 top-16 z-20 flex flex-wrap items-center justify-between gap-2 sm:inset-x-4 sm:top-4 sm:left-4 sm:right-4">
      {/* Mode switcher */}
      <div className="pointer-events-auto inline-flex items-center rounded-xl border border-slate-700/80 bg-[#0f172a]/90 p-1 shadow-lg backdrop-blur">
        {modes.map((m) => {
          const Icon = m.icon;
          const active = visualizationMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setVisualizationMode(m.id)}
              className={cn(
                "flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-sky-500 text-slate-950"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{m.label}</span>
            </button>
          );
        })}
      </div>

      {/* GPS & Panel Controls */}
      <div className="pointer-events-auto flex items-center gap-1.5">
        {mapProvider.styles.dark && visualizationMode === "2d" && (
          <Button
            size="sm"
            variant="outline"
            className="border-slate-700 bg-[#0f172a]/90"
            onClick={() => setMapStyle(mapStyle === "dark" ? "default" : "dark")}
            title={`Switch to ${mapStyle === "dark" ? "light" : "dark"} map style`}
            aria-label={`Switch to ${mapStyle === "dark" ? "light" : "dark"} map style`}
          >
            {mapStyle === "dark" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">
              {mapStyle === "dark" ? "Light map" : "Dark map"}
            </span>
          </Button>
        )}
        <Button
          size="sm"
          variant={isTracking ? "destructive" : "default"}
          onClick={isTracking ? onStopGps : onStartGps}
          title={isTracking ? "Stop Live GPS Tracking" : "Start Live GPS Tracking"}
        >
          <Radio className={cn("h-3.5 w-3.5", isTracking && "animate-pulse")} />
          <span>{isTracking ? "Stop GPS" : "Start GPS"}</span>
        </Button>

        <Button
          size="sm"
          variant={followUser ? "secondary" : "outline"}
          onClick={() => {
            const next = !followUser;
            setFollowUser(next);
            if (next && currentFix) {
              flyTo(currentFix.lat, currentFix.lon, 16);
            }
          }}
          title={followUser ? "Stop following my live location" : "Follow my live location"}
          aria-pressed={followUser}
          className={cn(
            "border-slate-700 bg-[#0f172a]/90",
            followUser && "border-sky-500/60 text-sky-300"
          )}
        >
          <LocateFixed className="h-3.5 w-3.5" />
          <span className="hidden md:inline">{followUser ? "Following" : "Follow GPS"}</span>
        </Button>

        {currentFix && (
          <Button
            size="icon"
            variant="outline"
            className="h-8 w-8 border-slate-700 bg-[#0f172a]/90"
            onClick={() => flyTo(currentFix.lat, currentFix.lon, 16)}
            title="Center on current GPS fix"
          >
            <Compass className="h-3.5 w-3.5 text-sky-400" />
          </Button>
        )}

        {!rightPanelOpen && (
          <Button
            size="sm"
            variant="outline"
            className="border-slate-700 bg-[#0f172a]/90"
            onClick={() => setRightPanelOpen(true)}
            title="Open Assistant & Route Panel"
          >
            <PanelRightOpen className="h-3.5 w-3.5 text-sky-400" />
            <Navigation className="h-3.5 w-3.5 sm:hidden" />
          </Button>
        )}
      </div>
    </div>
  );
}
