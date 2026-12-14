import { Activity, Clock, Compass, Gauge, Info, Navigation, Radar, Route } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { BACKGROUND_GPS_LIMITATION_NOTE } from "@/services/gpsService";
import { useNavStore } from "@/stores/useNavStore";
import {
  formatDistance,
  formatEta,
  formatSpeedKmh,
} from "@/utils/format";

export function BottomStatusBar() {
  const currentFix = useNavStore((s) => s.currentFix);
  const deviceHeadingDeg = useNavStore((s) => s.deviceHeadingDeg);
  const gpsStatus = useNavStore((s) => s.gpsStatus);
  const gpsError = useNavStore((s) => s.gpsError);
  const remainingDistanceM = useNavStore((s) => s.remainingDistanceM);
  const remainingDurationS = useNavStore((s) => s.remainingDurationS);
  const nextInstruction = useNavStore((s) => s.nextInstruction);
  const navigationStatus = useNavStore((s) => s.navigationStatus);

  const gpsVariant =
    gpsStatus === "active"
      ? "success"
      : gpsStatus === "denied" || gpsStatus === "signal_lost"
      ? "danger"
      : "muted";

  const effectiveHeading = currentFix?.heading ?? deviceHeadingDeg;

  return (
    <footer className="z-20 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/90 bg-[#0b1120]/95 px-4 py-2 text-xs backdrop-blur">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-1.5">
          <Gauge className="h-3.5 w-3.5 text-sky-400" />
          <span className="text-slate-400">Speed:</span>
          <span className="font-semibold text-slate-100">
            {formatSpeedKmh(currentFix?.speed)}
          </span>
        </div>

        {effectiveHeading != null && Number.isFinite(effectiveHeading) && (
          <div className="hidden sm:flex items-center gap-1.5">
            <Compass className="h-3.5 w-3.5 text-cyan-400" />
            <span className="text-slate-400">Heading:</span>
            <span className="font-semibold text-slate-100">
              {Math.round(effectiveHeading)}°
            </span>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <Route className="h-3.5 w-3.5 text-emerald-400" />
          <span className="text-slate-400">Rem:</span>
          <span className="font-semibold text-slate-100">
            {formatDistance(remainingDistanceM)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Clock className="h-3.5 w-3.5 text-amber-400" />
          <span className="text-slate-400">ETA:</span>
          <span className="font-semibold text-slate-100">
            {formatEta(remainingDurationS)}
          </span>
        </div>

        <div className="hidden md:flex items-center gap-1.5 max-w-xs">
          <Navigation className="h-3.5 w-3.5 shrink-0 text-sky-400" />
          <span className="text-slate-400 shrink-0">Next:</span>
          <span className="truncate font-medium text-slate-100">
            {nextInstruction?.instruction ?? "No active turn"}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <span
          title={BACKGROUND_GPS_LIMITATION_NOTE}
          className="hidden lg:inline-flex items-center gap-1 text-[10px] text-slate-500 cursor-help"
        >
          <Info className="h-3 w-3" />
          Foreground GPS
        </span>

        <Badge variant={gpsVariant}>
          <Radar className="h-3 w-3" />
          {gpsStatus === "active" && currentFix
            ? `GPS ±${Math.round(currentFix.accuracy)}m`
            : gpsError || `GPS: ${gpsStatus.replace("_", " ")}`}
        </Badge>

        <Badge variant={navigationStatus === "navigating" || navigationStatus === "rerouted" ? "default" : "muted"}>
          <Activity className="h-3 w-3" />
          <span className="capitalize">{navigationStatus}</span>
        </Badge>
      </div>
    </footer>
  );
}
