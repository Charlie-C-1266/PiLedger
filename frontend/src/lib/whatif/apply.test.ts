import { describe, it, expect } from "vitest";
import { DEFAULT_FORM } from "./form";
import {
  computeScenario,
  type FundingSource,
  type ScenarioContext,
  type ScenarioInputs,
} from "./scenario";
import { WHATIF_BUDGET } from "./test/budgetFixture";
import { applyPlan, applyRequest, freeCategories, goalPrefill, scheduledPrefill } from "./apply";

const CTX: ScenarioContext = {
  budget: WHATIF_BUDGET,
  accounts: [{ id: 5, name: "Easy Saver", current_balance: 300, interest_rate: 0, closed: false }],
  baseline: null,
};

// £1,200 over 12 months at 0%: £100 a month.
const INPUTS: ScenarioInputs = {
  label: "Bike",
  price: 1200,
  mode: "monthly",
  payFromAccountId: null,
  save: { by: "date", months: 12 },
  startingAccountId: null,
  saveRatePct: null,
  deposit: 0,
  aprPct: 0,
  termMonths: 12,
  sources: [],
};

const scenario = (patch: Partial<ScenarioInputs> = {}) =>
  computeScenario({ ...INPUTS, ...patch }, CTX);
const envelope = (amount: number): FundingSource => ({ kind: "envelope", envelopeId: 101, amount });

describe("applyPlan", () => {
  it("adds the monthly cost and reduces the chosen envelopes", () => {
    const plan = applyPlan(
      scenario({ sources: [envelope(30), { kind: "unallocated", amount: 70 }] }),
    );
    expect(plan).toEqual({
      budgetedPence: 10000,
      reductions: [
        {
          envelopeId: 101,
          label: "Groceries",
          beforePence: 15000,
          afterPence: 12000,
          amountPence: 3000,
        },
      ],
      leftBeforePence: 0,
      leftAfterPence: -7000,
      blocked: null,
    });
  });

  it("leaves out the part paid from a savings account", () => {
    const plan = applyPlan(scenario({ sources: [{ kind: "savings", accountId: 5, amount: 40 }] }));
    expect(plan?.budgetedPence).toBe(6000);
    expect(plan?.reductions).toEqual([]);
  });

  it("is blocked when an envelope would go below zero", () => {
    const plan = applyPlan(scenario({ sources: [envelope(200)] }));
    expect(plan?.blocked).toMatch(/^Groceries would go below zero/);
  });

  it("has nothing to apply without a budget, for pay now, or when savings cover it all", () => {
    expect(applyPlan(computeScenario(INPUTS, { ...CTX, budget: null }))).toBeNull();
    expect(applyPlan(scenario({ mode: "now" }))).toBeNull();
    expect(
      applyPlan(scenario({ sources: [{ kind: "savings", accountId: 5, amount: 100 }] })),
    ).toBeNull();
  });
});

describe("applyRequest", () => {
  it("sends pounds, the chosen group and a trimmed label", () => {
    const plan = applyPlan(scenario({ sources: [envelope(30.5)] }))!;
    expect(applyRequest(plan, { groupId: 10, label: "  Bike ", category: "Transport" })).toEqual({
      group_id: 10,
      label: "Bike",
      category: "Transport",
      budgeted: 100,
      reductions: [{ envelope_id: 101, amount: 30.5 }],
    });
  });
});

describe("freeCategories", () => {
  it("leaves out categories already in an envelope", () => {
    const cats = {
      defaults: ["Food", "Transport"],
      custom: [
        { id: 1, name: "Housing" },
        { id: 2, name: "Bike" },
      ],
    };
    expect(freeCategories(cats as never, WHATIF_BUDGET)).toEqual(["Transport", "Bike"]);
    expect(freeCategories(undefined, WHATIF_BUDGET)).toEqual([]);
  });
});

describe("goalPrefill", () => {
  it("takes the price, the monthly amount and the starting account", () => {
    const s = scenario({ mode: "save", startingAccountId: 5 });
    expect(goalPrefill(s, { ...DEFAULT_FORM, startingAccountId: "5" })).toEqual({
      name: "Bike",
      target: 1200,
      monthly: 75,
      accountId: 5,
    });
    expect(goalPrefill(scenario({ mode: "save", label: "" }), DEFAULT_FORM)).toMatchObject({
      name: "What if",
      monthly: 100,
      accountId: null,
    });
  });
});

describe("scheduledPrefill", () => {
  it("runs monthly from today for the term", () => {
    expect(scheduledPrefill(scenario(), new Date(2026, 11, 18))).toEqual({
      name: "Bike",
      amount: 100,
      frequency: "monthly",
      startDate: "2026-12-18",
      endDate: "2027-11-18",
    });
  });

  it("ends on the last day of a shorter month", () => {
    expect(scheduledPrefill(scenario({ termMonths: 2 }), new Date(2027, 0, 31)).endDate).toBe(
      "2027-02-28",
    );
  });
});
