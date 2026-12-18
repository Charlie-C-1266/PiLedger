import { describe, it, expect } from "vitest";
import { flexibleRemaining, groupSegments } from "./budgetTotals";
import { WHATIF_BUDGET } from "./whatif/test/budgetFixture";

describe("budgetTotals", () => {
  it("totals each group's envelopes for the allocation bar", () => {
    expect(groupSegments(WHATIF_BUDGET.groups)).toEqual([
      { id: 10, name: "Everyday", color: "#22aa55", total: 150 },
      { id: 20, name: "Home", color: "#3355cc", total: 2350 },
    ]);
  });

  it("counts only flexible groups' budgeted less spent", () => {
    expect(flexibleRemaining(WHATIF_BUDGET.groups)).toBe(110);
  });

  it("goes negative when flexible envelopes are overspent", () => {
    const groups = WHATIF_BUDGET.groups.map((g) => ({
      ...g,
      envelopes: g.envelopes.map((e) => ({ ...e, spent: e.budgeted + 25 })),
    }));
    expect(flexibleRemaining(groups)).toBe(-25);
  });

  it("is 0 with no flexible groups", () => {
    expect(flexibleRemaining(WHATIF_BUDGET.groups.filter((g) => !g.flexible))).toBe(0);
  });
});
