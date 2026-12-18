import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { PrivacyProvider, STORAGE_KEY } from "../privacy/PrivacyProvider";
import type { Budget, CashflowBaseline } from "../types";

vi.mock("../hooks/useBudget", () => ({ useBudget: vi.fn() }));
vi.mock("../hooks/useAccounts", () => ({ useAccounts: vi.fn() }));
vi.mock("../hooks/useCashflowBaseline", () => ({ useCashflowBaseline: vi.fn() }));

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
    expect(screen.getByText(/£\*+/)).toBeInTheDocument();
  });
});
