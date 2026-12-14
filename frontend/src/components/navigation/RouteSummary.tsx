import { AlertTriangle, Clock, Info, Route as RouteIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { RouteOption } from "@/types/navigation";
import { formatDistance, formatDuration, formatEta } from "@/utils/format";

export function RouteSummary({
  route,
  alternatives,
  deviationDetected,
  distanceFromRouteM,
  onSelectAlternative,
}: {
  route: RouteOption;
  alternatives: RouteOption[];
  deviationDetected: boolean;
  distanceFromRouteM: number | null;
  onSelectAlternative: (routeId: string) => void;
}) {
  return (
    <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/80 p-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-slate-100 flex items-center gap-1.5">
            <RouteIcon className="h-3.5 w-3.5 text-sky-400" />
            {route.summary}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-400 capitalize">
            {route.profile} • OSRM road network
          </p>
        </div>
        <Badge variant="muted">No live traffic</Badge>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-950/70 p-2 text-center">
        <div>
          <p className="text-[10px] uppercase text-slate-400">Distance</p>
          <p className="text-sm font-semibold text-slate-100">
            {formatDistance(route.distance_m)}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-slate-400">Est. Time</p>
          <p className="text-sm font-semibold text-sky-300">
            {formatDuration(route.duration_s)}
          </p>
        </div>
        <div>
          <p className="text-[10px] uppercase text-slate-400">Est. Arrival</p>
          <p className="text-sm font-semibold text-emerald-300 flex items-center justify-center gap-1">
            <Clock className="h-3 w-3" />
            {formatEta(route.duration_s)}
          </p>
        </div>
      </div>

      {deviationDetected && (
        <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
          <span>
            Off route by {distanceFromRouteM ? `${Math.round(distanceFromRouteM)} m` : "more than 55 m"} — automatic rerouting active.
          </span>
        </div>
      )}

      {alternatives.length > 0 && (
        <div className="space-y-1">
          <p className="text-[11px] font-medium text-slate-400">Alternative Routes</p>
          <div className="space-y-1">
            {alternatives.map((alt, idx) => (
              <button
                key={alt.route_id}
                type="button"
                onClick={() => onSelectAlternative(alt.route_id)}
                className="flex w-full items-center justify-between rounded-lg border border-slate-800 bg-slate-950/60 px-2.5 py-1.5 text-left text-[11px] hover:border-sky-500/60"
              >
                <span className="truncate text-slate-200">
                  Alt {idx + 1}: {alt.summary}
                </span>
                <span className="shrink-0 text-slate-400 ml-2">
                  {formatDistance(alt.distance_m)} • {formatDuration(alt.duration_s)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <p className="flex items-start gap-1 text-[10px] text-slate-500">
        <Info className="h-3 w-3 shrink-0 mt-0.5" />
        Estimated duration is computed from road-network speeds, not live traffic telemetry.
      </p>
    </div>
  );
}
