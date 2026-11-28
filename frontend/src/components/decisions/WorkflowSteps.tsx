import type { ReactNode } from "react";
import { Check } from "lucide-react";

export interface WorkflowStep {
  label: string;
  detail: ReactNode;
  state: "done" | "current" | "pending";
  action?: ReactNode;
}

/** Compact evidence-to-decision stepper: one row of steps, then the current step's action. */
export function WorkflowSteps({ steps }: { steps: WorkflowStep[] }) {
  const current = steps.find((s) => s.state === "current") ?? steps[steps.length - 1];
  return (
    <section className="stepper" aria-label="Workflow">
      <ol className="stepper-row">
        {steps.map((step, index) => (
          <li key={step.label} className={`stepper-step s-${step.state}`} title={typeof step.detail === "string" ? step.detail : undefined}>
            <span className="stepper-dot">{step.state === "done" ? <Check size={11} /> : index + 1}</span>
            <span className="stepper-label">{step.label}</span>
          </li>
        ))}
      </ol>
      <div className="stepper-current">
        <span className="muted small">{current.detail}</span>
        {current.action}
      </div>
    </section>
  );
}
