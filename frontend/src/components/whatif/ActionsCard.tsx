import { useState } from "react";
import TextLink from "../TextLink";
import AddGoalModal from "../AddGoalModal";
import AddSubscriptionModal from "../AddSubscriptionModal";
import { applyPlan, goalPrefill, scheduledPrefill } from "../../lib/whatif/apply";
import type { WhatIfForm } from "../../lib/whatif/form";
import type { ScenarioResult } from "../../lib/whatif/scenario";
import type { Budget } from "../../types";
import ApplyToBudgetModal from "./ApplyToBudgetModal";
import styles from "./Card.module.css";

type Open = "apply" | "goal" | "scheduled" | null;

interface Props {
  scenario: ScenarioResult;
  form: WhatIfForm;
  budget: Pick<Budget, "groups"> | null;
  currency: string;
  /** Called after Apply to Budget succeeds. */
  onApplied: () => void;
}

/**
 * What the user can do with the scenario, and only when they click: apply it
 * to the Budget, save it as a goal (save up) or add it as a scheduled payment
 * (pay monthly). Nothing is saved otherwise.
 */
export default function ActionsCard({ scenario, form, budget, currency, onApplied }: Props) {
  const [open, setOpen] = useState<Open>(null);
  const [applied, setApplied] = useState<string | null>(null);

  const plan = budget && budget.groups.length > 0 ? applyPlan(scenario) : null;
  const canGoal = scenario.mode === "save" && scenario.pricePence > 0;
  const canScheduled =
    scenario.mode === "monthly" && scenario.finance !== null && scenario.monthlyCostPence > 0;

  if (!plan && !canGoal && !canScheduled && !applied) return null;

  return (
    <section className={styles.card} aria-labelledby="whatif-actions">
      <h2 id="whatif-actions" className={styles.eyebrow}>
        Use this
      </h2>
      <div className={styles.actions}>
        {plan && (
          <button type="button" className={styles.action} onClick={() => setOpen("apply")}>
            Apply to Budget
          </button>
        )}
        {canGoal && (
          <button type="button" className={styles.action} onClick={() => setOpen("goal")}>
            Save as goal
          </button>
        )}
        {canScheduled && (
          <button type="button" className={styles.action} onClick={() => setOpen("scheduled")}>
            Add as scheduled payment
          </button>
        )}
      </div>
      <p className={styles.note}>Nothing is saved until you choose one of these.</p>
      <div role="status" aria-live="polite">
        {applied && (
          <p className={styles.text}>
            Added {applied} to your Budget. <TextLink to="/budget">Open Budget</TextLink>
          </p>
        )}
      </div>

      {open === "apply" && plan && budget && (
        <ApplyToBudgetModal
          plan={plan}
          budget={budget}
          label={scenario.label}
          currency={currency}
          onClose={() => setOpen(null)}
          onApplied={(label) => {
            setApplied(label);
            onApplied();
          }}
        />
      )}
      {open === "goal" && (
        <AddGoalModal prefill={goalPrefill(scenario, form)} onClose={() => setOpen(null)} />
      )}
      {open === "scheduled" && (
        <AddSubscriptionModal prefill={scheduledPrefill(scenario)} onClose={() => setOpen(null)} />
      )}
    </section>
  );
}
