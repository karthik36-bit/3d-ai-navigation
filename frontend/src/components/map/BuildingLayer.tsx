import { Building2, Navigation, Eye, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useNavStore } from "@/stores/useNavStore";

export function BuildingLayer({
  onRouteTo,
  onInspectImagery,
}: {
  onRouteTo: (lat: number, lon: number, label: string) => void;
  onInspectImagery: (lat: number, lon: number) => void;
}) {
  const selectedBuilding = useNavStore((s) => s.selectedBuilding);
  const setSelectedBuilding = useNavStore((s) => s.setSelectedBuilding);

  if (!selectedBuilding) return null;

  const entries = Object.entries(selectedBuilding.properties).slice(0, 8);

  return (
    <Card className="absolute bottom-20 left-4 z-20 w-72 p-3 text-xs border-slate-700/90">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold text-slate-100">
          <Building2 className="h-4 w-4 text-sky-400 shrink-0" />
          <span className="truncate">{selectedBuilding.name}</span>
        </div>
        <button
          type="button"
          onClick={() => setSelectedBuilding(null)}
          className="text-slate-400 hover:text-white"
          aria-label="Close building details"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="mt-2 space-y-1 text-[11px] text-slate-300 max-h-36 overflow-y-auto">
        {entries.length === 0 ? (
          <p className="text-slate-400">No additional OpenStreetMap tags reported for this building.</p>
        ) : (
          entries.map(([key, val]) => (
            <div key={key} className="flex justify-between gap-2 border-b border-slate-800/80 pb-0.5">
              <span className="text-slate-400 truncate">{key}</span>
              <span className="text-slate-200 font-mono truncate">{String(val)}</span>
            </div>
          ))
        )}
      </div>

      {selectedBuilding.lat != null && selectedBuilding.lon != null && (
        <div className="mt-2.5 flex gap-2">
          <Button
            size="sm"
            className="flex-1"
            onClick={() =>
              onRouteTo(
                selectedBuilding.lat!,
                selectedBuilding.lon!,
                selectedBuilding.name
              )
            }
          >
            <Navigation className="h-3.5 w-3.5" />
            Route Here
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              onInspectImagery(selectedBuilding.lat!, selectedBuilding.lon!)
            }
          >
            <Eye className="h-3.5 w-3.5" />
            Street
          </Button>
        </div>
      )}
    </Card>
  );
}
