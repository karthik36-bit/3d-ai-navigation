import { Calendar, ChevronLeft, ChevronRight, Compass, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { StreetImageItem } from "@/types/navigation";

export function ImageViewer({
  image,
  sequenceIds,
  onSelectSequenceImage,
}: {
  image: StreetImageItem;
  sequenceIds: string[];
  onSelectSequenceImage: (imageId: string) => void;
}) {
  const idx = sequenceIds.indexOf(image.image_id);
  const hasPrev = idx > 0;
  const hasNext = idx >= 0 && idx < sequenceIds.length - 1;
  const imgUrl = image.thumb_2048_url || image.thumb_1024_url;

  return (
    <div className="space-y-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
      <div className="flex items-center justify-between gap-2">
        <Badge variant="default">
          {image.is_pano ? "360° Captured Panorama" : "Captured Street Photograph"}
        </Badge>
        <span className="text-[11px] text-slate-400">Not a live camera feed</span>
      </div>

      {imgUrl ? (
        <div className="relative overflow-hidden rounded-lg border border-slate-800 bg-black">
          <img
            src={imgUrl}
            alt={`Street photograph captured ${image.captured_at ?? ""}`}
            className="h-52 w-full object-cover"
          />
        </div>
      ) : (
        <div className="flex h-40 items-center justify-center rounded-lg border border-slate-800 bg-slate-950 text-xs text-slate-400">
          Preview image URL unavailable for this capture.
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
        <span className="inline-flex items-center gap-1">
          <Calendar className="h-3.5 w-3.5 text-sky-400" />
          {image.captured_at ? `Captured: ${image.captured_at}` : "Capture date unavailable"}
        </span>
        {image.compass_angle != null && (
          <span className="inline-flex items-center gap-1">
            <Compass className="h-3.5 w-3.5 text-emerald-400" />
            {Math.round(image.compass_angle)}°
          </span>
        )}
      </div>

      {sequenceIds.length > 1 && idx >= 0 && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <Button
            size="sm"
            variant="outline"
            disabled={!hasPrev}
            onClick={() => hasPrev && onSelectSequenceImage(sequenceIds[idx - 1])}
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev in Sequence
          </Button>
          <span className="text-[11px] text-slate-400">
            {idx + 1} / {sequenceIds.length}
          </span>
          <Button
            size="sm"
            variant="outline"
            disabled={!hasNext}
            onClick={() => hasNext && onSelectSequenceImage(sequenceIds[idx + 1])}
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}

      <div className="flex items-start gap-1.5 rounded-lg bg-slate-950/70 p-2 text-[10px] text-slate-400">
        <Info className="h-3.5 w-3.5 shrink-0 text-slate-500 mt-0.5" />
        <span>{image.attribution}</span>
      </div>
    </div>
  );
}
