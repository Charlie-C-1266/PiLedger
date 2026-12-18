import type { Budget, Categories } from "../../types";
import { localIsoDate } from "../dates";
import type { ScenarioResult } from "./scenario";
import type { WhatIfForm } from "./form";

// The three actions What if offers, each only when the user clicks it:
// Apply to Budget (one atomic call), Save as goal and Add as scheduled
// payment (the existing modals, filled in). These helpers work out what each
// would send or prefill, so the confirmation can show exactly what changes.

export interface EnvelopeChange {
  envelopeId: number;
  label: string;
  beforePence: number;
  afterPence: number;
  amountPence: number;
}

export interface ApplyPlan {
  /** The new envelope's monthly budget: the cost less what's paid from savings. */
  budgetedPence: number;
  reductions: EnvelopeChange[];
  leftBeforePence: number;
  leftAfterPence: number;
  /** Why it can't be applied as it stands, or null. */
  blocked: string | null;
}

/** What Apply to Budget would do, or null when it has nothing to apply. */
export function applyPlan(scenario: ScenarioResult): ApplyPlan | null {
  const budget = scenario.budget;
  if (!budget || budget.whatIfPence <= 0) return null;
  const reductions: EnvelopeChange[] = scenario.sources.flatMap((s) =>
    s.kind === "envelope"
      ? [
          {
            envelopeId: s.envelopeId,
            label: s.label,
            beforePence: s.beforePence,
            afterPence: s.afterPence,
            amountPence: s.amountPence,
          },
        ]
      : [],
  );
  // An envelope's budget can't be negative, so the Budget can't hold this
  // split as it stands. Said plainly; the user picks a different split.
  const below = reductions.find((r) => r.afterPence < 0);
  return {
    budgetedPence: budget.whatIfPence,
    reductions,
    leftBeforePence: budget.leftBeforePence,
    leftAfterPence: budget.leftAfterPence,
    blocked: below
      ? `${below.label} would go below zero, and an envelope's budget can't be negative. Take less from it under Paid from to apply this.`
      : null,
  };
}

/** The body for `POST /api/budget/apply-what-if`. */
export function applyRequest(
  plan: ApplyPlan,
  choice: { groupId: number; label: string; category: string },
) {
  return {
    group_id: choice.groupId,
    label: choice.label.trim(),
    category: choice.category,
    budgeted: plan.budgetedPence / 100,
    reductions: plan.reductions.map((r) => ({
      envelope_id: r.envelopeId,
      amount: r.amountPence / 100,
    })),
  };
}

/** Categories no envelope tracks yet: each category backs at most one envelope. */
export function freeCategories(
  categories: Categories | undefined,
  budget: Pick<Budget, "groups">,
): string[] {
  const used = new Set(budget.groups.flatMap((g) => g.envelopes.map((e) => e.category)));
  const all = [...(categories?.defaults ?? []), ...(categories?.custom.map((c) => c.name) ?? [])];
  return all.filter((c) => !used.has(c));
}

/** Save as goal (save up): target = price, monthly = the amount to save,
 * linked to the starting savings account when one is chosen. */
export function goalPrefill(scenario: ScenarioResult, form: WhatIfForm) {
  return {
    name: scenario.label || "What if",
    target: scenario.pricePence / 100,
    monthly: (scenario.save?.monthlyPence ?? 0) / 100,
    accountId: form.startingAccountId === "" ? null : Number(form.startingAccountId),
  };
}

/** Add as scheduled payment (pay monthly): the payment each month from
 * `today` for the term, so the last falls `term − 1` months later. */
export function scheduledPrefill(scenario: ScenarioResult, today = new Date()) {
  const term = scenario.finance?.termMonths ?? 1;
  const end = new Date(today.getFullYear(), today.getMonth() + term - 1, today.getDate());
  // A day past the end of a shorter month rolls over; step back to its last day.
  if (end.getDate() !== today.getDate()) end.setDate(0);
  return {
    name: scenario.label || "What if",
    amount: (scenario.finance?.monthlyPence ?? 0) / 100,
    frequency: "monthly" as const,
    startDate: localIsoDate(today),
    endDate: localIsoDate(end),
  };
}
