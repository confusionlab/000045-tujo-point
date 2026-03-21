import * as React from "react";
import { cn } from "@/lib/utils";

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => {
    return (
      <input
        className={cn(
          "flex h-12 w-full rounded-[1.2rem] border border-[var(--line)] bg-white px-4 py-3 text-[var(--ink)] font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.5)] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(240,171,0,0.3)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        ref={ref}
        type={type}
        {...props}
      />
    );
  },
);
Input.displayName = "Input";

export { Input };
