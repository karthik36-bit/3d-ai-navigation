import { Bike, Car, Footprints, Navigation, Play, Square } from "lucide-react";
import { RouteSummary } from "@/components/navigation/RouteSummary";
import { TurnInstruction } from "@/components/navigation/TurnInstruction";
import { Button } from "@/components/ui/button";
import { useNavStore } from "@/stores/useNavStore";
import type { RouteProfile } from "@/types/navigation";
import { cn } from "@/utils/format";

export function NavigationPanel({
  onPlanRoute,
  onStartNavigation,
  onStopNavigation,
}: {
  onPlanRoute: (profileOverride?: RouteProfile) => void;
  onStartNavigation: () => void;
  onStopNavigation: () => Promise<void>;
}) {
  const selectedDestination = useNavStore((s) => s.selectedDestination);
  const travelProfile = useNavStore((s) => s.travelProfile);
  const setTravelProfile = useNavStore((s) => s.setTravelProfile);
  const primaryRoute = useNavStore((s) => s.primaryRoute);
  const alternativeRoutes = useNavStore((s) => s.alternativeRoutes);
  const selectAlternativeRoute = useNavStore((s) => s.selectAlternativeRoute);
  const navigationStatus = useNavStore((s) => s.navigationStatus);
  const currentStepIndex = useNavStore((s) => s.currentStepIndex);
  const deviationDetected = useNavStore((s) => s.deviationDetected);
  const distanceFromRouteM = useNavStore((s) => s.distanceFromRouteM);
  const navigationError = useNavStore((s) => s.navigationError);

  const profiles: { id: RouteProfile; label: string; icon: typeof Car }[] = [
    { id: "driving", label: "Drive", icon: Car },
    { id: "walking", label: "Walk", icon: Footprints },
    { id: "cycling", label: "Cycle", icon: Bike },
  ];

  const isActive = navigationStatus === "navigating" || navigationStatus === "rerouted";

  return (
    <div className="flex h-full flex-col gap-3 p-3 overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
            <Navigation className="h-4 w-4 text-sky-400" />
            Turn-by-Turn Navigation
          </h3>
          <p className="text-[11px] text-slate-400 truncate max-w-[230px]">
            {selectedDestination
              ? `To: ${selectedDestination.label}`
              : "Search or tap a destination to plan"}
          </p>
        </div>
      </div>

      {/* Mode selector */}
      <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 p-1">
        {profiles.map((p) => {
          const Icon = p.icon;
          const selected = travelProfile === p.id;
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                setTravelProfile(p.id);
                if (selectedDestination) {
                  onPlanRoute(p.id);
                }
              }}
              className={cn(
                "flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors",
                selected
                  ? "bg-sky-500 text-slate-950"
                  : "text-slate-300 hover:bg-slate-800"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              {p.label}
            </button>
          );
        })}
      </div>

      {navigationError && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
          {navigationError}
        </div>
      )}

      {selectedDestination && (
        <div className="flex gap-2">
          {!isActive ? (
            <>
              <Button
                variant="outline"
                size="sm"
                className="flex-1"
                onClick={() => onPlanRoute()}
              >
                Calculate Route
              </Button>
              <Button
                size="sm"
                className="flex-1"
                disabled={!primaryRoute}
                onClick={onStartNavigation}
              >
                <Play className="h-3.5 w-3.5" />
                Start Nav
              </Button>
            </>
          ) : (
            <Button
              variant="destructive"
              size="sm"
              className="w-full"
              onClick={() => void onStopNavigation().catch(() => undefined)}
            >
              <Square className="h-3.5 w-3.5" />
              Stop Navigation
            </Button>
          )}
        </div>
      )}

      {primaryRoute ? (
        <>
          <RouteSummary
            route={primaryRoute}
            alternatives={alternativeRoutes}
            deviationDetected={deviationDetected}
            distanceFromRouteM={distanceFromRouteM}
            onSelectAlternative={selectAlternativeRoute}
          />

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
              Maneuver Steps ({primaryRoute.steps.length})
            </p>
            <div className="space-y-1.5">
              {primaryRoute.steps.map((step) => (
                <TurnInstruction
                  key={step.index}
                  step={step}
                  active={isActive && step.index === currentStepIndex}
                />
              ))}
            </div>
          </div>
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
          Choose a destination from search, nearby places, or the 3D/2D map to preview your route before starting navigation.
        </div>
      )}
    </div>
  );
}
