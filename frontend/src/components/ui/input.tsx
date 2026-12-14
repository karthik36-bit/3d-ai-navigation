import * as React from "react";
import { cn } from "@/utils/format";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "h-9 w-full rounded-lg border border-slate-700 bg-slate-900/90 px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-sky-400 focus:outline-none",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";
