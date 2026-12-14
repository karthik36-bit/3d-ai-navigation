import { ArrowUp, CornerUpLeft, CornerUpRight, Flag, RotateCw } from "lucide-react";
import type { RouteStep } from "@/types/navigation";
import { cn, formatDistance } from "@/utils/format";

function getStepIcon(step: RouteStep) {
  if (step.maneuver_type === "arrive") return Flag;
  if (step.maneuver_type === "roundabout") return RotateCw;
  const mod = step.maneuver_modifier || "";
  if (mod.includes("left")) return CornerUpLeft;
  if (mod.includes("right")) return CornerUpRight;
  return ArrowUp;
}

export function TurnInstruction({
  step,
  active,
}: {
  step: RouteStep;
  active: boolean;
}) {
  const Icon = getStepIcon(step);

  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-2.5 py-2 text-xs transition-colors",
        active
          ? "border-sky-500/60 bg-sky-500/10 text-slate-100"
          : "border-slate-800/90 bg-slate-900/50 text-slate-300"
      )}
    >
      <div
        className={cn(
          "mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md",
          active ? "bg-sky-500 text-slate-950" : "bg-slate-800 text-slate-300"
        )}
      >
        <Icon className="h-3.5 w-3.5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium leading-snug">{step.instruction}</p>
        {step.distance_m > 0 && (
          <p className="mt-0.5 text-[11px] text-slate-400">
            {formatDistance(step.distance_m)}
          </p>
        )}
      </div>
    </div>
  );
}
