"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogClose = DialogPrimitive.Close;

export function DialogContent({
  className,
  children,
  title,
  description,
  onKeyDown,
}: {
  className?: string;
  children: React.ReactNode;
  title: string;
  description?: string;
  /** Lets a caller wire arrow-key navigation inside the modal. */
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[color:var(--color-ink)]/25 backdrop-blur-[1px]" />
      <DialogPrimitive.Content
        onKeyDown={onKeyDown}
        className={cn(
          "fixed top-1/2 left-1/2 z-50 w-[min(94vw,34rem)] -translate-x-1/2 -translate-y-1/2 border border-[color:var(--color-ink)] bg-[color:var(--color-paper)] p-6 shadow-[0_20px_60px_-24px_rgba(20,18,15,0.5)]",
          className,
        )}
      >
        <DialogPrimitive.Title className="font-[family-name:var(--font-mono)] text-[11px] uppercase tracking-[0.14em] text-[color:var(--color-ink-faint)]">
          {title}
        </DialogPrimitive.Title>
        {description ? (
          <DialogPrimitive.Description className="sr-only">
            {description}
          </DialogPrimitive.Description>
        ) : null}
        <div className="mt-3">{children}</div>
        <DialogPrimitive.Close
          aria-label="Close"
          className="absolute top-4 right-4 text-[color:var(--color-ink-faint)] transition-colors hover:text-[color:var(--color-ink)]"
        >
          <X size={16} />
        </DialogPrimitive.Close>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}
