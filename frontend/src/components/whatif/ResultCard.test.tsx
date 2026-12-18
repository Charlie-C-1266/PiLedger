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
import { WHATIF_BUDGET } from "../../lib/whatif/test/budgetFixture";
import ResultCard from "./ResultCard";
import type { DatedPence } from "../../lib/whatif/accountImpact";
import { dayLong } from "../../lib/projection";

const CTX: ScenarioContext = {
  budget: WHATIF_BUDGET,
  accounts: [
    { id: 1, name: "Current", current_balance: 2000, interest_rate: 0, closed: false },
    { id: 2, name: "Easy Saver", current_balance: 400, interest_rate: 0, closed: false },
    {
      id: 3,
      name: "Card",
      type: "credit",
      currency: "GBP",
      current_balance: 300,
      interest_rate: 0,
      closed: false,
    },
    {
      id: 4,
      name: "Euro account",
      type: "current",
      currency: "EUR",
      current_balance: 2000,
      interest_rate: 0,
      closed: false,
    },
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
  next30: DatedPence | null = null,
) {
  const scenario = computeScenario({ ...BASE, ...patch }, CTX);
  render(
    <PrivacyProvider>
      <ResultCard
        scenario={scenario}
        period={period}
        onPeriodChange={onPeriodChange}
        currency="GBP"
        next30={next30}
      />
    </PrivacyProvider>,
  );
  return onPeriodChange;
}

const row = (label: string) => screen.getByText(label).nextElementSibling?.textContent;
const headline = () => screen.getAllByRole("listitem").map((li) => li.textContent);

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

  it("ends with the neutral line", () => {
    renderCard();
    expect(
      screen.getByText(
        "These figures are based on your PiLedger data and the assumptions shown. Whether this works for you is your decision.",
      ),
    ).toBeInTheDocument();
  });

  describe("pay now", () => {
    it("says what it would take a card's balance owed to", () => {
      renderCard({ payFromAccountId: 3 });
      expect(headline()).toEqual([
        "This would take what you owe on Card to £1,500.00.£300.00 + £1,200.00 = £1,500.00",
      ]);
    });

    it("gives the lowest balance in the next 30 days once the projection is in", () => {
      renderCard({ payFromAccountId: 1 }, "monthly", vi.fn(), {
        date: "2027-01-05",
        pence: -2500,
      });
      expect(headline()[1]).toBe(
        `Lowest balance in the next 30 days: −£25.00 on ${dayLong("2027-01-05")}, with your scheduled payments.`,
      );
      expect(screen.getByText("−£25.00")).toHaveClass(/down/);
    });

    it("calls it the most owed for a card", () => {
      renderCard({ payFromAccountId: 3 }, "monthly", vi.fn(), {
        date: "2027-01-05",
        pence: 160000,
      });
      expect(headline()[1]).toMatch(/^Most owed in the next 30 days: £1,600\.00/);
    });

    it("shows the account's figures in its own currency", () => {
      renderCard({ payFromAccountId: 4 });
      expect(headline()[0]).toMatch(/^This would leave €800\.00 in Euro account\./);
    });

    it("says what it would leave in the account, with the sum", () => {
      renderCard({ payFromAccountId: 1 });
      expect(headline()).toEqual([
        "This would leave £800.00 in Current.£2,000.00 − £1,200.00 = £800.00",
      ]);
      expect(row("Price, paid in one go")).toBe("£1,200.00");
      expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    });

    it("shows a balance that would go below zero as a plain negative", () => {
      renderCard({ payFromAccountId: 2 });
      expect(screen.getByText("−£800.00").tagName).toBe("STRONG");
    });

    it("asks for an account until one is chosen", () => {
      renderCard();
      expect(screen.getByText(/choose the account it would come from/i)).toBeInTheDocument();
    });
  });

  describe("a monthly cost", () => {
    it("asks where it comes from until a source is picked", () => {
      renderCard({ mode: "monthly" });
      expect(
        screen.getByText("Choose where the £100.00 a month would come from under Paid from."),
      ).toBeInTheDocument();
    });

    it("gives one before → after line per Budget source, with its sum", () => {
      renderCard({
        mode: "monthly",
        sources: [
          { kind: "envelope", envelopeId: 101, amount: 30 },
          { kind: "unallocated", amount: 70 },
        ],
      });
      expect(headline()).toEqual([
        "Groceries would go from £150.00 to £120.00 a month£150.00 − £30.00 = £120.00",
        "Left to budget would go from £0.00 to −£70.00 a month£0.00 − £70.00 = −£70.00",
      ]);
    });

    it("says how long a savings account would last", () => {
      renderCard({ mode: "monthly", sources: [{ kind: "savings", accountId: 2, amount: 100 }] });
      expect(headline()).toEqual([
        `Easy Saver would last until ${addMonths(4)} (4 months) at £100.00 a month`,
      ]);
    });

    it("says when a savings balance covers less than a month", () => {
      renderCard({
        mode: "monthly",
        price: 6000,
        sources: [{ kind: "savings", accountId: 2, amount: 500 }],
      });
      expect(headline()[0]).toBe(
        "Easy Saver’s balance would cover less than one month at £500.00 a month",
      );
    });

    it("says what isn't assigned yet", () => {
      renderCard({ mode: "monthly", sources: [{ kind: "envelope", envelopeId: 101, amount: 60 }] });
      expect(headline()).toContain("£40.00 a month isn’t assigned to a source yet.");
    });

    it("lists a finance plan's facts", () => {
      renderCard({ mode: "monthly", price: 1200, deposit: 200, termMonths: 10 });
      expect(row("Payment a month")).toBe("£100.00");
      expect(row("Last payment")).toBe(`${addMonths(10)} (10 months)`);
      expect(row("Deposit")).toBe("£200.00");
      expect(row("Borrowed")).toBe("£1,000.00");
      expect(row("Total repayable")).toBe("£1,200.00");
      expect(row("Interest at 0% APR")).toBe("£0.00");
    });

    it("lists a save-up plan's facts, counting what's already saved", () => {
      renderCard({ mode: "save", startingAccountId: 2, save: { by: "date", months: 8 } });
      expect(row("To save a month")).toBe("£100.00");
      expect(row("Price reached")).toBe(`${addMonths(8)} (8 months)`);
      expect(row("Already saved")).toBe("£400.00");
      expect(row("Still to save")).toBe("£800.00");
      expect(row("Paid in")).toBe("£800.00");
    });

    it("says when savings already cover the price", () => {
      renderCard({ mode: "save", price: 300, startingAccountId: 2 });
      expect(screen.getByText(/already saved covers the price/)).toBeInTheDocument();
      expect(screen.queryByText("Paid in")).not.toBeInTheDocument();
    });

    it("says when a set amount never reaches the price", () => {
      renderCard({ mode: "save", save: { by: "amount", monthly: 0 } });
      expect(row("Price reached")).toBe("Not at this amount");
    });
  });

  describe("period", () => {
    it("scales recurring figures but not totals", () => {
      // £1,200 over 24 months: £50 a month, £600 a year.
      renderCard(
        {
          mode: "monthly",
          termMonths: 24,
          sources: [{ kind: "envelope", envelopeId: 101, amount: 50 }],
        },
        "yearly",
      );
      expect(row("Payment a year")).toBe("£600.00");
      expect(row("Total repayable")).toBe("£1,200.00");
      expect(headline()[0]).toMatch(/^Groceries would go from £1,800\.00 to £1,200\.00 a year/);
    });

    it("shows weekly amounts at 12/52 of the monthly", () => {
      renderCard({ mode: "monthly", termMonths: 12 }, "weekly");
      expect(row("Payment a week")).toBe("£23.08");
    });

    it("switches from the toggle", async () => {
      const onPeriodChange = renderCard({ mode: "monthly" });
      await userEvent.click(screen.getByRole("radio", { name: "Yearly" }));
      expect(onPeriodChange).toHaveBeenCalledWith("yearly");
    });
  });

  it("masks figures in privacy mode", () => {
    localStorage.setItem(STORAGE_KEY, "hidden");
    renderCard({ payFromAccountId: 1 });
    expect(screen.queryByText("£800.00")).not.toBeInTheDocument();
    expect(screen.getAllByText(/£\*+/).length).toBeGreaterThan(0);
  });
});
