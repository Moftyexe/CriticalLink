import type { ReactNode } from "react";
import { Check } from "lucide-react";

export interface WorkflowStep {
  label: string;
  detail: ReactNode;
  state: "done" | "current" | "pending";
  action?: ReactNode;
}

/** Evidence-to-decision demonstration stepper. Steps describe API calls; they contain no logic. */
export function WorkflowSteps({ steps, title = "Evidence-to-decision workflow" }: { steps: WorkflowStep[]; title?: string }) {
  return (
    <section className="workflow" aria-label={title}>
      <div className="workflow-title">{title}</div>
      <ol>
        {steps.map((step, index) => (
          <li key={step.label} className={`wf-step wf-${step.state}`}>
            <span className="wf-index">{step.state === "done" ? <Check size={12} /> : index + 1}</span>
            <div className="wf-body">
              <strong>{step.label}</strong>
              <span className="wf-detail">{step.detail}</span>
              {step.action && step.state !== "pending" && <div className="wf-action">{step.action}</div>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
