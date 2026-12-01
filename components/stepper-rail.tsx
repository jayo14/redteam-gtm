import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export const STEPS = [
  { id: 1, label: "Input", hint: "Thesis + notes" },
  { id: 2, label: "Audit", hint: "Signals + tensions" },
  { id: 3, label: "Judgment", hint: "Your call" },
  { id: 4, label: "Brief", hint: "Grounded GTM" },
] as const;

export type StepId = (typeof STEPS)[number]["id"];

interface StepperRailProps {
  current: StepId;
  /** Steps the user has actually completed, not merely visited. */
  completed: StepId[];
  onNavigate: (step: StepId) => void;
}

export function StepperRail({ current, completed, onNavigate }: StepperRailProps) {
  return (
    <nav aria-label="Workflow steps" className="border-y border-[color:var(--color-rule)]">
      <ol className="mx-auto flex max-w-6xl divide-x divide-[color:var(--color-rule)]">
        {STEPS.map((step) => {
          const isDone = completed.includes(step.id);
          const isCurrent = current === step.id;
          const locked = step.id > 1 && !isDone && step.id !== current;

          return (
            <li key={step.id} className="flex-1">
              <button
                type="button"
                onClick={() => !locked && onNavigate(step.id)}
                disabled={locked}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "group flex w-full flex-col gap-0.5 px-3 py-2.5 text-left transition-colors sm:px-4 sm:py-3",
                  isCurrent && "bg-[color:var(--color-ink)] text-[color:var(--color-paper)]",
                  !isCurrent && !locked &&
                    "hover:bg-[color:var(--color-paper-raised)]",
                  locked && "cursor-not-allowed opacity-45",
                )}
              >
                <span
                  className={cn(
                    "flex items-center gap-1.5 font-[family-name:var(--font-mono)] text-[10px] tracking-[0.14em] uppercase",
                    isCurrent
                      ? "text-[color:var(--color-paper)]/65"
                      : "text-[color:var(--color-ink-faint)]",
                  )}
                >
                  {isDone && !isCurrent ? (
                    <Check size={11} aria-label="completed" />
                  ) : (
                    <span>{String(step.id).padStart(2, "0")}</span>
                  )}
                  {step.label}
                </span>
                <span
                  className={cn(
                    // Hints are the first thing to go on a phone: four columns
                    // of wrapped text turn the rail into a wall.
                    "hidden text-xs sm:block",
                    isCurrent
                      ? "text-[color:var(--color-paper)]"
                      : "text-[color:var(--color-ink-soft)]",
                  )}
                >
                  {step.hint}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
