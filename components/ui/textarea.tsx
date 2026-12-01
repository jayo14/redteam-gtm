import * as React from "react";
import { cn } from "@/lib/utils";

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(({ className, ...props }, ref) => (
  <textarea
    ref={ref}
    className={cn(
      "w-full resize-y border border-[color:var(--color-rule-strong)] bg-white px-3 py-2.5 font-[family-name:var(--font-mono)] text-[13px] leading-relaxed text-[color:var(--color-ink)] placeholder:text-[color:var(--color-ink-faint)] focus-visible:border-[color:var(--color-ink)] focus-visible:outline-none",
      className,
    )}
    {...props}
  />
));
Textarea.displayName = "Textarea";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "w-full border border-[color:var(--color-rule-strong)] bg-white px-3 py-2.5 text-sm text-[color:var(--color-ink)] placeholder:text-[color:var(--color-ink-faint)] focus-visible:border-[color:var(--color-ink)] focus-visible:outline-none",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";
