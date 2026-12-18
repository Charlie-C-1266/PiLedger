import { describe, it, expect } from "vitest";
import { addMonths } from "./finance";
import { computeScenario, type ScenarioContext, type ScenarioInputs } from "./scenario";
import { resultSummary } from "./summary";

const CTX: ScenarioContext = {
  budget: null,
  accounts: [
    { id: 1, name: "Current", current_balance: 2000, interest_rate: 0, closed: false },
    { id: 2, name: "Card", type: "credit", current_balance: 100, interest_rate: 0, closed: false },
    { id: 3, name: "Saver", current_balance: 5000, interest_rate: 0, closed: false },
  ],
  baseline: null,
};

const BASE: ScenarioInputs = {
  label: "Bike",
  price: 1200,
  mode: "now",
  payFromAccountId: null,
  save: { by: "date", months: 12 },
  startingAccountId: null,
  saveRatePct: null,
  deposit: 0,
  aprPct: 0,
  termMonths: 12,
  sources: [],
};

const money = (pence: number) => `£${(pence / 100).toFixed(2)}`;
const summary = (patch: Partial<ScenarioInputs>) =>
  resultSummary(computeScenario({ ...BASE, ...patch }, CTX), money);

describe("resultSummary", () => {
  it("is empty without a price", () => {
    expect(summary({ price: 0 })).toBe("");
  });

  it("sums up pay now", () => {
    expect(summary({})).toBe("Bike: £1200.00, paid now.");
    expect(summary({ payFromAccountId: 1 })).toBe(
      "Bike: £1200.00, paid now from Current, leaving £800.00.",
    );
    expect(summary({ payFromAccountId: 2 })).toBe(
      "Bike: £1200.00, paid now by Card, taking what you owe to £1300.00.",
    );
  });

  it("sums up saving up", () => {
    expect(summary({ mode: "save" })).toBe(
      `Bike: £1200.00, saved up at £100.00 a month, reaching it in ${addMonths(12)}.`,
    );
    expect(summary({ mode: "save", startingAccountId: 3 })).toBe(
      "Bike: £1200.00, already covered by what you've saved.",
    );
    expect(summary({ mode: "save", save: { by: "amount", monthly: 0 } })).toBe(
      "Bike: £1200.00, saved up at £0.00 a month, which doesn't reach the price.",
    );
  });

  it("sums up paying monthly, without a label", () => {
    expect(summary({ mode: "monthly", label: "" })).toBe(
      "This purchase: £1200.00, paid monthly at £100.00 a month for 12 months, £1200.00 in total.",
    );
  });
});
