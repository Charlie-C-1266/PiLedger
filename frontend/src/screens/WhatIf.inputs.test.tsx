import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { PrivacyProvider } from "../privacy/PrivacyProvider";
import type { Account, Budget, CashflowBaseline } from "../types";

// Driven through the screen, so the form state, the follow-the-cost rule and
// the live recompute are all real; only the data hooks are mocked.
vi.mock("../hooks/useBudget", () => ({ useBudget: vi.fn() }));
vi.mock("../hooks/useAccounts", () => ({ useAccounts: vi.fn() }));
vi.mock("../hooks/useCashflowBaseline", () => ({ useCashflowBaseline: vi.fn() }));
// Recharts needs real layout that jsdom lacks; the chart has its own tests.
vi.mock("../components/charts/ProjectionChart", () => ({ default: () => <div /> }));
vi.mock("../hooks/useAccountProjection", () => ({
  useAccountProjection: vi.fn(() => ({ data: undefined, isPending: true, isError: false })),
}));

import WhatIf from "./WhatIf";
import { useBudget } from "../hooks/useBudget";
import { useAccounts } from "../hooks/useAccounts";
import { useCashflowBaseline } from "../hooks/useCashflowBaseline";
import { useAccountProjection } from "../hooks/useAccountProjection";
import { projectionFixture } from "../lib/whatif/test/projectionFixture";

const BUDGET: Budget = {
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
      ],
    },
  ],
  history: [],
  base_currency: "GBP",
  missing_rates: [],
};

function account(over: Partial<Account>): Account {
  return {
    id: 1,
    user_id: 1,
    name: "Current",
    type: "current",
    subtype: "general",
    institution: null,
    institution_name: null,
    currency: "GBP",
    interest_rate: 0,
    color: "#000000",
    counts_to_net_worth: true,
    closed: false,
    created_at: "2026-01-01",
    current_balance: 1500,
    last_updated: null,
    ...over,
  } as Account;
}

const ACCOUNTS: Account[] = [
  account({ id: 1, name: "Current" }),
  account({ id: 2, name: "Easy Saver", type: "savings", interest_rate: 4.5 }),
  account({ id: 3, name: "Old ISA", type: "savings", closed: true }),
];

const BASELINE: CashflowBaseline = {
  months_used: 3,
  avg_income: 2500,
  avg_spend: 1800,
  avg_surplus: 700,
  months: [],
  base_currency: "GBP",
  missing_rates: [],
};

function mockData(budget: Budget = BUDGET) {
  const ok = { isLoading: false, isError: false };
  vi.mocked(useBudget).mockReturnValue({ ...ok, data: budget } as ReturnType<typeof useBudget>);
  vi.mocked(useAccounts).mockReturnValue({ ...ok, data: ACCOUNTS } as ReturnType<
    typeof useAccounts
  >);
  vi.mocked(useCashflowBaseline).mockReturnValue({ ...ok, data: BASELINE } as ReturnType<
    typeof useCashflowBaseline
  >);
}

function renderWhatIf() {
  const user = userEvent.setup();
  render(
    <MemoryRouter>
      <PrivacyProvider>
        <WhatIf />
      </PrivacyProvider>
    </MemoryRouter>,
  );
  return user;
}

const price = () => screen.getByLabelText("Price");

/** Pay monthly, £1,200 over 12 months at 0%: £100 a month. */
async function payMonthly(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("radio", { name: "Pay monthly" }));
  await user.type(price(), "1200");
  await user.clear(screen.getByLabelText("Term (months)"));
  await user.type(screen.getByLabelText("Term (months)"), "12");
}

describe("What if inputs", () => {
  beforeEach(() => {
    localStorage.clear();
    mockData();
  });

  it("starts on Pay now, with a label, a price and an account picker of open accounts", () => {
    renderWhatIf();
    expect(screen.getByLabelText(/what is it/i)).toHaveValue("");
    expect(price()).toHaveValue("");
    expect(screen.getByRole("radio", { name: "Pay now" })).toHaveAttribute("aria-checked", "true");
    const from = screen.getByLabelText("From");
    const options = within(from)
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(options).toEqual(["Choose an account", "Current", "Easy Saver"]);
  });

  it("says in words when the price isn't a number", async () => {
    const user = renderWhatIf();
    await user.type(price(), "abc");
    expect(price()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText("Enter a number, like 1200 or 49.99.")).toBeInTheDocument();
  });

  it("shows the finance fields and the monthly cost when paying monthly", async () => {
    const user = renderWhatIf();
    await payMonthly(user);
    expect(screen.getByLabelText(/deposit/i)).toBeInTheDocument();
    expect(screen.getByLabelText("APR (%)")).toBeInTheDocument();
    expect(screen.queryByLabelText("From")).not.toBeInTheDocument();
    const cost = screen.getByText(/a month\.$/);
    expect(cost).toHaveTextContent("That’s £100.00 a month.");
  });

  it("saves by a date or by a set amount, starting from a savings account", async () => {
    const user = renderWhatIf();
    await user.click(screen.getByRole("radio", { name: "Save up" }));
    expect(screen.getByLabelText("Reach it by")).toHaveAttribute("placeholder", "MM-YYYY");

    const starting = screen.getByLabelText(/starting from/i);
    expect(
      within(starting)
        .getAllByRole("option")
        .map((o) => o.textContent),
    ).toEqual(["Nothing saved yet", "Easy Saver"]);
    await user.selectOptions(starting, "2");
    expect(screen.getByText("Blank uses Easy Saver's 4.5%.")).toBeInTheDocument();

    await user.click(screen.getByRole("radio", { name: "A set amount" }));
    expect(screen.getByLabelText("Each month")).toBeInTheDocument();
    expect(screen.queryByLabelText("Reach it by")).not.toBeInTheDocument();
  });

  it("adds a source with the whole monthly cost and nothing picked", async () => {
    const user = renderWhatIf();
    await payMonthly(user);
    await user.click(screen.getByRole("button", { name: /add a source/i }));

    const source = screen.getByLabelText("Source 1");
    expect(source).toHaveValue("");
    expect(screen.getByLabelText("Amount a month from source 1")).toHaveValue("100");
    const options = within(source)
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(options).toEqual(["Choose a source", "Left to budget", "Groceries", "Easy Saver"]);
  });

  it("keeps a lone untouched source on the cost as the price changes", async () => {
    const user = renderWhatIf();
    await payMonthly(user);
    await user.click(screen.getByRole("button", { name: /add a source/i }));
    await user.selectOptions(screen.getByLabelText("Source 1"), "envelope:101");
    await user.clear(price());
    await user.type(price(), "2400");
    expect(screen.getByLabelText("Amount a month from source 1")).toHaveValue("200");
  });

  it("says how much isn't assigned once the user splits the cost", async () => {
    const user = renderWhatIf();
    await payMonthly(user);
    await user.click(screen.getByRole("button", { name: /add a source/i }));
    await user.selectOptions(screen.getByLabelText("Source 1"), "unallocated");
    const amount = screen.getByLabelText("Amount a month from source 1");
    await user.clear(amount);
    await user.type(amount, "60");
    const paidFrom = screen.getByRole("group", { name: "Paid from" });
    expect(
      within(paidFrom).getByText("£40.00 a month isn’t assigned to a source yet."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /add a source/i }));
    expect(screen.getByLabelText("Amount a month from source 2")).toHaveValue("40");
    await user.selectOptions(screen.getByLabelText("Source 2"), "savings:2");
    expect(screen.queryByText(/isn’t assigned/)).not.toBeInTheDocument();
  });

  it("says when more than the cost is assigned", async () => {
    const user = renderWhatIf();
    await payMonthly(user);
    await user.click(screen.getByRole("button", { name: /add a source/i }));
    await user.selectOptions(screen.getByLabelText("Source 1"), "unallocated");
    const amount = screen.getByLabelText("Amount a month from source 1");
    await user.clear(amount);
    await user.type(amount, "130");
    expect(screen.getByText("£30.00 a month more than the cost is assigned.")).toBeInTheDocument();
  });

  it("removes a source", async () => {
    const user = renderWhatIf();
    await payMonthly(user);
    await user.click(screen.getByRole("button", { name: /add a source/i }));
    await user.click(screen.getByRole("button", { name: "Remove source 1" }));
    expect(screen.queryByLabelText("Source 1")).not.toBeInTheDocument();
  });

  it("offers only savings accounts without a budget", async () => {
    mockData({ ...BUDGET, incomes: [], groups: [] });
    const user = renderWhatIf();
    await payMonthly(user);
    await user.click(screen.getByRole("button", { name: /add a source/i }));
    const options = within(screen.getByLabelText("Source 1"))
      .getAllByRole("option")
      .map((o) => o.textContent);
    expect(options).toEqual(["Choose a source", "Easy Saver"]);
    expect(screen.queryByRole("heading", { name: "Your Budget" })).not.toBeInTheDocument();
  });

  it("hides Paid from when paying now", async () => {
    const user = renderWhatIf();
    await user.type(price(), "500");
    expect(screen.queryByText("Paid from")).not.toBeInTheDocument();
  });

  it("shows the picked envelope's Budget before and after", async () => {
    const user = renderWhatIf();
    await payMonthly(user);
    expect(screen.getByRole("heading", { name: "Your Budget" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /add a source/i }));
    await user.selectOptions(screen.getByLabelText("Source 1"), "envelope:101");
    const budgetCard = screen.getByRole("region", { name: "Your Budget" });
    const row = within(budgetCard).getByText("Groceries").closest("li");
    expect(row).toHaveTextContent("£300.00 → to £200.00");
  });

  it("shows no Budget card when paying now", async () => {
    const user = renderWhatIf();
    await user.type(price(), "500");
    expect(screen.queryByRole("heading", { name: "Your Budget" })).not.toBeInTheDocument();
  });

  it("shows the paying account's projection with the purchase, and its 30-day low", async () => {
    vi.mocked(useAccountProjection).mockReturnValue({
      data: projectionFixture(),
      isPending: false,
      isError: false,
    } as ReturnType<typeof useAccountProjection>);
    const user = renderWhatIf();
    await user.type(price(), "250");
    expect(screen.queryByRole("region", { name: "Current" })).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText("From"), "1");
    expect(useAccountProjection).toHaveBeenLastCalledWith(1, { enabled: true });
    const card = screen.getByRole("region", { name: "Current" });
    expect(
      within(card)
        .getByText(/^In 1 month/)
        .closest("li"),
    ).toHaveTextContent("£900.00 → to £650.00");
    expect(screen.getByText(/^Lowest balance in the next 30 days:/)).toHaveTextContent("£50.00");
  });

  it("offers the salary panel only for a monthly cost, working from the Budget's income", async () => {
    const user = renderWhatIf();
    await user.type(price(), "500");
    expect(screen.queryByRole("button", { name: /salary needed/i })).not.toBeInTheDocument();

    await user.clear(price());
    await payMonthly(user);
    await user.click(screen.getByRole("button", { name: /salary needed/i }));
    expect(screen.getByLabelText("Take-home a month")).toHaveValue("2500");
    expect(screen.getByText(/^To cover this without changing your budget/)).toHaveTextContent(
      "about £100 more take-home a month",
    );
  });
});
