import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { PrivacyProvider, STORAGE_KEY } from "../../privacy/PrivacyProvider";
import {
  computeScenario,
  type FundingSource,
  type ScenarioContext,
  type ScenarioInputs,
} from "../../lib/whatif/scenario";
import type { Budget } from "../../types";
import type { Period } from "../budget/period";
import BudgetImpactCard from "./BudgetImpactCard";

// Income £2,500; envelopes £300 + £2,000 allocated: £200 left to budget.
const BUDGET: Pick<Budget, "incomes" | "groups"> = {
  incomes: [{ id: 1, label: "Salary", amount: 2500, sort_order: 0 }],
  groups: [
    {
      id: 10,
      name: "Everyday",
      color: "#111111",
      flexible: true,
      sort_order: 0,
      envelopes: [
        {
          id: 101,
          group_id: 10,
          label: "Groceries",
          category: "Food",
          budgeted: 300,
          spent: 0,
          sort_order: 0,
        },
        {
          id: 102,
          group_id: 10,
          label: "Rent",
          category: "Housing",
          budgeted: 2000,
          spent: 0,
          sort_order: 1,
        },
      ],
    },
  ],
};

const CTX: ScenarioContext = {
  budget: BUDGET,
  accounts: [{ id: 5, name: "Easy Saver", current_balance: 1000, interest_rate: 0, closed: false }],
  baseline: null,
};

// £1,200 over 12 months at 0%: £100 a month.
const INPUTS: ScenarioInputs = {
  label: "",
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

function renderCard(sources: FundingSource[], period: Period = "monthly") {
  const scenario = computeScenario({ ...INPUTS, sources }, CTX);
  render(
    <PrivacyProvider>
      <BudgetImpactCard scenario={scenario} period={period} currency="GBP" />
    </PrivacyProvider>,
  );
}

const item = (name: string) => screen.getByText(name).closest("li") as HTMLElement;

describe("BudgetImpactCard", () => {
  beforeEach(() => localStorage.clear());

  it("asks for a Budget source when none is picked", () => {
    renderCard([]);
    expect(screen.getByText(/choose left to budget or an envelope/i)).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });

  it("shows Left to budget before and after", () => {
    renderCard([{ kind: "unallocated", amount: 100 }]);
    const row = item("Left to budget");
    expect(row).toHaveTextContent("£200.00 → to £100.00");
    expect(within(row).getByText("−£100.00")).toBeInTheDocument();
  });

  it("shows each picked envelope, split across sources", () => {
    renderCard([
      { kind: "envelope", envelopeId: 101, amount: 60 },
      { kind: "envelope", envelopeId: 102, amount: 40 },
    ]);
    expect(item("Groceries")).toHaveTextContent("£300.00 → to £240.00");
    expect(item("Rent")).toHaveTextContent("£2,000.00 → to £1,960.00");
    expect(screen.queryByText("Left to budget")).not.toBeInTheDocument();
  });

  it("shows a source that goes below zero as a plain negative", () => {
    renderCard([{ kind: "unallocated", amount: 250 }]);
    const after = within(item("Left to budget")).getByText("−£50.00");
    expect(after.tagName).toBe("STRONG");
  });

  it("leaves savings sources to the accounts card", () => {
    renderCard([{ kind: "savings", accountId: 5, amount: 100 }]);
    expect(screen.queryByText("Easy Saver")).not.toBeInTheDocument();
    expect(screen.getByText(/choose left to budget or an envelope/i)).toBeInTheDocument();
  });

  it("scales by the period", () => {
    renderCard([{ kind: "unallocated", amount: 100 }], "yearly");
    expect(screen.getByText("Amounts a year, before and after this purchase.")).toBeInTheDocument();
    expect(item("Left to budget")).toHaveTextContent("£2,400.00 → to £1,200.00");
  });

  it("masks figures in privacy mode", () => {
    localStorage.setItem(STORAGE_KEY, "hidden");
    renderCard([{ kind: "unallocated", amount: 100 }]);
    expect(item("Left to budget")).not.toHaveTextContent("£200.00");
  });
});
