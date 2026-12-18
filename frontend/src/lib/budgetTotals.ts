import type { BudgetGroup } from "../types";

// Budget totals shared by the Budget screen and What if, so both work them out
// the same way. Pounds in, pounds out, like the API.

/** One group's share of the allocation bar. */
export interface GroupSegment {
  id: number;
  name: string;
  color: string;
  /** Σ budgeted across the group's envelopes. */
  total: number;
}

/** Each group's total allocation, in group order, for the allocation bar. */
export function groupSegments(groups: BudgetGroup[]): GroupSegment[] {
  return groups.map((g) => ({
    id: g.id,
    name: g.name,
    color: g.color,
    total: g.envelopes.reduce((s, e) => s + e.budgeted, 0),
  }));
}

/**
 * What's left in flexible groups' envelopes this month: Σ (budgeted − spent).
 * Can be negative; the Safe to spend card shows it clamped at zero.
 */
export function flexibleRemaining(groups: BudgetGroup[]): number {
  return groups
    .filter((g) => g.flexible)
    .reduce((s, g) => s + g.envelopes.reduce((a, e) => a + (e.budgeted - e.spent), 0), 0);
}
