import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { PrivacyProvider, STORAGE_KEY } from "../privacy/PrivacyProvider";
import type { Budget, CashflowBaseline } from "../types";

vi.mock("../hooks/useBudget", () => ({ useBudget: vi.fn() }));
vi.mock("../hooks/useAccounts", () => ({ useAccounts: vi.fn() }));
vi.mock("../hooks/useCashflowBaseline", () => ({ useCashflowBaseline: vi.fn() }));
vi.mock("../hooks/useAccountProjection", () => ({
  useAccountProjection: vi.fn(() => ({ data: undefined, isPending: true, isError: false })),
}));

import WhatIf from "./WhatIf";
import { useBudget } from "../hooks/useBudget";
import { useAccounts } from "../hooks/useAccounts";
import { useCashflowBaseline } from "../hooks/useCashflowBaseline";

const EMPTY_BUDGET: Budget = {
  incomes: [],
  groups: [],
  history: [],
  base_currency: "GBP",
  missing_rates: [],
};

const BUDGET: Budget = {
  ...EMPTY_BUDGET,
  incomes: [{ id: 1, label: "Salary", amount: 2500, sort_order: 0 }],
};

function baseline(over: Partial<CashflowBaseline> = {}): CashflowBaseline {
  return {
    months_used: 3,
    avg_income: 2500,
    avg_spend: 1800,
    avg_surplus: 700,
    months: [],
    base_currency: "GBP",
    missing_rates: [],
    ...over,
  };
}

type Query = { data?: unknown; isLoading?: boolean; isError?: boolean };

function mockData({
  budget = { data: BUDGET } as Query,
  accounts = { data: [] } as Query,
  cashflow = { data: baseline() } as Query,
} = {}) {
  vi.mocked(useBudget).mockReturnValue({
    isLoading: false,
    isError: false,
    ...budget,
  } as ReturnType<typeof useBudget>);
  vi.mocked(useAccounts).mockReturnValue({
    isLoading: false,
    isError: false,
    ...accounts,
  } as ReturnType<typeof useAccounts>);
  vi.mocked(useCashflowBaseline).mockReturnValue({
    isLoading: false,
    isError: false,
    ...cashflow,
  } as ReturnType<typeof useCashflowBaseline>);
}

function renderWhatIf() {
  return render(
    <MemoryRouter>
      <PrivacyProvider>
        <WhatIf />
      </PrivacyProvider>
    </MemoryRouter>,
  );
}

describe("What if screen", () => {
  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("has a heading and a neutral lead line", () => {
    mockData();
    renderWhatIf();
    expect(screen.getByRole("heading", { level: 1, name: "What if" })).toBeInTheDocument();
    expect(screen.getByText(/describe a purchase/i)).toBeInTheDocument();
  });

  it("shows a loading state while any of its data loads", () => {
    mockData({ cashflow: { isLoading: true } });
    renderWhatIf();
    expect(screen.getByRole("status")).toHaveTextContent("Loading");
    expect(screen.queryByText(/average surplus/i)).not.toBeInTheDocument();
  });

  it("says so when its data can't be loaded", () => {
    mockData({ budget: { isError: true } });
    renderWhatIf();
    expect(screen.getByRole("alert")).toHaveTextContent(/couldn.t be loaded/i);
  });

  it("shows the average surplus over the months used", () => {
    mockData({ cashflow: { data: baseline({ months_used: 3, avg_surplus: 700 }) } });
    renderWhatIf();
    expect(screen.getByRole("heading", { name: "Your last 3 months" })).toBeInTheDocument();
    expect(screen.getByText("£700")).toBeInTheDocument();
    expect(screen.getByText(/based on 3 full months/i)).toBeInTheDocument();
  });

  it("uses the singular for one month", () => {
    mockData({ cashflow: { data: baseline({ months_used: 1 }) } });
    renderWhatIf();
    expect(screen.getByRole("heading", { name: "Your last 1 month" })).toBeInTheDocument();
    expect(screen.getByText(/based on 1 full month of/i)).toBeInTheDocument();
  });

  it("shows a negative surplus as a plain negative figure", () => {
    mockData({ cashflow: { data: baseline({ avg_surplus: -150 }) } });
    renderWhatIf();
    expect(screen.getByText("−£150")).toBeInTheDocument();
  });

  it("asks for transactions when there's no full month yet", () => {
    mockData({ cashflow: { data: baseline({ months_used: 0, avg_surplus: 0 }) } });
    renderWhatIf();
    expect(
      screen.getByText("Add a few months of transactions to see your average surplus."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /open transactions/i })).toHaveAttribute(
      "href",
      "/transactions",
    );
  });

  it("links to Budget when there's no budget yet", () => {
    mockData({ budget: { data: EMPTY_BUDGET } });
    renderWhatIf();
    expect(screen.getByRole("link", { name: /set up a budget/i })).toHaveAttribute(
      "href",
      "/budget",
    );
  });

  it("doesn't ask for a budget when one exists", () => {
    mockData();
    renderWhatIf();
    expect(screen.queryByRole("link", { name: /set up a budget/i })).not.toBeInTheDocument();
  });

  it("masks the surplus when amounts are hidden", () => {
    localStorage.setItem(STORAGE_KEY, "hidden");
    mockData({ cashflow: { data: baseline({ avg_surplus: 700 }) } });
    renderWhatIf();
    expect(screen.queryByText("£700")).not.toBeInTheDocument();
    expect(screen.getAllByText(/£\*+/).length).toBeGreaterThan(0);
  });

  it("shows average income and spending with a note on imported transfers", () => {
    mockData({ cashflow: { data: baseline({ avg_income: 2500, avg_spend: 1800 }) } });
    renderWhatIf();
    expect(screen.getByText("Average income").nextElementSibling).toHaveTextContent("£2,500");
    expect(screen.getByText("Average spending").nextElementSibling).toHaveTextContent("£1,800");
    expect(screen.getByText(/transfer imported from a bank statement/i)).toBeInTheDocument();
  });

  it("says when fewer full months exist than the window asks for", () => {
    mockData({ cashflow: { data: baseline({ months_used: 2 }) } });
    renderWhatIf();
    expect(screen.getByText(/that’s all there is so far/)).toBeInTheDocument();
  });

  it("names currencies counted at 1:1 for want of a rate", () => {
    mockData({ cashflow: { data: baseline({ missing_rates: ["EUR", "USD"] }) } });
    renderWhatIf();
    expect(screen.getByText(/EUR, USD have no exchange rate yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /set rates/i })).toHaveAttribute("href", "/settings");
  });

  it("averages over 3 months by default and 6 from the toggle", async () => {
    mockData();
    renderWhatIf();
    expect(useCashflowBaseline).toHaveBeenLastCalledWith(3);
    await userEvent.click(screen.getByRole("radio", { name: "6M" }));
    expect(useCashflowBaseline).toHaveBeenLastCalledWith(6);
    expect(screen.getByRole("radio", { name: "6M" })).toHaveAttribute("aria-checked", "true");
  });

  it("shows the surplus after a monthly cost, and changes the result period", async () => {
    mockData({ cashflow: { data: baseline({ avg_surplus: 700 }) } });
    renderWhatIf();
    const user = userEvent.setup();
    await user.click(screen.getByRole("radio", { name: "Pay monthly" }));
    await user.type(screen.getByLabelText("Price"), "2400");
    // Default term is 24 months at 0%: £100 a month.
    expect(screen.getByText("After this purchase").nextElementSibling).toHaveTextContent("£600");

    await user.click(screen.getByRole("radio", { name: "Yearly" }));
    expect(screen.getByText("£1,200.00")).toBeInTheDocument();
    expect(screen.getByText("Payment a year").nextElementSibling).toHaveTextContent("£1,200.00");
  });

  it("shows no surplus-after line for pay now", async () => {
    mockData();
    renderWhatIf();
    await userEvent.type(screen.getByLabelText("Price"), "500");
    expect(screen.queryByText("After this purchase")).not.toBeInTheDocument();
    expect(screen.getByText("Price, paid in one go")).toBeInTheDocument();
  });

  it("lists each month's income and spending", () => {
    mockData({
      cashflow: {
        data: baseline({
          months_used: 2,
          months: [
            { month: "2026-10", income: 2500, spend: 1700 },
            { month: "2026-11", income: 4000, spend: 1900 },
          ],
        }),
      },
    });
    renderWhatIf();
    const table = screen.getByRole("table", { name: "Income and spending by month" });
    const rows = within(table)
      .getAllByRole("row")
      .map((r) => r.textContent);
    expect(rows).toEqual(["MonthIncomeSpending", "Oct 2026£2,500£1,700", "Nov 2026£4,000£1,900"]);
  });

  it("puts the result under the inputs and the baseline in the rail", () => {
    mockData();
    renderWhatIf();
    const headings = screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(["Your purchase", "The result", "Your last 3 months"]);
  });
});
