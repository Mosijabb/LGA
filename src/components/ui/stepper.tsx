"use client";

import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

interface StepperStepProps {
  index: number;
  label: string;
  status: "pending" | "active" | "completed";
}

function StepperStep({ index, label, status }: StepperStepProps) {
  const isActive = status === "active";
  const isCompleted = status === "completed";

  return (
    <div className="flex items-center gap-2">
      <span
        className={cn(
          "flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-medium border transition-colors",
          isCompleted
            ? "bg-success border-success text-success-foreground"
            : isActive
              ? "bg-primary border-primary text-primary-foreground"
              : "border-border text-muted-foreground"
        )}
        aria-current={isActive ? "step" : undefined}
      >
        {isCompleted ? (
          <span className="size-3.5">✓</span>
        ) : (
          index + 1
        )}
      </span>
      <span
        className={cn(
          "text-sm transition-colors",
          isCompleted ? "text-success" : isActive ? "text-foreground" : "text-muted-foreground"
        )}
      >
        {label}
      </span>
      {index < 3 && (
        <ChevronRight
          className={cn(
            "size-3.5 shrink-0 transition-colors",
            isCompleted ? "text-success" : isActive ? "text-primary" : "text-muted-foreground"
          )}
          aria-hidden
        />
      )}
    </div>
  );
}

interface StepperProps {
  steps: readonly { label: string }[];
  activeStep: number;
  completedSteps: number[];
  className?: string;
}

export function Stepper({ steps, activeStep, completedSteps, className }: StepperProps) {
  return (
    <div
      className={cn("flex items-center gap-4 overflow-x-auto pb-2", className)}
      role="navigation"
      aria-label="Workflow progress"
    >
      {steps.map((step, index) => {
        const status =
          completedSteps.includes(index)
            ? "completed"
            : index === activeStep
              ? "active"
              : "pending";
        return (
          <StepperStep
            key={step.label}
            index={index}
            label={step.label}
            status={status}
          />
        );
      })}
    </div>
  );
}

Stepper.displayName = "Stepper";
