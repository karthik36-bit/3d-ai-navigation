import { DestinationSelector } from "@/components/navigation/DestinationSelector";
import { OriginSelector } from "@/components/navigation/OriginSelector";
import { SwapLocationsButton } from "@/components/navigation/SwapLocationsButton";
import type { GeocodingResult } from "@/types/navigation";

export function NavigationSearchPanel({
  destinationInputRef,
  onSelectOrigin,
  onSelectDestination,
  onUseCurrentLocation,
  onToggleMapPickOrigin,
  onClearOrigin,
  onClearDestination,
  onSwapLocations,
}: {
  destinationInputRef?: React.RefObject<HTMLInputElement>;
  onSelectOrigin: (item: GeocodingResult) => void;
  onSelectDestination: (item: GeocodingResult) => void;
  onUseCurrentLocation: () => void | Promise<void>;
  onToggleMapPickOrigin: () => void;
  onClearOrigin?: () => void;
  onClearDestination?: () => void;
  onSwapLocations: () => void;
}) {
  return (
    <div className="w-full max-w-md rounded-2xl border border-slate-700/80 bg-[#0b1222]/92 p-3 shadow-2xl backdrop-blur space-y-2">
      <OriginSelector
        onSelectOrigin={onSelectOrigin}
        onUseCurrentLocation={onUseCurrentLocation}
        onToggleMapPickOrigin={onToggleMapPickOrigin}
        onClearOrigin={onClearOrigin}
      />

      <div className="flex items-center gap-2">
        <div className="h-px flex-1 bg-slate-800" />
        <SwapLocationsButton onSwap={onSwapLocations} />
        <div className="h-px flex-1 bg-slate-800" />
      </div>

      <DestinationSelector
        inputRef={destinationInputRef}
        onSelectDestination={onSelectDestination}
        onClearDestination={onClearDestination}
      />
    </div>
  );
}
