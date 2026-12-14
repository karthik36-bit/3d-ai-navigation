import { useEffect, useState } from "react";
import { LocationSearch } from "@/components/navigation/LocationSearch";
import { useNavStore } from "@/stores/useNavStore";
import type { GeocodingResult } from "@/types/navigation";

export function DestinationSelector({
  inputRef,
  onSelectDestination,
  onClearDestination,
}: {
  inputRef?: React.RefObject<HTMLInputElement>;
  onSelectDestination: (item: GeocodingResult) => void;
  onClearDestination?: () => void;
}) {
  const selectedDestination = useNavStore((s) => s.selectedDestination);
  const [query, setQuery] = useState<string>(() => selectedDestination?.label ?? "");

  useEffect(() => {
    setQuery(selectedDestination?.label ?? "");
  }, [selectedDestination?.label, selectedDestination?.coord.lat, selectedDestination?.coord.lon]);

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-rose-400">
          Destination
        </span>
        {selectedDestination && (
          <span className="text-[10px] text-slate-400">
            {selectedDestination.coord.lat.toFixed(5)}, {selectedDestination.coord.lon.toFixed(5)}
          </span>
        )}
      </div>

      <LocationSearch
        inputRef={inputRef}
        value={query}
        onValueChange={setQuery}
        onSelect={(item) => {
          setQuery(item.name);
          onSelectDestination(item);
        }}
        onClear={() => {
          onClearDestination?.();
        }}
        placeholder="Search destination, address, or landmark..."
        ariaLabel="Search destination, address, or landmark..."
        accentColor="rose"
        actionLabel="Route"
        leadingIcon={
          <span className="flex h-2.5 w-2.5 rounded-full bg-rose-400 ring-2 ring-rose-400/30" />
        }
      />
    </div>
  );
}
