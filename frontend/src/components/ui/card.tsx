import * as React from "react";
import { cn } from "@/utils/format";

export function Card({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "rounded-xl border border-slate-800 bg-[#111827]/95 shadow-lg backdrop-blur",
        className
      )}
    >
      {children}
    </div>
  );
}
