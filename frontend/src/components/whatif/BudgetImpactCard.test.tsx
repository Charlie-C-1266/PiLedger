import { describe, it, expect, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PrivacyProvider, STORAGE_KEY } from "../../privacy/PrivacyProvider";
import {
  computeScenario,
  type FundingSource,
  type ScenarioContext,
  type ScenarioInputs,
} from "../../lib/whatif/scenario";
import type { Period } from "../budget/period";
import { WHATIF_BUDGET } from "../../lib/whatif/test/budgetFixture";
import BudgetImpactCard from "./BudgetImpactCard";

const CTX: ScenarioContext = {
  budget: WHATIF_BUDGET,
  accounts: [{ id: 5, name: "Easy Saver", current_balance: 1000, interest_rate: 0, closed: false }],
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

function renderCard(sources: FundingSource[], period: Period = "monthly", label = "Bike") {
  const scenario = computeScenario({ ...INPUTS, label, sources }, CTX);
  render(
    <MemoryRouter>
      <PrivacyProvider>
        <BudgetImpactCard
          scenario={scenario}
          budget={scenario.budget!}
          period={period}
          currency="GBP"
        />
      </PrivacyProvider>
    </MemoryRouter>,
  );
}

const item = (name: string) => screen.getByText(name).closest("li") as HTMLElement;

describe("BudgetImpactCard", () => {
  beforeEach(() => localStorage.clear());

  it("links to Budget", () => {
    renderCard([]);
    expect(screen.getByRole("link", { name: /open budget/i })).toHaveAttribute("href", "/budget");
  });

  it("adds the cost as a labelled What if envelope", () => {
    renderCard([]);
    expect(
      screen.getByText("What if: Bike: £100.00 a month, added as a new envelope"),
    ).toBeInTheDocument();
  });

  it("calls it plain What if without a label", () => {
    renderCard([], "monthly", "");
    expect(screen.getByText(/^What if: £100\.00 a month/)).toBeInTheDocument();
  });

  it("takes the cost from Left to budget, explaining the negative in words", () => {
    renderCard([{ kind: "unallocated", amount: 100 }]);
    expect(item("Left to budget")).toHaveTextContent("£0.00 → to −£100.00");
    expect(
      screen.getByText(
        "Left to budget goes below zero because your plan would allocate £100.00 a month more than your income.",
      ),
    ).toBeInTheDocument();
  });

  it("leaves Left to budget alone when envelopes cover the cost", () => {
    renderCard([{ kind: "envelope", envelopeId: 101, amount: 100 }]);
    expect(item("Left to budget")).toHaveTextContent("£0.00 → to £0.00");
    expect(item("Groceries")).toHaveTextContent("£150.00 → to £50.00−£100.00");
    expect(screen.queryByText(/goes below zero/)).not.toBeInTheDocument();
  });

  it("reduces safe to spend only by flexible envelopes", () => {
    renderCard([{ kind: "envelope", envelopeId: 101, amount: 30 }]);
    // £150 − £40 spent = £110; less £30 = £80.
    expect(item("Safe to spend")).toHaveTextContent("£110.00 → to £80.00");
  });

  it("says the unassigned part comes out of Left to budget", () => {
    renderCard([{ kind: "envelope", envelopeId: 101, amount: 60 }]);
    expect(item("Left to budget")).toHaveTextContent("£0.00 → to −£40.00");
    expect(
      screen.getByText("Left to budget includes the £40.00 a month not yet assigned to a source."),
    ).toBeInTheDocument();
  });

  it("says the Budget doesn't change when it's all paid from savings", () => {
    renderCard([{ kind: "savings", accountId: 5, amount: 100 }]);
    expect(screen.getByText(/all of it would come from savings/i)).toBeInTheDocument();
    expect(item("Left to budget")).toHaveTextContent("£0.00 → to £0.00");
    expect(screen.queryByText("Easy Saver")).not.toBeInTheDocument();
  });

  it("scales by the period", () => {
    renderCard([{ kind: "unallocated", amount: 100 }], "yearly");
    expect(screen.getByText("Amounts a year, before and after this purchase.")).toBeInTheDocument();
    expect(item("Left to budget")).toHaveTextContent("£0.00 → to −£1,200.00");
  });

  it("masks figures in privacy mode", () => {
    localStorage.setItem(STORAGE_KEY, "hidden");
    renderCard([{ kind: "envelope", envelopeId: 101, amount: 30 }]);
    expect(item("Groceries")).not.toHaveTextContent("£150.00");
  });
});
