import { Camera, Loader2, MapPin, RefreshCw } from "lucide-react";
import { ImageViewer } from "@/components/streetview/ImageViewer";
import { Button } from "@/components/ui/button";
import { fetchImageMetadata, searchStreetImagery } from "@/services/imageryService";
import { useNavStore } from "@/stores/useNavStore";

export function StreetViewPanel() {
  const currentFix = useNavStore((s) => s.currentFix);
  const selectedDestination = useNavStore((s) => s.selectedDestination);
  const mapConfig = useNavStore((s) => s.mapConfig);
  const imageryResponse = useNavStore((s) => s.imageryResponse);
  const selectedImage = useNavStore((s) => s.selectedImage);
  const imageryLoading = useNavStore((s) => s.imageryLoading);
  const setImageryState = useNavStore((s) => s.setImageryState);
  const flyTo = useNavStore((s) => s.flyTo);

  const handleSearchNearby = async () => {
    const target =
      selectedDestination?.coord ??
      (currentFix ? { lat: currentFix.lat, lon: currentFix.lon } : null) ??
      mapConfig?.default_center ?? { lat: 13.0827, lon: 80.2707 };

    setImageryState({ loading: true });
    try {
      const res = await searchStreetImagery(target.lat, target.lon, 350);
      setImageryState({
        response: res,
        selectedImage: res.images[0] ?? null,
        loading: false,
      });
    } catch (err) {
      setImageryState({
        loading: false,
        response: {
          configured: false,
          images: [],
          sequence_image_ids: [],
          message: err instanceof Error ? err.message : "Failed to query Mapillary.",
        },
      });
    }
  };

  const handleSelectImageId = async (imageId: string) => {
    setImageryState({ loading: true });
    try {
      const res = await fetchImageMetadata(imageId);
      setImageryState({
        loading: false,
        selectedImage: res.image ?? selectedImage,
        response: imageryResponse
          ? { ...imageryResponse, sequence_image_ids: res.sequence_image_ids }
          : null,
      });
      if (res.image) {
        flyTo(res.image.lat, res.image.lon, 17);
      }
    } catch {
      setImageryState({ loading: false });
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 p-3 overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-1.5">
            <Camera className="h-4 w-4 text-sky-400" />
            Street-Level Imagery
          </h3>
          <p className="text-[11px] text-slate-400">
            Mapillary historical street captures (click map or search target)
          </p>
        </div>
        <Button size="sm" onClick={handleSearchNearby} disabled={imageryLoading}>
          {imageryLoading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Search
        </Button>
      </div>

      {!imageryResponse && !imageryLoading && (
        <div className="rounded-xl border border-dashed border-slate-700 p-4 text-center text-xs text-slate-400">
          Click <span className="text-slate-200 font-medium">Search</span> or tap anywhere on the 2D map to search available Mapillary photographs near that location.
        </div>
      )}

      {imageryResponse && !imageryResponse.configured && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
          <p className="font-semibold">Mapillary Not Configured</p>
          <p className="mt-1 text-amber-100/90">
            {imageryResponse.message ||
              "Add MAPILLARY_ACCESS_TOKEN to backend/.env to load street-level photographs."}
          </p>
        </div>
      )}

      {imageryResponse && imageryResponse.configured && imageryResponse.images.length === 0 && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-3 text-xs text-slate-300">
          {imageryResponse.message || "No street-level imagery is available near this location."}
        </div>
      )}

      {selectedImage && (
        <ImageViewer
          image={selectedImage}
          sequenceIds={imageryResponse?.sequence_image_ids ?? []}
          onSelectSequenceImage={handleSelectImageId}
        />
      )}

      {imageryResponse && imageryResponse.images.length > 1 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
            Nearby Captures ({imageryResponse.images.length})
          </p>
          <div className="grid grid-cols-2 gap-2">
            {imageryResponse.images.map((img) => (
              <button
                key={img.image_id}
                type="button"
                onClick={() => {
                  setImageryState({ selectedImage: img });
                  flyTo(img.lat, img.lon, 17);
                }}
                className={`rounded-lg border p-1.5 text-left transition-colors ${
                  selectedImage?.image_id === img.image_id
                    ? "border-sky-500 bg-sky-500/10"
                    : "border-slate-800 bg-slate-900/70 hover:border-slate-700"
                }`}
              >
                {img.thumb_1024_url ? (
                  <img
                    src={img.thumb_1024_url}
                    alt="Mapillary thumbnail"
                    className="h-16 w-full rounded object-cover"
                  />
                ) : (
                  <div className="flex h-16 items-center justify-center rounded bg-slate-950 text-[10px] text-slate-500">
                    No preview
                  </div>
                )}
                <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-300 truncate">
                  <MapPin className="h-3 w-3 text-sky-400 shrink-0" />
                  <span className="truncate">{img.captured_at ?? img.image_id}</span>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
