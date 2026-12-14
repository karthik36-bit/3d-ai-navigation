import { ArrowUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SwapLocationsButton({
  onSwap,
  disabled,
}: {
  onSwap: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      type="button"
      size="icon"
      variant="outline"
      disabled={disabled}
      onClick={onSwap}
      title="Swap starting position and destination"
      aria-label="Swap starting position and destination"
      className="h-7 w-7 shrink-0 rounded-full border-slate-700 bg-slate-900/90 text-slate-300 hover:border-sky-500/60 hover:text-sky-300"
    >
      <ArrowUpDown className="h-3.5 w-3.5" />
    </Button>
  );
}
