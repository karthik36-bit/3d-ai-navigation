import { Navigation, Play, Square } from "lucide-react";
import { NavigationInstructions } from "@/components/navigation/NavigationInstructions";
import { RouteSummary } from "@/components/navigation/RouteSummary";
import { TravelModeSelector } from "@/components/navigation/TravelModeSelector";
import { Button } from "@/components/ui/button";
import { useNavStore } from "@/stores/useNavStore";
import type { RouteProfile } from "@/types/navigation";

export function NavigationPanel({
  onPlanRoute,
  onStartNavigation,
  onStopNavigation,
}: {
  onPlanRoute: (profileOverride?: RouteProfile) => void;
  onStartNavigation: () => void;
  onStopNavigation: () => Promise<void>;
}) {
  const originMode = useNavStore((s) => s.originMode);
  const selectedOrigin = useNavStore((s) => s.selectedOrigin);
  const currentFix = useNavStore((s) => s.currentFix);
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

  const originLabel =
    originMode === "my_location"
      ? currentFix
        ? "My Current Location"
        : "GPS unavailable"
      : selectedOrigin?.label ?? "Not selected";

  const isActive = navigationStatus === "navigating" || navigationStatus === "rerouted";

  return (
    <div className="flex h-full flex-col gap-3 p-3 overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
            <Navigation className="h-4 w-4 text-sky-400" />
            Turn-by-Turn Navigation
          </h3>
          <p className="text-[11px] text-emerald-300/90 truncate">
            From: {originLabel}
          </p>
          <p className="text-[11px] text-slate-400 truncate">
            {selectedDestination
              ? `To: ${selectedDestination.label}`
              : "Search or tap a destination to plan"}
          </p>
        </div>
      </div>

      <TravelModeSelector
        value={travelProfile}
        onChange={(profile) => {
          setTravelProfile(profile);
          if (selectedDestination) {
            onPlanRoute(profile);
          }
        }}
      />

      {navigationError && (
        <div role="alert" className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-200">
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

          <NavigationInstructions
            steps={primaryRoute.steps}
            isActive={isActive}
            currentStepIndex={currentStepIndex}
          />
        </>
      ) : (
        <div className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
          Choose a starting position and destination to preview your route before starting navigation.
        </div>
      )}
    </div>
  );
}
