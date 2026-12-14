import { useEffect, useState } from "react";
import { Crosshair, LocateFixed, MapPin, Search } from "lucide-react";
import { LocationSearch } from "@/components/navigation/LocationSearch";
import { useNavStore } from "@/stores/useNavStore";
import type { GeocodingResult, OriginMode } from "@/types/navigation";
import { cn } from "@/utils/format";

export function OriginSelector({
  onSelectOrigin,
  onUseCurrentLocation,
  onToggleMapPickOrigin,
  onClearOrigin,
}: {
  onSelectOrigin: (item: GeocodingResult) => void;
  onUseCurrentLocation: () => void | Promise<void>;
  onToggleMapPickOrigin: () => void;
  onClearOrigin?: () => void;
}) {
  const originMode = useNavStore((s) => s.originMode);
  const mapPickTarget = useNavStore((s) => s.mapPickTarget);
  const selectedOrigin = useNavStore((s) => s.selectedOrigin);
  const currentFix = useNavStore((s) => s.currentFix);
  const gpsStatus = useNavStore((s) => s.gpsStatus);
  const gpsError = useNavStore((s) => s.gpsError);

  const [query, setQuery] = useState<string>(() =>
    originMode === "my_location" ? "My Current Location" : selectedOrigin?.label ?? ""
  );

  // Sync display text when store origin changes externally (e.g. Swap, AI tool, Map pick, GPS fix)
  useEffect(() => {
    if (originMode === "my_location") {
      setQuery("My Current Location");
    } else if (selectedOrigin?.label) {
      setQuery(selectedOrigin.label);
    } else {
      setQuery("");
    }
  }, [originMode, selectedOrigin?.label, selectedOrigin?.coord.lat, selectedOrigin?.coord.lon]);

  const setOriginMode = useNavStore((s) => s.setOriginMode);
  const setMapPickTarget = useNavStore((s) => s.setMapPickTarget);

  const modes: { id: OriginMode; label: string; icon: typeof LocateFixed; onClick: () => void }[] = [
    {
      id: "my_location",
      label: "My Current Location",
      icon: LocateFixed,
      onClick: () => {
        setMapPickTarget(null);
        setOriginMode("my_location");
        void onUseCurrentLocation();
      },
    },
    {
      id: "search",
      label: "Search",
      icon: Search,
      onClick: () => {
        setMapPickTarget(null);
        setOriginMode("search");
        if (query === "My Current Location") {
          setQuery("");
        }
      },
    },
    {
      id: "map_pick",
      label: mapPickTarget === "origin" ? "Click Map..." : "Pick on Map",
      icon: Crosshair,
      onClick: () => {
        setOriginMode("map_pick");
        onToggleMapPickOrigin();
      },
    },
  ];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
          Starting Position
        </span>
        <div className="flex items-center gap-1">
          {modes.map((m) => {
            const Icon = m.icon;
            const active =
              originMode === m.id || (m.id === "map_pick" && mapPickTarget === "origin");
            return (
              <button
                key={m.id}
                type="button"
                onClick={m.onClick}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                  active
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                    : "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                )}
              >
                <Icon className="h-2.5 w-2.5" />
                <span>{m.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <LocationSearch
        value={query}
        onValueChange={(nextVal) => {
          setQuery(nextVal);
          if (originMode === "my_location" && nextVal !== "My Current Location") {
            setOriginMode("search");
          }
        }}
        onSelect={(item) => {
          setOriginMode("search");
          setMapPickTarget(null);
          setQuery(item.name);
          onSelectOrigin(item);
        }}
        onClear={() => {
          setOriginMode("search");
          setMapPickTarget(null);
          onClearOrigin?.();
        }}
        placeholder="Search starting address, city, or landmark..."
        ariaLabel="Search starting address, city, or landmark..."
        accentColor="emerald"
        actionLabel="Origin"
        leadingIcon={
          <span className="flex h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-emerald-400/30" />
        }
      />

      {originMode === "my_location" && (
        <div className="text-[10px] leading-snug">
          {currentFix ? (
            <p className="text-emerald-300/90 flex flex-wrap items-center gap-x-2">
              <span>
                GPS: {currentFix.lat.toFixed(5)}, {currentFix.lon.toFixed(5)}
              </span>
              <span>(±{Math.round(currentFix.accuracy)} m)</span>
              {currentFix.heading != null && (
                <span>Heading {Math.round(currentFix.heading)}°</span>
              )}
            </p>
          ) : gpsStatus === "requesting" ? (
            <p className="text-sky-300">Requesting current GPS location...</p>
          ) : (
            <p role="alert" className="text-amber-300">
              {gpsError ||
                "GPS unavailable. Click 'My Current Location' to retry or type a starting address."}
            </p>
          )}
        </div>
      )}

      {originMode === "map_pick" && (
        <p className="text-[10px] text-emerald-300 flex items-center gap-1">
          <MapPin className="h-3 w-3" />
          {mapPickTarget === "origin"
            ? "Click anywhere on the map to set your starting point."
            : selectedOrigin
            ? `Map origin: ${selectedOrigin.label} (${selectedOrigin.coord.lat.toFixed(5)}, ${selectedOrigin.coord.lon.toFixed(5)})`
            : "Click 'Pick on Map' then click on the map."}
        </p>
      )}
    </div>
  );
}
