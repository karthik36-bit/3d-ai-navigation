import { Bike, Car, Footprints } from "lucide-react";
import type { RouteProfile } from "@/types/navigation";
import { cn } from "@/utils/format";

const PROFILES: { id: RouteProfile; label: string; icon: typeof Car }[] = [
  { id: "driving", label: "Drive", icon: Car },
  { id: "walking", label: "Walk", icon: Footprints },
  { id: "cycling", label: "Cycle", icon: Bike },
];

export function TravelModeSelector({
  value,
  onChange,
}: {
  value: RouteProfile;
  onChange: (profile: RouteProfile) => void;
}) {
  return (
    <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-slate-800 bg-slate-900/80 p-1">
      {PROFILES.map((p) => {
        const Icon = p.icon;
        const selected = value === p.id;
        return (
          <button
            key={p.id}
            type="button"
            onClick={() => onChange(p.id)}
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
  );
}
