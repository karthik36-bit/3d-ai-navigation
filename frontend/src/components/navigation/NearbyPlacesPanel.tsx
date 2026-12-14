import {
  BedDouble,
  Camera,
  CreditCard,
  Fuel,
  Hospital,
  Loader2,
  MapPin,
  Navigation,
  ParkingCircle,
  Pill,
  ShoppingBag,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { fetchNearbyPlaces } from "@/services/placesService";
import { useNavStore } from "@/stores/useNavStore";
import type { PlaceCategory, PlaceItem } from "@/types/navigation";
import { cn, formatDistance } from "@/utils/format";

const CATEGORIES: { id: PlaceCategory; label: string; icon: typeof Hospital }[] = [
  { id: "hospitals", label: "Hospitals", icon: Hospital },
  { id: "restaurants", label: "Restaurants", icon: Utensils },
  { id: "hotels", label: "Hotels", icon: BedDouble },
  { id: "petrol_stations", label: "Petrol", icon: Fuel },
  { id: "atms", label: "ATMs", icon: CreditCard },
  { id: "parking", label: "Parking", icon: ParkingCircle },
  { id: "shopping_centres", label: "Malls", icon: ShoppingBag },
  { id: "pharmacies", label: "Pharmacies", icon: Pill },
  { id: "tourist_attractions", label: "Attractions", icon: Camera },
];

export function NearbyPlacesPanel({
  onSelectPlaceForRoute,
}: {
  onSelectPlaceForRoute: (place: PlaceItem) => void;
}) {
  const currentFix = useNavStore((s) => s.currentFix);
  const mapConfig = useNavStore((s) => s.mapConfig);
  const nearbyCategory = useNavStore((s) => s.nearbyCategory);
  const nearbyPlaces = useNavStore((s) => s.nearbyPlaces);
  const nearbyLoading = useNavStore((s) => s.nearbyLoading);
  const nearbyMessage = useNavStore((s) => s.nearbyMessage);
  const setNearbyState = useNavStore((s) => s.setNearbyState);
  const flyTo = useNavStore((s) => s.flyTo);

  const runSearch = async (category: PlaceCategory) => {
    const center =
      currentFix ?? mapConfig?.default_center ?? { lat: 13.0827, lon: 80.2707 };
    setNearbyState({ category, loading: true, message: null });
    try {
      const res = await fetchNearbyPlaces(center.lat, center.lon, category, 4000);
      setNearbyState({
        category,
        places: res.places,
        loading: false,
        message: res.message ?? null,
      });
    } catch (err) {
      setNearbyState({
        loading: false,
        places: [],
        message: err instanceof Error ? err.message : "Failed to load nearby places.",
      });
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 p-3 overflow-y-auto">
      <div>
        <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
          <MapPin className="h-4 w-4 text-emerald-400" />
          Nearby Places
        </h3>
        <p className="text-[11px] text-slate-400">
          {currentFix
            ? "Searching near your live GPS position"
            : "Enable GPS to search near you (using map center)"}
        </p>
      </div>

      <div className="grid grid-cols-3 gap-1.5">
        {CATEGORIES.map((cat) => {
          const Icon = cat.icon;
          const active = nearbyCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => runSearch(cat.id)}
              className={cn(
                "flex flex-col items-center gap-1 rounded-lg border px-1.5 py-2 text-[11px] font-medium transition-colors",
                active
                  ? "border-emerald-500/60 bg-emerald-500/15 text-emerald-300"
                  : "border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700"
              )}
            >
              <Icon className="h-3.5 w-3.5" />
              <span className="truncate w-full text-center">{cat.label}</span>
            </button>
          );
        })}
      </div>

      {nearbyLoading && (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-sky-400" />
          Searching Geoapify Places...
        </div>
      )}

      {!nearbyLoading && nearbyMessage && (
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-300">
          {nearbyMessage}
        </div>
      )}

      {!nearbyLoading && nearbyPlaces.length > 0 && (
        <div className="space-y-2">
          {nearbyPlaces.map((place) => (
            <div
              key={place.place_id}
              className="rounded-xl border border-slate-800 bg-slate-900/75 p-2.5 text-xs space-y-1.5"
            >
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => flyTo(place.lat, place.lon, 16)}
                  className="font-semibold text-slate-100 hover:text-sky-300 text-left"
                >
                  {place.name}
                </button>
                {place.distance_m != null && (
                  <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-sky-300">
                    {formatDistance(place.distance_m)}
                  </span>
                )}
              </div>
              {place.address && (
                <p className="text-[11px] text-slate-400 leading-snug">{place.address}</p>
              )}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[10px] text-slate-500">OSM / Geoapify</span>
                <Button size="sm" onClick={() => onSelectPlaceForRoute(place)}>
                  <Navigation className="h-3 w-3" />
                  Route
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
