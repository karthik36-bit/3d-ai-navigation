import { TurnInstruction } from "@/components/navigation/TurnInstruction";
import type { RouteStep } from "@/types/navigation";

export function NavigationInstructions({
  steps,
  isActive,
  currentStepIndex,
}: {
  steps: RouteStep[];
  isActive: boolean;
  currentStepIndex: number;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">
        Maneuver Steps ({steps.length})
      </p>
      <div className="space-y-1.5">
        {steps.map((step) => (
          <TurnInstruction
            key={step.index}
            step={step}
            active={isActive && step.index === currentStepIndex}
          />
        ))}
      </div>
    </div>
  );
}
