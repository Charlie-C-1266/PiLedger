import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { PrivacyProvider, STORAGE_KEY } from "../../privacy/PrivacyProvider";
import { addMonths } from "../../lib/whatif/finance";
import {
  computeScenario,
  type ScenarioContext,
  type ScenarioInputs,
} from "../../lib/whatif/scenario";
import type { Period } from "../budget/period";
import ResultCard from "./ResultCard";

const CTX: ScenarioContext = {
  budget: null,
  accounts: [
    { id: 1, name: "Current", current_balance: 2000, interest_rate: 0, closed: false },
    { id: 2, name: "Easy Saver", current_balance: 400, interest_rate: 0, closed: false },
  ],
  baseline: null,
};

const BASE: ScenarioInputs = {
  label: "",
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

function renderCard(
  patch: Partial<ScenarioInputs> = {},
  period: Period = "monthly",
  onPeriodChange = vi.fn(),
) {
  const scenario = computeScenario({ ...BASE, ...patch }, CTX);
  render(
    <PrivacyProvider>
      <ResultCard
        scenario={scenario}
        period={period}
        onPeriodChange={onPeriodChange}
        currency="GBP"
      />
    </PrivacyProvider>,
  );
  return onPeriodChange;
}

const row = (label: string) => screen.getByText(label).nextElementSibling?.textContent;

describe("ResultCard", () => {
  beforeEach(() => localStorage.clear());

  it("asks for a price before showing figures", () => {
    renderCard({ price: 0 });
    expect(screen.getByText("Enter a price to see the figures.")).toBeInTheDocument();
  });

  it("uses the label as its heading", () => {
    renderCard({ label: "New bike" });
    expect(screen.getByRole("heading", { name: "New bike" })).toBeInTheDocument();
  });

  it("shows pay now as the price paid in one go, with no period toggle", () => {
    renderCard();
    expect(screen.getByText("£1,200.00")).toBeInTheDocument();
    expect(screen.getByText("paid in one go")).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("shows a finance plan's monthly payment and totals", () => {
    renderCard({ mode: "monthly", price: 1200, deposit: 200, aprPct: 0, termMonths: 10 });
    expect(screen.getByText("£100.00")).toBeInTheDocument();
    expect(screen.getByText(`a month for 10 months, until ${addMonths(10)}`)).toBeInTheDocument();
    expect(row("Deposit")).toBe("£200.00");
    expect(row("Borrowed")).toBe("£1,000.00");
    expect(row("Total repayable")).toBe("£1,200.00");
    expect(row("Interest at 0% APR")).toBe("£0.00");
  });

  it("shows a save-up plan, counting what's already saved", () => {
    renderCard({ mode: "save", startingAccountId: 2, save: { by: "date", months: 8 } });
    expect(screen.getByText("£100.00")).toBeInTheDocument();
    expect(screen.getByText(`a month to save, reaching it in ${addMonths(8)}`)).toBeInTheDocument();
    expect(row("Already saved")).toBe("£400.00");
    expect(row("Still to save")).toBe("£800.00");
    expect(row("Months")).toBe("8");
    expect(row("Paid in")).toBe("£800.00");
  });

  it("says when savings already cover the price", () => {
    renderCard({ mode: "save", price: 300, startingAccountId: 2 });
    expect(
      screen.getByText("to put aside: what you’ve already saved covers the price"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Months")).not.toBeInTheDocument();
  });

  it("says when a set amount never reaches the price", () => {
    renderCard({ mode: "save", save: { by: "amount", monthly: 0 } });
    // 0 a month has no recurring cost, so there's no toggle either.
    expect(screen.getByText(/doesn’t reach the price at this rate/)).toBeInTheDocument();
    expect(screen.queryByText("Paid in")).not.toBeInTheDocument();
  });

  it("scales the recurring figure by the period but not the totals", () => {
    // £1,200 over 24 months: £50 a month, £600 a year.
    renderCard({ mode: "monthly", termMonths: 24 }, "yearly");
    expect(screen.getByText("£600.00")).toBeInTheDocument();
    expect(screen.getByText(/^a year for 24 months/)).toBeInTheDocument();
    expect(row("Total repayable")).toBe("£1,200.00");
  });

  it("shows weekly amounts at 12/52 of the monthly", () => {
    renderCard({ mode: "monthly", termMonths: 12 }, "weekly");
    expect(screen.getByText("£23.08")).toBeInTheDocument();
  });

  it("switches period from the toggle", async () => {
    const onPeriodChange = renderCard({ mode: "monthly" });
    await userEvent.click(screen.getByRole("radio", { name: "Yearly" }));
    expect(onPeriodChange).toHaveBeenCalledWith("yearly");
  });

  it("masks figures in privacy mode", () => {
    localStorage.setItem(STORAGE_KEY, "hidden");
    renderCard({ mode: "monthly" });
    expect(screen.queryByText("£100.00")).not.toBeInTheDocument();
    expect(screen.getAllByText(/£\*+/).length).toBeGreaterThan(0);
  });
});
